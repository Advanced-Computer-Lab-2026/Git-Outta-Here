import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { graduationService } from '../../services/graduationService';
import Table from '../../components/common/Table/Table';
import StatusText from '../../components/common/StatusText/StatusText';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import { Notice } from '../../components/administrator/ui';
import { useToast } from '../../context/ToastContext';
import { usePageTitleSuffix } from '../../components/layout/PageTitleContext';
import { HistoryIcon } from '../../components/common/ExtraHours/ExtraHoursFinancialsView';
import { STATUS_META, advisorName, formatDate, formatDateTime, pluralize, studentName } from '../../utils/graduationFormat';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/common/SlotChangeRequests/slotChangeRequestAccount.css';
import '../../components/common/ExtraHours/extraHoursFinancials.css';
import './graduationPlanDetails.css';

// Req. 113: one submitted graduation plan, on its own page. The student and the plan in an account card with the
// tabs Plan details and Graduation roadmap (the history icon of the roadmap opens the plan's history page, as on an
// Extra Hours Financials record); while the plan is submitted, the card ends with the
// response note and Reject / Accept. Accepting confirms the student can finish within a year; rejecting returns the
// plan to its advisor as a private draft.

const NOTE_LIMIT = 1000;
const IS_RECORD = /-r\d+$/;
const STATUS_TONES = { waiting: 'pending', accepted: 'active', rejected: 'danger', draft: 'muted' };
const TABS = [['plan', 'Plan details'], ['roadmap', 'Graduation roadmap']];

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts.length === 1
    ? parts[0].charAt(0).toUpperCase()
    : `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

// A field of the shared 3-column account grid. `wide` spans the whole row.
function Field({ label, value, wide = false }) {
  return (
    <div className={`acct-field${wide ? ' slot-request__wide' : ''}`}>
      <dt className="acct-label">{label}</dt>
      <dd className="acct-value">{value === undefined || value === null || value === '' ? '—' : value}</dd>
    </div>
  );
}

// The plan's history on its own page, laid out like the history of an Extra Hours Financials record: one list, newest
// event first, the latest highlighted. The events are the advisor's submission and the coordinator's decisions.
function GraduationPlanHistory({ plan }) {
  usePageTitleSuffix(studentName(plan));

  const events = [
    ...(plan.submittedAt
      ? [{
          key: 'submitted',
          title: `Plan submitted · ${advisorName(plan)}`,
          time: plan.submittedAt,
          note: `${pluralize((plan.plannedTerms || []).length, 'term')} · ${pluralize(plan.totalRemainingCredits ?? 0, 'credit')} sent for the coordinator's decision.`,
        }]
      : []),
    ...(plan.decisionHistory || []).map((entry, index) => ({
      key: `decision-${index}`,
      title: `${entry.decision === 'ACCEPTED' ? 'Plan accepted' : 'Plan rejected'} · Coordinator`,
      time: entry.decidedAt,
      note: entry.note,
    })),
  ].sort((a, b) => new Date(b.time || 0) - new Date(a.time || 0));

  if (events.length === 0) {
    return <div className="eh-financials__state">No events have been recorded for this plan yet.</div>;
  }

  return (
    <ul className="eh-financials__events">
      {events.map((event, index) => (
        <li key={event.key} className={`eh-financials__event${index === 0 ? ' is-latest' : ''}`}>
          <span className="eh-financials__event-dot" aria-hidden="true" />
          <div className="eh-financials__event-copy">
            <div className="eh-financials__event-head">
              <span className="eh-financials__event-title">{event.title}</span>
              <time className="eh-financials__event-time" dateTime={event.time || undefined}>{formatDateTime(event.time)}</time>
            </div>
            <p className="eh-financials__event-note">{event.note || '—'}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function GraduationPlanDetailsPage() {
  const { planId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isHistoryView = searchParams.get('view') === 'history';
  const { showSuccess } = useToast();

  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('plan');

  const [note, setNote] = useState('');
  const [pending, setPending] = useState(null); // 'ACCEPTED' | 'REJECTED' while the confirmation is open
  const [saving, setSaving] = useState(false);
  const [decisionError, setDecisionError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      // "<planId>-r<n>" is a rejection record: a read-only copy of the plan as it was rejected.
      setPlan(
        IS_RECORD.test(planId)
          ? await graduationService.getRejectedRecord(planId)
          : await graduationService.getPlanById(planId)
      );
    } catch (err) {
      setError(
        err?.response?.status && err.response.status < 500
          ? err.response?.data?.message || 'This plan could not be opened.'
          : "Couldn't load the plan. Check your connection and try again."
      );
    } finally {
      setLoading(false);
    }
  }, [planId]);

  useEffect(() => {
    setTab('plan');
    setNote('');
    load();
  }, [load]);

  if (loading) {
    return (
      <section className="acct-page">
        <div className="acct-skeleton slot-request__skeleton" aria-busy="true" />
      </section>
    );
  }

  if (error || !plan) {
    return (
      <section className="acct-page">
        <div className="slot-request__state" role="alert">
          <p>{error || 'Graduation plan not found.'}</p>
          <button type="button" className="slot-request__btn slot-request__btn--primary" onClick={load}>Try Again</button>
        </div>
      </section>
    );
  }

  const meta = STATUS_META[plan.status] || { label: plan.status || 'Unknown', tone: 'draft' };
  const student = plan.student || {};
  const name = studentName(plan);
  const terms = plan.plannedTerms || [];
  const canDecide = plan.status === 'SUBMITTED';

  // The plan's history is its own page (?view=history).
  if (isHistoryView) return <GraduationPlanHistory plan={plan} />;

  const askToDecide = (decision) => {
    if (!note.trim()) {
      setDecisionError('Add a response note before you decide. The advisor and student will see it.');
      return;
    }
    setDecisionError('');
    setPending(decision);
  };

  const confirmDecision = async () => {
    setSaving(true);
    try {
      const updated = await graduationService.decidePlan(plan._id, { decision: pending, note: note.trim() });
      const who = studentName(updated) || name;
      showSuccess(
        pending === 'ACCEPTED'
          ? `The graduation plan of ${who} was accepted and the student can now see it.`
          : `The graduation plan of ${who} was rejected and went back to ${advisorName(updated)} as a private draft.`,
        pending === 'ACCEPTED' ? 'Plan accepted' : 'Plan rejected'
      );
      setPending(null);
      setNote('');
      // A rejected plan goes back to its advisor as a private draft, which the coordinator can no longer open, so
      // reloading it would fail. Return to the list instead; an accepted plan stays visible and reloads here.
      if (pending === 'REJECTED') {
        navigate('/coordinator/graduation-plans', { replace: true });
        return;
      }
      await load();
    } catch (err) {
      setPending(null);
      setDecisionError(
        err?.response?.status && err.response.status < 500
          ? err.response?.data?.message || 'The decision could not be saved.'
          : "Couldn't save the decision. Check your connection and try again."
      );
    } finally {
      setSaving(false);
    }
  };

  const courseColumns = [
    // One table per term, stacked: the same widths keep their columns lined up.
    { key: 'courseCode', title: 'Course', nowrap: true, width: '20%' },
    { key: 'courseName', title: 'Name', width: '60%' },
    { key: 'creditHours', title: 'Credit Hours', nowrap: true, align: 'center', width: '20%', render: (value) => `${value} hrs` },
  ];

  return (
    <section className="acct-page">
      <article className="acct-card">
        <div className="acct-identity acct-identity--in-card">
          <div className="acct-identity__avatar" aria-hidden="true">{getInitials(name)}</div>
          <div className="acct-identity__copy slot-request__identity-copy">
            <div className="slot-request__name-row">
              <h3 className="acct-identity__name">{name}</h3>
              <StatusText tone={STATUS_TONES[meta.tone] || 'muted'}>{meta.label}</StatusText>
            </div>
            <p className="acct-identity__meta">{student.user?.email || student.studentId || '—'}</p>
          </div>
        </div>

        <div className="acct-tabs" role="tablist" aria-label="Plan sections">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              id={`plan-tab-${key}`}
              aria-selected={tab === key}
              aria-controls="plan-tabpanel"
              tabIndex={tab === key ? 0 : -1}
              className={`acct-tab${tab === key ? ' is-active' : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div id="plan-tabpanel" role="tabpanel" aria-labelledby={`plan-tab-${tab}`} className="acct-panel eh-financials__panel">
          {tab === 'plan' && (
            <dl className="acct-grid">
              <Field label="Student ID" value={student.studentId} />
              <Field label="Major" value={student.major} />
              <Field label="Current semester" value={student.currentSemester ? `Semester ${student.currentSemester}` : null} />
              <Field label="Advisor" value={advisorName(plan)} />
              <Field
                label="Remaining credits"
                value={plan.isDecisionRecord && !plan.hasSnapshot ? null : `${plan.totalRemainingCredits ?? 0} hrs · ${pluralize(terms.length, 'term')}`}
              />
              <Field label="Submitted at" value={plan.isDecisionRecord ? formatDateTime(plan.submittedAt) : formatDateTime(plan.submittedAt || plan.updatedAt)} />
              {plan.isDecisionRecord && <Field label="Decided at" value={formatDateTime(plan.decidedAt)} />}
              {plan.coordinatorResponse && (
                <>
                  <div className="slot-request__rule" role="separator" />
                  <Field label="Response note" value={plan.coordinatorResponse} wide />
                </>
              )}
            </dl>
          )}

          {tab === 'roadmap' && (
            <>
              {/* History icon: top right of the roadmap, the same icon and place as the Financials record's. A rejection
                  without a saved copy has nothing to show, so it has no history icon. */}
              {!(plan.isDecisionRecord && !plan.hasSnapshot) && (
                <button
                  type="button"
                  className={`icon-btn eh-financials__history-btn${terms.length > 0 ? ' plan-roadmap__history-btn' : ''}`}
                  title="View history"
                  aria-label="View the history of this plan"
                  onClick={() => setSearchParams({ view: 'history' })}
                >
                  <HistoryIcon />
                </button>
              )}
            {terms.length === 0 ? (
              <p className="eh-financials__empty">
                {plan.isDecisionRecord && !plan.hasSnapshot ? "The courses of this plan were not saved with the rejection." : 'This plan has no terms.'}
              </p>
            ) : (
              <div className="plan-roadmap">
                {terms.map((term) => {
                  const courses = term.courses || [];
                  const credits = term.totalCredits || courses.reduce((sum, c) => sum + (c.creditHours || 0), 0);
                  return (
                    <section key={`${term.termName}-${term.termSeason}`} className="plan-roadmap__term">
                      <div className="plan-roadmap__head">
                        <h4>{term.termName}</h4>
                        <span>{pluralize(courses.length, 'course')} · {pluralize(credits, 'credit')}</span>
                      </div>
                      <Table
                        columns={courseColumns}
                        data={courses.map((course, index) => ({
                          key: `${course.courseCode}-${index}`,
                          courseCode: course.courseCode,
                          courseName: `${course.course?.courseName || '—'}${course.isExitExam ? ' (exit exam)' : ''}`,
                          creditHours: course.creditHours || 0,
                        }))}
                        keyField="key"
                        emptyMessage="No courses in this term."
                      />
                    </section>
                  );
                })}
              </div>
            )}
            </>
          )}
        </div>

        {canDecide && (
          <div className="slot-request__decision slot-request__decision--in-card">
            {decisionError && <Notice variant="error">{decisionError}</Notice>}
            <label className="acct-label slot-request__note-label" htmlFor="plan-response-note">Response note</label>
            <textarea
              id="plan-response-note"
              className="slot-request__note"
              rows={3}
              maxLength={NOTE_LIMIT}
              value={note}
              disabled={saving}
              placeholder="Say why you are accepting or rejecting this plan"
              onChange={(event) => {
                setNote(event.target.value);
                if (decisionError) setDecisionError('');
              }}
            />
            <div className="slot-request__actions">
              <button
                type="button"
                className="slot-request__btn slot-request__btn--outline"
                disabled={saving}
                onClick={() => askToDecide('REJECTED')}
              >
                Reject
              </button>
              <button
                type="button"
                className="slot-request__btn slot-request__btn--primary"
                disabled={saving}
                onClick={() => askToDecide('ACCEPTED')}
              >
                Accept
              </button>
            </div>
          </div>
        )}
      </article>

      {pending && (
        <ConfirmDialog
          idPrefix="plan-decision"
          eyebrow="Graduation Plan"
          title={pending === 'ACCEPTED' ? 'Accept this plan?' : 'Reject this plan?'}
          description={
            pending === 'ACCEPTED'
              ? `Accepting confirms that ${name} can complete the remaining graduation requirements within one year. The student will be able to see the plan.`
              : `Rejecting returns the plan to ${advisorName(plan)} as a private draft that can be corrected and submitted again.`
          }
          tone={pending === 'ACCEPTED' ? 'primary' : 'danger'}
          confirmLabel={saving ? 'Saving…' : pending === 'ACCEPTED' ? 'Accept Plan' : 'Reject Plan'}
          busy={saving}
          onCancel={() => setPending(null)}
          onConfirm={confirmDecision}
        />
      )}
    </section>
  );
}
