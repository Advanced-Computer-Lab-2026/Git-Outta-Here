// Requirement 160: one meeting from an advisor's history, opened from the Meetings table.
// Built like the Report Details page: identity block (no tab, as there is only one section), then a field grid with everything the table shortens.
import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import StatusText from '../../components/common/StatusText/StatusText';
import advisorFeedbackService, {
  MEETING_STATUS, RESULT_LABEL, RESULT_TONE, formatDateTime, modeLabel, errorMessage,
} from '../../services/advisorFeedbackService';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../styles/components/advisor-feedback.css';

const fmt = (v) => (v === null || v === undefined ? '—' : Number(v).toFixed(1));
const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
// Short reason names for the Result field (the server label adds the limit, for example "below 3").
const REASON_NAME = { LOW_OVERALL: 'Overall average', LOW_RESPONSIVENESS: 'Responsiveness', LOW_HELPFULNESS: 'Helpfulness', LOW_CLARITY: 'Clarity', LOW_ATTITUDE: 'Attitude' };
const ArrowRight = () => (
  <svg className="af-change__arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M5 12h14" />
    <path d="M13 6l6 6-6 6" />
  </svg>
);

function Field({ label, children, wide }) {
  return (
    <div className={wide ? 'acct-field af-wide' : 'acct-field'}>
      <dt className="acct-label">{label}</dt>
      <dd className="acct-value">{children ?? '—'}</dd>
    </div>
  );
}

export default function AdvisorMeetingDetailsPage({ service = advisorFeedbackService }) {
  const { advisorId, meetingId } = useParams();
  const [data, setData] = useState(undefined);
  const [error, setError] = useState('');

  // The history endpoint already returns every meeting of this advisor, so no extra server route is needed.
  useEffect(() => {
    let current = true;
    service.getAdvisorHistory(advisorId)
      .then((res) => {
        if (!current) return;
        const meeting = res.events.find((e) => e.type === 'MEETING' && String(e.id) === String(meetingId)) || null;
        setData({ advisor: res.advisor, meeting });
      })
      .catch((err) => current && setError(errorMessage(err, 'Could not load this meeting.')));
    return () => { current = false; };
  }, [service, advisorId, meetingId]);

  if (error) return <section className="acct-page"><p className="af-error" role="alert">{error}</p></section>;
  if (data === undefined) return <section className="acct-page"><p className="af-empty">Loading…</p></section>;
  if (!data.meeting) return <section className="acct-page"><p className="af-empty">This meeting no longer exists. Go back to the advisor history to see the rest.</p></section>;

  const m = data.meeting;
  const status = MEETING_STATUS[m.status] || { label: m.status, tone: 'muted' };
  const results = m.status === 'COMPLETED' ? (m.improvement || []) : [];

  return (
    <section className="acct-page">
      <article className="acct-card">
        <div className="acct-identity acct-identity--in-card">
          <div className="acct-identity__avatar" aria-hidden="true">{initials(data.advisor.name)}</div>
          <div className="acct-identity__copy">
            <h3 className="acct-identity__name">{data.advisor.name}</h3>
            <p className="acct-identity__meta">{data.advisor.email}</p>
          </div>
        </div>
        <div className="acct-panel">
          <dl className="acct-grid af-grid-4">
            <Field label="Date and time">{formatDateTime(m.date)}</Field>
            <Field label="Coordinator met with">{m.participantRole === 'STUDENT' ? `${m.participant?.name || 'A student'}` : `${data.advisor.name}`}</Field>
            <Field label="Mode">{modeLabel(m.mode)}</Field>
            {m.meetingLink && <Field label="Google Meet"><a className="af-meet-link" href={m.meetingLink} target="_blank" rel="noopener noreferrer">Join meeting</a></Field>}
            <Field label="Status"><StatusText tone={status.tone}>{status.label}</StatusText></Field>
            {m.notes && <Field label="Notes" wide>{m.notes}</Field>}
            <Field label="Outcome" wide>{m.outcome || 'Not recorded yet'}</Field>
            {results.length > 0 && (
              <Field label="Result" wide>
                {/* One aligned row per flag reason: name, value before, arrow, value after, then the result as status text. */}
                <ul className="af-change">
                  {results.map((i) => (
                    <li key={i.code} className="af-change__row">
                      <span className="af-change__name">{REASON_NAME[i.code] || i.label}</span>
                      {i.pending ? (
                        <span className="af-change__pending">Not compared yet</span>
                      ) : (
                        <>
                          <span className="af-change__values">
                            <span className="af-change__before">{fmt(i.before)}</span>
                            <ArrowRight />
                            <span className="af-change__after">{fmt(i.after)}</span>
                          </span>
                          <StatusText tone={RESULT_TONE[i.result] || 'muted'}>{RESULT_LABEL[i.result]}</StatusText>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </Field>
            )}
          </dl>
        </div>
      </article>
    </section>
  );
}
