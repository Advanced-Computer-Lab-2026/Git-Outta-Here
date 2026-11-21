import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Loading from '../../components/common/Loading/Loading';
import { Notice } from '../../components/administrator/ui';
import { calendarService } from '../../services/calendarService';
import { useToast } from '../../context/ToastContext';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';

import './CalendarSyncPage.css';
/**
 * Req. 116 - connect the student's account to a third-party calendar using
 * OAuth and synchronize the processed schedule as recurring events.
 *
 * The OAuth authorization code lands on /student/calendar/callback; the same
 * component handles it because the code is exchanged through the API, never
 * through a shared secret in the URL.
 */

const UI = {
  ink: '#171717',
  muted: '#737373',
  border: '#e8e6e0',
  paper: '#ffffff',
  canvas: '#f7f7f4',
  yellow: '#f4e7a1',
  cardShadow: '0 8px 28px rgba(24, 24, 24, 0.045)',
  font: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
};

const BORDER = UI.border;
const CARD_SHADOW = UI.cardShadow;

const SUCCESS_TONE = 'success';
const WARNING_TONE = 'warning';
const NEUTRAL_TONE = 'neutral';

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

export default function CalendarSyncPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const callbackHandled = useRef(false);

  const [status, setStatus] = useState(null);
  const [lastSync, setLastSync] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false);
  const { showSuccess } = useToast();
  const [error, setError] = useState('');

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
        showSuccess('Google Calendar connected. You can synchronize your processed schedule now.');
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
    try {
      const response = await calendarService.sync();
      setLastSync(response.data);
      showSuccess(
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
    setConfirmingDisconnect(false);
    setBusy('disconnect');
    setError('');
    try {
      const response = await calendarService.disconnect();
      setLastSync(null);
      showSuccess(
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

      showSuccess('Calendar file downloaded. Open it to subscribe to your weekly classes.');
    } catch (err) {
      setError(err.response?.data?.message || 'The calendar file could not be generated.');
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <div className="calendar-sync-page__div-1" style={{ '--font-family': UI.font, '--color': UI.ink }}>
        <Loading message="Loading calendar synchronization..."/>
      </div>
    );
  }

  const provider = status?.provider || {};
  const preview = status?.schedulePreview;
  const connected = Boolean(status?.connected);
  const configured = Boolean(provider.configured);

  const connectionTone = connected
    ? SUCCESS_TONE
    : status?.status === 'NEEDS_REAUTH'
      ? WARNING_TONE
      : NEUTRAL_TONE;

  const connectionBadge = connected
    ? 'Connected'
    : status?.status === 'NEEDS_REAUTH'
      ? 'Reconnect required'
      : 'Not connected';

  const scheduleStatus = preview?.scheduleStatus;
  const scheduleTone =
    String(scheduleStatus || '').toUpperCase() === 'PROCESSED'
      ? SUCCESS_TONE
      : String(scheduleStatus || '').toUpperCase() === 'DRAFT'
        ? NEUTRAL_TONE
        : preview
          ? WARNING_TONE
          : NEUTRAL_TONE;

  return (
    <div className="calendar-sync-page__div-2" style={{ '--font-family': UI.font, '--color': UI.ink }}>
      {/* Page heading */}
      <div className="calendar-sync-page__div-3">
        <p className="calendar-sync-page__eyebrow">Overview</p>
        <h1 className="calendar-sync-page__page-title">Calendar Sync</h1>
        <p className="calendar-sync-page__subtitle">
          Connect your Google Calendar and mirror your processed schedule as weekly recurring events for the
          teaching period. The university never asks for or stores your calendar password.
        </p>
      </div>

      {error && <Notice variant="error">{error}</Notice>}

      {!configured && (
        <Notice variant="warning">
          <strong>Google Calendar is not configured on this server.</strong>{' '}
          An administrator must set <span className="calendar-sync-page__code">GOOGLE_CLIENT_ID</span>,{' '}
          <span className="calendar-sync-page__code">GOOGLE_CLIENT_SECRET</span> and register{' '}
          <span className="calendar-sync-page__code">{provider.redirectUri || 'the client callback route'}</span> as an
          authorized redirect URI in the Google Cloud Console. You can still download the{' '}
          <span className="calendar-sync-page__code">.ics</span> file below.
        </Notice>
      )}

      {/* Connection */}
      <section className="calendar-sync-page__card">
        <div className="calendar-sync-page__section-header">
          <h3 className="calendar-sync-page__section-title">Connection</h3>
          <span className={`calendar-sync-page__pill calendar-sync-page__pill--${connectionTone}`}>{connectionBadge}</span>
        </div>

        <div className="calendar-sync-page__detail-grid">
          <div className="calendar-sync-page__detail-item">
            <span className="calendar-sync-page__detail-label">Provider</span>
            <span className="calendar-sync-page__detail-value">{provider.label || 'Google Calendar'}</span>
          </div>
          <div className="calendar-sync-page__detail-item">
            <span className="calendar-sync-page__detail-label">Calendar account</span>
            <span className="calendar-sync-page__detail-value">{status?.providerAccountEmail || 'Not linked'}</span>
          </div>
          <div className="calendar-sync-page__detail-item">
            <span className="calendar-sync-page__detail-label">Timezone</span>
            <span className="calendar-sync-page__detail-value">{status?.timezone || provider.timezone || 'Africa/Cairo'}</span>
          </div>
          <div className="calendar-sync-page__detail-item">
            <span className="calendar-sync-page__detail-label">Last synchronization</span>
            <span className="calendar-sync-page__detail-value">{formatDateTime(status?.lastSyncedAt)}</span>
          </div>
          <div className="calendar-sync-page__detail-item">
            <span className="calendar-sync-page__detail-label">Events in calendar</span>
            <span className="calendar-sync-page__detail-value">{status?.syncedEventCount || 0}</span>
          </div>
          <div className="calendar-sync-page__detail-item">
            <span className="calendar-sync-page__detail-label">Last result</span>
            <span className="calendar-sync-page__detail-value">{status?.lastSyncStatus || 'NEVER'}</span>
          </div>
        </div>

        {status?.lastSyncError && <div className="calendar-sync-page__div-4"><Notice variant="error">{status.lastSyncError}</Notice></div>}

        <div className="calendar-sync-page__div-5">
          {connected ? (
            <>
              <button
                type="button"
                onClick={handleSync}
                disabled={busy !== null || !preview?.readyToSync}
                title={preview?.readyToSync ? undefined : preview?.reason || undefined}
                className="calendar-sync-page__button-1" style={{ '--opacity': busy !== null || !preview?.readyToSync ? 0.5 : 1, '--cursor': busy !== null || !preview?.readyToSync ? 'not-allowed' : 'pointer' }}
              >
                {busy === 'sync' ? 'Synchronizing...' : 'Synchronize schedule'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDisconnect(true)}
                disabled={busy !== null}
                className="calendar-sync-page__button-2" style={{ '--opacity': busy !== null ? 0.5 : 1, '--cursor': busy !== null ? 'not-allowed' : 'pointer' }}
              >
                {busy === 'disconnect' ? 'Disconnecting...' : 'Disconnect'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleConnect}
              disabled={!configured || busy !== null}
              className="calendar-sync-page__button-1" style={{ '--opacity': !configured || busy !== null ? 0.5 : 1, '--cursor': !configured || busy !== null ? 'not-allowed' : 'pointer' }}
            >
              {busy === 'connect' ? 'Redirecting...' : 'Connect Google Calendar'}
            </button>
          )}

          <button
            type="button"
            onClick={handleExport}
            disabled={busy !== null || !preview?.readyToSync}
            className="calendar-sync-page__button-3" style={{ '--opacity': busy !== null || !preview?.readyToSync ? 0.5 : 1, '--cursor': busy !== null || !preview?.readyToSync ? 'not-allowed' : 'pointer' }}
          >
            {busy === 'export' ? 'Preparing file...' : 'Download .ics'}
          </button>
        </div>
      </section>

      {/* Schedule to synchronize */}
      <section className="calendar-sync-page__card">
        <div className="calendar-sync-page__section-header">
          <h3 className="calendar-sync-page__section-title">Schedule to synchronize</h3>
          {preview && <span className={`calendar-sync-page__pill calendar-sync-page__pill--${scheduleTone}`}>{scheduleStatus}</span>}
        </div>

        {!preview ? (
          <p className="calendar-sync-page__help-text">
            No processed schedule was found for your account yet. Once a schedule is marked{' '}
            <span className="calendar-sync-page__code">Processed</span>, it appears here and can be synchronized.
          </p>
        ) : (
          <>
            <div className="calendar-sync-page__detail-grid">
              <div className="calendar-sync-page__detail-item">
                <span className="calendar-sync-page__detail-label">Academic term</span>
                <span className="calendar-sync-page__detail-value">{preview.termName || preview.term}</span>
              </div>
              <div className="calendar-sync-page__detail-item">
                <span className="calendar-sync-page__detail-label">Study group</span>
                <span className="calendar-sync-page__detail-value">{preview.studyGroup || 'Custom schedule'}</span>
              </div>
              <div className="calendar-sync-page__detail-item">
                <span className="calendar-sync-page__detail-label">Weekly slots</span>
                <span className="calendar-sync-page__detail-value">{preview.slotCount}</span>
              </div>
              <div className="calendar-sync-page__detail-item">
                <span className="calendar-sync-page__detail-label">Teaching period</span>
                <span className="calendar-sync-page__detail-value">
                  {formatDate(preview.teachingStart)} – {formatDate(preview.teachingEnd)}
                </span>
              </div>
            </div>

            {preview.reason && <p className="calendar-sync-page__help-text">{preview.reason}</p>}
          </>
        )}

        {lastSync && (
          <>
            <p className="calendar-sync-page__p-1">
              Last run created {lastSync.eventCount} recurring event(s) in {lastSync.providerAccountEmail || 'your calendar'} ({lastSync.timezone}).
            </p>
            <ul className="calendar-sync-page__event-list">
              {lastSync.events.map((event, index) => (
                <li key={`${event.courseCode}-${event.day}-${event.startTime}-${index}`} className="calendar-sync-page__event-row">
                  <span>
                    <strong className="calendar-sync-page__event-course">{event.courseCode}</strong>{' '}
                    <span className="calendar-sync-page__span-1">({event.componentType})</span>
                  </span>
                  <span className="calendar-sync-page__event-meta">
                    {event.day} {event.startTime}–{event.endTime}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {confirmingDisconnect && (
        <ConfirmDialog
          idPrefix="calendar-disconnect"
          eyebrow="Google Calendar"
          title="Disconnect Google Calendar?"
          description="The synchronized events are removed from your calendar."
          tone="danger"
          confirmLabel="Disconnect"
          onCancel={() => setConfirmingDisconnect(false)}
          onConfirm={handleDisconnect}
        />
      )}
    </div>
  );
}
