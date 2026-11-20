import React from 'react';

export default function Modal({ isOpen, onClose, title, subtitle, children, className = '' }) {
  if (!isOpen) return null;
  return (
    <div className={`modal-overlay ${className}`.trim()} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
      <div className="modal-dialog" style={{ background: '#fff', borderRadius: '8px', width: '500px', maxWidth: '90%', maxHeight: '85vh', overflowY: 'auto', padding: '1.5rem', boxShadow: '0 10px 25px rgba(0,0,0,0.2)' }}>
        <div className="modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.5rem' }}>
          <div>
            <h3 style={{ margin: 0 }}>{title}</h3>
            {subtitle && <p className="modal-subtitle" style={{ margin: '4px 0 0', color: '#737373', fontSize: '13px', fontWeight: 'normal' }}>{subtitle}</p>}
          </div>
          <button type="button" aria-label="Close dialog" onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.25rem', cursor: 'pointer' }}>&times;</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
