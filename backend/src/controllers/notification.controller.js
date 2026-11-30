const notificationService = require('../services/notification.service');

exports.list = async (req, res, next) => {
  try {
    const notifications = await notificationService.getUserNotifications(req.user.id);
    res.json(notifications);
  } catch (err) {
    next(err);
  }
};

exports.markRead = async (req, res, next) => {
  try {
    const updated = await notificationService.markNotificationRead(
      req.params.id,
      req.user.id
    );
    res.json(updated);
  } catch (err) {
    next(err);
  }
};

exports.markAllRead = async (req, res, next) => {
  try {
    const result = await notificationService.markAllNotificationsRead(req.user.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
};
