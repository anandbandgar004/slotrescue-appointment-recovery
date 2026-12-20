import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { CalendarPlus, Clock, CheckCircle2 } from 'lucide-react';
import { serviceApi, slotApi, appointmentApi } from '../../services/clinicApi';
import { getErrorMessage } from '../../services/api';
import { getTodayDateInput, formatTimeRange } from '../../utils/formatters';
import LoadingSpinner from '../../components/LoadingSpinner';
import EmptyState from '../../components/EmptyState';

export default function BookAppointmentPage() {
  const [services, setServices] = useState([]);
  const [selectedService, setSelectedService] = useState('');
  const [date, setDate] = useState(getTodayDateInput());
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [bookingId, setBookingId] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    serviceApi
      .list()
      .then((res) => {
        const list = res.data?.data?.services || [];
        setServices(list);
        if (list.length > 0) setSelectedService(list[0]._id);
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  const fetchSlots = useCallback(async () => {
    if (!selectedService) return;
    setLoading(true);
    setError('');
    try {
      const res = await slotApi.list({
        serviceId: selectedService,
        date: date || undefined,
        limit: 50,
      });
      setSlots(res.data?.data?.items || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedService, date]);

  useEffect(() => {
    fetchSlots();
  }, [fetchSlots]);

  const handleBook = async (slotId) => {
    setBookingId(slotId);
    setError('');
    setMessage('');
    try {
      await appointmentApi.book(slotId);
      setMessage('Appointment booked successfully!');
      await fetchSlots();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBookingId('');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Book an Appointment</h1>
        <p className="text-sm text-slate-500">
          Select a service and date to browse real-time available appointment slots.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Clinic Service</label>
          <select
            value={selectedService}
            onChange={(e) => setSelectedService(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            {services.map((svc) => (
              <option key={svc._id} value={svc._id}>
                {svc.name} ({svc.durationMinutes} min)
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Date</label>
          <input
            type="date"
            value={date}
            min={getTodayDateInput()}
            onChange={(e) => setDate(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error}
        </div>
      )}
      {message && (
        <div className="p-3.5 rounded-lg bg-teal-50 border border-teal-200 text-sm text-teal-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-teal-600" />
          {message}
        </div>
      )}

      {loading ? (
        <LoadingSpinner label="Searching available slots..." />
      ) : slots.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="No available slots for this selection"
          description="Join the waiting list for this service and we will automatically send you a recovery offer if a patient cancels."
          action={
            <Link
              to="/patient/waitlist"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-sm font-medium transition"
            >
              Join Waiting List
            </Link>
          }
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {slots.map((slot) => (
            <div
              key={slot._id}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4"
            >
              <div>
                <p className="text-xs font-medium text-teal-700">{slot.serviceId?.category}</p>
                <h3 className="font-semibold text-slate-900 mt-0.5">{slot.serviceId?.name}</h3>
                <p className="text-sm text-slate-600 mt-2">
                  {slot.date} • <strong>{formatTimeRange(slot)}</strong>
                </p>
              </div>
              <button
                type="button"
                disabled={bookingId === slot._id}
                onClick={() => handleBook(slot._id)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-sm font-medium transition disabled:opacity-50"
              >
                <CalendarPlus className="w-4 h-4" />
                {bookingId === slot._id ? 'Booking...' : 'Book Slot'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
