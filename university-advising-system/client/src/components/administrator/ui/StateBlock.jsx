/** Centered placeholder block for loading / empty states. */
export default function StateBlock({ children, as: Tag = 'div' }) {
  return <Tag className="admin-ui-state">{children}</Tag>;
}
