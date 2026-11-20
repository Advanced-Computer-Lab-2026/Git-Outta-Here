import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { PageHeading, Notice, StateBlock, PillButton } from '../../components/administrator/ui';
import Table from '../../components/common/Table/Table';
import Modal from '../../components/common/Modal/Modal';
import MandatoryRemovalStatus from '../../components/common/MandatoryRemoval/MandatoryRemovalStatus';
import StudentFilterDrawer, { StudentFilterTrigger } from '../../components/common/StudentFilters/StudentFilterDrawer';
import '../../components/common/StudentFilters/StudentFilterDrawer.css';
import { mandatoryCourseService } from '../../services/mandatoryCourseService';
import '../../components/common/SlotChangeRequests/slotChangeRequests.css';
import '../../pages/administrator/adminStudents.css';
import '../../pages/administrator/adminCourses.css';

const STATUSES = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
];

const REMOVAL_REASONS = {
  FIRST_MAKEUP: {
    label: 'First makeup eligibility',
    description: 'Incorrect mandatory designation — student is eligible for a first makeup. Students always receive a first makeup opportunity before a course is enforced as mandatory repeat.',
  },
  SECOND_MAKEUP: {
    label: 'Second makeup eligibility',
    description: 'Second makeup eligibility — Available only when the student has one or two failed courses in semesters 1–6.',
  },
  INCORRECT_DESIGNATION: {
    label: 'Incorrect mandatory designation',
    description: 'Course was flagged as mandatory in error and does not belong to the mandatory curriculum requirements.',
  },
  HOURS_EXCEEDED: {
    label: 'Completed more than 157 hours',
    description: 'Deferral because the student has already exceeded 157 completed credit hours.',
  },
  RESTRICTED_PAIR: {
    label: 'Restricted pair deferral',
    description: 'Deferral to avoid taking restricted pairs of CS, Math, or Physics courses in the same term.',
  },
};

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function DetailItem({ label, value }) {
  return (
    <div className="admin-courses__detail">
      <dt style={{ color: '#737373', fontSize: '12px', fontWeight: 550, marginBottom: '3px' }}>{label}</dt>
      <dd style={{ margin: 0, color: '#171717', fontSize: '14px', fontWeight: 600 }}>{value ?? '—'}</dd>
    </div>
  );
}

export default function MandatoryRemovalRequestsPage({
  service = mandatoryCourseService,
}) {
  const { requestId } = useParams();

  const [requests, setRequests] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters — search + status + advisor + submission date
  const [search, setSearch] = useState('');
  // A status in the URL (for example ?status=pending from the coordinator profile) pre-selects the filter.
  const [searchParams] = useSearchParams();
  const statusParam = searchParams.get('status') || '';
  const matchStatus = (value) =>
    STATUSES.find((s) => s.value.toLowerCase() === value.toLowerCase())?.value || '';
  const [status, setStatus] = useState(() => matchStatus(statusParam));
  useEffect(() => {
    setStatus(matchStatus(statusParam));
  }, [statusParam]); // eslint-disable-line react-hooks/exhaustive-deps
  const [advisor, setAdvisor] = useState('');
  const [date, setDate] = useState('');
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState({ advisor: [], status: [], date: [] });

  // Modal state for viewing details & making decisions
  const [activeModalRequest, setActiveModalRequest] = useState(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [responseNote, setResponseNote] = useState('');
  const [deciding, setDeciding] = useState('');
  const [decisionError, setDecisionError] = useState(null);

  // Load advisors directory for filter dropdown
  useEffect(() => {
    let cancelled = false;
    service.getAdvisors()
      .then((data) => {
        if (!cancelled) setAdvisors(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        console.error('Failed to load advisors for filter dropdown', err);
      });
    return () => { cancelled = true; };
  }, [service]);

  const fetchRequests = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {};
      if (search.trim()) params.q = search.trim();
      if (status) params.status = status;
      if (advisor) params.advisorId = advisor;
      if (date) params.date = date;

      const res = await service.getMandatoryRemovalRequests(params);
      const list = Array.isArray(res) ? res : (res?.items || []);

      const normalizedList = list.map((item) => ({
        ...item,
        id: String(item.id || item._id),
      }));

      // Pending first, then newest submission
      const sorted = [...normalizedList].sort((a, b) => {
        const isAPending = a.status === 'PENDING' || a.status === 'Pending';
        const isBPending = b.status === 'PENDING' || b.status === 'Pending';
        if (isAPending && !isBPending) return -1;
        if (!isAPending && isBPending) return 1;
        return new Date(b.submittedAt) - new Date(a.submittedAt);
      });
      setRequests(sorted);
      return sorted;
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load mandatory course removal requests.');
      return [];
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, status, advisor, date]);

  // Open details modal if requestId param is present in URL
  useEffect(() => {
    if (requestId) {
      openDetailsModalById(requestId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestId]);

  const openDetailsModalById = async (id) => {
    setModalLoading(true);
    setDecisionError(null);
    try {
      const full = await service.getMandatoryRemovalRequest(id);
      if (full) {
        setActiveModalRequest(full);
        setResponseNote(full.responseNote || '');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load request details.');
    } finally {
      setModalLoading(false);
    }
  };

  const openDetailsModal = async (req) => {
    setActiveModalRequest(req);
    setResponseNote(req.responseNote || '');
    setDecisionError(null);
    setDeciding('');

    try {
      const full = await service.getMandatoryRemovalRequest(req.id || req._id);
      if (full) {
        setActiveModalRequest(full);
        if (full.responseNote) {
          setResponseNote(full.responseNote);
        }
      }
    } catch (err) {
      console.error('Failed to load fresh request details', err);
    }
  };

  const handleDecision = async (decision) => {
    if (!responseNote || !responseNote.trim()) {
      setDecisionError('A response note is required before approving or rejecting this request.');
      return;
    }

    setDeciding(decision);
    setDecisionError(null);
    try {
      const targetId = activeModalRequest.id || activeModalRequest._id;
      await service.respondToMandatoryRemoval(targetId, {
        status: decision,
        note: responseNote.trim(),
      });
      // Refresh list in background
      await fetchRequests();
      // Update modal request state
      setActiveModalRequest((prev) => (prev ? {
        ...prev,
        status: decision,
        responseNote: responseNote.trim(),
        respondedAt: new Date().toISOString(),
      } : null));
    } catch (err) {
      setDecisionError(err.response?.data?.message || `Could not ${decision.toLowerCase()} the request.`);
    } finally {
      setDeciding('');
    }
  };

  const hasFilters = Boolean(search || status || advisor || date);

  const activeFilterCount = (search.trim() ? 1 : 0) + (Boolean(status) ? 1 : 0) + (Boolean(advisor) ? 1 : 0) + (Boolean(date) ? 1 : 0);

  const advisorOptions = useMemo(
    () => advisors.map((a) => ({
      value: a._id,
      label: a.user?.fullName || a.user?.email || a.name || 'Advisor',
    })),
    [advisors]
  );

  const clearFilters = () => {
    setSearch('');
    setStatus('');
    setAdvisor('');
    setDate('');
    setDraftFilters({ advisor: [], status: [], date: [] });
  };

  const dateOptions = useMemo(() => {
    const seen = new Set();
    const options = [{ label: 'Any submission date', value: '' }];
    (requests || []).forEach((req) => {
      const raw = req.submittedAt || req.createdAt;
      if (!raw) return;
      const value = String(raw).slice(0, 10);
      if (value && !seen.has(value)) {
        seen.add(value);
        options.push({ label: formatDate(value), value });
      }
    });
    return options;
  }, [requests]);

  const filterGroups = [
    ...(advisorOptions.length
      ? [
          {
            key: 'advisor',
            label: 'Advisor',
            options: advisorOptions.map((a) => ({ label: a.label, value: a.value })),
          },
        ]
      : []),
    {
      key: 'status',
      label: 'Status',
      options: STATUSES.map((s) => ({ label: s.label, value: s.value })),
    },
    {
      key: 'date',
      label: 'Submission Date',
      options: dateOptions,
    },
  ];

  const appliedFilters = {
    advisor: advisor ? [advisor] : [],
    status: status ? [status] : [],
    date: date ? [date] : [],
  };

  const canApplyFilters =
    JSON.stringify([...draftFilters.advisor].sort()) !== JSON.stringify(appliedFilters.advisor.slice().sort()) ||
    JSON.stringify([...draftFilters.status].sort()) !== JSON.stringify(appliedFilters.status.slice().sort()) ||
    JSON.stringify([...draftFilters.date].sort()) !== JSON.stringify(appliedFilters.date.slice().sort());

  const handleToggleFilters = (key, value) => {
    setDraftFilters((prev) => {
      const list = prev[key] || [];
      const next = list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
      return { ...prev, [key]: next };
    });
  };

  const handleApplyFilters = () => {
    const advisorValue = draftFilters.advisor?.[0];
    const statusValue = draftFilters.status?.[0];
    const dateValue = draftFilters.date?.[0];
    setAdvisor(advisorValue || '');
    setStatus(statusValue || '');
    setDate(dateValue || '');
    setIsFilterPanelOpen(false);
  };

  const handleCloseFilterPanel = () => {
    setIsFilterPanelOpen(false);
    setDraftFilters({
      advisor: advisor ? [advisor] : [],
      status: status ? [status] : [],
      date: date ? [date] : [],
    });
  };

  const handleClearFiltersDraft = () => setDraftFilters({ advisor: [], status: [], date: [] });

  const isModalPending = activeModalRequest && (activeModalRequest.status === 'PENDING' || activeModalRequest.status === 'Pending');
  const modalReasonInfo = activeModalRequest
    ? (REMOVAL_REASONS[activeModalRequest.reason] || {
        label: activeModalRequest.reason || 'Removal Requested',
        description: 'Advisor requested removal of this mandatory course.',
      })
    : null;

  // 5 table columns: Student, Student ID, Advisor, Submitted At, Status (Course and Reason removed)
  const columns = useMemo(() => [
    {
      key: 'student',
      title: 'Student',
      render: (_, row) => (
        <span className="slot-requests__name" style={{ color: '#171717', fontWeight: 650 }}>
          {row.student?.fullName || '—'}
        </span>
      ),
    },
    {
      key: 'studentId',
      title: 'Student ID',
      render: (_, row) => row.student?.studentId || '—',
    },
    {
      key: 'advisor',
      title: 'Advisor',
      render: (_, row) => row.advisor?.fullName || '—',
    },
    {
      key: 'submittedAt',
      title: 'Submitted At',
      render: (_, row) => formatDate(row.submittedAt),
    },
    {
      key: 'status',
      title: 'Status',
      render: (_, row) => <MandatoryRemovalStatus status={row.status} />,
    },
  ], []);

  return (
    <div className="slot-requests">
      <PageHeading eyebrow="Manage Requests" title="Mandatory Course Removal Requests" />

      {error && <Notice variant="error">{error}</Notice>}

      <section className="slot-requests__filters filter-bar" aria-label="Mandatory course removal request filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="mandatory-search">Search</label>
          <input
            id="mandatory-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Student ID, course code, advisor's name, or GUC email"
          />
        </div>

        <div className="filter-bar__actions">
          <StudentFilterTrigger count={activeFilterCount} onClick={() => setIsFilterPanelOpen(true)} />
        </div>
      </section>

      <StudentFilterDrawer
        isOpen={isFilterPanelOpen}
        onClose={handleCloseFilterPanel}
        groups={filterGroups}
        selected={appliedFilters}
        onToggle={handleToggleFilters}
        onApply={handleApplyFilters}
        onClear={handleClearFiltersDraft}
        canApply={canApplyFilters}
      />

      {hasFilters && (
        <div className="active-filters" aria-label="Active filters">
          {search.trim() && (
            <span className="active-filters__chip">
              Search: {search.trim()}
              <button type="button" aria-label="Remove search filter" onClick={() => setSearch('')}>×</button>
            </span>
          )}
          {advisor && (
            <span className="active-filters__chip">
              Advisor: {advisorOptions.find((a) => a.value === advisor)?.label || advisor}
              <button type="button" aria-label="Remove advisor filter" onClick={() => setAdvisor('')}>×</button>
            </span>
          )}
          {status && (
            <span className="active-filters__chip">
              Status: {STATUSES.find((s) => s.value === status)?.label || status}
              <button type="button" aria-label="Remove status filter" onClick={() => setStatus('')}>×</button>
            </span>
          )}
          {date && (
            <span className="active-filters__chip">
              Date: {formatDate(date)}
              <button type="button" aria-label="Remove date filter" onClick={() => setDate('')}>×</button>
            </span>
          )}
          <button type="button" className="active-filters__clear" onClick={clearFilters}>
            Clear All
          </button>
        </div>
      )}

      {/* Results Table (matching Students List — rendered directly with admin-students__table, not on a card) */}
      {loading ? (
        <div style={{ padding: '32px 0' }}>
          <StateBlock>Loading mandatory course removal requests…</StateBlock>
        </div>
      ) : requests.length === 0 ? (
        <div style={{ padding: '32px 0' }}>
          <StateBlock as="p">
            {hasFilters
              ? 'No mandatory course removal requests match the current filters.'
              : 'No mandatory course removal requests found.'}
          </StateBlock>
        </div>
      ) : (
        <Table
          columns={columns}
          data={requests}
          keyField="id"
          className="admin-students__table"
          onRowClick={(row) => openDetailsModal(row)}
        />
      )}

      {/* ── Details & Review Modal (clean layout without nested cards, just like Course Details) ── */}
      <Modal
        isOpen={Boolean(activeModalRequest)}
        onClose={() => setActiveModalRequest(null)}
        title="Mandatory Course Removal Request"
        className="admin-courses__modal admin-courses__modal--details"
      >
        {activeModalRequest && (
          modalLoading ? (
            <div style={{ padding: '24px 0', textAlign: 'center', color: '#737373' }}>
              Loading request details…
            </div>
          ) : (
            <div className="admin-courses__view" style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
              {/* 1. Essential Details: Student Name, Student ID, Advisor Name, Course Code, Status */}
              <dl className="admin-courses__details-grid" style={{ margin: '8px 0 0', gap: '16px 20px' }}>
                <DetailItem label="Student Name" value={activeModalRequest.student?.fullName || '—'} />
                <DetailItem label="Student ID" value={activeModalRequest.student?.studentId || '—'} />
                <DetailItem label="Advisor Name" value={activeModalRequest.advisor?.fullName || '—'} />
                <DetailItem label="Course Code" value={activeModalRequest.course?.courseCode || '—'} />
                <DetailItem label="Status" value={<MandatoryRemovalStatus status={activeModalRequest.status} />} />
              </dl>

              {/* 2. Reason for Removal Section (clean divider, no nested card) */}
              <section style={{ margin: '20px 0 0', padding: '16px 0 0', borderTop: '1px solid #f0efeb' }}>
                <span style={{ display: 'block', fontSize: '13px', fontWeight: 650, color: '#171717', marginBottom: '8px' }}>
                  Reason for Removal
                </span>
                <p style={{ margin: 0, fontSize: '13.5px', color: '#171717', fontWeight: 600, lineHeight: 1.5 }}>
                  {modalReasonInfo?.description}
                </p>
              </section>

              {/* 3. Decision Section (Approve / Reject with response note, no nested card) */}
              {isModalPending ? (
                <section style={{ margin: '20px 0 0', padding: '16px 0 0', borderTop: '1px solid #f0efeb' }}>
                  {decisionError && (
                    <div style={{ margin: '0 0 12px', padding: '8px 12px', background: '#fdf2f2', border: '1px solid #f8b4b4', color: '#9b1c1c', borderRadius: '6px', fontSize: '12px' }}>
                      {decisionError}
                    </div>
                  )}

                  <label
                    htmlFor="mandatory-modal-response-note"
                    style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#555', marginBottom: '6px' }}
                  >
                    Response note <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <textarea
                    id="mandatory-modal-response-note"
                    rows={3}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '10px 12px',
                      border: '1px solid #e1dfd8',
                      borderRadius: '8px',
                      font: 'inherit',
                      fontSize: '13px',
                      resize: 'vertical',
                      outline: 'none',
                    }}
                    value={responseNote}
                    onChange={(event) => setResponseNote(event.target.value)}
                    placeholder="Provide the rationale for approving or rejecting this request..."
                  />

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '16px' }}>
                    <PillButton
                      variant="neutral"
                      disabled={Boolean(deciding)}
                      onClick={() => handleDecision('REJECTED')}
                    >
                      {deciding === 'REJECTED' ? 'Rejecting…' : 'Reject'}
                    </PillButton>
                    <PillButton
                      variant="primary"
                      disabled={Boolean(deciding)}
                      onClick={() => handleDecision('APPROVED')}
                    >
                      {deciding === 'APPROVED' ? 'Approving…' : 'Approve'}
                    </PillButton>
                  </div>
                </section>
              ) : (
                <section style={{ margin: '20px 0 0', padding: '16px 0 0', borderTop: '1px solid #f0efeb' }}>
                  <span style={{ display: 'block', fontSize: '13px', fontWeight: 650, color: '#171717', marginBottom: '8px' }}>
                    Response Note
                  </span>
                  <p style={{ margin: 0, fontSize: '13.5px', fontWeight: 600, color: '#171717', lineHeight: 1.5 }}>
                    {activeModalRequest.responseNote || '—'}
                  </p>
                </section>
              )}
            </div>
          )
        )}
      </Modal>
    </div>
  );
}
