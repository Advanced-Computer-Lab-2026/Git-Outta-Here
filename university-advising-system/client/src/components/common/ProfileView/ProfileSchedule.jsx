import React, { useEffect, useState } from 'react';
import ScheduleGrid, { scheduleCardTitle } from '../../schedule/ScheduleGrid';
import DownloadScheduleButton from '../../schedule/DownloadScheduleButton';
import { scheduleService } from '../../../services/scheduleService';
import '../../schedule/adminSchedule.css';
import './AccountProfileView.css';

import './ProfileSchedule.css';
/**
 * Read-only Weekly Calendar for a student's finalized schedule.
 * The shared schedule card and grid (see ScheduleGrid), the same as the student details pages.
 * Renders nothing unless the schedule is Processed (finalized), so the area stays empty otherwise.
 */
export default function ProfileSchedule({ studentId }) {
  const [schedule, setSchedule] = useState(null);

  useEffect(() => {
    if (!studentId) return undefined;
    let isCurrent = true;

    scheduleService
      .getWeeklySchedule(studentId)
      .then((response) => {
        if (isCurrent) setSchedule(response.data || response);
      })
      .catch(() => {
        if (isCurrent) setSchedule(null);
      });

    return () => {
      isCurrent = false;
    };
  }, [studentId]);

  if (!schedule || schedule.scheduleStatus !== 'Processed') return null;

  const slots = schedule.slots || [];
  const title = scheduleCardTitle({ status: schedule.scheduleStatus, term: schedule.term, studyGroup: schedule.studyGroup });

  return (
    <div className="admin-schedule acct-schedule">
      <section className="admin-schedule__calendar-card weekly-schedule-print-target acct-schedule__card" aria-label="Weekly calendar">
        <DownloadScheduleButton title={title} slots={slots} />
        <h3 className="admin-schedule__calendar-title">{title}</h3>
        <ScheduleGrid slots={slots} />
      </section>
    </div>
  );
}
