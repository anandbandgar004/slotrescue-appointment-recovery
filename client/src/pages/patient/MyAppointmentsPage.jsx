import { useEffect, useState, useCallback } from 'react';
import { CalendarCheck, XCircle } from 'lucide-react';
import { appointmentApi } from '../../services/clinicApi';
import { getErrorMessage } from '../../services/api';
import { formatTimeRange } from '../../utils/formatters';
import LoadingSpinner from '../../components/LoadingSpinner';
import EmptyState from '../../components/EmptyState';
import StatusBadge from '../../components/StatusBadge';
import Pagination from '../../components/Pagination';

export default function MyAppointmentsPage() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [cancellingTarget, setCancellingTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [submittingCancel, setSubmittingCancel] = useState(false);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await appointmentApi.myList({
        status: statusFilter || undefined,
        page,
        limit: 10,
      });
      setItems(res.data?.data?.items || []);
      setPagination(res.data?.data?.pagination || null);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page]);

  useEffect(() => {
    loadAppointments();
  }, [loadAppointments]);

  const handleConfirmCancel = async (e) => {
    e.preventDefault();
    if (!cancellingTarget) return;
    setSubmittingCancel(true);
    setError('');
    setSuccess('');
    try {
      await appointmentApi.cancel(cancellingTarget._id, reason);
      setSuccess('Appointment cancelled. Recovery engine notified if eligible.');
      setCancellingTarget(null);
      setReason('');
      await loadAppointments();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmittingCancel(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Appointments</h1>
          <p className="text-sm text-slate-500">View your confirmed, recovered, and past appointments.</p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
        >
          <option value="">All Statuses</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="COMPLETED">Completed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error}
        </div>
      )}
      {success && (
        <div className="p-3.5 rounded-lg bg-teal-50 border border-teal-200 text-sm text-teal-800">
          {success}
        </div>
      )}

      {loading ? (
        <LoadingSpinner />
      ) : items.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="No appointments found"
          description="You don't have any appointments matching this filter yet."
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3">Service</th>
                  <th className="px-4 py-3">Date & Time</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((appt) => {
                  const isFutureConfirmed =
                    appt.status === 'CONFIRMED' &&
                    appt.slotId?.startTime &&
                    new Date(appt.slotId.startTime) > new Date();

                  return (
                    <tr key={appt._id} className="hover:bg-slate-50">
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-slate-900">{appt.serviceId?.name}</p>
                        <p className="text-xs text-slate-500">{appt.serviceId?.category}</p>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">
                        <p>{appt.slotId?.date}</p>
                        <p className="text-xs text-slate-500">{formatTimeRange(appt.slotId)}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={appt.status} />
                          {appt.wasRecovered && <StatusBadge status="RECOVERED" label="Recovered" />}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {isFutureConfirmed && (
                          <button
                            type="button"
                            onClick={() => setCancellingTarget(appt)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-medium transition"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 pb-4">
            <Pagination pagination={pagination} onPageChange={setPage} />
          </div>
        </div>
      )}

      {/* Cancel Confirmation Modal */}
      {cancellingTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-semibold text-slate-900">Cancel Appointment?</h3>
            <p className="text-sm text-slate-600">
              Cancelling <strong>{cancellingTarget.serviceId?.name}</strong> on{' '}
              <strong>{cancellingTarget.slotId?.date}</strong> will automatically release the slot
              for waiting-list recovery.
            </p>
            <form onSubmit={handleConfirmCancel} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Reason (optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Schedule conflict..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCancellingTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Keep Appointment
                </button>
                <button
                  type="submit"
                  disabled={submittingCancel}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-medium disabled:opacity-50"
                >
                  {submittingCancel ? 'Cancelling...' : 'Confirm Cancel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
