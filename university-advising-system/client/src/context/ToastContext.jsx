import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import ToastContainer from '../components/common/Toast/ToastContainer';
import { playErrorSound, playSuccessSound } from '../utils/sounds';

// Long enough to read a sentence with a name and a next step in it. Errors stay longer.
const SUCCESS_DURATION_MS = 7000;
const ERROR_DURATION_MS = 12000;
// A message shown just before a page change (saved, then back to the list) must survive that change.
const KEEP_ACROSS_NAVIGATION_MS = 1500;

const ToastContext = createContext({
  toast: null,
  showToast: () => {},
  showSuccess: () => {},
  showError: () => {},
  dismissToast: () => {},
  registerSlot: () => () => {},
  inlineSlotCount: 0,
});

/**
 * Messages from actions. showSuccess / showError (message, title?) show one message at the top of the page
 * content (MessageSlot in AppShell); a newer message replaces the older one. The optional title says what
 * happened in a few words, the message says which record it was about and what to do next.
 */
export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const [slotCount, setSlotCount] = useState(0);
  const [inlineSlotCount, setInlineSlotCount] = useState(0);
  const timerRef = useRef(null);
  const location = useLocation();

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const dismissToast = useCallback(() => {
    clearTimer();
    setToast(null);
  }, [clearTimer]);

  const showToast = useCallback((type, message, title) => {
    const text = typeof message === 'string' ? message.trim() : '';
    if (!text) {
      dismissToast();
      return;
    }
    clearTimer();
    const variant = type === 'error' ? 'error' : 'success';
    const heading = typeof title === 'string' ? title.trim() : '';
    setToast({ id: Date.now() + Math.random(), at: Date.now(), type: variant, title: heading, message: text });
    // Like a notification, a message makes a sound: a soft rising chime for success, a lower tone for an error.
    if (variant === 'error') playErrorSound(); else playSuccessSound();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setToast(null);
    }, variant === 'error' ? ERROR_DURATION_MS : SUCCESS_DURATION_MS);
  }, [clearTimer, dismissToast]);

  const showSuccess = useCallback((message, title) => showToast('success', message, title), [showToast]);
  const showError = useCallback((message, title) => showToast('error', message, title), [showToast]);

  // The page shell registers its slot; without one (sign in, reset password) the message floats over the page.
  // A page can put its own slot right above the table or card its messages are about (inline); while one is
  // mounted, the shell's slot at the top of the page stays empty.
  const registerSlot = useCallback((inline = false) => {
    const setCount = inline ? setInlineSlotCount : setSlotCount;
    setCount((count) => count + 1);
    return () => setCount((count) => Math.max(0, count - 1));
  }, []);

  // A message about the page you left should not follow you to the next one.
  useEffect(() => {
    setToast((current) => (current && Date.now() - current.at > KEEP_ACROSS_NAVIGATION_MS ? null : current));
  }, [location.pathname]);

  useEffect(() => clearTimer, [clearTimer]);

  const value = useMemo(
    () => ({ toast, showToast, showSuccess, showError, dismissToast, registerSlot, inlineSlotCount }),
    [toast, showToast, showSuccess, showError, dismissToast, registerSlot, inlineSlotCount]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {slotCount + inlineSlotCount === 0 && <ToastContainer toast={toast} onDismiss={dismissToast} />}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
