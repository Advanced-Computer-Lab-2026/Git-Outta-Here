// Requirements: 130, 136, 145 — Summer course voting

import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../../components/common/Table/Table';
import DeadlineNotice from '../../components/common/DeadlineNotice/DeadlineNotice';
import Loading from '../../components/common/Loading/Loading';
import Message from '../../components/common/Message/Message';
import MessageSlot from '../../components/common/Toast/MessageSlot';
import { useToast } from '../../context/ToastContext';
import { errorMessage, summerService } from '../../services/summerService';
import { dateTime } from '../../utils/summerFormat';
import './studentSummer.css';

const sameIds = (a, b) => a.length === b.length && a.every((id) => b.includes(id));

function noticeFor(term) {
  if (term.votingState === 'UPCOMING') return `${term.name} voting opens ${dateTime(term.votingStart)} and closes ${dateTime(term.votingEnd)}.`;
  if (term.votingState === 'OPEN') {
    return `${term.name} voting closes ${dateTime(term.votingEnd)}. You can change or withdraw your vote until then.`;
  }
  return `${term.name} voting closed ${dateTime(term.votingEnd)}.`;
}

export default function StudentSummerVoting() {
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();
  const [ballot, setBallot] = useState(null);
  const [selected, setSelected] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const data = await summerService.getBallot();
      setBallot(data);
      setSelected((data.selected || []).map(String));
    } catch (err) {
      setLoadError(errorMessage(err, 'Summer voting could not be loaded.'));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loadError) {
    return (
      <section className="acct-page student-summer">
        <Message variant="error">{loadError}</Message>
        <div><button type="button" className="btn btn--outline" onClick={load}>Try Again</button></div>
      </section>
    );
  }
  if (!ballot) return <Loading message="Loading Summer voting..." />;

  const { term, courses } = ballot;
  if (!term || courses.length === 0) {
    return (
      <section className="acct-page student-summer">
        {term && <DeadlineNotice>{noticeFor(term)}</DeadlineNotice>}
        <div className="student-summer__empty">
          <p>
            {term
              ? `No course on the ${term.name} voting list is open to you. Courses you passed, or whose prerequisites you have not passed, are not listed.`
              : 'No Summer term is open for voting. You will be notified when voting opens.'}
          </p>
          <button type="button" className="btn btn--outline" onClick={() => navigate('/student/notifications')}>View Notifications</button>
        </div>
      </section>
    );
  }

  const open = term.votingState === 'OPEN';
  const saved = (ballot.selected || []).map(String);
  const toggle = (id) => {
    if (!open || saving) return;
    setSelected((previous) => (previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id]));
  };

  const save = async (courseIds) => {
    setSaving(true);
    try {
      await summerService.castVote(courseIds);
      showSuccess(
        courseIds.length
          ? `Your vote for ${courseIds.length} ${courseIds.length === 1 ? 'course' : 'courses'} is saved. You can change it until voting closes.`
          : 'Your vote was withdrawn. You can vote again until voting closes.',
        courseIds.length ? 'Vote saved' : 'Vote withdrawn'
      );
      await load();
    } catch (err) {
      showError(errorMessage(err, 'Your vote could not be saved.'));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { key: 'courseCode', title: 'Course Code', nowrap: true },
    { key: 'courseName', title: 'Course Name' },
    { key: 'creditHours', title: 'Credit Hours', nowrap: true },
    {
      key: 'vote',
      title: 'Your Vote',
      nowrap: true,
      render: (_, course) => (
        <input
          type="checkbox"
          className="student-summer__check"
          aria-label={`Vote for ${course.courseCode}`}
          checked={selected.includes(String(course.id))}
          disabled={!open || saving}
          onChange={() => toggle(String(course.id))}
        />
      ),
    },
  ];

  return (
    <section className="acct-page student-summer">
      <DeadlineNotice>{noticeFor(term)}</DeadlineNotice>
      <MessageSlot inline />
      <Table columns={columns} data={courses} keyField="id" onRowClick={open ? (course) => toggle(String(course.id)) : undefined} />
      {open && (
        <div className="student-summer__footer">
          <p className="student-summer__note">
            {selected.length} {selected.length === 1 ? 'course' : 'courses'} selected
            {sameIds(selected, saved) ? '' : ' (not saved yet)'}
          </p>
          <div className="student-summer__actions">
            {/* {saved.length > 0 && (
              <button type="button" className="btn btn--outline" disabled={saving} onClick={() => save([])}>Withdraw Vote</button>
            )} */}
                        <button 
              type="button" 
              className="btn" 
              style={{
                border: '1px solid #6d5e0f', // The olive/gold border
                background: '#ffffff',      // White background
                color: '#6d5e0f',           // Gold text
                fontWeight: '600',
                borderRadius: '6px',
                padding: '8px 16px',
                cursor: (saving || sameIds(selected, saved)) ? 'not-allowed' : 'pointer',
                opacity: (saving || sameIds(selected, saved)) ? 0.6 : 1
              }}
              disabled={saving || sameIds(selected, saved)} 
              onClick={() => save(selected)}
            >
              {saving ? 'Saving...' : 'Save Vote'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
