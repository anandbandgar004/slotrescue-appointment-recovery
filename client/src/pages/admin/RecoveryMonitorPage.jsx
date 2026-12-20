import { useEffect, useState, useCallback } from 'react';
import { Sparkles } from 'lucide-react';
import { offerApi } from '../../services/clinicApi';
import { getErrorMessage } from '../../services/api';
import { formatDateTime, formatTimeRange } from '../../utils/formatters';
import LoadingSpinner from '../../components/LoadingSpinner';
import EmptyState from '../../components/EmptyState';
import StatusBadge from '../../components/StatusBadge';
import CountdownTimer from '../../components/CountdownTimer';
import Pagination from '../../components/Pagination';

export default function RecoveryMonitorPage() {
  const [items, setItems] = useState([]);
  const [serverNow, setServerNow] = useState(null);
  const [pagination, setPagination] = useState(null);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await offerApi.adminList({
        status: status || undefined,
        page,
        limit: 15,
      });
      setItems(res.data?.data?.items || []);
      setServerNow(res.data?.data?.serverNow || null);
      setPagination(res.data?.data?.pagination || null);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [status, page]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Recovery Monitor</h1>
          <p className="text-sm text-slate-500">Track active, accepted, declined, and expired recovery offers.</p>
        </div>
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
        >
          <option value="">All Offers</option>
          <option value="PENDING">Pending</option>
          <option value="ACCEPTED">Accepted</option>
          <option value="DECLINED">Declined</option>
          <option value="EXPIRED">Expired</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingSpinner />
      ) : items.length === 0 ? (
        <EmptyState icon={Sparkles} title="No recovery offers found" />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Service & Slot</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Expiry / Responded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((o) => (
                  <tr key={o._id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{o.patientId?.name}</p>
                      <p className="text-xs text-slate-500">{o.patientId?.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{o.serviceId?.name}</p>
                      <p className="text-xs text-slate-500">
                        {o.slotId?.date} • {formatTimeRange(o.slotId)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={o.status} />
                    </td>
                    <td className="px-4 py-3">
                      {o.status === 'PENDING' ? (
                        <CountdownTimer expiresAt={o.expiresAt} serverNow={serverNow} />
                      ) : (
                        <span className="text-xs text-slate-500">
                          {formatDateTime(o.respondedAt || o.expiresAt)}
                        </span>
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
