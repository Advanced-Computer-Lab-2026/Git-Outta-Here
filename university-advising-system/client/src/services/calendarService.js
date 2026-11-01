import api from './api';

/**
 * Req. 116 - third-party calendar synchronization (Google Calendar OAuth 2.0).
 * Every call is scoped to the authenticated student; no calendar password is
 * ever sent to or stored by the platform.
 */
export const calendarService = {
  /** Connection state, provider availability and a preview of the schedule to sync. */
  getStatus: async () => (await api.get('/calendar/status')).data,

  /** Returns the Google consent URL the browser must be redirected to. */
  getConnectUrl: async (provider = 'google') =>
    (await api.get(`/calendar/connect/${provider}`)).data,

  /** Exchanges the ?code= returned by Google for stored, encrypted tokens. */
  connect: async ({ code, state }) =>
    (await api.post('/calendar/connect', { code, state })).data,

  /** Creates (or re-creates) the recurring teaching-period events. */
  sync: async (payload = {}) => (await api.post('/calendar/sync', payload)).data,

  /** Revokes the provider token and deletes the events this account created. */
  disconnect: async () => (await api.post('/calendar/disconnect')).data,

  /** iCalendar download of the same recurring events. */
  exportIcs: async (termId) =>
    api.get(`/calendar/export${termId ? `?termId=${encodeURIComponent(termId)}` : ''}`, {
      responseType: 'blob',
    }),
};
