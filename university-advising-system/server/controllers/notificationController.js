const notificationService = require('../services/notificationService');
const { successResponse, errorResponse } = require('../utils/responseUtils');

// Req 5 — view own notifications, mark them read.
// Every handler is scoped by req.user.id; there is no :userId path.

exports.getMine = async (req, res, next) => {
  try {
    const { unreadOnly, type, since, limit } = req.query;

    const notifications = await notificationService.listForUser(req.user.id, {
      unreadOnly: unreadOnly === 'true',
      type: type || null,
      since: since || null,
      limit,
    });
    const unreadCount = await notificationService.countUnread(req.user.id);

    return successResponse(res, { notifications, unreadCount }, 'Notifications fetched');
  } catch (err) {
    next(err);
  }
};

exports.markAsRead = async (req, res, next) => {
  try {
    const updated = await notificationService.markAsRead(req.user.id, req.params.id);
    if (!updated) {
      return errorResponse(res, 'Notification not found', 404);
    }
    return successResponse(res, { notification: updated }, 'Notification marked as read');
  } catch (err) {
    next(err);
  }
};

exports.markAllAsRead = async (req, res, next) => {
  try {
    const count = await notificationService.markAllAsRead(req.user.id);
    return successResponse(res, { updated: count }, 'All notifications marked as read');
  } catch (err) {
    next(err);
  }
};