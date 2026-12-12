// Requirements: 155, 184, 185, 189 — the follow-up actions assigned to me and those I review

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../common/Table/Table';
import StatusText from '../common/StatusText/StatusText';
import { meetingService } from '../../services/meetingService';
import { FOLLOW_UP_TONES, formatDay, withWidths } from '../../utils/meetingFormat';

// The advisor's two tables sit one under the other, so they share their column widths.
const FOLLOW_UP_WIDTHS = ['38%', '22%', '14%', '14%', '12%'];
import { LoadState, useLoad } from './LoadState';
import FollowUpDialog, { FollowUpDetails, followUpButtons } from './FollowUpActions';

// What needs me first: my own work when I was assigned it, the submissions when I review.
const ASSIGNED_ORDER = ['Open', 'Needs Meeting', 'Under Review', 'Completed', 'Rejected'];
const REVIEW_ORDER = ['Under Review', 'Needs Meeting', 'Open', 'Completed', 'Rejected'];

/** By status, then the longest-waiting submission, then the earliest due date. */
const sorted = (rows, order) => [...rows].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status)
  || (a.status === 'Under Review' ? String(a.submittedAt).localeCompare(String(b.submittedAt)) : 0)
  || String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')));

export default function FollowUpsTab({ basePath, role }) {
  const navigate = useNavigate();
  const { data, error, reload } = useLoad(meetingService.getFollowUps, 'The follow-up actions could not be loaded.');
  const [target, setTarget] = useState(null);
  if (!data) return <LoadState error={error} reload={reload} label="follow-up actions" />;

  const act = (kind, item) => setTarget({ kind, item, meetingId: item.meetingId });

  const table = (rows, { reviewing, person, emptyMessage }) => (
    <Table
      columns={withWidths([
        { key: 'text', title: 'Follow-up action', minWidth: 160, render: (value, item) => <>{value}<FollowUpDetails item={item} /></> },
        {
          key: 'withName',
          title: person,
          minWidth: 120,
          // The meeting the action came from sits under the name, so the icons stay on screen.
          render: (value, item) => <>{value}<span className="meetings__sub">Met {formatDay(item.meetingStartsAt)}</span></>,
        },
        { key: 'dueDate', title: 'Due', minWidth: 90, render: (value) => (value ? formatDay(`${value}T12:00:00Z`) : '—') },
        { key: 'status', title: 'Status', nowrap: true, render: (value) => <StatusText tone={FOLLOW_UP_TONES[value]}>{value}</StatusText> },
        {
          key: 'actions',
          title: 'Actions',
          nowrap: true,
          render: (_, item) => followUpButtons(item, { canSubmit: !reviewing, canReview: reviewing, onAct: act }) || '—',
        },
      ], FOLLOW_UP_WIDTHS)}
      data={rows}
      emptyMessage={emptyMessage}
      onRowClick={(row) => navigate(`${basePath}/office-hours/${row.meetingId}?tab=follow-ups`)}
      rowTitle="Open the meeting"
    />
  );

  const mine = () => table(sorted(data.assigned, ASSIGNED_ORDER), {
    reviewing: false,
    person: 'From',
    emptyMessage: `You have no follow-up actions. ${role === 'advisor' ? 'The coordinator' : 'Your advisor'} adds them after a meeting.`,
  });
  const review = () => table(sorted(data.toReview, REVIEW_ORDER), {
    reviewing: true,
    person: role === 'advisor' ? 'Student' : 'Advisor',
    emptyMessage: 'No follow-up actions to review. Add them to the record of a meeting.',
  });

  // An advisor has both sides: their students' actions, and those a coordinator gave them.
  const both = role === 'advisor';

  return (
    <div className="meetings__followup-table">
      {both ? (
        <>
          <section className="meetings__section" aria-label="Assigned to me">
            <h3 className="meetings__heading">Assigned to me</h3>
            {mine()}
          </section>
          <section className="meetings__section" aria-label="From my students">
            <h3 className="meetings__heading">From my students</h3>
            {review()}
          </section>
        </>
      ) : (role === 'student' ? mine() : review())}
      {target && <FollowUpDialog target={target} onClose={() => setTarget(null)} onDone={() => { setTarget(null); reload(); }} />}
    </div>
  );
}
