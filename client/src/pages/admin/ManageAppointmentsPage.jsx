import { useEffect, useState, useCallback } from 'react';
import { CalendarCheck } from 'lucide-react';
import { appointmentApi } from '../../services/clinicApi';
import { getErrorMessage } from '../../services/api';
import { formatTimeRange } from '../../utils/formatters';
import LoadingSpinner from '../../components/LoadingSpinner';
import EmptyState from '../../components/EmptyState';
import StatusBadge from '../../components/StatusBadge';
import Pagination from '../../components/Pagination';

export default function ManageAppointmentsPage() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [wasRecovered, setWasRecovered] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await appointmentApi.adminList({
        status: status || undefined,
        wasRecovered: wasRecovered || undefined,
        page,
        limit: 15,
      });
      setItems(res.data?.data?.items || []);
      setPagination(res.data?.data?.pagination || null);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [status, wasRecovered, page]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdminCancel = async (id) => {
    setError('');
    try {
      await appointmentApi.cancel(id, 'Cancelled by administrator');
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Appointments</h1>
          <p className="text-sm text-slate-500">Monitor confirmed, cancelled, completed, and recovered appointments.</p>
        </div>
        <div className="flex gap-2">
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="">All Statuses</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="COMPLETED">Completed</option>
          </select>
          <select
            value={wasRecovered}
            onChange={(e) => {
              setWasRecovered(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="">All Sources</option>
            <option value="true">Recovered Only</option>
            <option value="false">Direct Bookings</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingSpinner />
      ) : items.length === 0 ? (
        <EmptyState icon={CalendarCheck} title="No appointments found" />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Service</th>
                  <th className="px-4 py-3">Slot</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((a) => (
                  <tr key={a._id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{a.patientId?.name}</p>
                      <p className="text-xs text-slate-500">{a.patientId?.email}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{a.serviceId?.name}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {a.slotId?.date} • {formatTimeRange(a.slotId)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={a.status} />
                        {a.wasRecovered && <StatusBadge status="RECOVERED" label="Recovered" />}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {a.status === 'CONFIRMED' &&
                        a.slotId?.startTime &&
                        new Date(a.slotId.startTime) > new Date() && (
                          <button
                            type="button"
                            onClick={() => handleAdminCancel(a._id)}
                            className="text-xs font-medium text-rose-600 hover:underline"
                          >
                            Cancel
                          </button>
                        )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 pb-4">
            <Pagination pagination={pagination} onPageChange={setPage} />
          </div>
        </div>
      )}
    </div>
  );
}
