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
import { TrashIcon, CheckIcon } from '../../components/common/Icons/Icons'; // Added TrashIcon
import './studentSummer.css';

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
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setBallot(await summerService.getBallot());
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
      render: (_, course) => {
        const id = String(course.id);
        const voted = saved.includes(id);
        
        return (
          <button
            type="button"
            // If voted, use the danger class for the trash bin, otherwise standard icon
            className={`icon-btn ${voted ? 'is-danger' : 'student-summer__vote'}`}
            title={voted ? 'Withdraw Vote' : 'Vote for course'}
            aria-label={`${voted ? 'Withdraw vote for' : 'Vote for'} ${course.courseCode}`}
            aria-pressed={voted}
            disabled={!open || saving}
            onClick={() => save(voted ? saved.filter((x) => x !== id) : [...saved, id])}
          >
            {voted ? <TrashIcon /> : <CheckIcon />}
          </button>
        );
      },
    },
  ];

  return (
    <section className="acct-page student-summer">
      <DeadlineNotice>{noticeFor(term)}</DeadlineNotice>
      <MessageSlot inline />
      <Table columns={columns} data={courses} keyField="id" />
    </section>
  );
}