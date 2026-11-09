import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import coordinatorService from '../../services/coordinatorService';
import { AdminCard, PageHeading, Notice, StateBlock, PillButton } from '../../components/administrator/ui';
import CoordinatorLayout from '../../components/coordinator/CoordinatorLayout';
import './coordinatorPages.css';

function getErrorMessage(error, fallback) {
  return error.response?.data?.message || error.message || fallback;
}

function isActiveAdvisor(advisor) {
  return advisor.status === 'ACTIVE'
    && advisor.user?.status === 'ACTIVE'
    && Boolean(advisor.user?.registeredStaff);
}

function ActionButton({ active, disabled, onClick }) {
  return (
    <PillButton
      variant={active ? 'danger' : 'primary'}
      disabled={disabled}
      onClick={onClick}
      className="coordinator-advisor__action"
    >
      {disabled ? 'Please wait' : active ? 'Remove' : 'Add'}
    </PillButton>
  );
}

function AdvisorCard({ advisor, busy, onAction, onOpen }) {
  const active = isActiveAdvisor(advisor);
  const name = advisor.user?.fullName || 'Name unavailable';
  const email = advisor.user?.email || 'Email unavailable';

  return (
    <article className="coordinator-advisor-row">
      <button type="button" className="coordinator-advisor-row__identity" onClick={onOpen}>
        <span className="coordinator-advisor-row__name">{name}</span>
        <span className="coordinator-advisor-row__email">{email}</span>
      </button>

      <span className={`coordinator-advisor-row__status${active ? ' is-active' : ''}`}>
        {active ? 'Active' : 'Inactive'}
      </span>
      <ActionButton
        active={active}
        disabled={busy}
        onClick={() => onAction(advisor, active)}
      />
    </article>
  );
}

function AdvisorDetails({ advisor, students, onClose }) {
  if (!advisor) return null;
  const assignedStudents = students.filter(
    (student) => student.advisor === advisor.user?.fullName
  );
  const active = isActiveAdvisor(advisor);

  return (
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="coordinator-dialog-backdrop"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="advisor-details-title"
        className="coordinator-dialog"
      >
        <header className="coordinator-dialog__header">
          <h2 id="advisor-details-title">Advisor Details</h2>
          <button type="button" onClick={onClose} aria-label="Close details" className="coordinator-dialog__close">
            &times;
          </button>
        </header>

        <dl className="coordinator-dialog__details">
          <dt>Name</dt>
          <dd>{advisor.user?.fullName || 'Name unavailable'}</dd>
          <dt>Email</dt>
          <dd>{advisor.user?.email || 'Email unavailable'}</dd>
          <dt>Role</dt>
          <dd>Advisor</dd>
          <dt>Status</dt>
          <dd>{active ? 'Active' : 'Inactive'}</dd>
        </dl>

        <h3 className="coordinator-dialog__subtitle">Currently Assigned Students</h3>
        {assignedStudents.length === 0 ? (
          <p className="coordinator-dialog__empty">No students are currently assigned to this advisor.</p>
        ) : (
          <ul className="coordinator-dialog__students">
            {assignedStudents.map((student, index) => (
              <li key={`${student.studentId || student.gucEmail}-${index}`}>
                <strong>{student.fullName || 'Name unavailable'}</strong>
                <span>{student.gucEmail}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function AdvisorsPage() {
  const navigate = useNavigate();
  const [advisors, setAdvisors] = useState([]);
  const [registeredStaff, setRegisteredStaff] = useState([]);
  const [students, setStudents] = useState([]);
  const [query, setQuery] = useState('');
  const [candidateEmail, setCandidateEmail] = useState('');
  const [selectedAdvisor, setSelectedAdvisor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [noticeTone, setNoticeTone] = useState('info');

  useEffect(() => {
    if (!notice) return undefined;
    const timeout = window.setTimeout(() => setNotice(''), 5000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const loadDirectory = useCallback(async () => {
    const [advisorList, studentList, staffList] = await Promise.all([
      coordinatorService.getAdvisors(),
      coordinatorService.getStudents(),
      coordinatorService.getUnlinkedRegisteredStaff(),
    ]);
    setAdvisors(advisorList);
    setStudents(studentList);
    setRegisteredStaff(staffList);
    setError('');
    return advisorList;
  }, []);

  useEffect(() => {
    let cancelled = false;
    let refreshing = false;

    const refreshDirectory = () => {
      if (cancelled || refreshing || document.visibilityState !== 'visible') return;
      refreshing = true;
      loadDirectory()
        .catch((loadError) => {
          if (!cancelled) setError(getErrorMessage(loadError, 'Could not load advisors.'));
        })
        .finally(() => {
          refreshing = false;
          if (!cancelled) setLoading(false);
        });
    };

    refreshDirectory();
    const interval = window.setInterval(refreshDirectory, 10000);
    window.addEventListener('focus', refreshDirectory);
    document.addEventListener('visibilitychange', refreshDirectory);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshDirectory);
      document.removeEventListener('visibilitychange', refreshDirectory);
    };
  }, [loadDirectory]);

  const filteredAdvisors = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    if (!term) return advisors;
    return advisors.filter((advisor) => (
      advisor.user?.fullName?.toLocaleLowerCase().includes(term)
      || advisor.user?.email?.toLocaleLowerCase().includes(term)
    ));
  }, [advisors, query]);
  const filteredRegisteredStaff = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    if (!term) return registeredStaff;
    return registeredStaff.filter((staff) => (
      staff.fullName?.toLocaleLowerCase().includes(term)
      || staff.email?.toLocaleLowerCase().includes(term)
    ));
  }, [registeredStaff, query]);

  const advisorEmails = useMemo(
    () => new Set(advisors.map((advisor) => advisor.user?.email?.toLocaleLowerCase()).filter(Boolean)),
    [advisors]
  );
  const registeredStaffEmails = useMemo(
    () => new Set(registeredStaff.map((staff) => staff.email?.toLocaleLowerCase()).filter(Boolean)),
    [registeredStaff]
  );
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const canCheckCandidate = normalizedQuery.includes('@')
    && !advisorEmails.has(normalizedQuery)
    && !registeredStaffEmails.has(normalizedQuery)
    && candidateEmail.toLocaleLowerCase() !== normalizedQuery;

  const handleAction = async (advisor, active) => {
    const advisorId = advisor._id;
    setBusyKey(advisorId);
    setError('');
    setNotice('');

    try {
      if (active) {
        await coordinatorService.removeAdvisor(advisorId);
        setNotice(`${advisor.user?.fullName || 'Advisor'} was removed.`);
        setNoticeTone('removed');
      } else {
        await coordinatorService.addAdvisor(advisor.user?.email || '');
        setNotice(`${advisor.user?.fullName || 'Advisor'} was added.`);
        setNoticeTone('added');
      }
      try {
        const refreshed = await loadDirectory();
        if (selectedAdvisor?._id === advisorId) {
          setSelectedAdvisor(refreshed.find((item) => item._id === advisorId) || null);
        }
      } catch (refreshError) {
        setError(`Advisor status changed, but the directory could not refresh: ${getErrorMessage(refreshError, 'refresh failed')}`);
      }
    } catch (actionError) {
      setError(getErrorMessage(actionError, 'Could not update advisor status.'));
    } finally {
      setBusyKey('');
    }
  };

  const checkCandidateEmail = async () => {
    const email = query.trim();
    if (!email.includes('@')) return;

    setError('');
    setNotice('');
    setCandidateEmail('');
    setBusyKey('candidate-check');

    try {
      await coordinatorService.lookupAdvisorUser(email);
      setNotice('This email already belongs to a user account and cannot be added as new staff.');
      setNoticeTone('info');
    } catch (lookupError) {
      if (lookupError.response?.status === 404) {
        setCandidateEmail(email);
        setNotice('No user account was found. The Add action will verify staff registration with the university directory.');
        setNoticeTone('info');
      } else {
        setError(getErrorMessage(lookupError, 'Could not check this email.'));
      }
    } finally {
      setBusyKey('');
    }
  };

  const addStaffByEmail = async () => {
    setBusyKey(candidateEmail);
    setError('');
    setNotice('');
    try {
      await coordinatorService.addAdvisor(candidateEmail);
      setNotice('Advisor added. An invitation has been sent if required.');
      setNoticeTone('added');
      setCandidateEmail('');
      setQuery('');
      try {
        await loadDirectory();
      } catch (refreshError) {
        setError(`Advisor was added, but the directory could not refresh: ${getErrorMessage(refreshError, 'refresh failed')}`);
      }
    } catch (addError) {
      setError(getErrorMessage(addError, 'Could not add this advisor.'));
    } finally {
      setBusyKey('');
    }
  };

  const inviteRegisteredStaff = async (staff) => {
    setBusyKey(staff.email);
    setError('');
    setNotice('');
    try {
      await coordinatorService.addAdvisor(staff.email);
      setNotice(`Invitation sent to ${staff.fullName}. They will appear as an advisor after setting up their password.`);
      setNoticeTone('added');
      await loadDirectory();
    } catch (inviteError) {
      setError(getErrorMessage(inviteError, 'Could not send the advisor invitation.'));
    } finally {
      setBusyKey('');
    }
  };

  return (
    <CoordinatorLayout>
      <div className="coordinator-page">
        <PageHeading eyebrow="People" title="Manage Advisors" />

        {error && <Notice variant="error">{error}</Notice>}
        {notice && (
          <Notice variant={noticeTone === 'removed' ? 'error' : noticeTone === 'added' ? 'success' : 'warning'}>
            {notice}
          </Notice>
        )}

        <AdminCard className="coordinator-list-panel">
          <section className="coordinator-filter-row" aria-label="Advisor search">
            <div className="coordinator-filter-field coordinator-filter-field--search">
              <label htmlFor="advisor-search">Search advisors</label>
              <input
                id="advisor-search"
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setCandidateEmail('');
                  setNotice('');
                }}
                placeholder="Search by name or email"
              />
            </div>
            {canCheckCandidate && (
              <button
                type="button"
                className="coordinator-check-button"
                onClick={checkCandidateEmail}
                disabled={busyKey === 'candidate-check'}
              >
                {busyKey === 'candidate-check' ? 'Checking…' : 'Check staff email'}
              </button>
            )}
          </section>

          {loading ? (
            <StateBlock>Loading advisors…</StateBlock>
          ) : (
            <div className="coordinator-advisor-list">
              {filteredAdvisors.map((advisor) => (
                <AdvisorCard
                  key={advisor._id}
                  advisor={advisor}
                  busy={busyKey === advisor._id}
                  onAction={handleAction}
                  onOpen={() => setSelectedAdvisor(advisor)}
                />
              ))}

              {filteredAdvisors.length === 0 && filteredRegisteredStaff.length === 0 && !candidateEmail && (
                <StateBlock as="p">
                  {query.trim() ? 'No advisors or registered staff match this search.' : 'No advisors found.'}
                </StateBlock>
              )}

              {filteredRegisteredStaff.length > 0 && (
                <>
                  <h3 className="coordinator-list-subtitle">Registered Staff</h3>
                  {filteredRegisteredStaff.map((staff) => (
                    <article key={staff._id} className="coordinator-advisor-row">
                      <div className="coordinator-advisor-row__identity">
                        <span className="coordinator-advisor-row__name">{staff.fullName}</span>
                        <span className="coordinator-advisor-row__email">{staff.email}</span>
                      </div>
                      <span className="coordinator-advisor-row__status">Inactive</span>
                      <ActionButton
                        active={false}
                        disabled={busyKey === staff.email}
                        onClick={() => inviteRegisteredStaff(staff)}
                      />
                    </article>
                  ))}
                </>
              )}

              {candidateEmail && (
                <article className="coordinator-advisor-row">
                  <div className="coordinator-advisor-row__identity">
                    <span className="coordinator-advisor-row__name">Registered staff candidate</span>
                    <span className="coordinator-advisor-row__email">{candidateEmail}</span>
                  </div>
                  <ActionButton
                    active={false}
                    disabled={busyKey === candidateEmail}
                    onClick={addStaffByEmail}
                  />
                </article>
              )}
            </div>
          )}
        </AdminCard>
      </div>

      <AdvisorDetails
        advisor={selectedAdvisor}
        students={students}
        onClose={() => setSelectedAdvisor(null)}
      />
    </CoordinatorLayout>
  );
}
