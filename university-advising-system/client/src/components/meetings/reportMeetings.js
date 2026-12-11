// Advisor feedback (Reqs. 160, 161): a meeting the Coordinator asked for about a problem report is booked as an
// ordinary office hour meeting. This finds those meetings so Office Hours can label them "Report" and show the outcome.
import { useCallback, useEffect, useMemo, useState } from 'react';
import advisorFeedbackService from '../../services/advisorFeedbackService';

/** The Coordinator meetings this account can see (all of them for the Coordinator); empty when there are none. */
export async function loadReportMeetings(role) {
  if (!role) return [];
  try {
    const list = role === 'coordinator'
      ? await advisorFeedbackService.listMeetings()
      : await advisorFeedbackService.getMyMeetings();
    return list || [];
  } catch {
    // Not every account takes part in advisor feedback (for example a regular student): no report meetings then
    return [];
  }
}

/** byOfficeMeeting: office hour meeting id -> its Coordinator meeting. waiting: requests with no time picked yet. */
export function useReportMeetings(role) {
  const [list, setList] = useState([]);
  const reload = useCallback(() => loadReportMeetings(role).then(setList), [role]);
  useEffect(() => { reload(); }, [reload]);
  const byOfficeMeeting = useMemo(
    () => new Map(list.filter((m) => m.officeMeetingId).map((m) => [String(m.officeMeetingId), m])),
    [list],
  );
  const waiting = useMemo(() => list.filter((m) => m.status === 'AWAITING_TIME'), [list]);
  return { byOfficeMeeting, waiting, reload };
}

export const TYPE_LABELS = { office_hours: 'Office hours', report: 'Report' };
// A request the advisor or student has not picked a time for yet (only in the Coordinator's My Meetings)
export const WAITING_STATUS = 'Waiting for time';
