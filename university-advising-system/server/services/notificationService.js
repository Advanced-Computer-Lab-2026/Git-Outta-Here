// Requirements: 5, 117, 119, 120, 121 — notification dispatch and retrieval

const Notification = require('../models/Notification');
const Student = require('../models/Student');
const Advisor = require('../models/Advisor');
const User = require('../models/User');
const { emitToUser } = require('../socket');
const { TYPE_AUDIENCE } = require('../utils/notificationEvents');

/**
 * Notification dispatch and retrieval.
 *
 * IMPORTANT: `notify` / `notifyStudent` / `notifyAdvisor` /
 * `notifyStudentAdvisor` / `notifyCoordinators` / `notifyMany` are internal
 * server-side helpers only. Callers (Reqs 117/119/120) already know the correct
 * recipient and run inside authenticated handlers. Do NOT expose them over
 * HTTP — an authenticated user could otherwise forge notifications for other
 * users.
 *
 * Dispatch is deliberately non-throwing: a notification failure must never
 * roll back the business action (payment, swap, decision) that triggered it.
 */
class NotificationService {
  /**
   * Create one notification for a known user id and push it over the socket.
   * Returns the created document, or null when dispatch failed.
   */
  async notify({ userId, type, title, message, relatedEntity = null, metadata = null }) {
    if (!userId) return null;

    try {
      const notification = await Notification.create({
        userId,
        type,
        title,
        message,
        relatedEntity,
        metadata,
      });

      emitToUser(String(userId), 'notification:new', notification.toJSON());
      return notification;
    } catch (err) {
      console.error('[notifications] Dispatch failed:', err.message);
      return null;
    }
  }

  /**
   * Resolve a Student document, a populated Student document, or a Student
   * ObjectId into `{ userId, studentType }`.
   *
   * Controllers sometimes pass `Student` docs with `user` populated to an
   * object, sometimes bare Student ids — both shapes are handled here so
   * callers never have to care.
   */
  async resolveRecipient(studentRef) {
    if (!studentRef) return null;

    // A Student document (populated or not) always carries studentType.
    if (typeof studentRef === 'object' && studentRef.studentType) {
      const userId = studentRef.user?._id || studentRef.user;
      if (!userId) return null;
      return { userId, studentType: studentRef.studentType };
    }

    const studentId = typeof studentRef === 'object'
      ? (studentRef._id || studentRef.id)
      : studentRef;
    if (!studentId) return null;

    const student = await Student.findById(studentId).select('user studentType').lean();
    if (!student || !student.user) return null;

    return { userId: student.user, studentType: student.studentType };
  }

  /**
   * Create a notification for a student, enforcing Req. 117's relevance rule:
   * a NORMAL student never receives advising-only events, and an ADVISING
   * student never receives whole-group swap events.
   */
  async notifyStudent(studentRef, payload) {
    const recipient = await this.resolveRecipient(studentRef);
    if (!recipient) return null;

    const audience = TYPE_AUDIENCE[payload.type];
    if (audience && !audience.includes(recipient.studentType)) return null;

    return this.notify({ ...payload, userId: recipient.userId });
  }

  /**
   * Resolve an Advisor document or Advisor ObjectId into its private User id.
   * Removed/inactive advisors are skipped so an ex-advisor never keeps
   * receiving advisee events (Req. 119).
   */
  async resolveAdvisorRecipient(advisorRef) {
    if (!advisorRef) return null;

    try {
      if (typeof advisorRef === 'object' && advisorRef.user) {
        const userId = advisorRef.user?._id || advisorRef.user;
        if (advisorRef.status && advisorRef.status !== 'ACTIVE') return null;
        return userId ? { userId } : null;
      }

      const advisorId = typeof advisorRef === 'object'
        ? (advisorRef._id || advisorRef.id)
        : advisorRef;
      if (!advisorId) return null;

      const advisor = await Advisor.findById(advisorId).select('user status').lean();
      if (!advisor || advisor.status !== 'ACTIVE' || !advisor.user) return null;

      return { userId: advisor.user };
    } catch (err) {
      console.error('[notifications] Advisor resolution failed:', err.message);
      return null;
    }
  }

  /**
   * Req. 119 — dispatch to one advisor. Advisor recipients are not gated by
   * TYPE_AUDIENCE because that map describes student audiences only.
   */
  async notifyAdvisor(advisorRef, payload) {
    const recipient = await this.resolveAdvisorRecipient(advisorRef);
    if (!recipient) return null;

    return this.notify({ ...payload, userId: recipient.userId });
  }

  /**
   * Req. 119 — resolve the advisor currently assigned to a Student document,
   * a populated Student document, or a Student ObjectId and dispatch to them.
   * Students with no advisor silently produce no notification.
   */
  async notifyStudentAdvisor(studentRef, payload) {
    if (!studentRef) return null;

    try {
      let advisorRef = null;
      if (typeof studentRef === 'object' && studentRef.advisor !== undefined) {
        advisorRef = studentRef.advisor;
      } else {
        const studentId = typeof studentRef === 'object'
          ? (studentRef._id || studentRef.id)
          : studentRef;
        if (!studentId) return null;
        const student = await Student.findById(studentId).select('advisor').lean();
        advisorRef = student?.advisor || null;
      }

      if (!advisorRef) return null;
      return await this.notifyAdvisor(advisorRef, payload);
    } catch (err) {
      console.error('[notifications] Student advisor resolution failed:', err.message);
      return null;
    }
  }

  /**
   * Fan out one event to several users (e.g. an open swap that matches other
   * students' requests). Deduplicated and capped so a noisy request cannot
   * flood the collection.
   */
  async notifyMany({ userIds = [], type, title, message, relatedEntity = null, metadata = null }) {
    const unique = [...new Set(userIds.filter(Boolean).map(String))].slice(0, 50);
    if (!unique.length) return [];

    try {
      const notifications = await Notification.insertMany(
        unique.map((userId) => ({ userId, type, title, message, relatedEntity, metadata })),
        { ordered: false }
      );

      for (const notification of notifications) {
        emitToUser(String(notification.userId), 'notification:new', notification.toJSON());
      }
      return notifications;
    } catch (err) {
      console.error('[notifications] Fan-out failed:', err.message);
      return [];
    }
  }

  /**
   * Req. 120 — resolve every ACTIVE coordinator's private User id.
   * Inactive accounts are skipped so a disabled coordinator stops receiving
   * actionable work notifications.
   */
  async resolveCoordinatorRecipients() {
    try {
      const coordinators = await User.find({ role: 'COORDINATOR', status: 'ACTIVE' })
        .select('_id')
        .lean();
      return coordinators.map((coordinator) => coordinator._id).filter(Boolean);
    } catch (err) {
      console.error('[notifications] Coordinator resolution failed:', err.message);
      return [];
    }
  }

  /**
   * Req. 120 — fan out one actionable event to every active coordinator.
   * Like the advisor helpers, coordinator recipients are not gated by
   * TYPE_AUDIENCE because that map describes student audiences only.
   */
  async notifyCoordinators(payload) {
    const userIds = await this.resolveCoordinatorRecipients();
    if (!userIds.length) return [];

    return this.notifyMany({ ...payload, userIds });
  }

  /**
   * List notifications for a single recipient.
   * Scoping by userId is mandatory — never expose a list-without-scope path.
   */
  async listForUser(userId, { unreadOnly = false, limit = 100, type = null, since = null } = {}) {
    const filter = { userId };
    if (unreadOnly) filter.isRead = false;

    if (type) {
      const types = String(type).split(',').map((value) => value.trim()).filter(Boolean);
      if (types.length) filter.type = { $in: types };
    }

    if (since) {
      const sinceDate = new Date(since);
      if (!Number.isNaN(sinceDate.getTime())) filter.createdAt = { $gt: sinceDate };
    }

    const cappedLimit = Math.min(Math.max(Number(limit) || 100, 1), 200);

    return Notification.find(filter)
      .sort({ createdAt: -1 })
      .limit(cappedLimit)
      .lean();
  }

  /** Unread badge count for one user. */
  async countUnread(userId) {
    return Notification.countDocuments({ userId, isRead: false });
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
