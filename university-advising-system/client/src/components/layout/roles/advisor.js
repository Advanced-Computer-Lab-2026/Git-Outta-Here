import { scheduleBuilderBackTarget } from './scheduleBuilderBack';

const navigationGroups = [
  {
    key: 'overview',
    label: 'Overview',
    items: [
      { to: '/advisor/dashboard', label: 'Dashboard' },
      { to: '/advisor/calendar', label: 'Calendar Sync' },
    ],
  },
  {
    key: 'people',
    label: 'Students',
    items: [
      { to: '/advisor/students', label: 'Advisees' },
      { to: '/advisor/meetings', label: 'Coordinator Meetings' },
    ],
  },
  {
    key: 'academic',
    label: 'Academic',
    items: [
      { to: '/advisor/schedule-builder', label: 'Advising Schedules' },
      { to: '/advisor/office-hours', label: 'Office Hours' },
      { to: '/advisor/graduation-plans', label: 'Graduation Plans' },
      { to: '/advisor/summer-schedules', label: 'Summer Schedules' },
    ],
  },
  {
    key: 'exams',
    label: 'Exams',
    items: [{ to: '/advisor/exams', label: 'Exam Schedule' }],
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
  {
    key: 'food',
    label: 'Extra Services',
    items: [
      { to: '/advisor/orders', label: 'My Orders' },
      { to: '/advisor/food-orders', label: 'Order Food' },
    ],
  },
];

function handleBack({ navigate, pathname, search, locationState }) {
  // Extra hours: a request's history goes back to the request; the request and the new request page go back to the list.
  if (pathname === '/advisor/requests/extra-hours' && search && search.includes('view=history')) {
    navigate(`/advisor/requests/extra-hours?request=${new URLSearchParams(search).get('request')}`);
    return;
  }
  if (pathname === '/advisor/requests/extra-hours' && search && (search.includes('view=create') || search.includes('request='))) {
    navigate('/advisor/requests/extra-hours');
    return;
  }
  // An exit exam request and the new request page go back to the list.
  if (pathname.startsWith('/advisor/requests/exit-exams/')) {
    navigate('/advisor/requests/exit-exams');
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
  // A meeting returns to the tab it was opened from; opened directly, it goes up to Office Hours.
  if (pathname.startsWith('/advisor/office-hours/')) {
    if (window.history.state && window.history.state.idx > 0) navigate(-1);
    else navigate('/advisor/office-hours');
    return;
  }
  if (pathname.includes('/students/')) {
    navigate('/advisor/students');
    return;
  }
  if (pathname.startsWith('/advisor/orders/')) {
    if (window.history.state && window.history.state.idx > 0) navigate(-1);
    else navigate('/advisor/orders');
    return;
  }
  // Outlet menu page goes back to the food orders page (or browser history if navigated from there).
  if (pathname.startsWith('/advisor/food-orders/')) {
    if (window.history.state && window.history.state.idx > 0) navigate(-1);
    else navigate('/advisor/food-orders');
    return;
  }
  // Step 2 (?step=menu) and Step 3 (?step=checkout) on Food Orders step back through the wizard.
  if (pathname === '/advisor/food-orders' && search) {
    const step = new URLSearchParams(search).get('step');
    if (step === 'checkout') {
      navigate('/advisor/food-orders?step=menu');
      return;
    }
    if (step === 'menu') {
      navigate('/advisor/food-orders');
      return;
    }
  }
  navigate('/advisor/dashboard');
}

function getPageTitle(pathname, search = '') {
  if (pathname === '/advisor/dashboard') return 'Dashboard';
  if (pathname === '/advisor/calendar') return 'Calendar Sync';
  if (pathname === '/advisor/exams') return 'Exam Schedule';
  if (pathname === '/advisor/office-hours') return 'Office Hours';
  if (/^\/advisor\/office-hours\/[^/]+\/reschedule$/.test(pathname)) return 'Reschedule';
  if (pathname.startsWith('/advisor/office-hours/')) return 'Meeting Details';
  if (pathname === '/advisor/profile') return 'My Profile';
  if (pathname === '/advisor/students') return 'Advisees';
  if (/^\/advisor\/students\/[^/]+\/academic-records$/.test(pathname)) return 'Academic Records';
  if (/^\/advisor\/students\/[^/]+$/.test(pathname)) return 'Student Details';
  if (pathname === '/advisor/notifications') return 'Notifications';
  if (pathname === '/advisor/meetings') return 'Coordinator Meetings';
  if (pathname === '/advisor/schedule-builder') return 'Advising Schedules';
  if (pathname === '/advisor/graduation-plans') return 'Graduation Plans';
  if (pathname === '/advisor/graduation-plans/new') return 'New Graduation Plan';
  if (pathname.startsWith('/advisor/graduation-plans/')) return 'Graduation Plan';
  if (pathname === '/advisor/requests/slot-changes') return 'Slot Change Requests';
  if (pathname.startsWith('/advisor/requests/slot-changes/')) return 'Slot Change Request Details';
  if (pathname === '/advisor/requests/exit-exams') return 'Exit Exam Requests';
  if (pathname === '/advisor/requests/exit-exams/new') return 'New Exit Exam Request';
  if (pathname.startsWith('/advisor/requests/exit-exams/')) return 'Exit Exam Request Details';
  if (pathname === '/advisor/requests/extra-hours') {
    if (search.includes('view=history')) return 'Extra Hours Request History';
    if (search.includes('view=create')) return 'Request Extra Hours';
    return search.includes('request=') ? 'Extra Hours Request Details' : 'Extra Hours Requests';
  }
  if (pathname === '/advisor/summer-schedules') return 'Summer Schedules';
  if (pathname === '/advisor/orders') return 'My Orders';
  if (pathname.startsWith('/advisor/orders/')) return 'Order Details';
  if (pathname.startsWith('/advisor/food-orders')) return 'Order Food';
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
    if (pathname.startsWith('/advisor/food-orders')) {
      return item.to === '/advisor/food-orders';
    }
    return pathname === item.to || pathname.startsWith(`${item.to}/`);
    
  },
  endPaths: ['/advisor/dashboard', '/advisor/requests'],
  syncOpenGroup: false,
  getPageTitle,
  onBack: handleBack,
  backLabel: 'Back to advisor dashboard',
};

export default advisorShellConfig;
