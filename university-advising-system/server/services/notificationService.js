const Notification = require('../models/Notification');

/**
 * Notification dispatch and retrieval.
 *
 * IMPORTANT: `create` is intended for internal server-side use only.
 * Callers (Reqs 117/119/120/121) already know the correct recipient and
 * run inside authenticated handlers. Do NOT expose `create` over HTTP —
 * an authenticated user could forge notifications to other users.
 */
class NotificationService {
  async create({ userId, type, title, message, relatedEntity = null, metadata = null }) {
    return Notification.create({
      userId,
      type,
      title,
      message,
      relatedEntity,
      metadata,
    });
  }

  /**
   * List notifications for a single recipient.
   * Scoping by userId is mandatory — never expose a list-without-scope path.
   */
  async listForUser(userId, { unreadOnly = false, limit = 100 } = {}) {
    const filter = { userId };
    if (unreadOnly) filter.isRead = false;

    return Notification.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
  }

  /**
   * Mark a single notification as read.
   * Scoped by userId so a user cannot mark another user's notifications.
   * Returns the updated document, or null if not found / not owned.
   */
  async markAsRead(userId, notificationId) {
    return Notification.findOneAndUpdate(
      { _id: notificationId, userId },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    );
  }

  /**
   * Mark every unread notification for a user as read.
   * Returns the count of notifications updated.
   */
  async markAllAsRead(userId) {
    const result = await Notification.updateMany(
      { userId, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );
    return result.modifiedCount ?? result.nModified ?? 0;
  }
}

module.exports = new NotificationService();