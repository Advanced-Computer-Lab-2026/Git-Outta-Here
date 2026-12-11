import { scheduleBuilderBackTarget } from './scheduleBuilderBack';

const navigationGroups = [
  {
    key: 'overview',
    label: 'Overview',
    items: [
      { to: '/coordinator/dashboard', label: 'Dashboard' },
      { to: '/coordinator/pending-work', label: 'Pending Work' },
      { to: '/coordinator/activity', label: 'Activity History' },
      { to: '/coordinator/calendar', label: 'Calendar Sync' },
    ],
  },
  {
    key: 'people',
    label: 'Staff & Students',
    items: [
      { to: '/coordinator/advisors', label: 'Advisors' },
      { to: '/coordinator/students', label: 'Students' },
    ],
  },
  {
    key: 'academic',
    label: 'Academic',
    items: [
      { to: '/coordinator/schedule-builder', label: 'Advising Schedules' },
      { to: '/coordinator/office-hours', label: 'Office Hours', match: ['/coordinator/office-hours', '/coordinator/meetings/'] },
      { to: '/coordinator/schedule-templates', label: 'Group Schedules' },
      { to: '/coordinator/graduation-plans', label: 'Graduation Plans' },
       { to: '/coordinator/summer-finalize', label: 'Summer Courses' },
    ],
  },
  {
    key: 'exams',
    label: 'Exams',
    items: [{ to: '/coordinator/exam-schedules', label: 'Exam Schedules' }],
  },
  {
    key: 'requests',
    label: 'Manage Requests',
    items: [
      { to: '/coordinator/requests/slot-changes', label: 'Slot Change' },
      { to: '/coordinator/requests/mandatory-removal', label: 'Course Removal' },
      { to: '/coordinator/requests/extra-hours', label: 'Extra Hours' },
      { to: '/coordinator/requests/exit-exams', label: 'Exit Exam' },
    ],
  },
  {
    key: 'advisor-feedback',
    label: 'Advisor Feedback',
    items: [
      { to: '/coordinator/advisor-ratings', label: 'Advisors Performance', match: ['/coordinator/advisor-ratings', '/coordinator/advisor-reports'] },
    ],
  },
  {
    key: 'financials',
    label: 'Financials & Fees',
    items: [{ to: '/coordinator/extra-hours-financials', label: 'Extra Hours Financials' }],
  },
];

function getPageTitle(pathname, search = '') {
  if (pathname === '/coordinator/extra-hours-financials') {
    if (search.includes('view=history')) return 'Extra Hours Financial History';
    return search.includes('record=') ? 'Extra Hours Financial Details' : 'Extra Hours Financials';
  }
  if (pathname === '/coordinator/dashboard') return 'Dashboard';
  if (pathname === '/coordinator/calendar') return 'Calendar Sync';
  if (pathname === '/coordinator/office-hours') return 'Office Hours';
  if (/^\/coordinator\/office-hours\/[^/]+\/reschedule$/.test(pathname)) return 'Reschedule';
  if (pathname.startsWith('/coordinator/office-hours/')) return 'Meeting Details';
  if (pathname === '/coordinator/profile') return 'My Profile';
  if (pathname === '/coordinator/students') return 'Students';
  if (/^\/coordinator\/students\/[^/]+\/history$/.test(pathname)) return 'Scheduling History';
  if (/^\/coordinator\/students\/[^/]+\/advisor$/.test(pathname)) return 'Advisor Assignment';
  if (/^\/coordinator\/students\/[^/]+\/academic-records$/.test(pathname)) return 'Academic Records';
  if (/^\/coordinator\/students\/[^/]+$/.test(pathname)) return 'Student Details';
  if (pathname === '/coordinator/pending-work') return 'Pending Work';
  if (pathname === '/coordinator/requests/exit-exams') return 'Exit Exam Requests';
  if (/^\/coordinator\/requests\/exit-exams\/[^/]+$/.test(pathname)) return 'Exit Exam Request Details';
  if (pathname === '/coordinator/graduation-plans') return 'Graduation Plans';
  if (/^\/coordinator\/graduation-plans\/[^/]+$/.test(pathname)) {
    return search.includes('view=history') ? 'Graduation Plan History' : 'Graduation Plan Details';
  }
  if (pathname === '/coordinator/requests/extra-hours') {
    if (search.includes('view=history')) return 'Extra Hours Request History';
    return search.includes('request=') ? 'Extra Hours Request Details' : 'Extra Hours Requests';
  }
  if (pathname === '/coordinator/requests/slot-changes') return 'Slot Change Requests';
  if (/^\/coordinator\/requests\/slot-changes\/[^/]+$/.test(pathname)) return 'Slot Change Request Details';
  if (pathname === '/coordinator/advisors') return 'Advisors';
  if (/^\/coordinator\/advisors\/[^/]+$/.test(pathname)) return 'Advisor Details';
  if (pathname === '/coordinator/notifications') return 'Notifications';
  if (pathname === '/coordinator/advisor-ratings') return 'Advisors Performance';
  if (pathname === '/coordinator/advisor-ratings/by-advisor') return 'Ratings by Advisor';
  if (pathname === '/coordinator/advisor-ratings/workload') return 'Advisor Workload';
  if (pathname === '/coordinator/advisor-ratings/comments') return 'Rating Comments';
  if (pathname === '/coordinator/advisor-ratings/history') return 'Advisor History';
  if (pathname.startsWith('/coordinator/advisor-ratings/') && pathname.includes('/meetings/')) return 'Meeting Details';
  if (pathname.startsWith('/coordinator/advisor-ratings/')) return 'Advisor Feedback History';
  if (pathname === '/coordinator/advisor-reports') return 'Advisor Reports';
  if (pathname.startsWith('/coordinator/advisor-reports/')) return 'Report Details';
  if (pathname.startsWith('/coordinator/meetings/')) return 'Meeting Details';
  if (pathname === '/coordinator/schedule-templates') {
    // The list is "Group Schedules"; opening or creating a template shows its details.
    if (/(^|[?&])new=/.test(search)) return 'Create Group Schedule';
    return /(^|[?&])edit=/.test(search) ? 'Group Schedule Details' : 'Group Schedules';
  }
  if (/^\/coordinator\/schedule-templates\/[^/]+\/students$/.test(pathname)) return 'Assign Students';
  if (pathname === '/coordinator/schedule-builder') return 'Advising Schedules';
  if (pathname === '/coordinator/activity') return 'Activity History';
  if (/^\/coordinator\/activity\/[^/]+$/.test(pathname)) return 'Scheduling History Details';
  if (pathname === '/coordinator/requests/mandatory-removal') return 'Course Removal Requests';
  if (/^\/coordinator\/requests\/mandatory-removal\/[^/]+$/.test(pathname)) return 'Course Removal Request Details';
  if (pathname === '/coordinator/summer-finalize') return 'Summer Courses';
  if (pathname === '/coordinator/exam-schedules') return 'Exam Schedules';
  if (pathname.startsWith('/coordinator/exam-schedules/')) return 'Exam Schedule Details';
  return 'Coordinator Portal';
}

const coordinatorShellConfig = {
  role: 'coordinator',
  roleLabel: 'Coordinator',
  homePath: '/coordinator/dashboard',
  profilePath: '/coordinator/profile',
  getNavigationGroups: () => navigationGroups,
  // A page opened from another section (a request or a student opened from Pending Work, a history entry
  // opened from a student's history) keeps the sidebar link of the page it was opened from highlighted.
  isItemActive: (pathname, item, locationState) => {
    const from = locationState?.from;
    const items = navigationGroups.flatMap((group) => group.items);
    const fromItem = from && from.split('?')[0] !== pathname
      ? items.find((entry) => from === entry.to || from.startsWith(`${entry.to}/`) || from.startsWith(`${entry.to}?`))
      : null;
    if (fromItem) return fromItem.to === item.to;
    return pathname === item.to || pathname.startsWith(`${item.to}/`)
      // Extra paths an item stands for (Office Hours also covers the details page of an advisor feedback meeting)
      || (item.match || []).some((path) => pathname.startsWith(path));
  },
  endPaths: ['/coordinator/dashboard'],
  syncOpenGroup: false,
  getPageTitle,
  // Back returns to the page the user came from, so a page reached from Pending Work, a list, a notification or a
  // student goes back to where it was opened. Inside a student's schedule builder it is the previous builder page
  // (Slots -> Eligible -> Mandatory -> the student list). A page opened directly (no history, for example from a
  // bookmark or after a refresh in a new tab) goes up one level instead, or to the dashboard.
  onBack: ({ navigate, pathname, search, locationState }) => {
    const builderTarget = scheduleBuilderBackTarget('/coordinator/schedule-builder', pathname, search);
    if (builderTarget) {
      navigate(builderTarget);
      return;
    }
    // A history entry returns to the page it was opened from (the activity list or a student's history).
    if (/^\/coordinator\/activity\/[^/]+$/.test(pathname) && locationState?.from) {
      navigate(locationState.from);
      return;
    }
    if (window.history.state && window.history.state.idx > 0) {
      navigate(-1);
      return;
    }
    const studentSub = pathname.match(/^\/coordinator\/students\/([^/]+)\/(history|academic-records|advisor)$/);
    if (pathname === '/coordinator/extra-hours-financials' && search.includes('record=')) {
      const recordId = new URLSearchParams(search).get('record');
      navigate(search.includes('view=history')
        ? `/coordinator/extra-hours-financials?record=${recordId}`
        : '/coordinator/extra-hours-financials');
    } else if (/^\/coordinator\/activity\/[^/]+$/.test(pathname)) navigate('/coordinator/activity');
    else if (/^\/coordinator\/office-hours\/[^/]+\/reschedule$/.test(pathname)) navigate(pathname.replace(/\/reschedule$/, ''));
    else if (/^\/coordinator\/office-hours\/[^/]+$/.test(pathname)) navigate('/coordinator/office-hours');
    else if (pathname.startsWith('/coordinator/meetings/')) navigate('/coordinator/office-hours?tab=meetings');
    else if (studentSub) navigate(`/coordinator/students/${studentSub[1]}`);
    else if (/^\/coordinator\/students\/[^/]+$/.test(pathname)) navigate('/coordinator/students');
    else if (/^\/coordinator\/advisors\/[^/]+$/.test(pathname)) navigate('/coordinator/advisors');
    else if (/^\/coordinator\/graduation-plans\/[^/]+$/.test(pathname)) navigate('/coordinator/graduation-plans');
    else if (/^\/coordinator\/requests\/exit-exams\/[^/]+$/.test(pathname)) navigate('/coordinator/requests/exit-exams');
    else if (/^\/coordinator\/requests\/mandatory-removal\/[^/]+$/.test(pathname)) navigate('/coordinator/requests/mandatory-removal');
    else if (pathname.startsWith('/coordinator/exam-schedules/')) navigate('/coordinator/exam-schedules');
    else navigate('/coordinator/dashboard');
  },
  backLabel: 'Back to previous section',
};

export default coordinatorShellConfig;
