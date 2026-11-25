const overviewGroup = {
  key: 'overview',
  label: 'Overview',
  items: [
    { to: '/student/dashboard', label: 'Dashboard' },
    { to: '/student/calendar', label: 'Calendar Sync' },
  ],
};

// Regular students.
const normalNavigationGroups = [
  overviewGroup,
  {
    key: 'academic',
    label: 'Academic',
    items: [
      { to: '/student/schedule', label: 'Weekly Schedule' },
      { to: '/student/registered-courses', label: 'Registered Courses' },
    ],
  },
  {
    key: 'requests',
    label: 'Manage Requests',
    items: [{ to: '/student/swaps', label: 'Schedule Swap' }],
  },
];

// Students in the advising programme.
const advisingNavigationGroups = [
  overviewGroup,
  {
    key: 'academic',
    label: 'Academic',
    items: [
      { to: '/student/schedule', label: 'Weekly Schedule' },
      { to: '/student/registered-courses', label: 'Registered Courses' },
      { to: '/student/preferences', label: 'Scheduling Preferences' },
      { to: '/student/graduation', label: 'Graduation Plan' },
      { to: '/student/academic-records', label: 'Academic Records' },
    ],
  },
  {
    key: 'financials',
    label: 'Financials & Fees',
    items: [
      { to: '/student/extra-hours', label: 'Extra Hours Financials' },
      { to: '/student/transactions', label: 'Payments' },
    ],
  },
];

function getPageTitle(pathname) {
  if (pathname === '/student/dashboard') return 'Dashboard';
  if (pathname === '/student/profile') return 'My Profile';
  if (pathname === '/student/notifications') return 'Notifications';
  if (pathname === '/student/schedule') return 'My Weekly Schedule';
  if (/^\/student\/registered-courses\/[^/]+/.test(pathname)) return 'Registered Course Details';
  if (pathname.startsWith('/student/registered-courses')) return 'Registered Courses';
  if (pathname === '/student/swaps') return 'Schedule Swap Requests';
  if (pathname === '/student/swaps/request') return 'Request Swap';
  if (pathname.startsWith('/student/awaiting-payments/')) return 'Pay or Defer';
  if (pathname === '/student/transactions') return 'Payments';
  return 'Student Portal';
}

const isAdvising = (user) => user?.studentType === 'ADVISING';

const studentShellConfig = {
  role: 'student',
  roleLabel: 'Student',
  homePath: '/student/dashboard',
  profilePath: '/student/profile',
  getNavigationGroups: (user) => (isAdvising(user) ? advisingNavigationGroups : normalNavigationGroups),
  isItemActive: (pathname, item) => {
    if (item.to === '/student/dashboard') return pathname === '/student/dashboard';
    // Pay or Defer is opened from Payments, so Payments stays highlighted there.
    if (item.to === '/student/transactions' && pathname.startsWith('/student/awaiting-payments/')) return true;
    return pathname === item.to || pathname.startsWith(`${item.to}/`);
  },
  endPaths: ['/student/dashboard'],
  syncOpenGroup: false,
  getPageTitle,
  onBack: ({ navigate, locationKey }) => (locationKey !== 'default' ? navigate(-1) : navigate('/student/dashboard')),
  backLabel: 'Go back',
  getMenuRoleLabel: (user) => (isAdvising(user) ? 'Advising Student' : 'Normal Student'),
};

export default studentShellConfig;
