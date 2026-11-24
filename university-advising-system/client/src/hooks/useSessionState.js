import { useEffect, useState } from 'react';

// State that survives leaving and coming back to a page in the same browser tab (for example a list's filters
// after opening one of its rows). Stored in sessionStorage under a "listState:" key, so it ends with the tab and
// is cleared on sign-out (clearListState). Storage can be unavailable (private mode, blocked site data); the
// page then simply starts from the initial value.
const PREFIX = 'listState:';

function readStored(key, initialValue) {
  try {
    const raw = sessionStorage.getItem(PREFIX + key);
    if (raw == null) return initialValue;
    const parsed = JSON.parse(raw);
    // Keep any field the stored copy lacks (a filter added after it was saved).
    return initialValue && typeof initialValue === 'object' && !Array.isArray(initialValue)
      ? { ...initialValue, ...parsed }
      : parsed;
  } catch {
    return initialValue;
  }
}

// `override`: a value that must win over the saved one when given (for example a filter passed in the URL by a
// dashboard link). Leave it undefined to restore the saved value.
export function useSessionState(key, initialValue, override) {
  const [value, setValue] = useState(() => (override !== undefined ? override : readStored(key, initialValue)));

  useEffect(() => {
    try {
      sessionStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      // Storage full or blocked: the state still works for this visit.
    }
  }, [key, value]);

  return [value, setValue];
}

// Removes every saved list state (called on sign-out, so the next user starts clean).
export function clearListState() {
  try {
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // Nothing to clear.
  }
}
