// Requirements: 151, 154, 155 — the list of upcoming and past meetings

import React, { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../common/Table/Table';
import StatusText from '../common/StatusText/StatusText';
import FilterDrawer, { FilterTrigger } from '../common/FilterDrawer/FilterDrawer';
import { useSessionState } from '../../hooks/useSessionState';
import { meetingService } from '../../services/meetingService';
import { MODE_LABELS, STATUS_TONES, formatDay, formatRange, formatWhen } from '../../utils/meetingFormat';
import { formatDate } from '../../services/advisorFeedbackService';
import { LoadState, useLoad } from './LoadState';
import useMeetingActions from './MeetingActions';
import { TYPE_LABELS, WAITING_STATUS, useReportMeetings } from './reportMeetings';

const asOptions = (labels) => Object.entries(labels).map(([value, label]) => ({ value, label }));
const GROUPS = [
  { key: 'when', label: 'When', options: asOptions({ upcoming: 'Upcoming', past: 'Past' }) },
  { key: 'status', label: 'Status', options: Object.keys(STATUS_TONES).map((value) => ({ value, label: value })) },
  { key: 'mode', label: 'Mode', options: asOptions(MODE_LABELS) },
];
// Office hours or Report (a meeting the Coordinator asked for about a problem report); only on My Meetings
const TYPE_GROUP = { key: 'type', label: 'Type', options: asOptions(TYPE_LABELS) };
const EMPTY = { when: '', status: '', mode: '', advisor: '', type: '' };
const asDraft = (applied) => Object.fromEntries(Object.keys(EMPTY).map((key) => [key, applied[key] ? [applied[key]] : []]));

/** scope: 'mine' | 'students' (the coordinator's read-only view of every student meeting). */
export default function MeetingsTab({ basePath, role, scope = 'mine' }) {
  const navigate = useNavigate();
  const load = useCallback(() => meetingService.list(scope), [scope]);
  const { byOfficeMeeting, waiting } = useReportMeetings(scope === 'mine' ? role : null);
  const typeOf = (m) => (m.waiting || (scope === 'mine' && byOfficeMeeting.has(String(m.id))) ? 'report' : 'office_hours');
  const showWaiting = scope === 'mine' && role === 'coordinator';
  const { data, error, reload } = useLoad(load, 'The meetings could not be loaded.');
  const [search, setSearch] = useSessionState(`${basePath}:meetings:${scope}:search`, '');
  const [filters, setFilters] = useSessionState(`${basePath}:meetings:${scope}:filters`, EMPTY);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => asDraft(EMPTY));
  const { column: actions, dialogs } = useMeetingActions(basePath, reload);

  if (!data) return <LoadState error={error} reload={reload} label="meetings" />;

  // The coordinator's view of all student meetings can also be narrowed to one advisor.
  const advisors = [...new Map(data.map((m) => [m.host.id, m.host.name]))].sort((a, b) => a[1].localeCompare(b[1]));
  // My Meetings adds Type, and for the Coordinator a Waiting for time status
  const groups = scope === 'students'
    ? [...GROUPS, { key: 'advisor', label: 'Advisor', options: advisors.map(([value, label]) => ({ value, label })) }]
    : [...GROUPS.map((g) => (g.key === 'status' && showWaiting ? { ...g, options: [{ value: WAITING_STATUS, label: WAITING_STATUS }, ...g.options] } : g)), TYPE_GROUP];

  const now = Date.now();
  // A waiting request has no time yet: it counts as upcoming and sits at the top
  const upcoming = (m) => m.waiting || new Date(m.startsAt).getTime() > now;
  const term = search.trim().toLowerCase();
  // The Coordinator's requests the advisor or student has not picked a time for yet (Reqs. 160, 161); they open the
  // advisor feedback meeting details, as they have no office hour meeting until a time is picked
  const waitingRows = showWaiting ? waiting.map((w) => ({
    id: `waiting-${w.id}`,
    waiting: true,
    requestedAt: w.requestedAt,
    withName: w.participant?.name || '',
    host: { name: '' },
    guest: { name: w.participant?.name || '' },
    mode: null,
    displayStatus: WAITING_STATUS,
    target: `/coordinator/meetings/${w.advisor.id}/${w.id}`,
  })) : [];
  const visible = [...waitingRows, ...data]
    .filter((m) => (!filters.when || (filters.when === 'upcoming') === upcoming(m))
      && (!filters.status || m.displayStatus === filters.status)
      && (!filters.mode || m.mode === filters.mode)
      && (!filters.advisor || m.host.id === filters.advisor)
      && (!filters.type || typeOf(m) === filters.type)
      && (!term || [m.host.name, m.guest.name, m.guest.studentId].some((v) => String(v || '').toLowerCase().includes(term))))
    // Upcoming meetings first, the nearest at the top; then the past, the latest at the top.
    .sort((a, b) => {
      if (a.waiting || b.waiting) return (b.waiting ? 1 : 0) - (a.waiting ? 1 : 0);
      if (upcoming(a) !== upcoming(b)) return upcoming(a) ? -1 : 1;
      return (upcoming(a) ? 1 : -1) * (new Date(a.startsAt) - new Date(b.startsAt));
    });

  const active = groups.filter(({ key }) => filters[key]);
  const count = active.length + (term ? 1 : 0);
  const canApply = groups.some(({ key }) => (draft[key][0] || '') !== (filters[key] || ''));
  const clearAll = () => {
    setSearch('');
    setFilters(EMPTY);
    setDraft(asDraft(EMPTY));
  };

  const columns = [
    { key: 'startsAt', title: 'Date', nowrap: true, render: (value, m) => (m.waiting ? 'No time yet' : formatDay(value)) },
    { key: 'time', title: 'Time', nowrap: true, render: (_, m) => (m.waiting ? <span className="meetings__sub">Requested on {formatDate(m.requestedAt)}</span> : formatRange(m.startsAt, m.endsAt)) },
    ...(scope === 'students'
      ? [
        { key: 'guest', title: 'Student', render: (guest) => <>{guest.name}<span className="meetings__sub">{guest.studentId}</span></> },
        { key: 'host', title: 'Advisor', render: (host) => host.name },
      ]
      : [
        { key: 'withName', title: 'With' },
        { key: 'type', title: 'Type', nowrap: true, render: (_, m) => TYPE_LABELS[typeOf(m)] },
      ]),
    { key: 'mode', title: 'Mode', nowrap: true, render: (mode) => (mode ? MODE_LABELS[mode] : '—') },
    {
      key: 'displayStatus',
      title: 'Status',
      nowrap: true,
      render: (status) => <StatusText tone={status === WAITING_STATUS ? 'pending' : STATUS_TONES[status]}>{status}</StatusText>,
    },
    // The coordinator only reads other people's meetings.
    ...(scope === 'students' ? [] : [actions]),
  ];

  return (
    <>
      <section className="filter-bar" aria-label="Meeting filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor={`meeting-search-${scope}`}>Search</label>
          <input id={`meeting-search-${scope}`} type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name or student ID" autoComplete="off" />
        </div>
        <div className="filter-bar__actions">
          <FilterTrigger count={count} onClick={() => { setDraft(asDraft(filters)); setOpen(true); }} />
        </div>
      </section>
      <FilterDrawer
        isOpen={open}
        onClose={() => setOpen(false)}
        groups={groups}
        selected={draft}
        onToggle={(key, value) => setDraft((current) => ({ ...current, [key]: current[key].includes(value) ? [] : [value] }))}
        onApply={() => { setFilters(Object.fromEntries(Object.keys(EMPTY).map((key) => [key, draft[key][0] || '']))); setOpen(false); }}
        onClear={() => setDraft(asDraft(EMPTY))}
        canApply={canApply}
      />
      {count > 0 && (
        <div className="active-filters" aria-label="Active filters">
          {term && (
            <span className="active-filters__chip">
              Search: {search.trim()}
              <button type="button" aria-label="Remove search" onClick={() => setSearch('')}>×</button>
            </span>
          )}
          {active.map((group) => (
            <span key={group.key} className="active-filters__chip">
              {group.label}: {group.options.find((option) => option.value === filters[group.key])?.label}
              <button type="button" aria-label={`Remove ${group.label} filter`} onClick={() => setFilters({ ...filters, [group.key]: '' })}>×</button>
            </span>
          ))}
          <button type="button" className="active-filters__clear" onClick={clearAll}>Clear All</button>
        </div>
      )}
      <Table
        columns={columns}
        data={visible}
        emptyMessage={count ? 'No meetings match the current search and filters.' : 'No meetings yet. Booked meetings appear here.'}
        onRowClick={(m) => navigate(m.target || `${basePath}/office-hours/${m.id}`)}
        rowTitle={(m) => (m.waiting ? `Open the meeting request with ${m.withName}` : `Open the meeting of ${formatWhen(m.startsAt, m.endsAt)}`)}
      />
      {dialogs}
    </>
  );
}
