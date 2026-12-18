const repository = require('../repositories/notification.repository');
const { sendToUser } = require('../realtime/wsServer');
const { isLiveNotificationsEnabled } = require('../config/featureFlags');
const {
  ValidationError,
  ForbiddenError,
  NotFoundError
} = require('../middleware/errorHandler');

const messages = Object.freeze({
  PENDING: 'Your booking request has been received.',
  CONFIRMED: 'Your booking has been confirmed.',
  CANCELLED: 'Your booking has been cancelled.',
  COMPLETED: 'Your booking has been completed.'
});

function buildNotificationMessage(status) {
  if (!Object.hasOwn(messages, status)) {
    throw new Error('Invalid booking status');
  }

  return messages[status];
}

async function notifyBookingStatusChanged({ userId, bookingId, status }) {
  const message = buildNotificationMessage(status);

  const notification = await repository.createIdempotent({
    userId,
    bookingId,
    status,
    message
  });

  if (!notification) {
    return null;
  }

  if (isLiveNotificationsEnabled()) {
    try {
      sendToUser(userId, { type: 'notification', notification });
    } catch (err) {
      // The inbox is already committed. A failed push must not undo persistence.
      console.error('Failed to push persisted notification:', err.message);
    }
  }

  return notification;
}

async function getUserNotifications(userId) {
  return repository.findByUserId(userId);
}

async function markNotificationRead(id, userId) {
  const notificationId = Number(id);

  if (!Number.isInteger(notificationId) ||
      notificationId <= 0 ||
      notificationId > 2147483647) {
    throw new ValidationError('Invalid notification ID');
  }

  const notification = await repository.findById(notificationId);

  if (!notification) {
    throw new NotFoundError('Notification not found');
  }

  if (Number(notification.userId) !== Number(userId)) {
    throw new ForbiddenError('Access denied');
  }

  return repository.markRead(notificationId);
}

async function markAllNotificationsRead(userId) {
  const updated = await repository.markAllRead(userId);
  return { updated };
}

module.exports = {
  buildNotificationMessage,
  notifyBookingStatusChanged,
  getUserNotifications,
  markNotificationRead,
  markAllNotificationsRead
};
