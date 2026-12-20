import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarRange,
  CalendarCheck,
  Sparkles,
  Clock,
  TrendingUp,
  AlertTriangle,
} from 'lucide-react';
import { adminApi } from '../../services/clinicApi';
import { getErrorMessage } from '../../services/api';
import { formatDateTime } from '../../utils/formatters';
import LoadingSpinner from '../../components/LoadingSpinner';

export default function AdminDashboard() {
  const [analytics, setAnalytics] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([adminApi.analytics(), adminApi.activityLogs({ limit: 8 })])
      .then(([anRes, logRes]) => {
        setAnalytics(anRes.data?.data || null);
        setLogs(logRes.data?.data?.items || []);
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading admin overview..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Administrator Dashboard</h1>
          <p className="text-sm text-slate-500">Real-time slot capacity, waitlist demand, and recovery performance.</p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/admin/slots"
            className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-sm font-medium transition"
          >
            Generate Slots
          </Link>
          <Link
            to="/admin/analytics"
            className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition"
          >
            Full Analytics
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error}
        </div>
      )}

      {analytics && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-sm">
              <span>Recovery Rate</span>
              <TrendingUp className="w-4 h-4 text-teal-600" />
            </div>
            <p className="text-3xl font-bold text-teal-700 mt-2">{analytics.recoveryRate}%</p>
            <p className="text-xs text-slate-500 mt-1">
              {analytics.recoveredAppointments} recovered / {analytics.recoverableCancelledAppointments} recoverable cancellations
            </p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-sm">
              <span>Total Appointment Slots</span>
              <CalendarRange className="w-4 h-4 text-sky-600" />
            </div>
            <p className="text-3xl font-bold text-slate-900 mt-2">{analytics.totalSlots}</p>
            <p className="text-xs text-slate-500 mt-1">
              {analytics.slotsByStatus.AVAILABLE} available • {analytics.slotsByStatus.RECOVERING} recovering
            </p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-sm">
              <span>Confirmed Appointments</span>
              <CalendarCheck className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-3xl font-bold text-slate-900 mt-2">{analytics.confirmedAppointments}</p>
            <p className="text-xs text-slate-500 mt-1">
              {analytics.cancelledAppointments} cancelled • {analytics.completedAppointments} completed
            </p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-sm">
              <span>Active Waiting List</span>
              <Clock className="w-4 h-4 text-amber-600" />
            </div>
            <p className="text-3xl font-bold text-slate-900 mt-2">{analytics.activeWaitlistSize}</p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-sm">
              <span>Pending Offers</span>
              <Sparkles className="w-4 h-4 text-amber-600" />
            </div>
            <p className="text-3xl font-bold text-slate-900 mt-2">{analytics.pendingOffers}</p>
            <p className="text-xs text-slate-500 mt-1">
              {analytics.acceptedOffers} accepted • {analytics.expiredOffers} expired
            </p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-sm">
              <span>Unrecovered Expired Slots</span>
              <AlertTriangle className="w-4 h-4 text-rose-600" />
            </div>
            <p className="text-3xl font-bold text-slate-900 mt-2">{analytics.unrecoveredSlots}</p>
          </div>
        </div>
      )}

      {/* Recent Activity */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-slate-900">Recent System Activity</h2>
          <Link to="/admin/logs" className="text-xs font-medium text-teal-600 hover:underline">
            View full log
          </Link>
        </div>
        {logs.length === 0 ? (
          <p className="text-sm text-slate-500">No activity recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {logs.map((log) => (
              <div key={log._id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                <div>
                  <span className="font-medium text-slate-900">{log.action}</span>
                  <span className="text-slate-500 ml-2">({log.entityType})</span>
                </div>
                <span className="text-xs text-slate-400 shrink-0">{formatDateTime(log.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
