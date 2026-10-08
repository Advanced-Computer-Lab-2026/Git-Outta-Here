import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import coordinatorService from '../../services/coordinatorService';
import {
  CoordinatorSidebar,
  coordinatorPageBackground,
} from './CoordinatorDashboard';
import searchIcon from '../../assets/icons/Search.png';

const YELLOW = '#FFCB05';
const GREEN = '#4AB732';
const GREY = '#848A95';
const BORDER = '#D9D9D9';
const cardStyle = {
  background: '#FFFFFF',
  border: `1px solid ${BORDER}`,
  boxShadow: '0px 4px 4px 4px rgba(0, 0, 0, 0.25)',
  borderRadius: 20,
};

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
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={{
        width: 100,
        minWidth: 100,
        height: 34,
        border: 'none',
        borderRadius: 50,
        background: active ? '#D9534F' : YELLOW,
        color: active ? '#FFFFFF' : '#000000',
        fontFamily: "'Kantumruy Pro', system-ui, sans-serif",
        fontSize: 14,
        fontWeight: 500,
        opacity: disabled ? 0.6 : 1,
        cursor: disabled ? 'wait' : 'pointer',
      }}
    >
      {disabled ? 'Please wait' : active ? 'Remove' : 'Add'}
    </button>
  );
}

function AdvisorCard({ advisor, busy, onAction, onOpen }) {
  const active = isActiveAdvisor(advisor);
  const name = advisor.user?.fullName || 'Name unavailable';
  const email = advisor.user?.email || 'Email unavailable';

  return (
    <article
      style={{
        ...cardStyle,
        minHeight: 88,
        padding: '16px 20px',
        display: 'flex',
        alignItems: 'center',
        gap: 20,
        boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.12)',
      }}
    >
      <button
        type="button"
        onClick={onOpen}
        style={{
          flex: 1,
          minWidth: 0,
          border: 0,
          padding: 0,
          textAlign: 'left',
          background: 'transparent',
          cursor: 'pointer',
          fontFamily: "'Kantumruy Pro', system-ui, sans-serif",
          color: '#000000',
        }}
      >
        <span
          style={{
            display: 'block',
            fontSize: 18,
            fontWeight: 500,
            textTransform: 'uppercase',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {name}
        </span>
        <span style={{ display: 'block', marginTop: 4, color: GREY, fontSize: 13, overflowWrap: 'anywhere' }}>
          {email}
        </span>
      </button>

      <span
        style={{
          minWidth: 80,
          textAlign: 'center',
          color: active ? '#27851C' : GREY,
          fontSize: 13,
          fontWeight: 500,
        }}
      >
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
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        background: 'rgba(0, 0, 0, 0.45)',
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="advisor-details-title"
        style={{
          ...cardStyle,
          width: 560,
          maxWidth: '100%',
          maxHeight: '85vh',
          overflow: 'auto',
          padding: 24,
        }}
      >
        <header style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'center' }}>
          <h2 id="advisor-details-title" style={{ margin: 0, fontSize: 24 }}>
            Advisor Details
          </h2>
          <button type="button" onClick={onClose} aria-label="Close details" style={{ border: 0, background: 'transparent', fontSize: 28, cursor: 'pointer' }}>
            &times;
          </button>
        </header>

        <dl style={{ display: 'grid', gridTemplateColumns: '110px 1fr', gap: '10px 16px', margin: '24px 0' }}>
          <dt style={{ color: GREY }}>Name</dt>
          <dd style={{ margin: 0 }}>{advisor.user?.fullName || 'Name unavailable'}</dd>
          <dt style={{ color: GREY }}>Email</dt>
          <dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{advisor.user?.email || 'Email unavailable'}</dd>
          <dt style={{ color: GREY }}>Role</dt>
          <dd style={{ margin: 0 }}>Advisor</dd>
          <dt style={{ color: GREY }}>Status</dt>
          <dd style={{ margin: 0 }}>{active ? 'Active' : 'Inactive'}</dd>
        </dl>

        <h3 style={{ margin: '0 0 12px' }}>Currently Assigned Students</h3>
        {assignedStudents.length === 0 ? (
          <p style={{ margin: 0, color: GREY }}>No students are currently assigned to this advisor.</p>
        ) : (
          <ul style={{ display: 'grid', gap: 10, margin: 0, padding: 0, listStyle: 'none' }}>
            {assignedStudents.map((student, index) => (
              <li
                key={`${student.studentId || student.gucEmail}-${index}`}
                style={{ padding: 12, border: `1px solid ${BORDER}`, borderRadius: 12 }}
              >
                <strong style={{ display: 'block' }}>{student.fullName || 'Name unavailable'}</strong>
                <span style={{ color: GREY, fontSize: 13 }}>{student.gucEmail}</span>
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
    <div style={{ ...coordinatorPageBackground, minHeight: '100vh', padding: 24, display: 'flex', gap: 24, alignItems: 'flex-start' }}>
      <CoordinatorSidebar />

      <main style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <header style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8 }}>
          <h1 style={{ margin: 0, fontFamily: "'Kantumruy Pro', system-ui, sans-serif", fontSize: 48, fontWeight: 500, lineHeight: 1.1 }}>
            Manage Advisors
          </h1>
          <button
            type="button"
            onClick={() => navigate('/coordinator/students')}
            style={{ width: 100, height: 30, border: 0, borderRadius: 50, background: GREEN, color: '#FFFFFF', fontSize: 16, fontWeight: 500, boxShadow: '0px 5px 2px rgba(0, 0, 0, 0.25)', cursor: 'pointer' }}
          >
            Active
          </button>
        </header>

        <section style={{ ...cardStyle, height: 520, minHeight: 0, padding: '20px 24px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <h2 style={{ margin: '0 0 18px', fontFamily: "'Kantumruy Pro', system-ui, sans-serif", fontSize: 32, fontWeight: 500, textTransform: 'uppercase' }}>
            Advisors
          </h2>

          <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 16 }}>
            <label htmlFor="advisor-search" style={{ position: 'absolute', width: 1, height: 1, padding: 0, margin: -1, overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0 }}>
              Search advisors by name or email
            </label>
            <div style={{ flex: 1, minWidth: 0, height: 48, padding: '0 18px', border: '1px solid #000000', borderRadius: 24, display: 'flex', alignItems: 'center', gap: 10 }}>
              <img src={searchIcon} alt="" aria-hidden="true" style={{ width: 18, height: 18, flexShrink: 0 }} />
              <input
                id="advisor-search"
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setCandidateEmail('');
                  setNotice('');
                }}
                placeholder="Search advisors by name or email"
                style={{ flex: 1, minWidth: 0, height: '100%', padding: 0, border: 0, outline: 0, fontSize: 15, fontFamily: "'Kantumruy Pro', system-ui, sans-serif" }}
              />
            </div>
            {canCheckCandidate && (
              <button
                type="button"
                onClick={checkCandidateEmail}
                disabled={busyKey === 'candidate-check'}
                style={{ height: 44, padding: '0 18px', border: 0, borderRadius: 22, background: YELLOW, fontWeight: 500, cursor: 'pointer' }}
              >
                {busyKey === 'candidate-check' ? 'Checking…' : 'Check staff email'}
              </button>
            )}
          </div>

          {error && <p role="alert" style={{ margin: '0 0 12px', color: '#B91C1C' }}>{error}</p>}
          {notice && (
            <p
              role="status"
              style={{
                margin: '0 0 12px',
                color: noticeTone === 'removed' ? '#B91C1C' : noticeTone === 'added' ? '#15803D' : '#334155',
              }}
            >
              {notice}
            </p>
          )}

          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '4px 8px 12px 4px' }}>
            {loading ? (
              <p>Loading advisors…</p>
            ) : (
              <div style={{ display: 'grid', gap: 14 }}>
                {filteredAdvisors.map((advisor) => {
                  return (
                    <AdvisorCard
                      key={advisor._id}
                      advisor={advisor}
                      busy={busyKey === advisor._id}
                      onAction={handleAction}
                      onOpen={() => setSelectedAdvisor(advisor)}
                    />
                  );
                })}

                {filteredAdvisors.length === 0 && filteredRegisteredStaff.length === 0 && !candidateEmail && (
                  <p style={{ margin: 0, padding: 12, color: GREY }}>
                    {query.trim() ? 'No advisors or registered staff match this search.' : 'No advisors found.'}
                  </p>
                )}

                {filteredRegisteredStaff.length > 0 && (
                  <>
                    <h3 style={{ margin: '12px 0 0', fontSize: 18, fontWeight: 500 }}>Registered Staff</h3>
                    {filteredRegisteredStaff.map((staff) => (
                      <article
                        key={staff._id}
                        style={{ ...cardStyle, minHeight: 88, padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 20, boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.12)' }}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <strong style={{ display: 'block', fontSize: 18, fontWeight: 500 }}>{staff.fullName}</strong>
                          <span style={{ color: GREY, fontSize: 13, overflowWrap: 'anywhere' }}>{staff.email}</span>
                        </div>
                        <span style={{ minWidth: 80, textAlign: 'center', color: GREY, fontSize: 13, fontWeight: 500 }}>Inactive</span>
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
                  <article style={{ ...cardStyle, minHeight: 88, padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 20, boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.12)' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong style={{ display: 'block' }}>Registered staff candidate</strong>
                      <span style={{ color: GREY, fontSize: 13, overflowWrap: 'anywhere' }}>{candidateEmail}</span>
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
          </div>
        </section>
      </main>

      <AdvisorDetails
        advisor={selectedAdvisor}
        students={students}
        onClose={() => setSelectedAdvisor(null)}
      />
    </div>
  );
}
