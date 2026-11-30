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
  handler = notificationService.notifyBookingStatusChanged
) => {
  if (activeListener) {
    return;
  }

  activeListener = async (payload) => {
    try {
      await handler(payload);
    } catch (err) {
      console.error('Failed to process booking status notification:', err.message);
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
