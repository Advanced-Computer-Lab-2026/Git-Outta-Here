/** Unified alert banner. Variants: 'error' | 'success' | 'warning'. */
export default function Notice({ variant = 'error', children, role }) {
  return (
    <div
      role={role || (variant === 'error' ? 'alert' : 'status')}
      className={`admin-ui-notice admin-ui-notice--${variant}`}
    >
      {children}
    </div>
  );
}
