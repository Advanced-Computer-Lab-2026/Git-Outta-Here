import { createContext, useContext, useEffect } from 'react';

/**
 * Lets a page add a detail (for example a student's name) after the top bar title:
 * "Scheduling History · Salma Khaled", or replace the title (usePageTitle). AppShell provides the setter;
 * the text is cleared when the page unmounts.
 */
export const PageTitleContext = createContext(() => {});

export function usePageTitleSuffix(text) {
  const setSuffix = useContext(PageTitleContext);
  useEffect(() => {
    setSuffix(text || '');
    return () => setSuffix('');
  }, [setSuffix, text]);
}

/**
 * Lets a page stop the top bar Back button (for example to remind the user to save). AppShell provides a
 * setter. The guard is `(proceed) => boolean`: return true to take over (and call proceed() later to
 * go back), false to let Back run at once. The guard is cleared when the page unmounts.
 */
export const BackGuardContext = createContext(() => {});

export function useBackGuard(guard) {
  const setGuard = useContext(BackGuardContext);
  useEffect(() => {
    setGuard(() => guard);
    return () => setGuard(null);
  }, [setGuard, guard]);
}

/** Replaces the top bar title while the page is shown (empty text keeps the normal title). */
export function usePageTitle(text) {
  const setTitle = useContext(PageTitleContext);
  useEffect(() => {
    setTitle(text ? { full: text } : '');
    return () => setTitle('');
  }, [setTitle, text]);
}
