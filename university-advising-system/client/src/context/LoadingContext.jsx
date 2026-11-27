import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

const LoadingContext = createContext({
  activeCount: 0,
  isLoading: false,
  beginLoad: () => {},
  endLoad: () => {},
});

// Optional global hooks so an Axios client in src/services/api.js can call them directly
let externalBegin = null;
let externalEnd = null;

export function notifyRequestStart() {
  if (externalBegin) externalBegin();
}

export function notifyRequestEnd() {
  if (externalEnd) externalEnd();
}

export function LoadingProvider({ children }) {
  const [activeCount, setActiveCount] = useState(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const beginLoad = useCallback(() => {
    if (mountedRef.current) setActiveCount((c) => c + 1);
  }, []);

  const endLoad = useCallback(() => {
    if (mountedRef.current) setActiveCount((c) => Math.max(0, c - 1));
  }, []);

  useEffect(() => {
    externalBegin = beginLoad;
    externalEnd = endLoad;
    return () => {
      externalBegin = null;
      externalEnd = null;
    };
  }, [beginLoad, endLoad]);

  // Automatically wrap window.fetch so any fetch-based service is tracked automatically
  useEffect(() => {
    if (typeof window === 'undefined' || !window.fetch) return undefined;
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (...args) => {
      beginLoad();
      try {
        return await originalFetch(...args);
      } finally {
        endLoad();
      }
    };
    return () => {
      window.fetch = originalFetch;
    };
  }, [beginLoad, endLoad]);

  const value = useMemo(
    () => ({
      activeCount,
      isLoading: activeCount > 0,
      beginLoad,
      endLoad,
    }),
    [activeCount, beginLoad, endLoad]
  );

  return <LoadingContext.Provider value={value}>{children}</LoadingContext.Provider>;
}

export function useGlobalLoading() {
  return useContext(LoadingContext);
}