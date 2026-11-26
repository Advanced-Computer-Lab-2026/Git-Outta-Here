import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { advisorService } from '../../services/advisorService';
import { studentService } from '../../services/studentService';
import { useAuth } from '../../hooks/useAuth';
import SearchBar from '../../components/common/SearchBar/SearchBar';
import Filter from '../../components/common/Filter/Filter';
import FilterDrawer, { FilterTrigger } from '../../components/common/FilterDrawer/FilterDrawer';
import Table from '../../components/common/Table/Table';
import StatusText, { workflowStatusTone } from '../../components/common/StatusText/StatusText';
import { useSessionState } from '../../hooks/useSessionState';
import '../administrator/adminStudents.css';

// Requirements 50-53: every advising student, whoever their advisor is. The list shows each student's advisor,
// workflow status; the search covers all students; the filters combine (Req. 52).
// A group with several choices matches any of them; different filters must all match.

const ADVISING_REASONS = [
  'Probation',
  'More than two failed courses in a season',
  'Unattended courses',
  'Undeclared CS or DMET major',
  'Transfer from another major/university',
];
// Advising workflow statuses (server/constants/statuses.js).
const SCHEDULE_STATUSES = [
  'Not Started',
  'Draft',
  'Ready for Student Review',
  'Change Request Pending',
  'Pending Approval',
  'Awaiting Payment Choice',
  'Deferred to Next Installment',
  'Ready to Process',
  'Processed',
  'Reopened',
];
const REQUEST_TYPES = [
  { value: 'SLOT_CHANGE', label: 'Slot change' },
  { value: 'EXTRA_HOURS', label: 'Extra hours' },
  { value: 'EXIT_EXAM', label: 'Exit exam' },
  { value: 'COURSE_REMOVAL', label: 'Course removal' },
];
const STANDINGS = [
  { value: 'GOOD_ACADEMIC_STANDING', label: 'Good Academic Standing' },
  { value: 'PROBATION', label: 'Probation' },
];

const DRAWER_KEYS = ['advisingReason', 'scheduleStatus', 'pendingRequest', 'academicStanding'];
const INITIAL_DRAWER = { advisingReason: [], scheduleStatus: [], pendingRequest: [], academicStanding: [] };
const INITIAL_MAIN = { major: '', advisor: '' };

const sameSelection = (a, b) => JSON.stringify([...(a || [])].sort()) === JSON.stringify([...(b || [])].sort());

export default function AdvisorStudentsPage() {
  const navigate = useNavigate();
  const { user } = useAuth() || {};
  const [searchParams] = useSearchParams();
  // "View all" on an advisor profile passes ?advisor=<id>; a sidebar visit has no parameter.
  const advisorParam = searchParams.get('advisor') || '';

  const [students, setStudents] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Search and applied filters are kept for this tab, so opening a student and coming back shows the same list.
  const [searchQuery, setSearchQuery] = useSessionState('students:advisor:search', '');
  const [main, setMain] = useSessionState('students:advisor:main', INITIAL_MAIN);
  const [drawer, setDrawer] = useSessionState('students:advisor:drawer-filters', INITIAL_DRAWER);
  const [draft, setDraft] = useState(drawer);
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    Promise.all([advisorService.getAdvisingStudents(), studentService.getAllAdvisors().catch(() => [])])
      .then(([list, advisorList]) => {
        if (!current) return;
        setStudents(Array.isArray(list) ? list : []);
        // Deactivated advisor accounts are not offered in the Advisor filter.
        setAdvisors((Array.isArray(advisorList) ? advisorList : [])
          .filter((a) => String(a.user?.status || '').toUpperCase() !== 'INACTIVE'));
      })
      .catch((err) => {
        if (current) setError(err.response?.data?.message || err.message || 'Could not load the advising students.');
      })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, []);

  // A link that names an advisor opens a fresh list for that advisor.
  useEffect(() => {
    if (!advisorParam) return;
    setMain({ ...INITIAL_MAIN, advisor: advisorParam });
    setDrawer(INITIAL_DRAWER);
    setDraft(INITIAL_DRAWER);
    setSearchQuery('');
  }, [advisorParam]); // eslint-disable-line react-hooks/exhaustive-deps

  // The signed-in advisor's own entry reads "(me)", so "My assigned students" is one pick (Req. 52).
  const advisorOptions = useMemo(() => {
    const myEmail = String(user?.email || '').toLowerCase();
    return [
      { label: 'All', value: '' },
      ...advisors.map((a) => {
        const name = a.user?.fullName || 'Unknown advisor';
        const isMe = myEmail && String(a.user?.email || '').toLowerCase() === myEmail;
        return { label: isMe ? `${name} (me)` : name, value: String(a._id) };
      }),
    ];
  }, [advisors, user]);

  const visible = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (q && ![s.studentID, s.studentName, s.gucEmail].some((v) => String(v || '').toLowerCase().includes(q))) return false;
      if (main.major && String(s.major || '').toUpperCase() !== main.major) return false;
      if (main.advisor && s.advisorId !== main.advisor) return false;
      if (drawer.advisingReason.length && !drawer.advisingReason.includes(s.advisingReason)) return false;
      if (drawer.scheduleStatus.length && !drawer.scheduleStatus.includes(s.workflow)) return false;
      if (drawer.academicStanding.length && !drawer.academicStanding.includes(s.academicStanding)) return false;
      if (drawer.pendingRequest.length && !drawer.pendingRequest.some((t) => (s.pendingRequestTypes || []).includes(t))) return false;
      return true;
    });
  }, [students, searchQuery, main, drawer]);

  const groups = [
    { key: 'advisingReason', label: 'Advising Reason', options: ADVISING_REASONS.map((v) => ({ label: v, value: v })) },
    { key: 'scheduleStatus', label: 'Schedule Status', options: SCHEDULE_STATUSES.map((v) => ({ label: v, value: v })) },
    { key: 'pendingRequest', label: 'Pending Request', options: REQUEST_TYPES.map((t) => ({ label: t.label, value: t.value })) },
    { key: 'academicStanding', label: 'Academic Standing', options: STANDINGS.map((t) => ({ label: t.label, value: t.value })) },
  ];
  const labelOf = (key, value) => groups.find((g) => g.key === key)?.options.find((o) => o.value === value)?.label || value;

  const toggleDraft = (key, value) => {
    setDraft((prev) => {
      const list = prev[key] || [];
      return { ...prev, [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] };
    });
  };
  const applyDrawer = () => {
    setDrawer({ ...draft });
    setIsFilterPanelOpen(false);
  };
  // Closing without applying discards the draft and goes back to the applied filters.
  const closeDrawer = () => {
    setIsFilterPanelOpen(false);
    setDraft(drawer);
  };
  const clearAll = () => {
    setSearchQuery('');
    setMain(INITIAL_MAIN);
    setDrawer(INITIAL_DRAWER);
    setDraft(INITIAL_DRAWER);
  };
  const removeChip = (type, value) => {
    if (type === 'search') setSearchQuery('');
    else if (type === 'major' || type === 'advisor') setMain((prev) => ({ ...prev, [type]: '' }));
    else {
      const next = { ...drawer, [type]: drawer[type].filter((v) => v !== value) };
      setDrawer(next);
      setDraft(next);
    }
  };

  const chips = [
    ...(searchQuery.trim() ? [{ type: 'search', label: `Search: ${searchQuery.trim()}` }] : []),
    ...(main.major ? [{ type: 'major', label: `Major: ${main.major}` }] : []),
    ...(main.advisor ? [{ type: 'advisor', label: `Advisor: ${advisorOptions.find((o) => o.value === main.advisor)?.label || 'Selected advisor'}` }] : []),
    ...DRAWER_KEYS.flatMap((key) =>
      drawer[key].map((value) => ({ type: key, value, label: `${groups.find((g) => g.key === key).label}: ${labelOf(key, value)}` }))
    ),
  ];
  const drawerCount = DRAWER_KEYS.reduce((sum, key) => sum + drawer[key].length, 0);
  const drawerDirty = DRAWER_KEYS.some((key) => !sameSelection(draft[key], drawer[key]));

  const columns = [
    { key: 'studentName', title: 'Full Name', render: (v) => v || 'N/A' },
    { key: 'gucEmail', title: 'Email', nowrap: true },
    { key: 'studentID', title: 'Student ID', nowrap: true },
    { key: 'major', title: 'Major', nowrap: true, render: (v) => v || 'N/A' },
    { key: 'advisor', title: 'Assigned Advisor', nowrap: true, render: (v) => (v && v !== 'Unassigned' ? v : 'Not Assigned') },
    { key: 'workflow', title: 'Workflow Status', nowrap: true, render: (v) => <StatusText tone={workflowStatusTone(v || 'Not Started')}>{v || 'Not Started'}</StatusText> },
  ];

  return (
    <div className="admin-students">
      <div className="admin-students__filters admin-students__filters--students filter-bar">
        <div className="admin-students__search filter-bar__field filter-bar__field--grow">
          <label htmlFor="advisor-student-search">Search Students</label>
          <SearchBar id="advisor-student-search" value={searchQuery} onChange={setSearchQuery} placeholder="Search ID, name, or email" />
        </div>
        <Filter
          className="admin-students__major-filter filter-bar__field filter-bar__field--fixed"
          label="Major"
          options={[{ label: 'All', value: '' }, { label: 'CS', value: 'CS' }, { label: 'DMET', value: 'DMET' }]}
          selected={main.major}
          onChange={(value) => setMain((prev) => ({ ...prev, major: value }))}
        />
        <Filter
          className="admin-students__type-filter filter-bar__field filter-bar__field--fixed"
          label="Advisor"
          options={advisorOptions}
          selected={main.advisor}
          onChange={(value) => setMain((prev) => ({ ...prev, advisor: value }))}
        />
        <div className="admin-students__filter-actions filter-bar__actions">
          <FilterTrigger count={drawerCount} onClick={() => { setDraft(drawer); setIsFilterPanelOpen(true); }} />
        </div>
      </div>

      {chips.length > 0 && (
        <div className="admin-students__active-filters active-filters">
          {chips.map((chip) => (
            <span key={`${chip.type}-${chip.value || chip.label}`} className="admin-students__filter-chip active-filters__chip">
              {chip.label}
              <button type="button" aria-label={`Remove ${chip.label}`} onClick={() => removeChip(chip.type, chip.value)}>×</button>
            </span>
          ))}
          <button type="button" className="admin-students__clear-all-chips active-filters__clear" onClick={clearAll}>Clear All</button>
        </div>
      )}

      <FilterDrawer
        isOpen={isFilterPanelOpen}
        onClose={closeDrawer}
        groups={groups}
        selected={draft}
        onToggle={toggleDraft}
        onApply={applyDrawer}
        onClear={() => setDraft(INITIAL_DRAWER)}
        canApply={drawerDirty}
      />

      {error ? (
        <div className="admin-students__error" role="alert">{error}</div>
      ) : loading ? (
        <div className="admin-students__loading">Loading students...</div>
      ) : (
        <Table
          columns={columns}
          data={visible}
          keyField="studentID"
          className="admin-students__table"
          onRowClick={(row) => navigate(`/advisor/students/${encodeURIComponent(row.studentID)}`)}
        />
      )}
    </div>
  );
}
