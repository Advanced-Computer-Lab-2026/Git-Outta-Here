import React, { useCallback, useEffect, useRef, useState } from 'react';
import DownloadIconButton from '../../components/common/DownloadIconButton/DownloadIconButton';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Loading from '../../components/common/Loading/Loading';
import Message from '../../components/common/Message/Message';
import StatusText from '../../components/common/StatusText/StatusText';
import Table from '../../components/common/Table/Table';
import { calendarService } from '../../services/calendarService';
import { useToast } from '../../context/ToastContext';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import { formatRoom } from '../../utils/formatUtils';
import { useAuth } from '../../hooks/useAuth';
import { scheduleService } from '../../services/scheduleService';
import ReminderPreferencesCard from '../../components/meetings/ReminderPreferencesCard';
import ScheduleGrid, { scheduleCardTitle } from '../../components/schedule/ScheduleGrid';

import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/schedule/adminSchedule.css';
import './CalendarSyncPage.css';
/**
 * Req. 116 - connect the student's account to a third-party calendar using
 * OAuth and synchronize the processed schedule as recurring events.
 *
 * The OAuth authorization code lands on /student/calendar/callback; the same
 * component handles it because the code is exchanged through the API, never
 * through a shared secret in the URL.
 */

const dateFormat = { month: 'short', day: 'numeric', year: 'numeric' };

const formatDateTime = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleString('en-US', { ...dateFormat, hour: 'numeric', minute: '2-digit' });
};

const formatDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('en-US', dateFormat);
};

const capitalize = (value) => (value ? `${String(value).charAt(0).toUpperCase()}${String(value).slice(1)}` : '—');

export default function CalendarSyncPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const callbackHandled = useRef(false);

  const [status, setStatus] = useState(null);
  const [lastSync, setLastSync] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false);
  const { showSuccess, showError } = useToast();
  const { user } = useAuth() || {};
  const studentId = user?.studentId;
  const role = String(user?.role || 'student').toLowerCase();
  const isStudent = role === 'student';
  // Reqs. 152, 153 — people who can have meetings connect here even without a schedule, and set their reminders.
  const hasMeetings = !isStudent || user?.studentType === 'ADVISING';
  const pagePath = `/${role}/calendar`;
  const [schedule, setSchedule] = useState(null);
  const [loadError, setLoadError] = useState('');

  const loadStatus = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const response = await calendarService.getStatus();
      setStatus(response.data);
    } catch (err) {
      setLoadError(err.response?.data?.message || err.message || 'Could not load the calendar status.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const exchangeCode = useCallback(
    async (code) => {
      setBusy('connect');
      try {
        const response = await calendarService.connect({
          code,
          state: searchParams.get('state'),
        });
        setStatus(response.data);
        showSuccess(
          isStudent
            ? 'Your calendar is linked. Choose Synchronize schedule to copy your classes into it.'
            : 'Your calendar is linked. Your upcoming meetings are added to it.',
          'Google Calendar connected'
        );
      } catch (err) {
        showError(err.response?.data?.message || 'Google did not complete the connection. Choose Connect Google Calendar to try again.', 'Could not connect');
      } finally {
        setBusy(null);
        setLoading(false);
      }
    },
    [isStudent, searchParams, showError, showSuccess]
  );

  useEffect(() => {
    // React StrictMode mounts effects twice in development; the authorization
    // code is single-use, so make sure it is only exchanged once.
    if (callbackHandled.current) return;
    callbackHandled.current = true;

    const oauthError = searchParams.get('error');
    const code = searchParams.get('code');

    if (oauthError) {
      showError(
        oauthError === 'access_denied'
          ? 'You declined calendar access, so nothing was connected. Connect again whenever you are ready.'
          : `Google returned this error: ${oauthError}. Nothing was connected.`,
        oauthError === 'access_denied' ? 'Calendar access declined' : 'Could not connect'
      );
      navigate(pagePath, { replace: true });
      loadStatus();
      return;
    }

    if (code) {
      navigate(pagePath, { replace: true });
      exchangeCode(code);
      return;
    }

    loadStatus();
  }, [exchangeCode, loadStatus, navigate, pagePath, searchParams, showError]);

  // The schedule that is going to be added, shown below the options so the student sees what lands in the calendar.
  const hasPreview = Boolean(status?.schedulePreview);
  useEffect(() => {
    if (!studentId || !hasPreview) return undefined;
    let current = true;
    scheduleService
      .getWeeklySchedule(studentId)
      .then((response) => { if (current) setSchedule(response.data || response); })
      .catch(() => { if (current) setSchedule(null); });
    return () => { current = false; };
  }, [studentId, hasPreview]);

  const handleConnect = async () => {
    setBusy('connect');
    try {
      const response = await calendarService.getConnectUrl('google');
      window.location.assign(response.data.authorizationUrl);
    } catch (err) {
      showError(err.response?.data?.message || 'The connection to Google could not be started. Try again in a moment.', 'Could not connect');
      setBusy(null);
    }
  };

  const handleSync = async () => {
    setBusy('sync');
    try {
      const response = await calendarService.sync();
      setLastSync(response.data);
      showSuccess(
        `${response.data.eventCount} weekly event${response.data.eventCount === 1 ? '' : 's'} for ${response.data.term.name} ${response.data.eventCount === 1 ? 'was' : 'were'} added to ${
          response.data.providerAccountEmail || 'your Google Calendar'
        }. Synchronize again after a schedule change.`,
        'Schedule synchronized'
      );
      await loadStatus({ silent: true });
    } catch (err) {
      showError(err.response?.data?.message || 'Your schedule could not be copied to the calendar. Try again in a moment.', 'Synchronization failed');
      await loadStatus({ silent: true });
    } finally {
      setBusy(null);
    }
  };

  const handleDisconnect = async () => {
    setConfirmingDisconnect(false);
    setBusy('disconnect');
    try {
      const meetingEvents = status?.meetingEventCount || 0;
      const response = await calendarService.disconnect();
      setLastSync(null);
      // The response counts the class events; the meeting events leave the calendar with them.
      const removed = response.data.removedEvents + meetingEvents;
      showSuccess(
        `${removed} event${removed === 1 ? ' was' : 's were'} removed from your calendar. Connect again to add them later.`,
        'Google Calendar disconnected'
      );
      await loadStatus({ silent: true });
    } catch (err) {
      showError(err.response?.data?.message || 'Google Calendar could not be disconnected. Try again in a moment.', 'Could not disconnect');
    } finally {
      setBusy(null);
    }
  };

  const handleExport = async () => {
    setBusy('export');
    try {
      const response = await calendarService.exportIcs();
      const blob = new Blob([response.data], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const disposition = response.headers?.['content-disposition'] || '';
      const match = disposition.match(/filename="?([^";]+)"?/);

      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = match ? match[1] : 'schedule.ics';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      showSuccess('Open the file in any calendar app to add your weekly classes.', 'Calendar file downloaded');
    } catch (err) {
      showError(err.response?.data?.message || 'The calendar file could not be created. Try again in a moment.', 'Download failed');
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return <Loading message="Loading calendar synchronization..." />;
  }

  const provider = status?.provider || {};
  const preview = status?.schedulePreview;
  const connected = Boolean(status?.connected);
  const configured = Boolean(provider.configured);
  const needsReauth = status?.status === 'NEEDS_REAUTH';
  const lastSyncedAt = formatDateTime(status?.lastSyncedAt);
  const syncDisabled = busy !== null || !preview?.readyToSync;
  // Class events are a student's own synchronization; meetings are added on their own.
  const showClassFacts = isStudent && (!hasMeetings || Boolean(preview) || status?.syncedEventCount > 0);
  const timezone = status?.timezone || provider.timezone || 'Africa/Cairo';

  const connectionTone = connected ? 'active' : needsReauth ? 'danger' : 'muted';
  const connectionLabel = connected
    ? 'Connected'
    : needsReauth
      ? 'Reconnect required'
      : configured
        ? 'Not connected'
        : 'Not available yet';

  const scheduleStatus = preview?.scheduleStatus;
  const scheduleTone = String(scheduleStatus || '').toUpperCase() === 'PROCESSED' ? 'active' : 'pending';
  const teachingPeriod =
    formatDate(preview?.teachingStart) && formatDate(preview?.teachingEnd)
      ? `${formatDate(preview.teachingStart)} – ${formatDate(preview.teachingEnd)}`
      : null;

  const eventColumns = [
    {
      key: 'courseCode',
      title: 'Course',
      render: (value, event) => (
        <>
          {/* The table already gives the first column its weight; a <strong> here made the code extra heavy. */}
          {value || '—'}
          {event.courseName ? <span className="calendar-sync__course-name"> — {event.courseName}</span> : null}
        </>
      ),
    },
    { key: 'componentType', title: 'Type', render: (value) => capitalize(value) },
    { key: 'day', title: 'Day' },
    { key: 'startTime', title: 'Time', render: (_, event) => `${event.startTime} – ${event.endTime}` },
    { key: 'room', title: 'Room', render: (value) => formatRoom(value) || '—' },
  ];

  return (
    <div className="calendar-sync acct-page">
      {loadError && <Message variant="error" title="The calendar status could not be loaded">{loadError}</Message>}

      {!preview && !hasMeetings ? (
        <section className="acct-card calendar-sync__empty" aria-label="No schedule yet">
          <h3 className="calendar-sync__title">No schedule to add yet</h3>
          <p className="calendar-sync__intro">
            Once your schedule is processed it appears here, and you can add it to Google Calendar or download it as a
            calendar file.
          </p>
          <div className="calendar-sync__actions">
            <button type="button" className="btn calendar-sync__primary" onClick={() => navigate('/student/schedule')}>
              Open weekly schedule
            </button>
          </div>
        </section>
      ) : (
        <>
          <section className="acct-card calendar-sync__card" aria-label="Calendar">
            <div className="calendar-sync__head">
              <h3 className="calendar-sync__title">Google Calendar</h3>
              <StatusText tone={connectionTone}>{connectionLabel}</StatusText>
            </div>
            <p className="calendar-sync__intro">
              {!hasMeetings && 'Sync with Google Calendar or download your classes as a calendar file and import it into any calendar app.'}
              {hasMeetings && 'A connected calendar receives your meetings with their reminders. Without it, download the calendar file from each meeting.'}
              {hasMeetings && isStudent && preview && ' Your class schedule can also be synchronized or downloaded here.'}
            </p>

            {connected && (
              <dl className="calendar-sync__facts">
                <div>
                  <dt>Account</dt>
                  <dd>{status?.providerAccountEmail || '—'}</dd>
                </div>
                {hasMeetings && (
                  <div>
                    <dt>Meetings in calendar</dt>
                    <dd>{status?.meetingEventCount || 0}</dd>
                  </div>
                )}
                {showClassFacts && (
                  <>
                    <div>
                      <dt>Class events in calendar</dt>
                      <dd>{status?.syncedEventCount || 0}</dd>
                    </div>
                    <div>
                      <dt>Schedule last synchronized</dt>
                      <dd>{lastSyncedAt || 'Not yet'}</dd>
                    </div>
                  </>
                )}
              </dl>
            )}

            {status?.lastSyncStatus === 'FAILED' && (
              <Message variant="error" title="The last synchronization failed">
                {status?.lastSyncError || 'Try again in a moment.'}
              </Message>
            )}

            <div className="calendar-sync__actions">
              {connected ? (
                <>
                  <button
                    type="button"
                    className="btn calendar-sync__danger"
                    onClick={() => setConfirmingDisconnect(true)}
                    disabled={busy !== null}
                  >
                    {busy === 'disconnect' ? 'Disconnecting…' : 'Disconnect'}
                  </button>
                  {preview && (
                    <button
                      type="button"
                      className="btn calendar-sync__primary"
                      onClick={handleSync}
                      disabled={syncDisabled}
                      title={preview.readyToSync ? undefined : preview.reason || undefined}
                    >
                      {busy === 'sync' ? 'Synchronizing…' : 'Synchronize schedule'}
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  className="btn calendar-sync__primary"
                  onClick={handleConnect}
                  disabled={!configured || busy !== null}
                >
                  {busy === 'connect' ? 'Redirecting…' : needsReauth ? 'Reconnect Google Calendar' : 'Connect Google Calendar'}
                </button>
              )}
              {/* The calendar file (.ics) needs no account, so it is always next to the main button. */}
              {preview && (
                <DownloadIconButton
                  onClick={handleExport}
                  disabled={busy !== null || !preview.readyToSync}
                  title="Download calendar file (.ics)"
                  label="Download your schedule as a calendar file"
                  className="icon-btn--outlined calendar-sync__download"
                />
              )}
            </div>
          </section>

          {preview && (
            <div className="admin-schedule acct-schedule calendar-sync__schedule">
              <section className="admin-schedule__calendar-card acct-schedule__card" aria-label="Schedule to add">
                <div className="calendar-sync__head">
                  <h3 className="admin-schedule__calendar-title">
                    {scheduleCardTitle({
                      status: String(scheduleStatus || '').toUpperCase() === 'PROCESSED' ? 'Processed' : scheduleStatus,
                      term: preview.termName || preview.term,
                      studyGroup: preview.studyGroup,
                    })}
                  </h3>
                  <StatusText tone={scheduleTone}>{scheduleStatus}</StatusText>
                </div>
                <p className="calendar-sync__meta">
                  {preview.slotCount} weekly slot{preview.slotCount === 1 ? '' : 's'} added as events
                  {teachingPeriod ? ` every week from ${teachingPeriod}` : ''} · Timezone {timezone}
                </p>
                {preview.reason && <p className="calendar-sync__meta">{preview.reason}</p>}
                {schedule?.slots?.length > 0 && <ScheduleGrid slots={schedule.slots} />}
              </section>
            </div>
          )}
        </>
      )}

      {hasMeetings && <ReminderPreferencesCard />}

      {lastSync && (
        <section className="calendar-sync__results" aria-label="Last synchronization">
          <h3 className="calendar-sync__title">Last synchronization</h3>
          <p className="calendar-sync__intro">
            {lastSync.eventCount} weekly event{lastSync.eventCount === 1 ? '' : 's'} added to{' '}
            {lastSync.providerAccountEmail || 'your calendar'} ({lastSync.timezone}).
          </p>
          <Table
            columns={eventColumns}
            data={lastSync.events.map((event, index) => ({ ...event, _id: `${event.courseCode}-${event.day}-${event.startTime}-${index}` }))}
            keyField="_id"
          />
        </section>
      )}

      {confirmingDisconnect && (
        <ConfirmDialog
          idPrefix="calendar-disconnect"
          title="Disconnect Google Calendar?"
          description="The events this site added are removed from your calendar. Your schedule and meetings here are not affected."
          tone="danger"
          confirmLabel="Disconnect"
          onCancel={() => setConfirmingDisconnect(false)}
          onConfirm={handleDisconnect}
        />
      )}
    </div>
  );
}
