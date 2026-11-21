// Requirements 59-82: advising schedule builder shell (Advising Schedules page)
// No ?studentId: the advisee picker. With ?studentId: loads the student through useScheduleBuilder and
// opens Mandatory courses (which also creates the draft) or, when the courses are settled, Slots.
// Pages: Mandatory courses -> Eligible courses -> Slots; each page's footer moves between them.
// The Slots screen is still served by the previous builder until it is rebuilt.
import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import { Notice } from '../../administrator/ui';
import AdvisingScheduleBuilder from '../AdvisingScheduleBuilder';
import AdviseePicker from './AdviseePicker';
import CoursesScreen from './CoursesScreen';
import useScheduleBuilder from './useScheduleBuilder';
import './ScheduleBuilder.css';

// Placeholder in the shape of the course page (student line, credit-hours card, table rows) while the
// first data of a student arrives.
function BuilderSkeleton() {
  return (
    <div className="schedule-builder__skeleton" aria-busy="true" aria-label="Loading the student">
      <div className="schedule-builder__skeleton-bar schedule-builder__skeleton-bar--line" />
      <div className="schedule-builder__skeleton-bar schedule-builder__skeleton-bar--card" />
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="schedule-builder__skeleton-bar schedule-builder__skeleton-bar--row" />
      ))}
    </div>
  );
}

function StudentBuilder({ studentId, userRole }) {
  const { user } = useAuth();
  const builder = useScheduleBuilder(studentId, userRole, String(user?._id || user?.id || user?.email || ''));
  const { loading, loadError, student, initialScreen, reload } = builder;
  const [screen, setScreen] = useState(null);

  // The first screen comes from the loaded data; after that the advisor moves between screens.
  useEffect(() => {
    if (loading) return;
    setScreen((current) => current || initialScreen);
  }, [loading, initialScreen]);

  if (loading && !screen) return <BuilderSkeleton />;
  if (loadError) return <Notice variant="error">{loadError}</Notice>;
  if (!screen) return null;

  // Part 5 of the rebuild replaces this with the new Slots screen.
  if (screen === 'SLOTS') {
    return (
      <AdvisingScheduleBuilder
        userRole={userRole}
        initialView="SCHEDULE"
        onBackToCourses={() => {
          setScreen('ELIGIBLE');
          reload();
        }}
      />
    );
  }

  return (
    <div className="schedule-builder">
      <p className="schedule-builder__identity">
        <strong>{student?.fullName || student?.user?.fullName || studentId}</strong>
        <span>{student?.studentId || studentId}</span>
        <span>{student?.workflowStatus || 'Not Started'}</span>
      </p>
      <CoursesScreen builder={builder} view={screen} onNavigate={setScreen} />
    </div>
  );
}

export default function ScheduleBuilder({ userRole = 'ADVISOR' }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const studentId = searchParams.get('studentId') || '';

  if (!studentId) {
    return <AdviseePicker userRole={userRole} onOpen={(id) => setSearchParams({ studentId: id })} />;
  }
  // key: a different student starts from a fresh hook state.
  return <StudentBuilder key={studentId} studentId={studentId} userRole={userRole} />;
}
