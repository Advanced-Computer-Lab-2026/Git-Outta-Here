import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Loading from '../../components/common/Loading/Loading';
import { Notice } from '../../components/administrator/ui';
import { calendarService } from '../../services/calendarService';
import { useToast } from '../../context/ToastContext';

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

const SUCCESS_TONE = { background: '#f4fbf5', border: '1px solid #cce3d2', color: '#326343' };
const WARNING_TONE = { background: '#fef3c7', border: '1px solid #f1d895', color: '#92400e' };
const NEUTRAL_TONE = { background: '#f7f6f1', border: '1px solid #e8e6e0', color: '#737373' };

const buttonPrimary = {
  background: UI.yellow,
  color: UI.ink,
  border: 'none',
  padding: '10px 20px',
  borderRadius: 10,
  fontWeight: 650,
  cursor: 'pointer',
  fontSize: 14,
  fontFamily: UI.font,
};

const buttonGhost = {
  background: '#ffffff',
  color: '#393939',
  border: '1px solid #e1dfd8',
  padding: '10px 20px',
  borderRadius: 10,
  fontWeight: 600,
  cursor: 'pointer',
  fontSize: 14,
  fontFamily: UI.font,
};

const buttonDanger = {
  background: '#fff8f8',
  color: '#a12c2c',
  border: '1px solid #f1caca',
  padding: '8px 16px',
  borderRadius: 10,
  fontWeight: 650,
  cursor: 'pointer',
  fontSize: 13,
  fontFamily: UI.font,
};

const cardStyle = {
  background: UI.paper,
  borderRadius: 20,
  boxShadow: CARD_SHADOW,
  border: `1px solid ${BORDER}`,
  padding: '24px',
  marginBottom: 24,
};

const eyebrowStyle = { margin: '0 0 4px', fontSize: 13, fontWeight: 600, color: UI.muted, textTransform: 'uppercase', letterSpacing: '0.06em' };

const pageTitleStyle = { margin: 0, fontSize: 'var(--page-title-size, clamp(24px, 2.5vw, 30px))', fontWeight: 700, lineHeight: 1.15 };

const subtitleStyle = { margin: '8px 0 0', color: UI.muted, fontSize: 15, maxWidth: 640, lineHeight: 1.5 };

const sectionHeaderStyle = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 20 };

const sectionTitleStyle = { margin: 0, fontSize: 18, fontWeight: 650, color: UI.ink };

const pillStyle = (tone) => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  padding: '5px 12px',
  borderRadius: 99,
  border: `1px solid ${tone.border}`,
  background: tone.background,
  color: tone.color,
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
  whiteSpace: 'nowrap',
});

const detailGridStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '20px 32px' };

const detailItemStyle = { minWidth: 0 };

const detailLabelStyle = { display: 'block', color: UI.muted, fontSize: 13.5, fontWeight: 550 };

const detailValueStyle = { display: 'block', marginTop: 6, color: UI.ink, fontSize: 16, fontWeight: 600, lineHeight: 1.45, overflowWrap: 'anywhere' };

const helpTextStyle = { margin: 0, fontSize: 14.5, color: UI.muted, lineHeight: 1.55 };

const codeStyle = {
  fontFamily: 'Courier New, monospace',
  background: '#f1f1f1',
  borderRadius: 4,
  padding: '0.1rem 0.35rem',
  fontSize: '0.85rem',
};

const eventListStyle = { display: 'flex', flexDirection: 'column', gap: 10, margin: 0, padding: 0, listStyle: 'none' };

const eventRowStyle = {
  display: 'flex',
  justifyContent: 'space-between',
  gap: 12,
  flexWrap: 'wrap',
  padding: '12px 16px',
  background: UI.canvas,
  border: `1px solid ${BORDER}`,
  borderRadius: 12,
  fontSize: 14,
};

const eventCourseStyle = { fontWeight: 650, color: UI.ink };

const eventMetaStyle = { color: UI.muted, fontSize: 13 };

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
    const confirmed = window.confirm(
      'Disconnect Google Calendar? The synchronized events are removed from your calendar.'
    );
    if (!confirmed) return;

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
      <div style={{ fontFamily: UI.font, color: UI.ink }}>
        <Loading message="Loading calendar synchronization..." />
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
    <div style={{ fontFamily: UI.font, color: UI.ink, paddingBottom: '2rem' }}>
      {/* Page heading */}
      <div style={{ marginBottom: 24 }}>
        <p style={eyebrowStyle}>Settings</p>
        <h1 style={pageTitleStyle}>Calendar Sync</h1>
        <p style={subtitleStyle}>
          Connect your Google Calendar and mirror your processed schedule as weekly recurring events for the
          teaching period. The university never asks for or stores your calendar password.
        </p>
      </div>

      {error && <Notice variant="error">{error}</Notice>}

      {!configured && (
        <Notice variant="warning">
          <strong>Google Calendar is not configured on this server.</strong>{' '}
          An administrator must set <span style={codeStyle}>GOOGLE_CLIENT_ID</span>,{' '}
          <span style={codeStyle}>GOOGLE_CLIENT_SECRET</span> and register{' '}
          <span style={codeStyle}>{provider.redirectUri || 'the client callback route'}</span> as an
          authorized redirect URI in the Google Cloud Console. You can still download the{' '}
          <span style={codeStyle}>.ics</span> file below.
        </Notice>
      )}

      {/* Connection */}
      <section style={cardStyle}>
        <div style={sectionHeaderStyle}>
          <h3 style={sectionTitleStyle}>Connection</h3>
          <span style={pillStyle(connectionTone)}>{connectionBadge}</span>
        </div>

        <div style={detailGridStyle}>
          <div style={detailItemStyle}>
            <span style={detailLabelStyle}>Provider</span>
            <span style={detailValueStyle}>{provider.label || 'Google Calendar'}</span>
          </div>
          <div style={detailItemStyle}>
            <span style={detailLabelStyle}>Calendar account</span>
            <span style={detailValueStyle}>{status?.providerAccountEmail || 'Not linked'}</span>
          </div>
          <div style={detailItemStyle}>
            <span style={detailLabelStyle}>Timezone</span>
            <span style={detailValueStyle}>{status?.timezone || provider.timezone || 'Africa/Cairo'}</span>
          </div>
          <div style={detailItemStyle}>
            <span style={detailLabelStyle}>Last synchronization</span>
            <span style={detailValueStyle}>{formatDateTime(status?.lastSyncedAt)}</span>
          </div>
          <div style={detailItemStyle}>
            <span style={detailLabelStyle}>Events in calendar</span>
            <span style={detailValueStyle}>{status?.syncedEventCount || 0}</span>
          </div>
          <div style={detailItemStyle}>
            <span style={detailLabelStyle}>Last result</span>
            <span style={detailValueStyle}>{status?.lastSyncStatus || 'NEVER'}</span>
          </div>
        </div>

        {status?.lastSyncError && <div style={{ marginTop: 18 }}><Notice variant="error">{status.lastSyncError}</Notice></div>}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 22 }}>
          {connected ? (
            <>
              <button
                type="button"
                onClick={handleSync}
                disabled={busy !== null || !preview?.readyToSync}
                title={preview?.readyToSync ? undefined : preview?.reason || undefined}
                style={{
                  ...buttonPrimary,
                  opacity: busy !== null || !preview?.readyToSync ? 0.5 : 1,
                  cursor: busy !== null || !preview?.readyToSync ? 'not-allowed' : 'pointer',
                }}
              >
                {busy === 'sync' ? 'Synchronizing...' : 'Synchronize schedule'}
              </button>
              <button
                type="button"
                onClick={handleDisconnect}
                disabled={busy !== null}
                style={{ ...buttonDanger, opacity: busy !== null ? 0.5 : 1, cursor: busy !== null ? 'not-allowed' : 'pointer' }}
              >
                {busy === 'disconnect' ? 'Disconnecting...' : 'Disconnect'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleConnect}
              disabled={!configured || busy !== null}
              style={{
                ...buttonPrimary,
                opacity: !configured || busy !== null ? 0.5 : 1,
                cursor: !configured || busy !== null ? 'not-allowed' : 'pointer',
              }}
            >
              {busy === 'connect' ? 'Redirecting...' : 'Connect Google Calendar'}
            </button>
          )}

          <button
            type="button"
            onClick={handleExport}
            disabled={busy !== null || !preview?.readyToSync}
            style={{
              ...buttonGhost,
              opacity: busy !== null || !preview?.readyToSync ? 0.5 : 1,
              cursor: busy !== null || !preview?.readyToSync ? 'not-allowed' : 'pointer',
            }}
          >
            {busy === 'export' ? 'Preparing file...' : 'Download .ics'}
          </button>
        </div>
      </section>

      {/* Schedule to synchronize */}
      <section style={cardStyle}>
        <div style={sectionHeaderStyle}>
          <h3 style={sectionTitleStyle}>Schedule to synchronize</h3>
          {preview && <span style={pillStyle(scheduleTone)}>{scheduleStatus}</span>}
        </div>

        {!preview ? (
          <p style={helpTextStyle}>
            No processed schedule was found for your account yet. Once a schedule is marked{' '}
            <span style={codeStyle}>Processed</span>, it appears here and can be synchronized.
          </p>
        ) : (
          <>
            <div style={detailGridStyle}>
              <div style={detailItemStyle}>
                <span style={detailLabelStyle}>Academic term</span>
                <span style={detailValueStyle}>{preview.termName || preview.term}</span>
              </div>
              <div style={detailItemStyle}>
                <span style={detailLabelStyle}>Study group</span>
                <span style={detailValueStyle}>{preview.studyGroup || 'Custom schedule'}</span>
              </div>
              <div style={detailItemStyle}>
                <span style={detailLabelStyle}>Weekly slots</span>
                <span style={detailValueStyle}>{preview.slotCount}</span>
              </div>
              <div style={detailItemStyle}>
                <span style={detailLabelStyle}>Teaching period</span>
                <span style={detailValueStyle}>
                  {formatDate(preview.teachingStart)} – {formatDate(preview.teachingEnd)}
                </span>
              </div>
            </div>

            {preview.reason && <p style={helpTextStyle}>{preview.reason}</p>}
          </>
        )}

        {lastSync && (
          <>
            <p style={{ ...helpTextStyle, marginTop: 20 }}>
              Last run created {lastSync.eventCount} recurring event(s) in {lastSync.providerAccountEmail || 'your calendar'} ({lastSync.timezone}).
            </p>
            <ul style={eventListStyle}>
              {lastSync.events.map((event, index) => (
                <li key={`${event.courseCode}-${event.day}-${event.startTime}-${index}`} style={eventRowStyle}>
                  <span>
                    <strong style={eventCourseStyle}>{event.courseCode}</strong>{' '}
                    <span style={{ ...eventMetaStyle, textTransform: 'capitalize' }}>({event.componentType})</span>
                  </span>
                  <span style={eventMetaStyle}>
                    {event.day} {event.startTime}–{event.endTime}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
