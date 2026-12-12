import React, { useMemo, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useNotifications } from '../../../hooks/useNotifications';
import { useAuth } from '../../../hooks/useAuth';
import './notificationsView.css';
import { useSessionState } from '../../../hooks/useSessionState';
import { advisorFeedbackService } from '../../../services/advisorFeedbackService';

export function formatRelativeTime(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
}

// Req. 117 — notification types map to the page where the student can act on them.
export const STUDENT_ROUTES = {
  // Swap requests live on the Swaps page; an advising student's slot change requests are on the Schedule History
  // page (each row opens the request). Slot change notifications carry no request id, so they open the list.
  SWAP_REQUEST: '/student/swaps',
  SLOT_CHANGE: '/student/schedule-history',
  SCHEDULE: '/student/schedule',
  EXTRA_HOURS: '/student/extra-hours',
  PAYMENT: '/student/finances',
  DEFERRED_CHARGE: '/student/finances',
  REFUND: '/student/finances',
  GRADUATION_PLAN: '/student/graduation',
  EXIT_EXAM: '/student/graduation',
  PROBATION_WARNING: '/student/profile',
  // Reqs. 145–148 — Summer notices open the page where the student acts on them.
  SUMMER_VOTING: '/student/summer-voting',
  SUMMER_REGISTRATION: '/student/summer-courses',
  SUMMER_PAYMENT: '/student/transactions',
  // Reqs. 150–154 — meeting notices.
  MEETING: '/student/office-hours?tab=meetings',
  // Reqs. 160, 161 — a meeting the Coordinator scheduled about a problem report.
  COORDINATOR_MEETING: '/student/office-hours?tab=book',
  // Reqs. 179, 180, 183 — exam schedule notices open the exam schedule (and the vote).
  EXAM_SCHEDULE: '/student/exams',
};

// Req. 119 — advisor notifications about assignments and advisee requests.
// Req. 121 — advising-deadline reminders for assigned schedules that remain open
// deep-link back to the advisor roster / action queue.
export const ADVISOR_ROUTES = {
  ADVISOR_ASSIGNED: '/advisor/students',
  SLOT_CHANGE: '/advisor/requests/slot-changes',
  // Req. 121 — advising-deadline reminders for assigned schedules that remain open.
  ADVISOR_DEADLINE_REMINDER: '/advisor/students',
  // Req. 142 — Summer course requests waiting for the advisor.
  EXTRA_HOURS: '/advisor/requests/extra-hours',
  // Reqs. 150–154 — meeting notices.
  MEETING: '/advisor/office-hours?tab=meetings',
  // Reqs. 160, 161 — a meeting the Coordinator scheduled with this advisor.
  COORDINATOR_MEETING: '/advisor/office-hours?tab=book',
  EXAM_SCHEDULE: '/advisor/exams',
  FOOD_ORDER: '/advisor/orders', 
};

// Req. 120 — coordinator notifications open the exact review queue.
export const COORDINATOR_ROUTES = {
  GRADUATION_PLAN: '/coordinator/graduation-plans',
  EXIT_EXAM: '/coordinator/requests/exit-exams',
  MANDATORY_REMOVAL: '/coordinator/requests/mandatory-removal',
  EXTRA_HOURS: '/coordinator/requests/extra-hours',
  REFUND: '/coordinator/extra-hours-financials',
  // Req. 121 — advising-deadline reminders for assigned schedules that remain open.
  ADVISOR_DEADLINE_REMINDER: '/coordinator/requests',
  // Reqs. 131, 134
  SUMMER_VOTING: '/coordinator/summer-finalize',
  SUMMER_REGISTRATION: '/coordinator/summer-finalize',
  // Reqs. 150–154 — meeting notices.
  MEETING: '/coordinator/office-hours?tab=meetings',
  // Reqs. 159–165 — new problem reports and improvement results open Advisors Performance (Reports and
  // Advisor history are one click from there); answers to a scheduled meeting open Office Hours, My Meetings.
  ADVISOR_FEEDBACK: '/coordinator/advisor-ratings',
  COORDINATOR_MEETING: '/coordinator/office-hours?tab=meetings',
  EXAM_SCHEDULE: '/coordinator/exam-schedules',
};

// Reqs. 131, 133 — the administrator publishes the Summer offerings.
export const ADMINISTRATOR_ROUTES = {
  SUMMER_VOTING: '/admin/offerings',
  SUMMER_REGISTRATION: '/admin/offerings',
  EXAM_SCHEDULE: '/admin/exam-schedules',
};

export const ROUTES_BY_ROLE = {
  student: STUDENT_ROUTES,
  advisor: ADVISOR_ROUTES,
  coordinator: COORDINATOR_ROUTES,
  administrator: ADMINISTRATOR_ROUTES,
};

// Notices that are about a follow-up action open the follow-up tab of the meeting.
const isFollowUpNotice = (notification) => String(notification.metadata?.event || '').startsWith('FOLLOW_UP')
  || notification.title === 'Follow-up reminder';

/**
 * Where a notification leads, for the notification page and the bell. A meeting notice opens that meeting's details page
 * (Reqs. 150-154, 190); a Coordinator meeting opens the details of the office hour meeting it was booked as (Reqs. 160,
 * 161), or Book a Meeting while no time is picked yet; every other type opens the page that handles it.
 */
export async function notificationPath(notification, role) {
  const related = notification.relatedEntity;
  if (notification.type === 'MEETING' && related?.kind === 'Meeting' && related.id && role !== 'administrator') {
    return `/${role}/office-hours/${related.id}${isFollowUpNotice(notification) ? '?tab=follow-ups' : ''}`;
  }
  if (notification.type === 'COORDINATOR_MEETING' && related?.kind === 'CoordinatorMeeting' && related.id) {
    try {
      const list = role === 'coordinator' ? await advisorFeedbackService.listMeetings() : await advisorFeedbackService.getMyMeetings();
      const meeting = list.find((m) => m.id === String(related.id));
      if (meeting?.officeMeetingId) return `/${role}/office-hours/${meeting.officeMeetingId}`;
    } catch {
      // fall back to the Book a Meeting tab below
    }
  }
  return ROUTES_BY_ROLE[role]?.[notification.type] || null;
}

export const TYPE_LABELS = {
  SWAP_REQUEST: 'Schedule swap',
  SLOT_CHANGE: 'Slot change',
  SCHEDULE: 'Schedule',
  EXTRA_HOURS: 'Extra hours',
  PAYMENT: 'Payment',
  DEFERRED_CHARGE: 'Deferred charge',
  REFUND: 'Refund',
  GRADUATION_PLAN: 'Graduation plan',
  EXIT_EXAM: 'Exit exam',
  MANDATORY_REMOVAL: 'Mandatory removal',
  ADVISOR_ASSIGNED: 'Advisor assignment',
  ADVISOR_DEADLINE_REMINDER: 'Advising deadline',
  PROBATION_WARNING: 'Academic probation',
  SUMMER_VOTING: 'Summer voting',
  SUMMER_REGISTRATION: 'Summer registration',
  SUMMER_PAYMENT: 'Summer payment',
  MEETING: 'Meeting',
  ADVISOR_FEEDBACK: 'Advisor feedback',
  COORDINATOR_MEETING: 'Coordinator meeting',
  EXAM_SCHEDULE: 'Exam schedule',
  FOOD_ORDER: 'Food order',
};

const humanizeType = (type) =>
  TYPE_LABELS[type]
  || String(type || 'Update')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());

export default function NotificationsPage() {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const { user } = useAuth();
  const navigate = useNavigate();
  // Saved filters are kept per page (route), so the same component used by several roles keeps them apart.
  const pathname = useLocation().pathname;
  const [filter, setFilter] = useSessionState(`${pathname}:filter`, 'all');

  const role = String(user?.role || '').toLowerCase();

  // Only offer filters for types that actually occur, so no chip is ever empty.
  const presentTypes = useMemo(
    () => [...new Set(notifications.map((notification) => notification.type).filter(Boolean))].sort(),
    [notifications]
  );

  const visibleNotifications = useMemo(() => {
    if (filter === 'all') return notifications;
    if (filter === 'unread') return notifications.filter((notification) => !notification.isRead);
    return notifications.filter((notification) => notification.type === filter);
  }, [filter, notifications]);

  const openNotification = async (notification) => {
    if (!notification.isRead) markAsRead(notification._id);
    const path = await notificationPath(notification, role);
    if (path) navigate(path);
  };

  return (
    <section className="notifications-page">
      {(notifications.length > 0 || unreadCount > 0) && (
        <div className="notifications-page__toolbar">
          {notifications.length > 0 && (
            <div className="notifications-page__filters" role="group" aria-label="Filter notifications">
              {['all', 'unread', ...presentTypes].map((value) => {
                const label = value === 'all'
                  ? 'All'
                  : value === 'unread'
                    ? 'Unread'
                    : humanizeType(value);
                return (
                  <button
                    key={value}
                    type="button"
                    className={`chip${filter === value ? ' is-active' : ''}`}
                    aria-pressed={filter === value}
                    onClick={() => setFilter(value)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
          {unreadCount > 0 && (
            <button
              type="button"
              className="btn btn--primary notifications-page__mark-all"
              onClick={markAllAsRead}
            >
              Mark all as read
            </button>
          )}
        </div>
      )}

      {visibleNotifications.length === 0 ? (
        <div className="notifications-page__empty">
          <span className="notifications-page__empty-icon" aria-hidden="true">✓</span>
          <h3>You’re all caught up</h3>
          <p>New notifications will appear here.</p>
        </div>
      ) : (
        <ul className="notifications-page__list">
          {visibleNotifications.map((notification) => (
            <li key={notification._id}>
              <div
                className={`notifications-page__item${notification.isRead ? '' : ' is-unread'}`}
                onClick={() => openNotification(notification)}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    openNotification(notification);
                  }
                }}
              >
                <span className="notifications-page__status" aria-hidden="true" />
                <span className="notifications-page__copy">
                  <span className="notifications-page__title-row">
                    <span className="notifications-page__title">{notification.title}</span>
                    <time
                      className="notifications-page__time"
                      dateTime={notification.createdAt || undefined}
                    >
                      {formatRelativeTime(notification.createdAt)}
                    </time>
                    {!notification.isRead && (
                      <button
                        type="button"
                        className="notifications-page__mark-read"
                        aria-label="Mark as read"
                        title="Mark as read"
                        onClick={(event) => {
                          event.stopPropagation();
                          markAsRead(notification._id);
                        }}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      </button>
                    )}
                  </span>
                  <span className="notifications-page__message">{notification.message}</span>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
