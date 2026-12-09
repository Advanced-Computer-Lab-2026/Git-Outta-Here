const navigationGroups = [
  {
    key: 'Overview',
    label: 'Overview',
    items: [
      { to: '/admin/dashboard', label: 'Dashboard' },
      { to: '/admin/activity', label: 'Activity History' },
    ],
  },
  {
    key: 'Staff & Students',
    label: 'Staff & Students',
    items: [
      { to: '/admin/users', label: 'Users', match: ['/admin/users', '/admin/user-accounts'] },
      { to: '/admin/students', label: 'Students', match: ['/admin/students'] },

    ],
  },
  {
    key: 'Academic',
    label: 'Academic',
    items: [
      { to: '/admin/terms', label: 'Academic Terms', match: ['/admin/terms', '/admin/academic-terms'] },
      { to: '/admin/courses', label: 'Course Catalog' },
      { to: '/admin/offerings', label: 'Course Offerings', match: ['/admin/offerings', '/offerings'] },
    ],
  },
  {
    key: 'Exams',
    label: 'Exams',
    items: [{ to: '/admin/exam-schedules', label: 'Exam Schedules', match: ['/admin/exam-schedules'] }],
  },
  {
    key: 'Financials & Fees',
    label: 'Financials & Fees',
    items: [
      { to: '/admin/extra-hours-financials', label: 'Extra Hours Financials', match: ['/admin/extra-hours-financials'] },
    ],
  },
  {
    key: 'Extra Services',
    label: 'Extra Services',
    items: [
      { to: '/admin/outlets', label: 'Manage Outlets', match: ['/admin/outlets'] },

    ],
  },
];

const parentRoutes = [
  ['/admin/courses/new', '/admin/courses'],
  ['/admin/courses/', '/admin/courses'],
  ['/admin/offerings/new', '/admin/offerings'],
  ['/admin/terms/', '/admin/terms'],
  ['/admin/exam-schedules/', '/admin/exam-schedules'],
  ['/admin/students/', '/admin/students'],
  ['/admin/offerings/', '/admin/offerings'],
  ['/offerings/', '/admin/offerings'],
  ['/admin/schedule/', '/admin/students'],
  ['/admin/outlets/', '/admin/outlets'],
];

const isActivityDetails = (pathname) => /^\/admin\/activity\/[^/]+$/.test(pathname);

function getBackRoute(pathname, search = '') {
  // Extra hours financial record details -> back to the financial records list.
  if (pathname === '/admin/extra-hours-financials' && search.includes('record=')) {
    // History of a record -> back to that record's details; details -> back to the list.
    const recordId = new URLSearchParams(search).get('record');
    return search.includes('view=history') ? `/admin/extra-hours-financials?record=${recordId}` : '/admin/extra-hours-financials';
  }
  if (/^\/admin\/activity\/[^/]+$/.test(pathname)) return '/admin/activity';
  // Scheduling history of one student -> back to that student's details.
  const historyMatch = pathname.match(/^\/admin\/students\/([^/]+)\/history$/);
  if (historyMatch) return `/admin/students/${historyMatch[1]}`;
  const offeringEditMatch = pathname.match(/^\/admin\/offerings\/([^/]+)\/edit$/);
  if (offeringEditMatch) return `/admin/offerings/${offeringEditMatch[1]}`;
  return parentRoutes.find(([prefix]) => pathname.startsWith(prefix))?.[1] || '/admin/dashboard';
}

function getPageTitle(pathname, search = '') {
  if (pathname === '/admin/extra-hours-financials') {
    if (search.includes('view=history')) return 'Extra Hours Financial History';
    return search.includes('record=') ? 'Extra Hours Financial Details' : 'Extra Hours Financials';
  }
  if (pathname === '/admin/exam-schedules') return 'Exam Schedules';
  if (pathname.startsWith('/admin/exam-schedules/')) return 'Exam Schedule Details';
  if (pathname === '/admin/offerings') return 'Course Offerings';
  if (pathname === '/admin/offerings/new') return 'Create Course Offering';
  if (/^\/admin\/offerings\/[^/]+\/edit$/.test(pathname)) return 'Edit Course Offering';
  if (/^\/(admin\/)?offerings\/[^/]+$/.test(pathname)) return 'Course Offering Details';
  if (pathname === '/admin/dashboard') return 'Dashboard';
  if (pathname === '/admin/profile') return 'My Profile';
  if (pathname === '/admin/students') return 'Students';
  if (pathname === '/admin/users') return 'Users';
  if (pathname === '/admin/notifications') return 'Notifications';
  if (pathname === '/admin/terms') return 'Academic Terms';
  if (pathname === '/admin/terms/new') return 'Create Term';
  if (/^\/admin\/terms\/[^/]+\/edit$/.test(pathname)) return 'Edit Academic Term';
  if (pathname === '/admin/courses') return 'Course Catalog';
  if (pathname === '/admin/import') return 'Bulk Course Import';
  if (pathname === '/admin/courses/new') return 'Create Course';
  if (/^\/admin\/courses\/[^/]+\/edit$/.test(pathname)) return 'Edit Course';
  if (pathname.startsWith('/admin/students/') && pathname.endsWith('/history')) return 'Scheduling History';
  if (pathname === '/admin/activity') return 'Activity History';
  if (/^\/admin\/activity\/[^/]+$/.test(pathname)) return 'Scheduling History Details';
  if (pathname.startsWith('/admin/students/')) return 'Student Details';
  if (pathname === '/admin/outlets') return 'Outlets';
  if (pathname === '/admin/outlets/new') return 'Create Outlet';
  if (/^\/admin\/outlets\/[^/]+\/edit$/.test(pathname)) return 'Edit Outlet';
  return 'Administrator Portal';
}

const adminShellConfig = {
  role: 'admin',
  roleLabel: 'Administrator',
  homePath: '/admin/dashboard',
  profilePath: '/admin/profile',
  getNavigationGroups: () => navigationGroups,
  isItemActive: (pathname, item, locationState) => {
    // A history entry is reached from the activity list or from a student's history;
    // the sidebar highlights the section it was opened from.
    if (isActivityDetails(pathname) && locationState?.from) {
      return (item.match || [item.to]).some((prefix) => locationState.from.startsWith(prefix));
    }
    return (item.match || [item.to]).some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  },
  endPaths: ['/admin/dashboard'],
  syncOpenGroup: true,
  getPageTitle,
  // A history entry returns to the page it was opened from (the activity list or a student's history).
  // The origin travels in the router state, so it survives a refresh. Opened directly, it returns to the list.
  onBack: ({ navigate, pathname, search, locationState }) => {
    if (isActivityDetails(pathname) && locationState?.from) {
      navigate(locationState.from);
      return;
    }
    navigate(getBackRoute(pathname, search));
  },
  backLabel: 'Back to previous section',
};

export default adminShellConfig;
