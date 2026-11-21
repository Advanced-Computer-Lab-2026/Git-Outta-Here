// Requirements 59-82, 123: Advisor Advising Schedules page
// Renders the advising schedule builder shell (advisee picker, then the builder screens) for the Advisor
import React from 'react';
import ScheduleBuilder from '../../components/advising/scheduleBuilder/ScheduleBuilder';

export default function ScheduleBuilderPage() {
  return <ScheduleBuilder userRole="ADVISOR" />;
}
