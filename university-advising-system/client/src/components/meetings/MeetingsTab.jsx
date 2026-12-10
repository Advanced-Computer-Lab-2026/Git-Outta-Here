// Requirements: 151, 154, 155 — the list of upcoming and past meetings

import React, { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../common/Table/Table';
import StatusText from '../common/StatusText/StatusText';
import FilterDrawer, { FilterTrigger } from '../common/FilterDrawer/FilterDrawer';
import { useSessionState } from '../../hooks/useSessionState';
import { meetingService } from '../../services/meetingService';
import { MODE_LABELS, STATUS_TONES, formatDay, formatRange, formatWhen } from '../../utils/meetingFormat';
import { LoadState, useLoad } from './LoadState';
import useMeetingActions from './MeetingActions';

const asOptions = (labels) => Object.entries(labels).map(([value, label]) => ({ value, label }));
const GROUPS = [
  { key: 'when', label: 'When', options: asOptions({ upcoming: 'Upcoming', past: 'Past' }) },
  { key: 'status', label: 'Status', options: Object.keys(STATUS_TONES).map((value) => ({ value, label: value })) },
  { key: 'mode', label: 'Mode', options: asOptions(MODE_LABELS) },
];
const EMPTY = { when: '', status: '', mode: '', advisor: '' };
const asDraft = (applied) => Object.fromEntries(Object.keys(EMPTY).map((key) => [key, applied[key] ? [applied[key]] : []]));

/** scope: 'mine' | 'students' (the coordinator's read-only view of every student meeting). */
export default function MeetingsTab({ basePath, scope = 'mine' }) {
  const navigate = useNavigate();
  const load = useCallback(() => meetingService.list(scope), [scope]);
  const { data, error, reload } = useLoad(load, 'The meetings could not be loaded.');
  const [search, setSearch] = useSessionState(`${basePath}:meetings:${scope}:search`, '');
  const [filters, setFilters] = useSessionState(`${basePath}:meetings:${scope}:filters`, EMPTY);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => asDraft(EMPTY));
  const { column: actions, dialogs } = useMeetingActions(basePath, reload);

  if (!data) return <LoadState error={error} reload={reload} label="meetings" />;

  // The coordinator's view of all student meetings can also be narrowed to one advisor.
  const advisors = [...new Map(data.map((m) => [m.host.id, m.host.name]))].sort((a, b) => a[1].localeCompare(b[1]));
  const groups = scope === 'students'
    ? [...GROUPS, { key: 'advisor', label: 'Advisor', options: advisors.map(([value, label]) => ({ value, label })) }]
    : GROUPS;

  const now = Date.now();
  const upcoming = (m) => new Date(m.startsAt).getTime() > now;
  const term = search.trim().toLowerCase();
  const visible = data
    .filter((m) => (!filters.when || (filters.when === 'upcoming') === upcoming(m))
      && (!filters.status || m.displayStatus === filters.status)
      && (!filters.mode || m.mode === filters.mode)
      && (!filters.advisor || m.host.id === filters.advisor)
      && (!term || [m.host.name, m.guest.name, m.guest.studentId].some((v) => String(v || '').toLowerCase().includes(term))))
    // Upcoming meetings first, the nearest at the top; then the past, the latest at the top.
    .sort((a, b) => {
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
    { key: 'startsAt', title: 'Date', nowrap: true, render: (value) => formatDay(value) },
    { key: 'time', title: 'Time', nowrap: true, render: (_, m) => formatRange(m.startsAt, m.endsAt) },
    ...(scope === 'students'
      ? [
        { key: 'guest', title: 'Student', render: (guest) => <>{guest.name}<span className="meetings__sub">{guest.studentId}</span></> },
        { key: 'host', title: 'Advisor', render: (host) => host.name },
      ]
      : [{ key: 'withName', title: 'With' }]),
    { key: 'mode', title: 'Mode', nowrap: true, render: (mode) => MODE_LABELS[mode] },
    {
      key: 'displayStatus',
      title: 'Status',
      nowrap: true,
      render: (status) => <StatusText tone={STATUS_TONES[status]}>{status}</StatusText>,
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
        onRowClick={(m) => navigate(`${basePath}/office-hours/${m.id}`)}
        rowTitle={(m) => `Open the meeting of ${formatWhen(m.startsAt, m.endsAt)}`}
      />
      {dialogs}
    </>
  );
}
