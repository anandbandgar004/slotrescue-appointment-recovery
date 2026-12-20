import { Clock } from 'lucide-react';
import { useCountdown } from '../hooks/useCountdown';

export default function CountdownTimer({ expiresAt, serverNow }) {
  const { formatted, isExpired, remainingMs } = useCountdown(expiresAt, serverNow);
  const isUrgent = !isExpired && remainingMs < 3 * 60 * 1000;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono font-semibold ${
        isExpired
          ? 'bg-slate-100 text-slate-500'
          : isUrgent
            ? 'bg-rose-50 text-rose-700 border border-rose-200'
            : 'bg-amber-50 text-amber-800 border border-amber-200'
      }`}
    >
      <Clock className="w-3.5 h-3.5" />
      {isExpired ? 'Expired' : formatted}
    </span>
  );
}
