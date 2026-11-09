// Requirements 70-82, 123: Coordinator Advising Schedule Builder Page
// Wraps the collaborative AdvisingScheduleBuilder component for the Coordinator actor
import React from 'react';
import AdvisingScheduleBuilder from '../../components/advising/AdvisingScheduleBuilder';

export default function CoordinatorScheduleBuilderPage() {
  return <AdvisingScheduleBuilder userRole="COORDINATOR" />;
}
