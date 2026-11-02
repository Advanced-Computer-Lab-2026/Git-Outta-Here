/** Eyebrow + title (+ optional subtitle) header block shared by admin pages. */
export default function PageHeading({ eyebrow, title, subtitle }) {
  return (
    <header className="admin-ui-heading">
      {eyebrow && <p className="admin-ui-heading__eyebrow">{eyebrow}</p>}
      <h2 className="admin-ui-heading__title">{title}</h2>
      {subtitle && <p className="admin-ui-heading__subtitle">{subtitle}</p>}
    </header>
  );
}
