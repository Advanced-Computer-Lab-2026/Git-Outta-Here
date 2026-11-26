import { useEffect, useState } from 'react';
import { termService } from '../services/termService';

/**
 * Reqs. 16, 17: the advising deadline of the active term, which closes the advising schedule builder.
 * The term is the one with status ACTIVE, the same term the server's builder routes use when no term is named.
 * Returns { loading, termName, deadline, passed }. While loading, or when no deadline is known, `passed` is false;
 * the server refuses every builder change after the deadline either way.
 */
const listOf = (res) => (Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []));

export function useAdvisingDeadline() {
  const [state, setState] = useState({ loading: true, termName: '', deadline: null, passed: false });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let term = null;
      try {
        term = listOf(await termService.getAll()).find((t) => String(t?.status).toUpperCase() === 'ACTIVE') || null;
        if (!term) term = (await termService.getActive())?.data || null;
      } catch {
        term = null;
      }
      if (cancelled) return;
      const deadline = term?.advisingDeadline ? new Date(term.advisingDeadline) : null;
      const valid = deadline && !Number.isNaN(deadline.getTime());
      setState({
        loading: false,
        termName: term?.name || '',
        deadline: valid ? deadline : null,
        passed: Boolean(valid && deadline.getTime() <= Date.now()),
      });
    })();
    return () => { cancelled = true; };
  }, []);

  return state;
}

export default useAdvisingDeadline;
