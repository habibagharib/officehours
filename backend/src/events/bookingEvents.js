const { EventEmitter } = require('events');
const notificationService = require('../services/notification.service');

const BOOKING_STATUS_CHANGED = 'booking.statusChanged';
const emitter = new EventEmitter();

let activeListener = null;

/**
 * Emits a booking status change event asynchronously so the booking HTTP response
 * does not wait on notification persistence or WebSocket delivery.
 */
const emitBookingStatusChanged = (payload) => {
  setImmediate(() => {
    emitter.emit(BOOKING_STATUS_CHANGED, payload);
  });
};

const registerBookingNotificationListener = (
  handler = notificationService.notifyBookingStatusChanged,
  { retryDelayMs = 100 } = {}
) => {
  if (activeListener) {
    return;
  }

  activeListener = async (payload) => {
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        await handler(payload);
        return;
      } catch (err) {
        if (attempt === maxAttempts) {
          console.error('Failed to process booking status notification after 3 attempts:', err.message);
          return;
        }
        // Bounded retry for failed persistence; the unique key makes it safe.
        await new Promise(resolve => setTimeout(resolve, retryDelayMs * attempt));
      }
    }
  };

  emitter.on(BOOKING_STATUS_CHANGED, activeListener);
};

const removeBookingNotificationListener = () => {
  if (!activeListener) {
    return;
  }
  emitter.removeListener(BOOKING_STATUS_CHANGED, activeListener);
  activeListener = null;
};

module.exports = {
  BOOKING_STATUS_CHANGED,
  emitBookingStatusChanged,
  registerBookingNotificationListener,
  removeBookingNotificationListener,
};
