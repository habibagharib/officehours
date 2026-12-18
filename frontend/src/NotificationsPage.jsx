export default function NotificationsPage({
  notifications,
  unreadCount,
  connected,
  loading,
  error,
  refresh,
  markRead,
  markAllRead
}) {
  return (
    <main className="page">
      <h1>Notifications</h1>

      <p className={connected ? 'aa-online' : 'aa-offline'}>
        {connected ? 'WebSocket connected' : 'Reconnecting...'}
      </p>

      <p>Notifications are also refreshed every 15 seconds.</p>

      <p>{unreadCount} unread notifications</p>

      <div className="aa-actions">
        <button onClick={refresh}>Refresh</button>

        <button
          onClick={markAllRead}
          disabled={unreadCount === 0}
        >
          Mark all as read
        </button>
      </div>

      {loading && <p>Loading notifications...</p>}
      {error && <p role="alert" className="error">{error}</p>}

      {!loading && !error && notifications.length === 0 && (
        <p>No notifications yet.</p>
      )}

      {notifications.map(notification => (
        <article
          key={notification.id}
          className={`aa-card ${notification.isRead ? '' : 'aa-unread'}`}
        >
          <h2>{notification.status}</h2>
          <p>{notification.message}</p>

          <small>
            Booking #{notification.bookingId}
            {' - '}
            {new Date(notification.createdAt).toLocaleString()}
          </small>

          {!notification.isRead && (
            <div className="aa-actions">
              <button onClick={() => markRead(notification.id)}>
                Mark as read
              </button>
            </div>
          )}
        </article>
      ))}
    </main>
  );
}
