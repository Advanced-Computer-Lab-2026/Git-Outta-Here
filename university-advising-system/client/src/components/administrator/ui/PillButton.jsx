const VARIANT_CLASS = {
  primary: 'admin-ui-pill--primary',
  neutral: 'admin-ui-pill--neutral',
  danger: 'admin-ui-pill--danger',
};

/** Compact rounded call-to-action. Variants: 'primary' | 'neutral' | 'danger'. */
export default function PillButton({ variant = 'primary', width, className = '', type = 'button', ...rest }) {
  return (
    <button
      type={type}
      {...rest}
      style={width ? { width } : undefined}
      className={`admin-ui-pill ${VARIANT_CLASS[variant] || VARIANT_CLASS.primary}${className ? ` ${className}` : ''}`}
    />
  );
}
