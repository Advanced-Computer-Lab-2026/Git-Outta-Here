const VARIANT_CLASS = {
  primary: 'btn--primary',
  neutral: 'btn--secondary',
  danger: 'btn--danger',
};

/** Call-to-action button. Variants: 'primary' | 'neutral' | 'danger'. `width` sets a fixed width. */
export default function PillButton({ variant = 'primary', width, className = '', type = 'button', ...rest }) {
  return (
    <button
      type={type}
      {...rest}
      style={width ? { '--btn-width': width } : undefined}
      className={`btn ${VARIANT_CLASS[variant] || VARIANT_CLASS.primary} admin-ui-pill${className ? ` ${className}` : ''}`}
    />
  );
}
