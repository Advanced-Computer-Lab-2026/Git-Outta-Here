// Requirement 160: one problem report, opened from the Advisor Reports list (page title: Report Details).
// Built like the Slot change request details page: identity block, a field grid, then the actions (no tab, as there is only one section).
import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import StatusText from '../../components/common/StatusText/StatusText';
import ScheduleMeetingDialog from '../../components/coordinator/ScheduleMeetingDialog';
import { useToast } from '../../context/ToastContext';
import advisorFeedbackService, {
  categoryLabel, formatDate, formatDateTime, meetingTime, MEETING_STATUS, errorMessage,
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

export default function AdvisorReportDetailsPage({ service = advisorFeedbackService }) {
  const { reportId } = useParams();
  const { showSuccess, showError } = useToast();
  const [item, setItem] = useState(undefined);
  const [error, setError] = useState('');
  const [scheduling, setScheduling] = useState(false);

  // The list endpoint already returns everything for one entry, so no extra server route is needed.
  const load = useCallback(() => service.listReports()
    .then((list) => { setItem(list.find((r) => String(r.id) === String(reportId)) || null); setError(''); })
    .catch((err) => setError(errorMessage(err, 'Could not load this report.'))), [service, reportId]);

  useEffect(() => { load(); }, [load]);

  // Optimistic: show the change at once, save in the background, and undo it only if the save fails.
  // No list reload afterwards, which was the slow part (it refetched every report).
  const update = async (field, value, fn, message) => {
    const before = item[field];
    setItem((cur) => ({ ...cur, [field]: value }));
    try {
      await fn();
      showSuccess(message);
    } catch (err) {
      setItem((cur) => ({ ...cur, [field]: before }));
      showError(errorMessage(err, 'Could not update the report.'));
    }
  };

  if (error) return <section className="acct-page"><p className="af-error" role="alert">{error}</p></section>;
  if (item === undefined) return <section className="acct-page"><p className="af-empty">Loading…</p></section>;
  if (item === null) return <section className="acct-page"><p className="af-empty">This report no longer exists. Go back to the list to see the rest.</p></section>;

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
        <div className="acct-panel">
          <dl className="acct-grid af-grid-4">
            <Field label="Advisor">{item.advisor?.name}</Field>
            <Field label="Problem">{categoryLabel(item.category)}</Field>
            <Field label="Submitted">{formatDate(item.createdAt)}</Field>
            <Field label="Status">
              {item.reviewed ? <StatusText tone="muted">Reviewed</StatusText> : <StatusText tone="pending">Not reviewed</StatusText>}
            </Field>
            <Field label="Message" wide><p className="af-message">{item.description}</p></Field>
          </dl>
          <h4 className="acct-label af-detail-subhead">Meetings</h4>
          {item.meetings?.length ? (
            <ol className="af-timeline">
              {[...item.meetings].sort((a, b) => (a.scheduledAt ? 0 : 1) - (b.scheduledAt ? 0 : 1) || new Date(a.scheduledAt) - new Date(b.scheduledAt)).map((m) => (
                <li
                  key={m.id}
                  className={`af-timeline__item af-timeline__item--${m.status.toLowerCase()}`}
                  title={MEETING_STATUS[m.status]?.label || m.status}
                >
                  {/* One line per meeting: the dot shows the status (open = waiting, olive = scheduled, grey = completed) */}
                  <span className="af-timeline__dot" aria-hidden="true" />
                  <span className="af-timeline__who">{m.participantRole === 'STUDENT' ? 'Student' : 'Advisor'}</span>
                  <span className="af-timeline__date">{m.status === 'AWAITING_TIME' ? `Requested on ${formatDate(m.requestedAt)}`
                    : `${m.status === 'COMPLETED' ? 'Completed on' : 'Scheduled for'} ${meetingTime(m)}`}</span>
                  <span className="sr-only">{MEETING_STATUS[m.status]?.label || m.status}</span>
                </li>
              ))}
            </ol>
          ) : <p className="af-detail-empty">No meetings yet. Use Schedule Meeting below to ask for one.</p>}
          <div className="af-actions af-detail-actions">
            <button
              type="button"
              className="btn btn--outline"
              onClick={() => update('reviewed', !item.reviewed, () => service.setReviewed(item.id, !item.reviewed), item.reviewed ? 'Marked not reviewed.' : 'Marked reviewed.')}
            >
              {item.reviewed ? 'Mark Not Reviewed' : 'Mark Reviewed'}
            </button>
            <button type="button" className="btn af-btn--olive" onClick={() => setScheduling(true)}>Schedule Meeting</button>
          </div>
        </div>
      </article>

      {scheduling && (
        <ScheduleMeetingDialog
          feedback={item}
          service={service}
          onClose={() => setScheduling(false)}
          onScheduled={(m) => { setScheduling(false); showSuccess(m?.openTimes ? `Meeting scheduled. ${m.personName} will pick one of your open times.` : 'Meeting scheduled. Publish open times on Office Hours so they can pick one.'); load(); }}
        />
      )}
    </section>
  );
}
