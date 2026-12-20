const STATUS_STYLES = {
  AVAILABLE: 'bg-sky-50 text-sky-700 border-sky-200',
  BOOKED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CONFIRMED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ACCEPTED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  FULFILLED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  COMPLETED: 'bg-slate-100 text-slate-700 border-slate-200',
  RECOVERING: 'bg-amber-50 text-amber-700 border-amber-200',
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  OFFERED: 'bg-amber-50 text-amber-700 border-amber-200',
  ACTIVE: 'bg-teal-50 text-teal-700 border-teal-200',
  CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
  DECLINED: 'bg-rose-50 text-rose-700 border-rose-200',
  EXPIRED: 'bg-slate-100 text-slate-500 border-slate-200',
  RECOVERED: 'bg-teal-50 text-teal-700 border-teal-200',
};

export default function StatusBadge({ status, label }) {
  const style = STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${style}`}
    >
      {label || status}
    </span>
  );
}
