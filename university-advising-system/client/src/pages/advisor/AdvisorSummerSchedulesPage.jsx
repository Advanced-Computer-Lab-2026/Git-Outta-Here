import React, { useCallback, useEffect, useState, useMemo } from 'react';
import Table from '../../components/common/Table/Table';
import MessageSlot from '../../components/common/Toast/MessageSlot';
import StatusText from '../../components/common/StatusText/StatusText';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import { useToast } from '../../context/ToastContext';
import { errorMessage, summerService } from '../../services/summerService';
import { useSessionState } from '../../hooks/useSessionState';
import { daysAndTimes } from '../../utils/summerFormat';
import '../administrator/adminUsers.css';
import '../../pages/student/studentSummer.css';

export default function AdvisorSummerSchedulesPage() {
  const { showSuccess } = useToast();
  
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [finalizingId, setFinalizingId] = useState(null);
  const [confirming, setConfirming] = useState(null); 
  const [dialogError, setDialogError] = useState('');

  const [search, setSearch] = useSessionState('advisor:summer:schedules:search', '');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await summerService.getSchedules();
      setData(response);
    } catch (err) {
      setError(errorMessage(err, 'Could not load Summer schedules.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleFinalize = async () => {
    const { id: studentId, name: studentName } = confirming;
    setFinalizingId(studentId);
    setDialogError('');
    try {
      await summerService.finalizeSchedule(studentId);
      showSuccess(`${studentName}'s Summer schedule has been finalized.`, 'Schedule Finalized');
      setConfirming(null);
      await load(); 
    } catch (err) {
      setDialogError(errorMessage(err, 'Could not finalize the schedule.'));
    } finally {
      setFinalizingId(null);
    }
  };

  const visibleStudents = useMemo(() => {
    if (!data?.students) return [];
    const term = search.trim().toLowerCase();
    if (!term) return data.students;
    
    return data.students.filter(s => 
      String(s.name || '').toLowerCase().includes(term) || 
      String(s.studentId || '').toLowerCase().includes(term)
    );
  }, [data?.students, search]);

  if (loading) return <div className="admin-users__loading">Loading Summer Schedules...</div>;
  if (error) return (
    <div className="admin-users__load-error" role="alert">
      <p>{error}</p>
      <button type="button" className="admin-users__action" onClick={load}>Try Again</button>
    </div>
  );
  if (!data || !data.term) return <div className="admin-users__loading">No Summer term is currently active.</div>;

  // 👇 Check both registration deadline and term finalization
  const registrationClosed = data.term.registrationClosed;
  const termFinalized = Boolean(data.term.finalizedAt);
  const canFinalize = registrationClosed && termFinalized;

  let disabledReason = '';
  if (!registrationClosed) disabledReason = "You can only finalize schedules after the registration deadline has passed.";
  else if (!termFinalized) disabledReason = "The Coordinator must finalize the Summer offerings before schedules can be finalized.";

  const columns = [
    {
      key: 'studentId',
      title: 'Student ID',
      nowrap: true,
    },
    {
      key: 'name',
      title: 'Name',
    },
    {
      key: 'courses',
      title: 'Paid Courses and Times',
      render: (courses) => courses.map((course) => (
        <div key={course.courseCode} className="summer-schedules__course" style={{ display: 'flex', flexDirection: 'column', lineHeight: '1.5' }}>
          <strong>{course.courseCode}</strong>
          {daysAndTimes(course.slots).map((line) => (
            <span key={line} style={{ color: '#7c7767', fontSize: '12px' }}>{line}</span>
          ))}
        </div>
      )),
    },
    { 
      key: 'creditHours', 
      title: 'Credit Hours', 
      nowrap: true 
    },
    {
      key: 'finalized',
      title: 'Status',
      nowrap: true,
      render: (finalized) => (
        <StatusText tone={finalized ? 'active' : 'pending'}>
          {finalized ? 'Finalized' : 'To review'}
        </StatusText>
      ),
    },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      render: (_, student) => (
        student.finalized ? '—' : (
          <button
            type="button"
            className="btn btn--sm student-summer__btn-dark"
            disabled={finalizingId === student.id || !canFinalize}
            title={!canFinalize ? disabledReason : ""}
            onClick={() => { setDialogError(''); setConfirming(student); }}
          >
            Finalize
          </button>
        )
      ),
    },
  ];

  return (
    <div className="admin-users">
      <section className="slot-requests__filters filter-bar" aria-label="Summer schedule filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="summer-schedule-search">Search</label>
          <input
            id="summer-schedule-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Student ID or name"
            autoComplete="off"
          />
        </div>
      </section>

      <MessageSlot inline />

      <Table
        columns={columns}
        data={visibleStudents}
        keyField="id"
        emptyMessage={search.trim() ? "No students match your search." : "No students have paid for Summer courses yet."}
      />

      {confirming && (
        <ConfirmDialog
          idPrefix="finalize-schedule"
          title={`Finalize ${confirming.name}'s Summer schedule?`}
          description={`${confirming.courses.map((c) => c.courseCode).join(', ')} are saved in the groups shown. The student is told.`}
          tone="primary"
          confirmLabel={finalizingId ? 'Finalizing...' : 'Finalize'}
          busy={finalizingId === confirming.id}
          error={dialogError}
          onCancel={() => setConfirming(null)}
          onConfirm={handleFinalize}
        />
      )}
    </div>
  );
}