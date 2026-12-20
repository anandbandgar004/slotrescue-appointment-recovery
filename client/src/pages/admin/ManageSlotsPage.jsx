import { useEffect, useState, useCallback } from 'react';
import { CalendarRange, Trash2 } from 'lucide-react';
import { serviceApi, slotApi } from '../../services/clinicApi';
import { getErrorMessage } from '../../services/api';
import { getTodayDateInput, formatTimeRange } from '../../utils/formatters';
import LoadingSpinner from '../../components/LoadingSpinner';
import EmptyState from '../../components/EmptyState';
import StatusBadge from '../../components/StatusBadge';
import Pagination from '../../components/Pagination';

export default function ManageSlotsPage() {
  const [services, setServices] = useState([]);
  const [slots, setSlots] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [genForm, setGenForm] = useState({
    serviceId: '',
    date: getTodayDateInput(),
    startTime: '09:00',
    endTime: '12:00',
  });

  useEffect(() => {
    serviceApi.list(false).then((res) => {
      const list = res.data?.data?.services || [];
      setServices(list);
      if (list.length > 0) {
        setGenForm((prev) => ({ ...prev, serviceId: list[0]._id }));
      }
    });
  }, []);

  const loadSlots = useCallback(async () => {
    setLoading(true);
    try {
      const res = await slotApi.list({
        status: statusFilter || undefined,
        page,
        limit: 15,
      });
      setSlots(res.data?.data?.items || []);
      setPagination(res.data?.data?.pagination || null);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page]);

  useEffect(() => {
    loadSlots();
  }, [loadSlots]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      const res = await slotApi.generate(genForm);
      setSuccess(res.data?.message || 'Slots generated.');
      await loadSlots();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleDelete = async (id) => {
    setError('');
    try {
      await slotApi.remove(id);
      await loadSlots();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Slot Manager</h1>
        <p className="text-sm text-slate-500">Batch-generate appointment slots and monitor slot states.</p>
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

      <form
        onSubmit={handleGenerate}
        className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm grid sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end"
      >
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Service</label>
          <select
            required
            value={genForm.serviceId}
            onChange={(e) => setGenForm({ ...genForm, serviceId: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
          >
            {services.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name} ({s.durationMinutes}m)
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Date</label>
          <input
            type="date"
            required
            min={getTodayDateInput()}
            value={genForm.date}
            onChange={(e) => setGenForm({ ...genForm, date: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Start Time</label>
          <input
            type="time"
            required
            value={genForm.startTime}
            onChange={(e) => setGenForm({ ...genForm, startTime: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">End Time</label>
          <input
            type="time"
            required
            value={genForm.endTime}
            onChange={(e) => setGenForm({ ...genForm, endTime: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-sm font-medium transition"
        >
          Generate Slots
        </button>
      </form>

      <div className="flex justify-end">
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
        >
          <option value="">All Statuses</option>
          <option value="AVAILABLE">Available</option>
          <option value="BOOKED">Booked</option>
          <option value="RECOVERING">Recovering</option>
          <option value="EXPIRED">Expired</option>
        </select>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : slots.length === 0 ? (
        <EmptyState icon={CalendarRange} title="No appointment slots found" />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Service</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Window</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {slots.map((slot) => (
                  <tr key={slot._id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{slot.serviceId?.name}</td>
                    <td className="px-4 py-3 text-slate-600">{slot.date}</td>
                    <td className="px-4 py-3 text-slate-600">{formatTimeRange(slot)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={slot.status} />
                        {slot.isRecovered && <StatusBadge status="RECOVERED" label="Recovered" />}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {(slot.status === 'AVAILABLE' || slot.status === 'EXPIRED') && (
                        <button
                          type="button"
                          onClick={() => handleDelete(slot._id)}
                          className="inline-flex items-center gap-1 text-xs text-rose-600 hover:underline"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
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
