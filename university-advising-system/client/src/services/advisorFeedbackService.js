// Requirements: 153-160 — advisor feedback, Coordinator meetings and the advisor ratings dashboard
import api from './api';

const unwrap = (res) => res?.data?.data;

export const advisorFeedbackService = {
  // Advising student (Req. 153, 154)
  getMine: async () => unwrap(await api.get('/advisor-feedback/mine')),
  submitRating: async (body) => unwrap(await api.post('/advisor-feedback/ratings', body)),
  submitFeedback: async (body) => unwrap(await api.post('/advisor-feedback/feedback', body)),

  // Coordinator (Req. 155, 157-160)
  getDashboard: async (params = {}) => unwrap(await api.get('/advisor-feedback/dashboard', { params })),
  listFeedback: async (params = {}) => unwrap(await api.get('/advisor-feedback/feedback', { params })) || [],
  setReviewed: async (id, reviewed) => unwrap(await api.patch(`/advisor-feedback/feedback/${id}/reviewed`, { reviewed })),
  setFlagged: async (id, flagged) => unwrap(await api.patch(`/advisor-feedback/feedback/${id}/flagged`, { flagged })),
  getAdvisorHistory: async (advisorId) => unwrap(await api.get(`/advisor-feedback/advisors/${advisorId}/history`)),
  listMeetings: async (params = {}) => unwrap(await api.get('/advisor-feedback/meetings', { params })) || [],
  scheduleMeeting: async (body) => unwrap(await api.post('/advisor-feedback/meetings', body)),
  confirmProposal: async (id) => unwrap(await api.patch(`/advisor-feedback/meetings/${id}/confirm-proposal`)),
  rejectProposal: async (id) => unwrap(await api.patch(`/advisor-feedback/meetings/${id}/reject-proposal`)),
  recordOutcome: async (id, outcome) => unwrap(await api.patch(`/advisor-feedback/meetings/${id}/outcome`, { outcome })),

  // Advisor or advising student (Req. 156)
  getMyMeetings: async () => unwrap(await api.get('/advisor-feedback/meetings/mine')) || [],
  acceptMeeting: async (id) => unwrap(await api.patch(`/advisor-feedback/meetings/${id}/accept`)),
  proposeTime: async (id, proposedAt) => unwrap(await api.patch(`/advisor-feedback/meetings/${id}/propose`, { proposedAt })),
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
  { value: 'INCORRECT_ADVICE', label: 'Incorrect advice' },
  { value: 'OTHER', label: 'Other' },
];

export const categoryLabel = (value) => PROBLEM_CATEGORIES.find((c) => c.value === value)?.label || '';

export const MEETING_STATUS = {
  PENDING: { label: 'Waiting for answer', tone: 'pending' },
  // Each status its own colour: waiting on the other person = olive, needs the coordinator to answer = red,
  // confirmed = green, done = grey.
  TIME_PROPOSED: { label: 'New time proposed', tone: 'danger' },
  CONFIRMED: { label: 'Confirmed', tone: 'active' },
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

export const modeLabel = (mode) => (mode === 'ONLINE' ? 'Online' : 'In person');

/** "2026-12-08T14:30" for a datetime-local input, in local time. */
export const toLocalInput = (date) => {
  const d = new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const errorMessage = (error, fallback) => error?.response?.data?.message || error?.message || fallback;

export default advisorFeedbackService;
