// Requirements: 149–155 — loading and error states shared by the meeting views

import React, { useCallback, useEffect, useState } from 'react';
import Loading from '../common/Loading/Loading';
import Message from '../common/Message/Message';
import { errorMessage } from '../../services/summerService';

/** Loads once (and again on reload). `load` must be stable. */
export function useLoad(load, fallback) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    setError('');
    try {
      setData(await load());
    } catch (err) {
      setError(errorMessage(err, fallback));
    }
  }, [load, fallback]);
  useEffect(() => { setData(null); reload(); }, [reload]);
  return { data, setData, error, reload };
}

export function LoadState({ error, reload, label }) {
  if (!error) return <Loading message={`Loading ${label}...`} />;
  return (
    <div className="meetings">
      <Message variant="error">{error}</Message>
      <div><button type="button" className="btn meetings__primary" onClick={reload}>Try Again</button></div>
    </div>
  );
}
