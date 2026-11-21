import React from 'react';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';

/** Logout confirmation. Mounted only while open; Escape, backdrop click and Cancel close it. */
export default function LogoutDialog({ idPrefix, roleLabel, onCancel, onConfirm }) {
  return (
    <ConfirmDialog
      idPrefix={`${idPrefix}-logout`}
      eyebrow={`${roleLabel} Account`}
      title="Log out?"
      description="Are you sure you want to log out of your account?"
      confirmLabel="Log out"
      tone="danger"
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
