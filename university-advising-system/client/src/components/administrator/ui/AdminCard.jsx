/** The single white card surface used across all administrator pages. */
export default function AdminCard({ hover = false, className = '', as: Tag = 'section', ...rest }) {
  return (
    <Tag
      {...rest}
      className={`admin-ui-card${hover ? ' admin-ui-card--hover' : ''}${className ? ` ${className}` : ''}`}
    />
  );
}
