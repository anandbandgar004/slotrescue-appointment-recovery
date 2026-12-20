import { useEffect, useState, useCallback } from 'react';
import { Clock, Plus, Trash2 } from 'lucide-react';
import { serviceApi, waitlistApi } from '../../services/clinicApi';
import { getErrorMessage } from '../../services/api';
import { getTodayDateInput } from '../../utils/formatters';
import LoadingSpinner from '../../components/LoadingSpinner';
import EmptyState from '../../components/EmptyState';
import StatusBadge from '../../components/StatusBadge';
import Pagination from '../../components/Pagination';

export default function WaitlistPage() {
  const [services, setServices] = useState([]);
  const [entries, setEntries] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [form, setForm] = useState({
    serviceId: '',
    dateInput: getTodayDateInput(),
    preferredDates: [getTodayDateInput()],
    preferredTimeStart: '09:00',
    preferredTimeEnd: '17:00',
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [svcRes, wlRes] = await Promise.all([
        serviceApi.list(),
        waitlistApi.myList({ page, limit: 10 }),
      ]);
      const svcList = svcRes.data?.data?.services || [];
      setServices(svcList);
      setForm((prev) => ({
        ...prev,
        serviceId: prev.serviceId || svcList[0]?._id || '',
      }));
      setEntries(wlRes.data?.data?.items || []);
      setPagination(wlRes.data?.data?.pagination || null);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const addPreferredDate = () => {
    if (!form.dateInput || form.preferredDates.includes(form.dateInput)) return;
    setForm((prev) => ({
      ...prev,
      preferredDates: [...prev.preferredDates, prev.dateInput].sort(),
    }));
  };

  const removePreferredDate = (d) => {
    setForm((prev) => ({
      ...prev,
      preferredDates: prev.preferredDates.filter((x) => x !== d),
    }));
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (form.preferredDates.length === 0) {
      setError('Please add at least one preferred date.');
      return;
    }
    setSubmitting(true);
    try {
      await waitlistApi.join({
        serviceId: form.serviceId,
        preferredDates: form.preferredDates,
        preferredTimeStart: form.preferredTimeStart,
        preferredTimeEnd: form.preferredTimeEnd,
        notes: form.notes,
      });
      setSuccess('Added to the waiting list! You will be notified if a matching slot opens.');
      setForm((prev) => ({ ...prev, notes: '' }));
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id) => {
    setError('');
    setSuccess('');
    try {
      await waitlistApi.cancel(id);
      setSuccess('Waiting-list entry cancelled.');
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Waiting List</h1>
        <p className="text-sm text-slate-500">
          Specify your preferred dates and time window to automatically receive recovered slots.
        </p>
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

      {/* Join Waitlist Form */}
      <form
        onSubmit={handleJoin}
        className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4"
      >
        <h2 className="font-semibold text-slate-900">Join Waiting List</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Service</label>
            <select
              required
              value={form.serviceId}
              onChange={(e) => setForm({ ...form, serviceId: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              {services.map((svc) => (
                <option key={svc._id} value={svc._id}>
                  {svc.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Preferred Start</label>
            <input
              type="time"
              required
              value={form.preferredTimeStart}
              onChange={(e) => setForm({ ...form, preferredTimeStart: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Preferred End</label>
            <input
              type="time"
              required
              value={form.preferredTimeEnd}
              onChange={(e) => setForm({ ...form, preferredTimeEnd: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Add Preferred Date</label>
            <div className="flex gap-2">
              <input
                type="date"
                min={getTodayDateInput()}
                value={form.dateInput}
                onChange={(e) => setForm({ ...form, dateInput: e.target.value })}
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
              <button
                type="button"
                onClick={addPreferredDate}
                className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                title="Add date"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {form.preferredDates.map((d) => (
            <span
              key={d}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-xs font-medium"
            >
              {d}
              <button
                type="button"
                onClick={() => removePreferredDate(d)}
                className="text-teal-600 hover:text-teal-900 font-bold"
              >
                ×
              </button>
            </span>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
          <div className="flex-1">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Notes (optional)
            </label>
            <input
              type="text"
              maxLength={300}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Flexible with morning appointments..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-sm font-medium transition disabled:opacity-50"
          >
            {submitting ? 'Joining...' : 'Join Waiting List'}
          </button>
        </div>
      </form>

      {/* Waitlist Entries */}
      {loading ? (
        <LoadingSpinner />
      ) : entries.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="No waiting-list entries"
          description="Use the form above to join a waiting list for any clinic service."
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3">Service</th>
                  <th className="px-4 py-3">Preferred Dates</th>
                  <th className="px-4 py-3">Time Window</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((entry) => (
                  <tr key={entry._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3.5 font-medium text-slate-900">
                      {entry.serviceId?.name}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {entry.preferredDates?.join(', ')}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {entry.preferredTimeStart} – {entry.preferredTimeEnd}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={entry.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {(entry.status === 'ACTIVE' || entry.status === 'OFFERED') && (
                        <button
                          type="button"
                          onClick={() => handleCancel(entry._id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-medium"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Leave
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
