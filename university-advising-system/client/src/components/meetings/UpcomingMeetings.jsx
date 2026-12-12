// Requirements: 150, 151 — my coming meetings, shown on the first tab of Office Hours

import React, { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../common/Table/Table';
import { meetingService } from '../../services/meetingService';
import { MODE_LABELS, STACKED_WIDTHS, formatDay, formatRange, formatWhen, withWidths } from '../../utils/meetingFormat';
import { LoadState, useLoad } from './LoadState';
import useMeetingActions from './MeetingActions';

/** My scheduled meetings that have not started, the nearest first. */
export function useUpcomingMeetings() {
  const load = useCallback(() => meetingService.list(), []);
  const { data, error, reload } = useLoad(load, 'Your meetings could not be loaded.');
  const meetings = (data || [])
    .filter((m) => m.status === 'Scheduled' && new Date(m.startsAt).getTime() > Date.now())
    .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));
  return { meetings, error, reload };
}

/**
 * The section above the times of the tab; nothing is shown while there is no coming meeting. onChanged lets the tab
 * read its times again, since cancelling or switching a meeting changes them.
 */
export default function UpcomingMeetings({ upcoming, basePath, onChanged }) {
  const navigate = useNavigate();
  const { meetings, error, reload } = upcoming;
  const { column: actions, dialogs } = useMeetingActions(basePath, () => { reload(); onChanged?.(); });

  if (error) return <LoadState error={error} reload={reload} label="your meetings" />;
  if (!meetings.length) return null;

  const columns = [
    { key: 'startsAt', title: 'Date', nowrap: true, render: (value) => formatDay(value) },
    { key: 'time', title: 'Time', nowrap: true, render: (_, m) => formatRange(m.startsAt, m.endsAt) },
    { key: 'withName', title: 'With' },
    { key: 'mode', title: 'Mode', nowrap: true, render: (value) => MODE_LABELS[value] },
    { key: 'location', title: 'Location', render: (value, m) => (m.mode === 'online' ? 'Google Meet' : value || '—') },
    actions,
  ];
  return (
    <section className="meetings__section" aria-label="Upcoming meetings">
      <h3 className="meetings__heading">Upcoming meetings</h3>
      <Table
        columns={withWidths(columns, STACKED_WIDTHS)}
        data={meetings}
        onRowClick={(m) => navigate(`${basePath}/office-hours/${m.id}`)}
        rowTitle={(m) => `Open the meeting of ${formatWhen(m.startsAt, m.endsAt)}`}
      />
      {dialogs}
    </section>
  );
}
