// Requirements 59-82, 123: Coordinator Advising Schedules page
// Renders the advising schedule builder shell (advisee picker, then the builder screens) for the Coordinator
import React from 'react';
import ScheduleBuilder from '../../components/advising/scheduleBuilder/ScheduleBuilder';

export default function CoordinatorScheduleBuilderPage() {
  return <ScheduleBuilder userRole="COORDINATOR" />;
}
