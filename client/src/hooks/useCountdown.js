import { useState, useEffect } from 'react';

export function useCountdown(expiresAt, serverNow) {
  const parseTarget = (val) => {
    if (!val) return NaN;
    const ms = new Date(val).getTime();
    return Number.isNaN(ms) ? NaN : ms;
  };

  const [remainingMs, setRemainingMs] = useState(() => {
    const target = parseTarget(expiresAt);
    if (Number.isNaN(target)) return 0;
    const parsedNow = parseTarget(serverNow);
    const baseNow = Number.isNaN(parsedNow) ? Date.now() : parsedNow;
    return Math.max(0, target - baseNow);
  });

  useEffect(() => {
    const target = parseTarget(expiresAt);
    if (Number.isNaN(target)) {
      setRemainingMs(0);
      return;
    }

    const parsedNow = parseTarget(serverNow);
    const offsetMs = Number.isNaN(parsedNow) ? 0 : parsedNow - Date.now();

    const tick = () => {
      const adjustedNow = Date.now() + offsetMs;
      setRemainingMs(Math.max(0, target - adjustedNow));
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [expiresAt, serverNow]);

  const invalid = Number.isNaN(parseTarget(expiresAt));
  const totalSeconds = Math.floor(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return {
    remainingMs,
    isExpired: invalid || remainingMs <= 0,
    formatted: invalid
      ? '--:--'
      : `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`,
  };
}
