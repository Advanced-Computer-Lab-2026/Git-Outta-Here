import React, { useEffect, useRef, useState } from 'react';
import { formatTimeLeft, formatVotingClose } from '../../utils/examFormat';

/** "Voting closes Wed 9 Dec, 2:30 PM (23 h 12 min left)." It counts down by itself, so the page is not redrawn. */
export function VotingClosesText({ endsAt }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <>Voting closes {formatVotingClose(endsAt)} ({formatTimeLeft(endsAt - now)}).</>;
}

/** Calls onEnd once the deadline has passed, so the page shows what the server shows. Nothing without a deadline. */
export function useVotingEnd(endsAt, onEnd) {
  const latest = useRef(onEnd);
  latest.current = onEnd;
  useEffect(() => {
    if (!endsAt) return undefined;
    // A second late, so the server has passed the deadline too.
    const timer = setTimeout(() => latest.current(), Math.max(0, endsAt - Date.now()) + 1000);
    return () => clearTimeout(timer);
  }, [endsAt]);
}
