import React, { useEffect } from 'react';
import Message from '../Message/Message';
import { useToast } from '../../../context/ToastContext';

/**
 * Where messages from actions (saved, created, failed ...) appear: the top of the page content, the same
 * width as the table or card below. AppShell renders one at the top of its content area.
 */
export default function MessageSlot() {
  const { toast, dismissToast, registerSlot } = useToast();

  useEffect(() => registerSlot(), [registerSlot]);

  return (
    <div className="app-message-slot">
      {toast && (
        <Message key={toast.id} variant={toast.type} title={toast.title} onDismiss={dismissToast}>
          {toast.message}
        </Message>
      )}
    </div>
  );
}
