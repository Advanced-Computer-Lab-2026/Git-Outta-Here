// Requirements 70-82, 123: Advisor Advising Schedule Builder Page
// Wraps the collaborative AdvisingScheduleBuilder component for the Advisor actor
import React from 'react';
import AdvisingScheduleBuilder from '../../components/advising/AdvisingScheduleBuilder';

export default function ScheduleBuilderPage() {
  return <AdvisingScheduleBuilder userRole="ADVISOR" />;
}
