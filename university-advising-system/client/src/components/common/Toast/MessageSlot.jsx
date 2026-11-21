import React, { useEffect } from 'react';
import Message from '../Message/Message';
import { useToast } from '../../../context/ToastContext';

/**
 * Where messages from actions (saved, created, failed ...) appear.
 *
 *  - AppShell renders one at the top of the page content (the default, as wide as the page).
 *  - A page can render <MessageSlot inline /> right above the table or card its messages are about
 *    (for example between the toolbar and the table). While it is on the page, the shell's slot stays empty,
 *    so a message shows once, next to what caused it.
 */
export default function MessageSlot({ inline = false }) {
  const { toast, dismissToast, registerSlot, inlineSlotCount } = useToast();

  useEffect(() => registerSlot(inline), [registerSlot, inline]);

  if (!inline && inlineSlotCount > 0) return null;

  return (
    <div className={`app-message-slot${inline ? ' app-message-slot--inline' : ''}`}>
      {toast && (
        <Message key={toast.id} variant={toast.type} title={toast.title} onDismiss={dismissToast}>
          {toast.message}
        </Message>
      )}
    </div>
  );
}
