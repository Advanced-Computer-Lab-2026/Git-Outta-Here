// Requirements 59-82: advising schedule builder shell (Advising Schedules page)
// No ?studentId: the advisee picker. With ?studentId: loads the student through useScheduleBuilder and
// opens Mandatory courses (which also creates the draft) or, when the courses are settled, Slots.
// Pages: Mandatory courses -> Eligible courses -> Slots; each page's footer moves between them.
import React, { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import { useAdvisingDeadline } from '../../../hooks/useAdvisingDeadline';
import { usePageTitle } from '../../layout/PageTitleContext';
import { Notice } from '../../administrator/ui';
import DeadlineNotice from '../../common/DeadlineNotice/DeadlineNotice';
import AdviseePicker from './AdviseePicker';
import CoursesScreen from './CoursesScreen';
import ProcessedScheduleScreen from './ProcessedScheduleScreen';
import SlotsScreen from './SlotsScreen';
import SummerSchedules from './SummerSchedules';
import useScheduleBuilder from './useScheduleBuilder';
import './ScheduleBuilder.css';
import InteractiveLoadingScreen from '../../../components/common/LoadingScreen/InteractiveLoadingScreen';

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

// The page lives in the URL (?studentId=<id>&page=eligible|slots|processed; no page = mandatory courses),
// so the browser and the top bar Back button can move between the builder pages. A processed schedule has
// its own page value: it is not a step of the draft flow, so Back from it returns to the advisee list.
const PAGE_TO_SCREEN = { eligible: 'ELIGIBLE', slots: 'SLOTS', processed: 'SLOTS' };
const SCREEN_TO_PAGE = { ELIGIBLE: 'eligible', SLOTS: 'slots' };

// Reqs. 16, 17: after the active term's advising deadline no schedule can be built or changed.
export function deadlineClosedMessage(termName) {
  return `The advising deadline${termName ? ` for ${termName}` : ''} has passed. Advising schedules can no longer be built, changed or reopened.`;
}

function StudentBuilder({ studentId, userRole, deadline }) {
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

  // Top bar: "Courses · <student name>" on the course pages, "Schedule · <student name>" on the slots page.
  const studentName = student?.fullName || student?.user?.fullName || '';
  usePageTitle(studentName && screen ? `${screen === 'SLOTS' ? 'Schedule' : 'Courses'} · ${studentName}` : '');

  // Without a page in the URL the builder opens on Mandatory courses (step by step), except a processed
  // schedule, which opens its processed page; that replaces the URL entry so Back does not return to an
  // empty page. A processed schedule reached as page=slots is relabelled too, so Back skips the draft pages.
  useEffect(() => {
    if (loading) return;
    if (isProcessed && (!page || page === 'slots')) {
      setSearchParams({ studentId, page: 'processed' }, { replace: true });
      return;
    }
    if (page || initialScreen !== 'SLOTS') return;
    setSearchParams({ studentId, page: 'slots' }, { replace: true });
  }, [loading, page, initialScreen, isProcessed, studentId, setSearchParams]);

  // if (loading && !screen) return <BuilderSkeleton />;
  if (loading && !screen) return <InteractiveLoadingScreen />;
  if (loadError) return <Notice variant="error">{loadError}</Notice>;
  if (!screen) return null;

  // Slots waits for the status: a processed schedule has its own view.
  // if (screen === 'SLOTS' && loading) return <BuilderSkeleton />;
  if (screen === 'SLOTS' && loading) return <InteractiveLoadingScreen />;

  // A processed schedule: the student's weekly-schedule page with Reopen (Reqs. 81, 82). After the advising
  // deadline it stays readable, without Reopen.
  if (screen === 'SLOTS' && isProcessed) {
    return (
      <ProcessedScheduleScreen
        builder={builder}
        studentId={studentId}
        canReopen={!deadline.passed}
        onReopened={() => setScreen('MANDATORY')}
        onReopenFailed={() => setScreen('SLOTS')}
      />
    );
  }

  // After the advising deadline the builder pages do not open (also when reached by a direct link).
  if (deadline.passed) return <DeadlineNotice>{deadlineClosedMessage(deadline.termName)}</DeadlineNotice>;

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
  const deadline = useAdvisingDeadline();

  if (!studentId) {
    return (
      <>
        {/* Req. 137: paid Summer courses waiting for a final schedule review */}
        <SummerSchedules />
        <AdviseePicker
          userRole={userRole}
          closedMessage={deadline.passed ? deadlineClosedMessage(deadline.termName) : ''}
          onOpen={(id) => setSearchParams({ studentId: id })}
        />
      </>
    );
  }
  // Wait for the deadline so a closed builder never shows its pages first.
  // if (deadline.loading) return <BuilderSkeleton />;
  if (deadline.loading) return <InteractiveLoadingScreen />;
  // key: a different student starts from a fresh hook state.
  return <StudentBuilder key={studentId} studentId={studentId} userRole={userRole} deadline={deadline} />;
}
