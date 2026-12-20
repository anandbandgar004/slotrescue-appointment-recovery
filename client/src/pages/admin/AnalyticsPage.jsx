import { useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { adminApi } from '../../services/clinicApi';
import { getErrorMessage } from '../../services/api';
import LoadingSpinner from '../../components/LoadingSpinner';

export default function AnalyticsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    adminApi
      .analytics()
      .then((res) => setData(res.data?.data || null))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Computing analytics..." />;
  if (error) {
    return (
      <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
        {error}
      </div>
    );
  }
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <BarChart3 className="w-6 h-6 text-teal-600" />
          Recovery Analytics
        </h1>
        <p className="text-sm text-slate-500">
          Real MongoDB aggregation metrics across slots, appointments, waitlist, and offers.
        </p>
      </div>

      <div className="bg-slate-900 text-white rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-teal-300 font-semibold">
            Overall Recovery Rate
          </p>
          <p className="text-4xl font-bold mt-1">{data.recoveryRate}%</p>
          <p className="text-xs text-slate-300 mt-1">Formula: {data.recoveryRateFormula}</p>
        </div>
        <div className="grid grid-cols-3 gap-4 text-center">
          <div className="bg-slate-800 rounded-lg px-4 py-3">
            <p className="text-xs text-slate-400">Recovered</p>
            <p className="text-xl font-bold text-teal-400">{data.recoveredAppointments}</p>
          </div>
          <div className="bg-slate-800 rounded-lg px-4 py-3">
            <p className="text-xs text-slate-400">Recoverable</p>
            <p className="text-xl font-bold">{data.recoverableCancelledAppointments}</p>
          </div>
          <div className="bg-slate-800 rounded-lg px-4 py-3">
            <p className="text-xs text-slate-400">Unrecovered</p>
            <p className="text-xl font-bold text-rose-400">{data.unrecoveredSlots}</p>
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h2 className="font-semibold text-slate-900">Offer Outcomes</h2>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="p-3 rounded-lg bg-slate-50">
              <dt className="text-slate-500">Pending</dt>
              <dd className="text-xl font-bold text-amber-600">{data.pendingOffers}</dd>
            </div>
            <div className="p-3 rounded-lg bg-slate-50">
              <dt className="text-slate-500">Accepted</dt>
              <dd className="text-xl font-bold text-emerald-600">{data.acceptedOffers}</dd>
            </div>
            <div className="p-3 rounded-lg bg-slate-50">
              <dt className="text-slate-500">Declined</dt>
              <dd className="text-xl font-bold text-rose-600">{data.declinedOffers}</dd>
            </div>
            <div className="p-3 rounded-lg bg-slate-50">
              <dt className="text-slate-500">Expired</dt>
              <dd className="text-xl font-bold text-slate-600">{data.expiredOffers}</dd>
            </div>
          </dl>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h2 className="font-semibold text-slate-900">Slot Capacity Distribution</h2>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="p-3 rounded-lg bg-slate-50">
              <dt className="text-slate-500">Available</dt>
              <dd className="text-xl font-bold text-sky-600">{data.slotsByStatus.AVAILABLE}</dd>
            </div>
            <div className="p-3 rounded-lg bg-slate-50">
              <dt className="text-slate-500">Booked</dt>
              <dd className="text-xl font-bold text-emerald-600">{data.slotsByStatus.BOOKED}</dd>
            </div>
            <div className="p-3 rounded-lg bg-slate-50">
              <dt className="text-slate-500">Recovering</dt>
              <dd className="text-xl font-bold text-amber-600">{data.slotsByStatus.RECOVERING}</dd>
            </div>
            <div className="p-3 rounded-lg bg-slate-50">
              <dt className="text-slate-500">Expired</dt>
              <dd className="text-xl font-bold text-slate-600">{data.slotsByStatus.EXPIRED}</dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Per-Service Breakdown */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <h2 className="font-semibold text-slate-900">Per-Service Recovery Performance</h2>
        {data.serviceBreakdown.length === 0 ? (
          <p className="text-sm text-slate-500">No appointment data available yet.</p>
        ) : (
          <div className="space-y-4">
            {data.serviceBreakdown.map((row) => (
              <div key={row._id} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-900">{row.serviceName}</span>
                  <span className="text-slate-600">
                    {row.recovered}/{row.recoverableCancelled} recovered ({row.recoveryRate}%)
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-teal-600 rounded-full transition-all"
                    style={{ width: `${Math.min(100, row.recoveryRate)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
