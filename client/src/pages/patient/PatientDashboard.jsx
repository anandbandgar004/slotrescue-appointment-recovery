import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, CalendarCheck, Clock, Bell, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { appointmentApi, waitlistApi, offerApi, notificationApi } from '../../services/clinicApi';
import { getErrorMessage } from '../../services/api';
import { formatTimeRange } from '../../utils/formatters';
import LoadingSpinner from '../../components/LoadingSpinner';
import StatusBadge from '../../components/StatusBadge';
import CountdownTimer from '../../components/CountdownTimer';

export default function PatientDashboard() {
  const { user, refreshUnreadCount } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [offers, setOffers] = useState([]);
  const [serverNow, setServerNow] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [waitlist, setWaitlist] = useState([]);
  const [notifications, setNotifications] = useState([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [offerRes, apptRes, wlRes, notifRes] = await Promise.all([
        offerApi.myList({ status: 'PENDING', limit: 5 }),
        appointmentApi.myList({ status: 'CONFIRMED', limit: 5 }),
        waitlistApi.myList({ status: 'ACTIVE', limit: 5 }),
        notificationApi.myList({ limit: 5 }),
      ]);
      setOffers(offerRes.data?.data?.items || []);
      setServerNow(offerRes.data?.data?.serverNow || null);
      setAppointments(apptRes.data?.data?.items || []);
      setWaitlist(wlRes.data?.data?.items || []);
      setNotifications(notifRes.data?.data?.items || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load dashboard.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOfferAction = async (offerId, action) => {
    setActionMsg('');
    setError('');
    try {
      if (action === 'accept') {
        await offerApi.accept(offerId);
        setActionMsg('Recovery offer accepted! Your appointment is confirmed.');
      } else {
        await offerApi.decline(offerId);
        setActionMsg('Offer declined. We passed the slot to the next patient.');
      }
      await refreshUnreadCount();
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
      await loadData();
    }
  };

  if (loading) return <LoadingSpinner label="Loading your portal..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Welcome back, {user?.name}</h1>
          <p className="text-sm text-slate-500">Manage your appointments, waiting list, and recovery offers.</p>
        </div>
        <Link
          to="/patient/book"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-sm font-medium transition self-start"
        >
          Book Appointment
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error}
        </div>
      )}
      {actionMsg && (
        <div className="p-3.5 rounded-lg bg-teal-50 border border-teal-200 text-sm text-teal-800">
          {actionMsg}
        </div>
      )}

      {/* Urgent Pending Recovery Offers Banner */}
      {offers.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-amber-900 font-semibold">
              <Sparkles className="w-5 h-5 text-amber-600" />
              Active Recovery Offer{offers.length > 1 ? 's' : ''} Waiting for Your Response
            </div>
            <Link to="/patient/offers" className="text-xs font-medium text-amber-800 hover:underline">
              View all offers
            </Link>
          </div>

          <div className="grid gap-3">
            {offers.map((offer) => (
              <div
                key={offer._id}
                className="bg-white rounded-lg border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <p className="font-semibold text-slate-900">
                    {offer.serviceId?.name} — {offer.slotId?.date} ({formatTimeRange(offer.slotId)})
                  </p>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500">Expires in:</span>
                    <CountdownTimer expiresAt={offer.expiresAt} serverNow={serverNow} />
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleOfferAction(offer._id, 'accept')}
                    className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-sm font-medium transition"
                  >
                    Accept Slot
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOfferAction(offer._id, 'decline')}
                    className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid sm:grid-cols-3 gap-4">
        <Link
          to="/patient/appointments"
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:border-teal-300 transition"
        >
          <div className="flex items-center justify-between text-slate-500 text-sm">
            <span>Confirmed Appointments</span>
            <CalendarCheck className="w-4 h-4 text-teal-600" />
          </div>
          <p className="text-3xl font-bold text-slate-900 mt-2">{appointments.length}</p>
        </Link>
        <Link
          to="/patient/waitlist"
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:border-teal-300 transition"
        >
          <div className="flex items-center justify-between text-slate-500 text-sm">
            <span>Active Waitlist Entries</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-3xl font-bold text-slate-900 mt-2">{waitlist.length}</p>
        </Link>
        <Link
          to="/patient/notifications"
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:border-teal-300 transition"
        >
          <div className="flex items-center justify-between text-slate-500 text-sm">
            <span>Pending Offers</span>
            <Sparkles className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-3xl font-bold text-slate-900 mt-2">{offers.length}</p>
        </Link>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Upcoming Appointments */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">Upcoming Appointments</h2>
            <Link to="/patient/appointments" className="text-xs font-medium text-teal-600 hover:underline">
              View all
            </Link>
          </div>
          {appointments.length === 0 ? (
            <p className="text-sm text-slate-500">No upcoming confirmed appointments.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {appointments.map((appt) => (
                <div key={appt._id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{appt.serviceId?.name}</p>
                    <p className="text-xs text-slate-500">
                      {appt.slotId?.date} • {formatTimeRange(appt.slotId)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {appt.wasRecovered && <StatusBadge status="RECOVERED" label="Recovered" />}
                    <StatusBadge status={appt.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Notifications */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-900 flex items-center gap-2">
              <Bell className="w-4 h-4 text-teal-600" />
              Recent Notifications
            </h2>
            <Link to="/patient/notifications" className="text-xs font-medium text-teal-600 hover:underline">
              View all
            </Link>
          </div>
          {notifications.length === 0 ? (
            <p className="text-sm text-slate-500">No notifications yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {notifications.map((n) => (
                <div key={n._id} className="py-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-slate-900">{n.title}</p>
                    {!n.isRead && <span className="w-2 h-2 rounded-full bg-teal-500" />}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
