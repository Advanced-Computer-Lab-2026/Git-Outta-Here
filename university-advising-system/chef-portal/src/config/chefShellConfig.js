export const chefNavigationGroups = [
  {
    key: 'Operations',
    label: 'Operations',
    items: [
      { to: '/menu', label: 'Menu Management', match: ['/menu'] },
      { to: '/orders', label: 'Live Orders', match: ['/orders'], exact: true },
      { to: '/orders/history', label: 'Order History', match: ['/orders/history'] },
    ],
  },
  {
    key: 'Account',
    label: 'Account',
    items: [
      // { to: '/notifications', label: 'Notifications', match: ['/notifications'] },
      { to: '/profile', label: 'Outlet Details', match: ['/profile'] },
    ],
  },
];

export function getChefPageTitle(pathname) {
  if (pathname === '/orders') return 'Live Orders';
  if (pathname === '/orders/history') return 'Order History';
  if (pathname.startsWith('/orders/history/')) return 'Order Details';
  if (pathname === '/notifications') return 'Notifications';
  if (pathname === '/profile') return 'Outlet Details';
  return 'Menu Management';
}

export function isChefItemActive(pathname, item) {
  // An item marked `exact` only lights up on its own path, not on child routes.
  if (item.exact) return pathname === item.to;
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