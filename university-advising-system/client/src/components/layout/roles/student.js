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
    key: 'exams',
    label: 'Exams',
    items: [{ to: '/student/exams', label: 'Exam Schedule' }],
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
      { to: '/student/office-hours', label: 'Office Hours' },
      { to: '/student/preferences', label: 'Scheduling Preferences' },
      { to: '/student/graduation', label: 'Graduation Plan' },
      { to: '/student/academic-records', label: 'Academic Records' },
       { to: '/student/summer-voting', label: 'Summer Voting' },
    { to: '/student/summer-courses', label: 'Summer Courses' },
    ],
  },
  {
    key: 'advisor',
    label: 'My Advisor',
    items: [
      { to: '/student/advisor-feedback', label: 'Advisor Feedback' },
      { to: '/student/meetings', label: 'Coordinator Meetings' },
    ],
  },
  {
    key: 'exams',
    label: 'Exams',
    items: [{ to: '/student/exams', label: 'Exam Schedule' }],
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
  if (pathname === '/student/advisor-feedback') return 'Advisor Feedback';
  if (pathname === '/student/meetings') return 'Coordinator Meetings';
  if (pathname === '/student/schedule') return 'My Weekly Schedule';
  if (pathname === '/student/academic-records') return 'Academic Records';
  if (pathname === '/student/preferences') return 'Scheduling Preferences';
  if (pathname === '/student/graduation') return 'Graduation Plan';
  if (pathname === '/student/exams') return 'Exam Schedule';
  if (pathname === '/student/extra-hours') return 'Extra Hours Financials';
  if (pathname === '/student/schedule-history') return 'Slot Change Requests';
  if (/^\/student\/slot-changes\/[^/]+$/.test(pathname)) return 'Slot Change Request Details';
  if (/^\/student\/registered-courses\/[^/]+/.test(pathname)) return 'Registered Course Details';
  if (pathname.startsWith('/student/registered-courses')) return 'Registered Courses';
  if (pathname === '/student/swaps') return 'Schedule Swap Requests';
  if (pathname === '/student/swaps/request') return 'Request Swap';
  if (/^\/student\/swaps\/eligible\/[^/]+$/.test(pathname)) return 'Swap Request Schedule';
  if (pathname.startsWith('/student/awaiting-payments/')) return 'Pay or Defer';
  if (/^\/student\/transactions\/deferred\/[^/]+$/.test(pathname)) return 'Deferred Payment Details';
  if (/^\/student\/transactions\/receipts\/[^/]+$/.test(pathname)) return 'Receipt Details';
  if (/^\/student\/transactions\/refunds\/[^/]+$/.test(pathname)) return 'Refund Details';
  if (pathname === '/student/transactions') return 'Payments';
  if (pathname === '/student/calendar') return 'Calendar Sync';
  if (pathname === '/student/office-hours') return 'Office Hours';
  if (/^\/student\/office-hours\/[^/]+\/reschedule$/.test(pathname)) return 'Reschedule';
  if (pathname.startsWith('/student/office-hours/')) return 'Meeting Details';
  if (pathname === '/student/summer-voting') return 'Summer Voting';
if (pathname === '/student/summer-courses') return 'Summer Courses';
  return 'Student Portal';
}

const isAdvising = (user) => user?.studentType === 'ADVISING';

// Graduation plans (Reqs. 103-115) exist for senior students only: semester 9 or higher, or an advising reason of Graduation (the advisor's Eligible students rule).
const isGraduationEligible = (user) => Number(user?.currentSemester) >= 9 || user?.advisingReason === 'Graduation';

const studentShellConfig = {
  role: 'student',
  roleLabel: 'Student',
  homePath: '/student/dashboard',
  profilePath: '/student/profile',
  getNavigationGroups: (user) => {
    if (!isAdvising(user)) return normalNavigationGroups;
    if (isGraduationEligible(user)) return advisingNavigationGroups;
    return advisingNavigationGroups.map((group) => ({ ...group, items: group.items.filter((item) => item.to !== '/student/graduation') }));
  },
  isItemActive: (pathname, item) => {
    // The schedule history (and a slot change request opened from it) is opened from the weekly schedule card, so Weekly Schedule stays highlighted.
    if (pathname.startsWith('/student/slot-changes') || pathname.startsWith('/student/schedule-history')) return item.to === '/student/schedule';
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
