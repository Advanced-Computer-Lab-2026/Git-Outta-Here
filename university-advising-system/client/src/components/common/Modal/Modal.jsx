import React from 'react';

import './Modal.css';
export default function Modal({ isOpen, onClose, title, subtitle, children, className = '' }) {
  if (!isOpen) return null;
  return (
    <div className={[`modal-overlay ${className}`.trim(), 'modal__div-1'].filter(Boolean).join(' ')} >
      <div className="modal-dialog modal__div-2">
        <div className="modal-header modal__div-3">
          <div>
            <h3 className="modal__h3-1">{title}</h3>
            {subtitle && <p className="modal-subtitle modal__p-1">{subtitle}</p>}
          </div>
          <button type="button" aria-label="Close dialog" onClick={onClose} className="modal__button-1">&times;</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
