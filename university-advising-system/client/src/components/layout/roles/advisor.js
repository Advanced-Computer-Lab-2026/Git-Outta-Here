import { scheduleBuilderBackTarget } from './scheduleBuilderBack';

const navigationGroups = [
  {
    key: 'overview',
    label: 'Overview',
    items: [{ to: '/advisor/dashboard', label: 'Dashboard' }],
  },
  {
    key: 'people',
    label: 'Students',
    items: [{ to: '/advisor/students', label: 'Advisees' }],
  },
  {
    key: 'academic',
    label: 'Academic',
    items: [
      { to: '/advisor/schedule-builder', label: 'Advising Schedules' },
      { to: '/advisor/graduation-plans', label: 'Graduation Plans' },
    ],
  },
  {
    key: 'requests',
    label: 'Manage Requests',
    items: [
      { to: '/advisor/requests/slot-changes', label: 'Slot Change' },
      { to: '/advisor/requests/extra-hours', label: 'Extra Hours' },
      { to: '/advisor/requests/exit-exams', label: 'Exit Exam' },
    ],
  },
];

function handleBack({ navigate, pathname, search, locationState }) {
  // Extra hours request workspace / request details -> back to the extra hours requests list.
  if (pathname === '/advisor/requests/extra-hours' && search && (search.includes('view=create') || search.includes('request='))) {
    navigate('/advisor/requests/extra-hours');
    return;
  }
  if (pathname.includes('/schedule-builder')) {
    // Inside a student's builder: the previous builder page, then the advisee list.
    navigate(scheduleBuilderBackTarget('/advisor/schedule-builder', pathname, search) || '/advisor/dashboard');
    return;
  }
  // A graduation plan returns to the list it was opened from (its Eligible students or Submitted plans tab).
  if (pathname.startsWith('/advisor/graduation-plans/')) {
    if (window.history.state && window.history.state.idx > 0) navigate(-1);
    else navigate('/advisor/graduation-plans');
    return;
  }
  const academicMatch = pathname.match(/^\/advisor\/students\/([^/]+)\/academic-records$/);
  if (academicMatch) {
    navigate(`/advisor/students/${academicMatch[1]}`);
    return;
  }
  // The slot change list returns to the advising schedule when it was opened from its "Review slot change request"
  // button; opened from the sidebar it goes to the dashboard.
  if (pathname === '/advisor/requests/slot-changes' && locationState?.from) {
    navigate(locationState.from);
    return;
  }
  // A slot change request returns to the page it was opened from (the list or a notification); opened directly,
  // it goes up to the list.
  if (pathname.startsWith('/advisor/requests/slot-changes/')) {
    if (window.history.state && window.history.state.idx > 0) navigate(-1);
    else navigate('/advisor/requests/slot-changes');
    return;
  }
  if (pathname.includes('/students/')) {
    navigate('/advisor/students');
    return;
  }
  navigate('/advisor/dashboard');
}

function getPageTitle(pathname) {
  if (pathname === '/advisor/dashboard') return 'Dashboard';
  if (pathname === '/advisor/profile') return 'My Profile';
  if (pathname === '/advisor/students') return 'Advisees';
  if (/^\/advisor\/students\/[^/]+\/academic-records$/.test(pathname)) return 'Academic Records';
  if (/^\/advisor\/students\/[^/]+$/.test(pathname)) return 'Student Details';
  if (pathname === '/advisor/notifications') return 'Notifications';
  if (pathname === '/advisor/schedule-builder') return 'Advising Schedules';
  if (pathname === '/advisor/graduation-plans') return 'Graduation Plans';
  if (pathname === '/advisor/graduation-plans/new') return 'New Graduation Plan';
  if (pathname.startsWith('/advisor/graduation-plans/')) return 'Graduation Plan';
  if (pathname === '/advisor/requests/slot-changes') return 'Slot Change Requests';
  if (pathname.startsWith('/advisor/requests/slot-changes/')) return 'Slot Change Request Details';
  return 'Advisor Portal';
}

const advisorShellConfig = {
  role: 'advisor',
  roleLabel: 'Advisor',
  homePath: '/advisor/dashboard',
  profilePath: '/advisor/profile',
  getNavigationGroups: () => navigationGroups,
  // A page opened from the advising schedule (the slot change requests of its review button) keeps Advising Schedules
  // highlighted instead of Slot Change.
  isItemActive: (pathname, item, locationState) => {
    const from = locationState?.from;
    if (from && from.startsWith('/advisor/schedule-builder') && pathname.startsWith('/advisor/requests/slot-changes')) {
      return item.to === '/advisor/schedule-builder';
    }
    if (item.to === '/advisor/requests') return pathname === '/advisor/requests';
    return pathname === item.to || pathname.startsWith(`${item.to}/`);
  },
  endPaths: ['/advisor/dashboard', '/advisor/requests'],
  syncOpenGroup: false,
  getPageTitle,
  onBack: handleBack,
  backLabel: 'Back to advisor dashboard',
};

export default advisorShellConfig;
