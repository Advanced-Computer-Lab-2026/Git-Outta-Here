import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Loading from '../../components/common/Loading/Loading';
import { calendarService } from '../../services/calendarService';
import styles from './CalendarSyncPage.module.css';

const formatDateTime = (value) => {
  if (!value) return 'Never';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Never' : date.toLocaleString();
};

const formatDate = (value) => {
  if (!value) return 'Not configured';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not configured' : date.toLocaleDateString();
};

/**
 * Req. 116 - connect the student's account to a third-party calendar using
 * OAuth and synchronize the processed schedule as recurring events.
 *
 * The OAuth authorization code lands on /student/calendar/callback; the same
 * component handles it because the code is exchanged through the API, never
 * through a shared secret in the URL.
 */
export default function CalendarSyncPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const callbackHandled = useRef(false);

  const [status, setStatus] = useState(null);
  const [lastSync, setLastSync] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadStatus = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const response = await calendarService.getStatus();
      setStatus(response.data);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Could not load the calendar status.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const exchangeCode = useCallback(
    async (code) => {
      setBusy('connect');
      setError('');
      try {
        const response = await calendarService.connect({
          code,
          state: searchParams.get('state'),
        });
        setStatus(response.data);
        setSuccess('Google Calendar connected. You can synchronize your processed schedule now.');
      } catch (err) {
        setError(err.response?.data?.message || 'Google Calendar could not be connected. Please try again.');
      } finally {
        setBusy(null);
        setLoading(false);
      }
    },
    [searchParams]
  );

  useEffect(() => {
    // React StrictMode mounts effects twice in development; the authorization
    // code is single-use, so make sure it is only exchanged once.
    if (callbackHandled.current) return;
    callbackHandled.current = true;

    const oauthError = searchParams.get('error');
    const code = searchParams.get('code');

    if (oauthError) {
      setError(
        oauthError === 'access_denied'
          ? 'Calendar access was declined. Nothing was connected.'
          : `Google Calendar returned an error: ${oauthError}.`
      );
      navigate('/student/calendar', { replace: true });
      loadStatus();
      return;
    }

    if (code) {
      navigate('/student/calendar', { replace: true });
      exchangeCode(code);
      return;
    }

    loadStatus();
  }, [exchangeCode, loadStatus, navigate, searchParams]);

  const handleConnect = async () => {
    setBusy('connect');
    setError('');
    setSuccess('');
    try {
      const response = await calendarService.getConnectUrl('google');
      window.location.assign(response.data.authorizationUrl);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not start the Google Calendar connection.');
      setBusy(null);
    }
  };

  const handleSync = async () => {
    setBusy('sync');
    setError('');
    setSuccess('');
    try {
      const response = await calendarService.sync();
      setLastSync(response.data);
      setSuccess(
        `Synchronized ${response.data.eventCount} recurring event(s) for ${response.data.term.name} to ${
          response.data.providerAccountEmail || 'Google Calendar'
        }.`
      );
      await loadStatus({ silent: true });
    } catch (err) {
      setError(err.response?.data?.message || 'The schedule could not be synchronized.');
      await loadStatus({ silent: true });
    } finally {
      setBusy(null);
    }
  };

  const handleDisconnect = async () => {
    const confirmed = window.confirm(
      'Disconnect Google Calendar? The synchronized events are removed from your calendar.'
    );
    if (!confirmed) return;

    setBusy('disconnect');
    setError('');
    setSuccess('');
    try {
      const response = await calendarService.disconnect();
      setLastSync(null);
      setSuccess(
        `Google Calendar disconnected. ${response.data.removedEvents} event(s) removed from the calendar.`
      );
      await loadStatus({ silent: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Google Calendar could not be disconnected.');
    } finally {
      setBusy(null);
    }
  };

  const handleExport = async () => {
    setBusy('export');
    setError('');
    setSuccess('');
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

      setSuccess('Calendar file downloaded. Open it to subscribe to your weekly classes.');
    } catch (err) {
      setError(err.response?.data?.message || 'The calendar file could not be generated.');
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <div className={styles.container}>
        <Loading message="Loading calendar synchronization..." />
      </div>
    );
  }

  const provider = status?.provider || {};
  const preview = status?.schedulePreview;
  const connected = Boolean(status?.connected);
  const configured = Boolean(provider.configured);

  return (
    <div className={styles.container}>
      <h1 className={styles.title}>Calendar Sync</h1>
      <p className={styles.subtitle}>
        Connect your Google Calendar and mirror your processed schedule as weekly recurring events for the
        teaching period. The university never asks for or stores your calendar password.
      </p>

      {error && <div className={styles.errorBox}>{error}</div>}
      {success && <div className={styles.successBox}>{success}</div>}

      {status && !configured && (
        <div className={styles.warningBox}>
          <strong>Google Calendar is not configured on this server.</strong>
          An administrator must set <span className={styles.code}>GOOGLE_CLIENT_ID</span>,{' '}
          <span className={styles.code}>GOOGLE_CLIENT_SECRET</span> and register{' '}
          <span className={styles.code}>{provider.redirectUri || 'the client callback route'}</span> as an
          authorized redirect URI in the Google Cloud Console. You can still download the{' '}
          <span className={styles.code}>.ics</span> file below.
        </div>
      )}

      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.sectionTitle}>Connection</h2>
          <span
            className={`${styles.badge} ${
              connected ? styles.badgeConnected : configured ? styles.badgeOff : styles.badgeWarning
            }`}
          >
            {connected ? 'Connected' : status?.status === 'NEEDS_REAUTH' ? 'Reconnect required' : 'Not connected'}
          </span>
        </div>

        <div className={styles.detailGrid}>
          <div className={styles.detail}>
            <span className={styles.detailLabel}>Provider</span>
            <span className={styles.detailValue}>{provider.label || 'Google Calendar'}</span>
          </div>
          <div className={styles.detail}>
            <span className={styles.detailLabel}>Calendar account</span>
            <span className={styles.detailValue}>{status?.providerAccountEmail || 'Not linked'}</span>
          </div>
          <div className={styles.detail}>
            <span className={styles.detailLabel}>Timezone</span>
            <span className={styles.detailValue}>{status?.timezone || provider.timezone || 'Africa/Cairo'}</span>
          </div>
          <div className={styles.detail}>
            <span className={styles.detailLabel}>Last synchronization</span>
            <span className={styles.detailValue}>{formatDateTime(status?.lastSyncedAt)}</span>
          </div>
          <div className={styles.detail}>
            <span className={styles.detailLabel}>Events in calendar</span>
            <span className={styles.detailValue}>{status?.syncedEventCount || 0}</span>
          </div>
          <div className={styles.detail}>
            <span className={styles.detailLabel}>Last result</span>
            <span className={styles.detailValue}>{status?.lastSyncStatus || 'NEVER'}</span>
          </div>
        </div>

        {status?.lastSyncError && <div className={styles.errorBox}>{status.lastSyncError}</div>}

        {/* <p className={styles.helpText}>
          Access is granted with the <span className={styles.code}>calendar.events</span> scope only. Revoking
          the app from your Google account also disconnects it here.
        </p> */}

        <div className={styles.actions}>
          {connected ? (
            <>
              <button
                type="button"
                className={styles.primaryButton}
                onClick={handleSync}
                disabled={busy !== null || !preview?.readyToSync}
                title={preview?.readyToSync ? undefined : preview?.reason || undefined}
              >
                {busy === 'sync' ? 'Synchronizing...' : 'Synchronize schedule'}
              </button>
              <button
                type="button"
                className={styles.dangerButton}
                onClick={handleDisconnect}
                disabled={busy !== null}
              >
                {busy === 'disconnect' ? 'Disconnecting...' : 'Disconnect'}
              </button>
            </>
          ) : (
            <button
              type="button"
              className={styles.primaryButton}
              onClick={handleConnect}
              disabled={!configured || busy !== null}
            >
              {busy === 'connect' ? 'Redirecting...' : 'Connect Google Calendar'}
            </button>
          )}

          <button
            type="button"
            className={styles.secondaryButton}
            onClick={handleExport}
            disabled={busy !== null || !preview?.readyToSync}
          >
            {busy === 'export' ? 'Preparing file...' : 'Download .ics'}
          </button>
        </div>
      </section>

      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.sectionTitle}>Schedule to synchronize</h2>
          {preview && (
            <span
              className={`${styles.badge} ${
                preview.readyToSync ? styles.badgeConnected : styles.badgeWarning
              }`}
            >
              {preview.scheduleStatus}
            </span>
          )}
        </div>

        {!preview ? (
          <p className={styles.helpText}>
            No processed schedule was found for your account yet. Once a schedule is marked{' '}
            <span className={styles.code}>Processed</span>, it appears here and can be synchronized.
          </p>
        ) : (
          <>
            <div className={styles.detailGrid}>
              <div className={styles.detail}>
                <span className={styles.detailLabel}>Academic term</span>
                <span className={styles.detailValue}>{preview.termName || preview.term}</span>
              </div>
              <div className={styles.detail}>
                <span className={styles.detailLabel}>Study group</span>
                <span className={styles.detailValue}>{preview.studyGroup || 'Custom schedule'}</span>
              </div>
              <div className={styles.detail}>
                <span className={styles.detailLabel}>Weekly slots</span>
                <span className={styles.detailValue}>{preview.slotCount}</span>
              </div>
              <div className={styles.detail}>
                <span className={styles.detailLabel}>Teaching period</span>
                <span className={styles.detailValue}>
                  {formatDate(preview.teachingStart)} – {formatDate(preview.teachingEnd)}
                </span>
              </div>
            </div>

            {preview.reason && <p className={styles.helpText}>{preview.reason}</p>}
          </>
        )}

        {lastSync && (
          <>
            <p className={styles.helpText}>
              Last run created {lastSync.eventCount} recurring event(s) in{' '}
              {lastSync.providerAccountEmail || 'your calendar'} ({lastSync.timezone}).
            </p>
            <ul className={styles.eventList}>
              {lastSync.events.map((event, index) => (
                <li key={`${event.courseCode}-${event.day}-${event.startTime}-${index}`} className={styles.eventRow}>
                  <span>
                    <strong>{event.courseCode}</strong> <span className={styles.eventMeta}>({event.componentType})</span>
                  </span>
                  <span className={styles.eventMeta}>
                    {event.day} {event.startTime}–{event.endTime}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {/* <p className={styles.helpText}>
        Each event includes the course code and name, slot type, time, room and instructor when available.
        Events repeat weekly until the end of the teaching period.
      </p> */}
    </div>
  );
}
