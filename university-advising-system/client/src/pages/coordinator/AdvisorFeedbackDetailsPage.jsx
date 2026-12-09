// Requirement 155: one piece of advisor feedback, opened from the Advisor Feedback list.
// Built like the Slot change request details page: identity card with a tab, a field grid, then the actions.
import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import StatusText from '../../components/common/StatusText/StatusText';
import ScheduleMeetingDialog from '../../components/coordinator/ScheduleMeetingDialog';
import { useToast } from '../../context/ToastContext';
import advisorFeedbackService, {
  categoryLabel, formatDate, formatDateTime, MEETING_STATUS, modeLabel, errorMessage,
} from '../../services/advisorFeedbackService';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../styles/components/advisor-feedback.css';

const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';

function Field({ label, children, wide }) {
  return (
    <div className={wide ? 'acct-field af-wide' : 'acct-field'}>
      <dt className="acct-label">{label}</dt>
      <dd className="acct-value">{children ?? '—'}</dd>
    </div>
  );
}

export default function AdvisorFeedbackDetailsPage({ service = advisorFeedbackService }) {
  const { feedbackId } = useParams();
  const { showSuccess, showError } = useToast();
  const [item, setItem] = useState(undefined);
  const [error, setError] = useState('');
  const [scheduling, setScheduling] = useState(false);

  // The list endpoint already returns everything for one entry, so no extra server route is needed.
  const load = useCallback(() => service.listFeedback()
    .then((list) => { setItem(list.find((r) => String(r.id) === String(feedbackId)) || null); setError(''); })
    .catch((err) => setError(errorMessage(err, 'Could not load this feedback.'))), [service, feedbackId]);

  useEffect(() => { load(); }, [load]);

  // Optimistic: show the change at once, save in the background, and undo it only if the save fails.
  // No list reload afterwards, which was the slow part (it refetched every feedback entry).
  const update = async (field, value, fn, message) => {
    const before = item[field];
    setItem((cur) => ({ ...cur, [field]: value }));
    try {
      await fn();
      showSuccess(message);
    } catch (err) {
      setItem((cur) => ({ ...cur, [field]: before }));
      showError(errorMessage(err, 'Could not update the feedback.'));
    }
  };

  if (error) return <section className="acct-page"><p className="af-error" role="alert">{error}</p></section>;
  if (item === undefined) return <section className="acct-page"><p className="af-empty">Loading…</p></section>;
  if (item === null) return <section className="acct-page"><p className="af-empty">This feedback no longer exists. Go back to the list to see the rest.</p></section>;

  const isProblem = item.kind === 'PROBLEM';

  return (
    <section className="acct-page">
      <article className="acct-card">
        <div className="acct-identity acct-identity--in-card">
          <div className="acct-identity__avatar" aria-hidden="true">{initials(item.student?.name)}</div>
          <div className="acct-identity__copy">
            <h3 className="acct-identity__name">{item.student?.name || 'Student'}</h3>
            <p className="acct-identity__meta">{item.student?.studentId || ''}</p>
          </div>
        </div>
        <div className="acct-tabs" role="tablist" aria-label="Feedback sections">
          <button type="button" role="tab" aria-selected="true" className="acct-tab is-active is-fixed">
            {isProblem ? 'Report' : 'Feedback'}
          </button>
        </div>
        <div className="acct-panel">
          <dl className="acct-grid">
            <Field label="Advisor">{item.advisor?.name}</Field>
            <Field label="Type">
              {isProblem ? <span className="af-type af-type--problem">Report</span> : 'Feedback'}
            </Field>
            {isProblem && <Field label="Problem">{categoryLabel(item.category)}</Field>}
            <Field label="Submitted">{formatDate(item.createdAt)}</Field>
            <Field label="Status">
              {item.reviewed ? <StatusText tone="muted">Reviewed</StatusText> : <StatusText tone="pending">Not reviewed</StatusText>}
            </Field>
            <Field label="Flag">
              <button
                type="button"
                className={item.flagged ? 'icon-btn af-flag-mark is-on' : 'icon-btn af-flag-mark'}
                aria-pressed={item.flagged}
                aria-label={item.flagged ? 'Remove flag' : 'Flag'}
                title={item.flagged ? 'Remove flag' : 'Flag'}
                onClick={() => update('flagged', !item.flagged, () => service.setFlagged(item.id, !item.flagged), item.flagged ? 'Flag removed.' : 'Flagged.')}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill={item.flagged ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 21V4" /><path d="M5 4h11l-2 4 2 4H5" />
                </svg>
              </button>
            </Field>
            <Field label="Message" wide><span className="af-list__text">{item.description}</span></Field>
            <Field label="Meetings" wide>
              {item.meetings?.length ? (
                <ul className="af-meetings">
                  {item.meetings.map((m) => (
                    <li key={m.id}>
                      With the {m.participantRole === 'STUDENT' ? 'student' : 'advisor'} on {formatDateTime(m.scheduledAt)}, {modeLabel(m.mode).toLowerCase()}, {(MEETING_STATUS[m.status]?.label || m.status).toLowerCase()}
                    </li>
                  ))}
                </ul>
              ) : 'None scheduled'}
            </Field>
          </dl>
          <div className="af-actions af-detail-actions">
            <button
              type="button"
              className="btn btn--outline"
              onClick={() => update('reviewed', !item.reviewed, () => service.setReviewed(item.id, !item.reviewed), item.reviewed ? 'Marked not reviewed.' : 'Marked reviewed.')}
            >
              {item.reviewed ? 'Mark not reviewed' : 'Mark reviewed'}
            </button>
            <button type="button" className="btn btn--primary" onClick={() => setScheduling(true)}>Schedule meeting</button>
          </div>
        </div>
      </article>

      {scheduling && (
        <ScheduleMeetingDialog
          feedback={item}
          service={service}
          onClose={() => setScheduling(false)}
          onScheduled={(m) => { setScheduling(false); showSuccess(m?.linkWarning || (m?.meetingLink ? 'Meeting scheduled with a Google Meet link.' : 'Meeting scheduled.')); load(); }}
        />
      )}
    </section>
  );
}
