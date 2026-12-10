// Requirements: 158 (rate the advisor once per term) and 159 (report a problem)
// Journey: the first card shows the student's advisor and two choices (Rate, Report a problem).
// The chosen one opens in its own card below; nothing opens until the student picks.
import React, { useCallback, useEffect, useState } from 'react';
import { useToast } from '../../context/ToastContext';
import advisorFeedbackService, {
  CRITERIA, PROBLEM_CATEGORIES, categoryLabel, formatDate, formatDateTime, errorMessage,
} from '../../services/advisorFeedbackService';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../styles/components/advisor-feedback.css';

const EMPTY_SCORES = { responsiveness: 0, helpfulness: 0, clarity: 0, attitude: 0 };

// Outline star; CSS fills it olive when it is part of the chosen (or hovered) score.
const StarIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3.2l2.7 5.5 6 .9-4.35 4.25 1 6L12 17l-5.4 2.85 1-6L3.3 9.6l6-.9z" />
  </svg>
);

const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

export default function AdvisorFeedbackPage({ service = advisorFeedbackService }) {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [choice, setChoice] = useState('rate');

  const load = useCallback(() => service.getMine()
    .then((res) => { setData(res); setLoadError(''); })
    .catch((err) => setLoadError(errorMessage(err, 'Could not load your advisor details.'))), [service]);

  useEffect(() => { load(); }, [load]);

  if (loadError) return <div className="af-page"><p className="af-error">{loadError}</p></div>;
  if (!data) return <div className="af-page"><p className="af-empty">Loading…</p></div>;

  if (!data.advisor) {
    return (
      <div className="af-page">
        <section className="af-card">
          <h2 className="af-card__title">No Advisor Assigned Yet</h2>
          <p className="af-card__sub">You can rate your advisor and report a problem once the Coordinator assigns you one.</p>
        </section>
      </div>
    );
  }

  const { advisor, term } = data;

  const options = [
    { key: 'rate', title: 'Rate Your Advisor', text: 'Score four points from 1 to 5. Anonymous, once per term.' },
    { key: 'report', title: 'Report A Problem', text: 'Something went wrong and needs follow-up.' },
  ];

  return (
    <div className="af-page acct-page">
      <article className="acct-card" aria-labelledby="af-advisor-name">
        <div className="acct-identity acct-identity--in-card">
          <div className="acct-identity__avatar" aria-hidden="true">{initials(advisor.name)}</div>
          <div className="acct-identity__copy">
            <h3 className="acct-identity__name" id="af-advisor-name">{advisor.name}</h3>
            <p className="acct-identity__meta">Your advisor{term?.name ? ` for ${term.name}` : ''}</p>
          </div>
        </div>
        <div className="acct-tabs" role="tablist" aria-label="What would you like to do?">
          {options.map((o) => (
            <button
              key={o.key}
              type="button"
              role="tab"
              aria-selected={choice === o.key}
              className={choice === o.key ? 'acct-tab is-active' : 'acct-tab'}
              title={o.text}
              onClick={() => setChoice(o.key)}
            >
              {o.title}
            </button>
          ))}
        </div>
      </article>

      {choice === 'rate' && <RateCard data={data} service={service} onSent={load} />}
      {choice === 'report' && <ReportCard items={data.reports} service={service} onSent={load} />}
    </div>
  );
}

function RateCard({ data, service, onSent }) {
  const { showSuccess } = useToast();
  const [scores, setScores] = useState(EMPTY_SCORES);
  const [hover, setHover] = useState(EMPTY_SCORES);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { rating, term } = data;
  const allRated = CRITERIA.every((c) => scores[c.key] > 0);

  const submit = async (event) => {
    event.preventDefault();
    if (!allRated) { setError('Rate all four points from 1 to 5.'); return; }
    setBusy(true);
    setError('');
    try {
      await service.submitRating({ ...scores, comment });
      showSuccess('Your rating was submitted anonymously.');
      setScores(EMPTY_SCORES);
      setComment('');
      await onSent();
    } catch (err) {
      setError(errorMessage(err, 'Could not submit your rating.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="af-card af-card--rate" aria-labelledby="af-rate-title">
      <div className="af-card__head">
        <div>
          <h2 className="af-card__title" id="af-rate-title">Rate Your Advisor</h2>
          <p className="af-card__sub">
            Your advisor only sees averages, never your name. You cannot change it after you submit.
            {term?.advisingDeadline && rating.open && !rating.submittedAt ? ` Open until ${formatDate(term.advisingDeadline)}.` : ''}
          </p>
        </div>
      </div>

      {rating.submittedAt ? (
        <p className="af-done">You rated your advisor on {formatDateTime(rating.submittedAt)}. Thank you.</p>
      ) : !rating.open ? (
        <p className="af-empty">{rating.closedReason || 'Ratings are closed for now.'}</p>
      ) : (
        <form onSubmit={submit} noValidate className="af-rate-body">
          <div className="af-criteria">
            {CRITERIA.map((c) => (
              <fieldset className="af-criterion" key={c.key}>
                <legend>
                  {c.label}
                  <span className="af-criterion__hint">{c.hint}</span>
                </legend>
                <div className="af-stars-row">
                  <div
                    className="af-stars"
                    role="group"
                    aria-label={`${c.label}, 1 star is poor and 5 stars is excellent`}
                    onMouseLeave={() => setHover((h) => ({ ...h, [c.key]: 0 }))}
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={n <= (hover[c.key] || scores[c.key]) ? 'is-on' : ''}
                        aria-pressed={scores[c.key] === n}
                        aria-label={`${c.label} ${n} of 5`}
                        onMouseEnter={() => setHover((h) => ({ ...h, [c.key]: n }))}
                        onClick={() => setScores((s) => ({ ...s, [c.key]: n }))}
                      >
                        <StarIcon />
                      </button>
                    ))}
                  </div>
                  <span className="af-stars__value">{scores[c.key] ? `${scores[c.key]} of 5` : 'Not rated'}</span>
                </div>
              </fieldset>
            ))}
          </div>
          <div className="af-rate-side">
            <div className="af-field">
              <label htmlFor="af-comment">Comment (optional)</label>
              <textarea
                id="af-comment"
                maxLength={1000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="For example: replied within a day and explained the prerequisites clearly."
              />
            </div>
            {error && <p className="af-error" role="alert">{error}</p>}
            <div className="af-actions af-actions--split">
              <span className="af-field__count">{comment.length}/1000</span>
              <button type="submit" className="btn af-btn--olive" disabled={busy || !allRated}>
                {busy ? 'Submitting…' : 'Submit Rating'}
              </button>
            </div>
          </div>
        </form>
      )}
    </section>
  );
}

// A problem report: a short form, then the reports the student already sent.
function ReportCard({ items = [], service, onSent }) {
  const { showSuccess } = useToast();
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const canSend = description.trim() && category;

  const submit = async (event) => {
    event.preventDefault();
    if (!canSend) return;
    setBusy(true);
    setError('');
    try {
      await service.submitReport({ category, description });
      showSuccess('Your report was sent to the Coordinator.');
      setCategory('');
      setDescription('');
      await onSent();
    } catch (err) {
      setError(errorMessage(err, 'Could not send it. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="af-card" aria-labelledby="af-message-title">
      <div className="af-card__head">
        <div>
          <h2 className="af-card__title" id="af-message-title">Report A Problem</h2>
          <p className="af-card__sub">The Coordinator reviews every report and may contact you or meet your advisor. Only the Coordinator sees your name.</p>
        </div>
      </div>

      <form onSubmit={submit} noValidate className="af-feedback-form">
        <div className="af-field">
          <span className="af-field__label" id="af-cat-label">What went wrong?</span>
          <div className="af-choice" role="group" aria-labelledby="af-cat-label">
            {PROBLEM_CATEGORIES.map((c) => (
              <button key={c.value} type="button" aria-pressed={category === c.value} onClick={() => setCategory(c.value)}>{c.label}</button>
            ))}
          </div>
        </div>
        <div className="af-field">
          <label htmlFor="af-description">Description</label>
          <textarea
            id="af-description"
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="For example: no reply to two emails about my schedule since 10 November."
          />
          <span className="af-field__count">{description.length}/2000</span>
        </div>
        {error && <p className="af-error" role="alert">{error}</p>}
        <div className="af-actions">
          <button type="submit" className="btn af-btn--olive af-send" disabled={busy || !canSend}>
            {busy ? 'Sending…' : 'Send To Coordinator'}
          </button>
        </div>
      </form>

      <div className="af-past">
        <h3 className="af-section-title">Reports You Sent</h3>
        {items.length === 0 ? (
          <p className="af-empty">You have not reported any problems.</p>
        ) : (
          <ul className="af-list">
            {items.map((f) => (
              <li key={f.id}>
                <span className="af-list__meta">
                  <span className="af-list__kind af-list__kind--problem">{categoryLabel(f.category)}</span>
                  <span className="af-list__date">{formatDate(f.createdAt)}</span>
                </span>
                <p className="af-list__text">{f.description}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
