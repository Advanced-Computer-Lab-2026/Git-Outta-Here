import { createContext, useContext, useEffect } from 'react';

/**
 * Lets a page add a detail (for example a student's name) after the top bar title:
 * "Scheduling History · Salma Khaled". AppShell provides the setter; the text is cleared when the page unmounts.
 */
export const PageTitleContext = createContext(() => {});

export function usePageTitleSuffix(text) {
  const setSuffix = useContext(PageTitleContext);
  useEffect(() => {
    setSuffix(text || '');
    return () => setSuffix('');
  }, [setSuffix, text]);
}
