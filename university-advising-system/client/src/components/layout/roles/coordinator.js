import { scheduleBuilderBackTarget } from './scheduleBuilderBack';

const navigationGroups = [
  {
    key: 'overview',
    label: 'Overview',
    items: [
      { to: '/coordinator/dashboard', label: 'Dashboard' },
      { to: '/coordinator/pending-work', label: 'Pending Work' },
      { to: '/coordinator/activity', label: 'Activity History' },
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
      { to: '/coordinator/schedule-templates', label: 'Group Schedules' },
      { to: '/coordinator/graduation-plans', label: 'Graduation Plans' },
    ],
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
  if (pathname === '/coordinator/profile') return 'My Profile';
  if (pathname === '/coordinator/students') return 'Students';
  if (/^\/coordinator\/students\/[^/]+\/history$/.test(pathname)) return 'Scheduling History';
  if (/^\/coordinator\/students\/[^/]+\/academic-records$/.test(pathname)) return 'Academic Records';
  if (/^\/coordinator\/students\/[^/]+$/.test(pathname)) return 'Student Details';
  if (pathname === '/coordinator/advisors') return 'Advisors';
  if (/^\/coordinator\/advisors\/[^/]+$/.test(pathname)) return 'Advisor Details';
  if (pathname === '/coordinator/notifications') return 'Notifications';
  if (pathname === '/coordinator/schedule-templates') return 'Group Schedules';
  if (/^\/coordinator\/schedule-templates\/[^/]+\/students$/.test(pathname)) return 'Assign Students';
  if (pathname === '/coordinator/schedule-builder') return 'Advising Schedules';
  if (pathname === '/coordinator/activity') return 'Activity History';
  if (/^\/coordinator\/activity\/[^/]+$/.test(pathname)) return 'Scheduling History Details';
  if (pathname === '/coordinator/requests/mandatory-removal') return 'Course Removal Requests';
  if (/^\/coordinator\/requests\/mandatory-removal\/[^/]+$/.test(pathname)) return 'Course Removal Request Details';
  return 'Coordinator Portal';
}

const coordinatorShellConfig = {
  role: 'coordinator',
  roleLabel: 'Coordinator',
  homePath: '/coordinator/dashboard',
  profilePath: '/coordinator/profile',
  getNavigationGroups: () => navigationGroups,
  isItemActive: (pathname, item, locationState) => {
    // A history entry opened from a student's history keeps the Students link highlighted.
    if (/^\/coordinator\/activity\/[^/]+$/.test(pathname) && locationState?.from) {
      return locationState.from.startsWith(item.to);
    }
    return pathname === item.to || pathname.startsWith(`${item.to}/`);
  },
  endPaths: ['/coordinator/dashboard'],
  syncOpenGroup: false,
  getPageTitle,
  // Back returns to the previous page. Inside a student's schedule builder it is the previous builder page
  // (Slots -> Eligible -> Mandatory -> the student list). With no history (page opened directly), go to the
  // dashboard.
  onBack: ({ navigate, pathname, search, locationState }) => {
    const builderTarget = scheduleBuilderBackTarget('/coordinator/schedule-builder', pathname, search);
    if (builderTarget) navigate(builderTarget);
    // Same fixed routes as the administrator: financial history -> record details -> record list.
    else if (pathname === '/coordinator/extra-hours-financials' && search.includes('record=')) {
      const recordId = new URLSearchParams(search).get('record');
      navigate(search.includes('view=history')
        ? `/coordinator/extra-hours-financials?record=${recordId}`
        : '/coordinator/extra-hours-financials');
    }
    // A history entry returns to the page it was opened from (the activity list or a student's history).
    else if (/^\/coordinator\/activity\/[^/]+$/.test(pathname)) navigate(locationState?.from || '/coordinator/activity');
    else if (/^\/coordinator\/students\/([^/]+)\/(history|academic-records)$/.test(pathname)) {
      navigate(`/coordinator/students/${pathname.split('/')[3]}`);
    }
    else if (/^\/coordinator\/students\/[^/]+$/.test(pathname)) navigate('/coordinator/students');
    else if (/^\/coordinator\/advisors\/[^/]+$/.test(pathname)) navigate('/coordinator/advisors');
    // A removal request details page goes back to the request list, even when opened from a notification.
    else if (/^\/coordinator\/requests\/mandatory-removal\/[^/]+$/.test(pathname)) navigate('/coordinator/requests/mandatory-removal');
    else if (window.history.state && window.history.state.idx > 0) navigate(-1);
    else navigate('/coordinator/dashboard');
  },
  backLabel: 'Back to previous section',
};

export default coordinatorShellConfig;
