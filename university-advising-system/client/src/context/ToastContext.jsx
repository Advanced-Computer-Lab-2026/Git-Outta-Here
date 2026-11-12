import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import ToastContainer from '../components/common/Toast/ToastContainer';

const TOAST_DURATION_MS = 5000;

const ToastContext = createContext({
  showToast: () => {},
  showSuccess: () => {},
  showError: () => {},
  dismissToast: () => {},
});

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);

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

  const showToast = useCallback((type, message) => {
    const text = typeof message === 'string' ? message.trim() : '';
    if (!text) {
      dismissToast();
      return;
    }
    clearTimer();
    const variant = type === 'error' ? 'error' : 'success';
    setToast({ id: Date.now() + Math.random(), type: variant, message: text });
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setToast(null);
    }, TOAST_DURATION_MS);
  }, [clearTimer, dismissToast]);

  const showSuccess = useCallback((message) => {
    showToast('success', message);
  }, [showToast]);

  const showError = useCallback((message) => {
    showToast('error', message);
  }, [showToast]);

  useEffect(() => clearTimer, [clearTimer]);

  const value = useMemo(
    () => ({ showToast, showSuccess, showError, dismissToast }),
    [showToast, showSuccess, showError, dismissToast]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastContainer toast={toast} onDismiss={dismissToast} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
