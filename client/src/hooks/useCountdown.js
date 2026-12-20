import { useState, useEffect } from 'react';

export function useCountdown(expiresAt, serverNow) {
  const [remainingMs, setRemainingMs] = useState(() => {
    if (!expiresAt) return 0;
    const baseNow = serverNow ? new Date(serverNow).getTime() : Date.now();
    return Math.max(0, new Date(expiresAt).getTime() - baseNow);
  });

  useEffect(() => {
    if (!expiresAt) {
      setRemainingMs(0);
      return;
    }

    const offsetMs = serverNow
      ? new Date(serverNow).getTime() - Date.now()
      : 0;

    const tick = () => {
      const target = new Date(expiresAt).getTime();
      const adjustedNow = Date.now() + offsetMs;
      setRemainingMs(Math.max(0, target - adjustedNow));
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [expiresAt, serverNow]);

  const totalSeconds = Math.floor(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return {
    remainingMs,
    isExpired: remainingMs <= 0,
    formatted: `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`,
  };
}
