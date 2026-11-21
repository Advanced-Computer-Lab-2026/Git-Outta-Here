// Requirements 59-82: advising schedule builder shell (Advising Schedules page)
// No ?studentId: the advisee picker. With ?studentId: loads the student through useScheduleBuilder and
// opens Mandatory courses (which also creates the draft) or, when the courses are settled, Slots.
// Pages: Mandatory courses -> Eligible courses -> Slots; each page's footer moves between them.
import React, { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import { usePageTitle } from '../../layout/PageTitleContext';
import { Notice } from '../../administrator/ui';
import AdviseePicker from './AdviseePicker';
import CoursesScreen from './CoursesScreen';
import ProcessedScheduleScreen from './ProcessedScheduleScreen';
import SlotsScreen from './SlotsScreen';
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

// The page lives in the URL (?studentId=<id>&page=eligible|slots; no page = mandatory courses), so the
// browser and the top bar Back button can move between the builder pages.
const PAGE_TO_SCREEN = { eligible: 'ELIGIBLE', slots: 'SLOTS' };
const SCREEN_TO_PAGE = { ELIGIBLE: 'eligible', SLOTS: 'slots' };

function StudentBuilder({ studentId, userRole }) {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const builder = useScheduleBuilder(studentId, userRole, String(user?._id || user?.id || user?.email || ''));
  const { loading, loadError, student, initialScreen, isProcessed } = builder;
  const page = searchParams.get('page');
  // An unknown page value means mandatory courses; with no page the loaded data decides.
  let screen = PAGE_TO_SCREEN[page] || (page ? 'MANDATORY' : null);
  if (!screen && !loading) screen = initialScreen === 'SLOTS' ? 'SLOTS' : 'MANDATORY';
  const setScreen = (next, { replace = false } = {}) => {
    const nextPage = SCREEN_TO_PAGE[next];
    setSearchParams(nextPage ? { studentId, page: nextPage } : { studentId }, { replace });
  };

  // Top bar: "<student name> · Courses" on the course pages, "<student name> · Schedule" on the slots page.
  const studentName = student?.fullName || student?.user?.fullName || '';
  usePageTitle(studentName && screen ? `${studentName} · ${screen === 'SLOTS' ? 'Schedule' : 'Courses'}` : '');

  // Without a page in the URL, the first page comes from the loaded data (Slots for a processed schedule
  // or settled courses); it replaces the URL entry so Back does not return to an empty page.
  useEffect(() => {
    if (loading || page || initialScreen !== 'SLOTS') return;
    setSearchParams({ studentId, page: 'slots' }, { replace: true });
  }, [loading, page, initialScreen, studentId, setSearchParams]);

  if (loading && !screen) return <BuilderSkeleton />;
  if (loadError) return <Notice variant="error">{loadError}</Notice>;
  if (!screen) return null;

  // Slots waits for the status: a processed schedule has its own view.
  if (screen === 'SLOTS' && loading) return <BuilderSkeleton />;

  // A processed schedule: the student's weekly-schedule page with Reopen (Reqs. 81, 82).
  if (screen === 'SLOTS' && isProcessed) {
    return (
      <ProcessedScheduleScreen
        builder={builder}
        studentId={studentId}
        onReopened={() => setScreen('MANDATORY')}
        onReopenFailed={() => setScreen('SLOTS')}
      />
    );
  }

  return (
    <div className="schedule-builder">
      {screen === 'SLOTS'
        ? <SlotsScreen builder={builder} />
        : <CoursesScreen builder={builder} view={screen} onNavigate={(next) => setScreen(next)} />}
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
