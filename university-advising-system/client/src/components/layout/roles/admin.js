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
    key: 'Financials & Fees',
    label: 'Financials & Fees',
    items: [
      { to: '/admin/extra-hours-financials', label: 'Extra Hours Financial', match: ['/admin/extra-hours-financials'] },
    ],
  },
];

const parentRoutes = [
  ['/admin/courses/new', '/admin/courses'],
  ['/admin/courses/', '/admin/courses'],
  ['/admin/offerings/new', '/admin/offerings'],
  ['/admin/terms/', '/admin/terms'],
  ['/admin/students/', '/admin/students'],
  ['/admin/offerings/', '/admin/offerings'],
  ['/offerings/', '/admin/offerings'],
  ['/admin/schedule/', '/admin/students'],
];

function getBackRoute(pathname, search = '') {
  // Extra hours financial record details -> back to the financial records list.
  if (pathname === '/admin/extra-hours-financials' && search.includes('record=')) return '/admin/extra-hours-financials';
  if (/^\/admin\/activity\/[^/]+$/.test(pathname)) return '/admin/activity';
  // Scheduling history of one student -> back to that student's details.
  const historyMatch = pathname.match(/^\/admin\/students\/([^/]+)\/history$/);
  if (historyMatch) return `/admin/students/${historyMatch[1]}`;
  const offeringEditMatch = pathname.match(/^\/admin\/offerings\/([^/]+)\/edit$/);
  if (offeringEditMatch) return `/admin/offerings/${offeringEditMatch[1]}`;
  return parentRoutes.find(([prefix]) => pathname.startsWith(prefix))?.[1] || '/admin/dashboard';
}

function getPageTitle(pathname) {
  if (pathname === '/admin/dashboard') return 'Dashboard';
  if (pathname === '/admin/profile') return 'My Profile';
  if (pathname === '/admin/students') return 'Students';
  if (pathname === '/admin/users') return 'Users';
  if (pathname === '/admin/notifications') return 'Notifications';
  if (pathname === '/admin/terms') return 'Academic Terms';
  if (pathname === '/admin/terms/new') return 'Create Term';
  if (/^\/admin\/terms\/[^/]+\/edit$/.test(pathname)) return 'Edit Term';
  if (pathname === '/admin/courses') return 'Course Catalog';
  if (pathname === '/admin/courses/new') return 'Create Course';
  if (/^\/admin\/courses\/[^/]+\/edit$/.test(pathname)) return 'Edit Course';
  if (pathname.startsWith('/admin/students/') && pathname.endsWith('/history')) return 'Scheduling History';
  if (/^\/admin\/activity\/[^/]+$/.test(pathname)) return 'Scheduling History Details';
  if (pathname.startsWith('/admin/students/')) return 'Student Details';
  return 'Administrator Portal';
}

const adminShellConfig = {
  role: 'admin',
  roleLabel: 'Administrator',
  homePath: '/admin/dashboard',
  profilePath: '/admin/profile',
  getNavigationGroups: () => navigationGroups,
  isItemActive: (pathname, item) =>
    (item.match || [item.to]).some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)),
  endPaths: ['/admin/dashboard'],
  syncOpenGroup: true,
  getPageTitle,
  // A history entry opened from a student's history returns there; opened directly, it returns to the activity list.
  onBack: ({ navigate, pathname, search, locationKey }) => {
    if (/^\/admin\/activity\/[^/]+$/.test(pathname) && locationKey !== 'default') {
      navigate(-1);
      return;
    }
    navigate(getBackRoute(pathname, search));
  },
  backLabel: 'Back to previous section',
};

export default adminShellConfig;
