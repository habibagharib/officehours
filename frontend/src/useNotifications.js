import { useState, useEffect, useCallback, useRef } from 'react';
import { createNotificationTracker } from './notificationTracker';

import {
  fetchNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  notificationSocketUrl
} from './bookingApi';

export default function useNotifications(token) {
  const [notifications, setNotifications] = useState([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const requestId = useRef(0);
  const [tracker] = useState(createNotificationTracker);

  const refresh = useCallback(async () => {
    if (!token) return;

    const id = ++requestId.current;

    try {
      const data = await fetchNotifications(token);

      if (id === requestId.current) {
        if (tracker.updateSnapshot(data)) setRevision(value => value + 1);
        setNotifications(data);
        setError('');
      }
    } catch (err) {
      if (id === requestId.current) {
        setError(err.message);
      }
    } finally {
      if (id === requestId.current) {
        setLoading(false);
      }
    }
  }, [token, tracker]);

  useEffect(() => {
    if (!token) return;

    let active = true;
    let socket;
    let retryTimer;

    function connect() {
      if (!active) return;

      socket = new WebSocket(notificationSocketUrl(token));

      socket.onopen = () => {
        if (!active) return;
        setConnected(true);
        refresh();
      };

      socket.onmessage = (event) => {
        if (!active) return;

        try {
          const data = JSON.parse(event.data);

          if (tracker.acceptPush(data)) {
            refresh();
          }
        } catch {
          setError('Invalid notification received');
        }
      };

      socket.onerror = () => {
        if (active) setConnected(false);
      };

      socket.onclose = () => {
        if (!active) return;

        setConnected(false);
        retryTimer = setTimeout(connect, 3000);
      };
    }

    const initialTimer = setTimeout(refresh, 0);
    connect();

    const pollTimer = setInterval(refresh, 15000);

    return () => {
      active = false;
      requestId.current += 1;
      clearTimeout(initialTimer);
      clearTimeout(retryTimer);
      clearInterval(pollTimer);

      if (socket) {
        socket.close();
      }
    };
  }, [token, refresh, tracker]);

  async function markRead(id) {
    try {
      await markNotificationRead(id, token);
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function markAllRead() {
    try {
      await markAllNotificationsRead(token);
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  const unreadCount = notifications.filter(n => !n.isRead).length;

  return {
    notifications,
    unreadCount,
    connected,
    loading,
    error,
    revision,
    refresh,
    markRead,
    markAllRead
  };
}
