import { useEffect, useState, useCallback } from 'react';
import { Sparkles } from 'lucide-react';
import { offerApi } from '../../services/clinicApi';
import { getErrorMessage } from '../../services/api';
import { formatDateTime, formatTimeRange } from '../../utils/formatters';
import { useAuth } from '../../context/AuthContext';
import LoadingSpinner from '../../components/LoadingSpinner';
import EmptyState from '../../components/EmptyState';
import StatusBadge from '../../components/StatusBadge';
import CountdownTimer from '../../components/CountdownTimer';
import Pagination from '../../components/Pagination';

export default function RecoveryOffersPage() {
  const { refreshUnreadCount } = useAuth();
  const [items, setItems] = useState([]);
  const [serverNow, setServerNow] = useState(null);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadOffers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await offerApi.myList({ page, limit: 10 });
      setItems(res.data?.data?.items || []);
      setServerNow(res.data?.data?.serverNow || null);
      setPagination(res.data?.data?.pagination || null);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    loadOffers();
  }, [loadOffers]);

  const handleAction = async (offerId, type) => {
    setError('');
    setSuccess('');
    try {
      if (type === 'accept') {
        await offerApi.accept(offerId);
        setSuccess('Offer accepted! Your recovered appointment is now confirmed.');
      } else {
        await offerApi.decline(offerId);
        setSuccess('Offer declined. The slot has been offered to the next eligible patient.');
      }
      await refreshUnreadCount();
      await loadOffers();
    } catch (err) {
      setError(getErrorMessage(err));
      await loadOffers();
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Recovery Offers</h1>
        <p className="text-sm text-slate-500">
          Time-limited appointment offers matched to your waiting-list preferences.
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

      {loading ? (
        <LoadingSpinner />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No recovery offers yet"
          description="When a slot matching your waiting-list preferences is cancelled, your offer will appear here."
        />
      ) : (
        <div className="space-y-4">
          {items.map((offer) => (
            <div
              key={offer._id}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-slate-900">{offer.serviceId?.name}</h3>
                  <StatusBadge status={offer.status} />
                </div>
                <p className="text-sm text-slate-600">
                  Slot: <strong>{offer.slotId?.date}</strong> ({formatTimeRange(offer.slotId)})
                </p>
                <div className="flex items-center gap-3 text-xs text-slate-500">
                  <span>Received: {formatDateTime(offer.createdAt)}</span>
                  {offer.status === 'PENDING' && (
                    <CountdownTimer expiresAt={offer.expiresAt} serverNow={serverNow} />
                  )}
                </div>
              </div>

              {offer.status === 'PENDING' && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleAction(offer._id, 'accept')}
                    className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-sm font-medium transition"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAction(offer._id, 'decline')}
                    className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition"
                  >
                    Decline
                  </button>
                </div>
              )}
            </div>
          ))}
          <Pagination pagination={pagination} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
