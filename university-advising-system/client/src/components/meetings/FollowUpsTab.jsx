// Requirements: 155 — the follow-up actions assigned to a student

import React from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../common/Table/Table';
import StatusText from '../common/StatusText/StatusText';
import { meetingService } from '../../services/meetingService';
import { formatDay } from '../../utils/meetingFormat';
import { LoadState, useLoad } from './LoadState';

export default function FollowUpsTab({ basePath }) {
  const navigate = useNavigate();
  const { data, error, reload } = useLoad(meetingService.getFollowUps, 'Your follow-up actions could not be loaded.');
  if (!data) return <LoadState error={error} reload={reload} label="follow-up actions" />;

  // Open actions first, the earliest due date at the top.
  const rows = [...data].sort((a, b) => (a.status === b.status
    ? String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999'))
    : a.status === 'Open' ? -1 : 1));

  const columns = [
    { key: 'text', title: 'Follow-up action', minWidth: 220 },
    { key: 'dueDate', title: 'Due', nowrap: true, render: (value) => (value ? formatDay(`${value}T12:00:00Z`) : '—') },
    { key: 'withName', title: 'From' },
    { key: 'meetingStartsAt', title: 'Meeting', nowrap: true, render: (value) => formatDay(value) },
    { key: 'status', title: 'Status', nowrap: true, render: (value) => <StatusText tone={value === 'Done' ? 'active' : 'pending'}>{value}</StatusText> },
  ];

  return (
    <div className="meetings__followup-table">
      <Table
        columns={columns}
        data={rows}
        emptyMessage="You have no follow-up actions. Your advisor adds them after a meeting."
        onRowClick={(row) => navigate(`${basePath}/office-hours/${row.meetingId}`)}
        rowTitle="Open the meeting"
      />
    </div>
  );
}
