// Requirements: 158-165 — advisor ratings, problem reports, Coordinator meetings and the advisor ratings dashboard
import api from './api';

const unwrap = (res) => res?.data?.data;

export const advisorFeedbackService = {
  // Advising student (Req. 153, 154)
  getMine: async () => unwrap(await api.get('/advisor-feedback/mine')),
  submitRating: async (body) => unwrap(await api.post('/advisor-feedback/ratings', body)),
  submitReport: async (body) => unwrap(await api.post('/advisor-feedback/reports', body)),

  // Coordinator (Req. 155, 157-160)
  getDashboard: async (params = {}) => unwrap(await api.get('/advisor-feedback/dashboard', { params })),
  listReports: async (params = {}) => unwrap(await api.get('/advisor-feedback/reports', { params })) || [],
  setReviewed: async (id, reviewed) => unwrap(await api.patch(`/advisor-feedback/reports/${id}/reviewed`, { reviewed })),
  getAdvisorHistory: async (advisorId) => unwrap(await api.get(`/advisor-feedback/advisors/${advisorId}/history`)),
  listMeetings: async (params = {}) => unwrap(await api.get('/advisor-feedback/meetings', { params })) || [],
  scheduleMeeting: async (body) => unwrap(await api.post('/advisor-feedback/meetings', body)),
  recordOutcome: async (id, outcome) => unwrap(await api.patch(`/advisor-feedback/meetings/${id}/outcome`, { outcome })),

  // Advisor or advising student (Req. 156)
  getMyMeetings: async () => unwrap(await api.get('/advisor-feedback/meetings/mine')) || [],
  // The Coordinator's open office hour times, and booking one of them for a meeting request
  getMeetingTimes: async (id) => unwrap(await api.get(`/advisor-feedback/meetings/${id}/times`)),
  chooseMeetingTime: async (id, slotId, mode) => unwrap(await api.post(`/advisor-feedback/meetings/${id}/time`, { slotId, mode })),
};

export const CRITERIA = [
  { key: 'responsiveness', label: 'Responsiveness', hint: 'How quickly your advisor replies to your emails and messages' },
  { key: 'helpfulness', label: 'Helpfulness', hint: 'How much your advisor helped you plan your courses and schedule' },
  { key: 'clarity', label: 'Clarity', hint: 'How clearly your advisor explained rules, requirements and options' },
  { key: 'attitude', label: 'Attitude', hint: 'How respectful, patient and approachable your advisor was with you' },
];

export const PROBLEM_CATEGORIES = [
  { value: 'UNRESPONSIVE', label: 'Unresponsive' },
  { value: 'DISRESPECTFUL', label: 'Disrespectful' },
  { value: 'INCORRECT_ADVICE', label: 'Incorrect Advice' },
  { value: 'OTHER', label: 'Other' },
];

export const categoryLabel = (value) => PROBLEM_CATEGORIES.find((c) => c.value === value)?.label || '';

export const MEETING_STATUS = {
  // Waiting for the person to pick one of the Coordinator's times = olive, booked = green, done = grey.
  AWAITING_TIME: { label: 'Waiting for time', tone: 'pending' },
  SCHEDULED: { label: 'Scheduled', tone: 'active' },
  COMPLETED: { label: 'Completed', tone: 'muted' },
};

export const RESULT_LABEL = { IMPROVED: 'Improved', NO_CHANGE: 'No change', WORSE: 'Worse' };
export const RESULT_TONE = { IMPROVED: 'active', NO_CHANGE: 'muted', WORSE: 'danger' };

export const formatDateTime = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export const formatDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const modeLabel = (mode) => (!mode ? '—' : mode === 'ONLINE' ? 'Online' : 'In person');

/** The meeting time, or a note that the person has not picked one of the Coordinator's times yet. */
export const meetingTime = (m) => (m?.scheduledAt ? formatDateTime(m.scheduledAt) : 'Not picked yet');

/** "2026-12-08T14:30" for a datetime-local input, in local time. */
export const toLocalInput = (date) => {
  const d = new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const errorMessage = (error, fallback) => error?.response?.data?.message || error?.message || fallback;

export default advisorFeedbackService;
