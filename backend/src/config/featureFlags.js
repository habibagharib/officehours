/**
 * Live WebSocket push is opt-in. The notification inbox and booking
 * permissions are independent of this flag.
 */
function isLiveNotificationsEnabled(read = () => process.env.LIVE_NOTIFICATIONS_ENABLED) {
  try {
    return read() === 'true';
  } catch {
    return false;
  }
}

module.exports = { isLiveNotificationsEnabled };
