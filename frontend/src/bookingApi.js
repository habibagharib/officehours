const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

async function request(path, token, method = 'GET', data) {
  const headers = {
    Authorization: `Bearer ${token}`
  };

  if (data !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: data === undefined ? undefined : JSON.stringify(data)
  });

  const body = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(body?.error || `Request failed (${response.status})`);
  }

  return body;
}

export const createBooking = (slotId, token) =>
  request('/bookings', token, 'POST', { slotId });

export const fetchBookings = (token) =>
  request('/bookings', token);

export const cancelBooking = (id, token) =>
  request(`/bookings/${id}/cancel`, token, 'PATCH');

export const fetchNotifications = (token) =>
  request('/notifications', token);

export const markNotificationRead = (id, token) =>
  request(`/notifications/${id}/read`, token, 'PATCH');

export const markAllNotificationsRead = (token) =>
  request('/notifications/read-all', token, 'PATCH');

export function notificationSocketUrl(token) {
  const url = new URL('/ws', API_URL);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  url.searchParams.set('token', token);
  return url.toString();
}
