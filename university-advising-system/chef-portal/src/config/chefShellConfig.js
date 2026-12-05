export const chefNavigationGroups = [
  {
    key: 'Operations',
    label: 'Operations',
    items: [
      { to: '/menu', label: 'Menu Management', match: ['/menu'] },
      { to: '/orders', label: 'Live Orders', match: ['/orders'] },
    ],
  },
  {
    key: 'Account',
    label: 'Account',
    items: [
      { to: '/profile', label: 'Outlet Details', match: ['/profile'] },
    ],
  },
];

export function getChefPageTitle(pathname) {
  if (pathname === '/orders') return 'Live Orders';
  if (pathname === '/profile') return 'Outlet Details';
  return 'Menu Management';
}

export function isChefItemActive(pathname, item) {
  return (item.match || [item.to]).some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CH';
  return parts
    .map((part, index) => (index === 0 || index === parts.length - 1 ? part.charAt(0) : ''))
    .join('')
    .toUpperCase();
}