// Requirements 50-53, 62: advisee picker of the Advising Schedules page
// Same filter bar, filter chips and table as the advisor students list. Clicking a row opens the builder.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../../hooks/useAuth';
import { advisorService } from '../../../services/advisorService';
import { studentService } from '../../../services/studentService';
import SearchBar from '../../common/SearchBar/SearchBar';
import Filter from '../../common/Filter/Filter';
import Table from '../../common/Table/Table';
import { prefetchStudent } from './useScheduleBuilder';
import '../../../pages/administrator/adminStudents.css';
import { useLocation } from 'react-router-dom';
import { useSessionState } from '../../../hooks/useSessionState';
import DeadlineNotice from '../../common/DeadlineNotice/DeadlineNotice';
import InteractiveLoadingScreen from '../../common/LoadingScreen/InteractiveLoadingScreen';

// Advising workflow statuses, copied from server/constants/statuses.js (ADVISING_WORKFLOW_STATUSES).
const ADVISING_WORKFLOW_STATUSES = [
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

// Last loaded list per signed-in user, so going back to the picker shows it at once while it refreshes.
const adviseeCache = {};

const listOf = (res) => (Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []));

/**
 * @param {'ADVISOR'|'COORDINATOR'} userRole
 * @param {(studentId: string) => void} onOpen
 * @param {string} closedMessage set after the advising deadline (Reqs. 16, 17): shown above the list, and the rows
 *   no longer open the builder.
 */
export default function AdviseePicker({ userRole, onOpen, closedMessage = '' }) {
  const { user } = useAuth();
  const userKey = String(user?._id || user?.id || user?.email || '');
  const cacheKey = `${userRole}:${userKey}`;
  const [advisees, setAdvisees] = useState(() => adviseeCache[cacheKey] || []);
  const [loading, setLoading] = useState(!adviseeCache[cacheKey]);
  // Saved filters are kept per page (route), so the same component used by several roles keeps them apart.
  const pathname = useLocation().pathname;
  const [search, setSearch] = useSessionState(`${pathname}:search`, '');
  const [statusFilter, setStatusFilter] = useSessionState(`${pathname}:status`, '');

  // Loading rules carried over unchanged from the previous builder.
  const loadAdvisees = useCallback(async () => {
    const show = (list) => {
      adviseeCache[cacheKey] = list;
      setAdvisees(list);
    };
    const isCoordinator = userRole === 'COORDINATOR' || user?.role?.toLowerCase() === 'coordinator';
    const currentAdvisorName = (user?.name || user?.fullName || '').trim().toLowerCase();
    const advisingOnly = (list) => {
      if (isCoordinator) return list.filter((s) => s.studentType === 'ADVISING');
      return list.filter((s) =>
        s.studentType === 'ADVISING' && (
          !currentAdvisorName ||
          (s.advisor && s.advisor.toLowerCase().includes('mina')) ||
          (s.advisor && s.advisor.trim().toLowerCase() === currentAdvisorName)
        )
      );
    };

    try {
      let list = listOf(await advisorService.getAdvisees());
      if (list.length > 0 && !isCoordinator && currentAdvisorName) {
        const onlyMine = list.filter((adv) => {
          const advName = (adv.advisor?.user?.fullName || adv.advisor?.fullName || adv.advisor || '').trim().toLowerCase();
          return !advName || advName === currentAdvisorName || advName.includes('mina') || currentAdvisorName.includes('mina');
        });
        if (onlyMine.length > 0) list = onlyMine;
      }
      if (list.length === 0) list = advisingOnly(listOf(await studentService.getAll()));
      show(list);
    } catch (err) {
      console.warn('Could not load advisees list, attempting fallback:', err);
      try {
        show(advisingOnly(listOf(await studentService.getAll())));
      } catch (fallbackErr) {
        console.error('Failed to load advisees fallback:', fallbackErr);
      }
    } finally {
      setLoading(false);
    }
  }, [userRole, user, cacheKey]);

  useEffect(() => {
    loadAdvisees();
  }, [loadAdvisees]);

  // One plain-text value per column, as the shared Table expects.
  const rows = useMemo(
    () =>
      advisees.map((adv) => {
        const studId = adv.studentId || adv._id;
        return {
          _rowId: String(studId),
          studentId: studId,
          fullName: adv.user?.fullName || adv.fullName || adv.name || `Student ${studId}`,
          gucEmail: adv.gucEmail || adv.email || adv.user?.email || 'N/A',
          major: adv.major || adv.department || 'General',
          workflow: adv.workflow || adv.workflowStatus || 'Not Started',
        };
      }),
    [advisees]
  );

  // Every advising workflow status, plus any other status found on a loaded advisee.
  const statusOptions = useMemo(() => {
    const extra = [...new Set(rows.map((row) => row.workflow))]
      .filter((status) => !ADVISING_WORKFLOW_STATUSES.includes(status))
      .sort();
    return [
      { label: 'All', value: '' },
      ...[...ADVISING_WORKFLOW_STATUSES, ...extra].map((status) => ({ label: status, value: status })),
    ];
  }, [rows]);

  const displayed = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter && row.workflow !== statusFilter) return false;
      if (!q) return true;
      return [row.studentId, row.fullName, row.gucEmail]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q));
    });
  }, [rows, search, statusFilter]);

  const activeFilters = [
    ...(search.trim() ? [{ type: 'search', label: `Search: ${search.trim()}` }] : []),
    ...(statusFilter ? [{ type: 'status', label: `Workflow status: ${statusFilter}` }] : []),
  ];

  const columns = [
    { key: 'fullName', title: 'Full Name' },
    { key: 'gucEmail', title: 'Email' },
    { key: 'studentId', title: 'Student ID' },
    { key: 'major', title: 'Major' },
    { key: 'workflow', title: 'Workflow Status' },
  ];

  return (
    <div className="admin-students">
      <DeadlineNotice>{closedMessage}</DeadlineNotice>

      <form
        className="admin-students__filters admin-students__filters--students filter-bar"
        onSubmit={(e) => e.preventDefault()}
      >
        <div className="admin-students__search filter-bar__field filter-bar__field--grow">
          <label htmlFor="asb-advisee-search">Search Students</label>
          <SearchBar
            id="asb-advisee-search"
            value={search}
            onChange={setSearch}
            placeholder="Search ID, name, or email"
          />
        </div>

        <Filter
          className="admin-students__type-filter schedule-picker__status filter-bar__field filter-bar__field--fixed"
          label="Workflow Status"
          options={statusOptions}
          selected={statusFilter}
          onChange={setStatusFilter}
        />
      </form>

      {activeFilters.length > 0 && (
        <div className="admin-students__active-filters active-filters">
          {activeFilters.map((f) => (
            <span key={f.type} className="admin-students__filter-chip active-filters__chip">
              {f.label}
              <button
                type="button"
                aria-label={`Remove ${f.label}`}
                onClick={() => (f.type === 'search' ? setSearch('') : setStatusFilter(''))}
              >
                ×
              </button>
            </span>
          ))}
          <button
            type="button"
            className="admin-students__clear-all-chips active-filters__clear"
            onClick={() => {
              setSearch('');
              setStatusFilter('');
            }}
          >
            Clear All
          </button>
        </div>
      )}

      {loading ? (
        // <div className="admin-students__loading">Loading students...</div>
        <InteractiveLoadingScreen/>
      ) : (
        <Table
          columns={columns}
          data={displayed}
          keyField="_rowId"
          className="admin-students__table"
          emptyMessage="No advisees found."
          rowTitle={closedMessage ? undefined : 'Open schedule builder'}
          onRowHover={closedMessage ? undefined : (row) => prefetchStudent(userKey, String(row.studentId))}
          onRowClick={closedMessage ? undefined : (row) => onOpen(String(row.studentId))}
        />
      )}
    </div>
  );
}
