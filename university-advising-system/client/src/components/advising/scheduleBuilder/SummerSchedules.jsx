// Requirements: 137 — reviewing and finalizing paid Summer schedules, in Advising Schedules

import React, { useCallback, useEffect, useState } from 'react';
import Table from '../../common/Table/Table';
import ConfirmDialog from '../../common/ConfirmDialog/ConfirmDialog';
import Message from '../../common/Message/Message';
import MessageSlot from '../../common/Toast/MessageSlot';
import StatusText from '../../common/StatusText/StatusText';
import { useToast } from '../../../context/ToastContext';
import { errorMessage, summerService } from '../../../services/summerService';
import { daysAndTimes } from '../../../utils/summerFormat';

/** The paid Summer courses of the advisor's students (every student for the coordinator). Hidden when there are none. */
export default function SummerSchedules() {
  const { showSuccess } = useToast();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [chosen, setChosen] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');

  const load = useCallback(async () => {
    try {
      setData(await summerService.getSchedules());
      setLoadError('');
    } catch (err) {
      setLoadError(errorMessage(err, 'Summer schedules could not be loaded.'));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loadError) return <Message variant="error">{loadError}</Message>;
  if (!data?.term || !data.students?.length) return null;

  const finalize = async () => {
    setBusy(true);
    setDialogError('');
    try {
      await summerService.finalizeSchedule(chosen.id);
      showSuccess(`${chosen.name}'s ${data.term.name} schedule is finalized and the student was told.`, 'Schedule finalized');
      setChosen(null);
      await load();
    } catch (err) {
      setDialogError(errorMessage(err, 'The schedule could not be finalized.'));
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: 'studentId', title: 'Student ID', nowrap: true },
    { key: 'name', title: 'Name' },
    {
      key: 'courses',
      title: 'Paid Courses and Times',
      render: (courses) => courses.map((course) => (
        <div key={course.courseCode} className="summer-schedules__course">
          <strong>{course.courseCode}</strong>
          {daysAndTimes(course.slots).map((line) => <span key={line}>{line}</span>)}
        </div>
      )),
    },
    { key: 'creditHours', title: 'Credit Hours', nowrap: true },
    {
      key: 'finalized',
      title: 'Status',
      nowrap: true,
      render: (finalized) => <StatusText tone={finalized ? 'active' : 'pending'}>{finalized ? 'Finalized' : 'To review'}</StatusText>,
    },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      render: (_, student) => (student.finalized ? '—' : (
        <button type="button" className="btn btn--outline btn--sm" onClick={() => { setDialogError(''); setChosen(student); }}>
          Finalize
        </button>
      )),
    },
  ];

  return (
    <section className="summer-schedules" aria-labelledby="summer-schedules-title">
      <h2 id="summer-schedules-title" className="summer-schedules__title">{data.term.name} Schedules</h2>
      <MessageSlot inline />
      <Table columns={columns} data={data.students} keyField="id" />

      {chosen && (
        <ConfirmDialog
          idPrefix="summer-schedule"
          title={`Finalize ${chosen.name}'s Summer schedule?`}
          description={`${chosen.courses.map((c) => c.courseCode).join(', ')} are saved in the groups shown. The student is told.`}
          confirmLabel="Finalize"
          busy={busy}
          error={dialogError}
          onCancel={() => setChosen(null)}
          onConfirm={finalize}
        />
      )}
    </section>
  );
}
