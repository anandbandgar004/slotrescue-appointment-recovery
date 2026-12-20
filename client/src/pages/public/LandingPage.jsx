import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Clock, ShieldCheck, Sparkles, ArrowRight, Stethoscope } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { serviceApi } from '../../services/clinicApi';

export default function LandingPage() {
  const { user } = useAuth();
  const [services, setServices] = useState([]);

  useEffect(() => {
    serviceApi
      .list()
      .then((res) => setServices(res.data?.data?.services || []))
      .catch(() => {});
  }, []);

  const dashboardPath = user?.role === 'ADMIN' ? '/admin' : '/patient';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-teal-500 flex items-center justify-center">
              <Activity className="w-5 h-5 text-white" />
            </div>
            <span className="text-lg font-semibold tracking-tight">SlotRescue</span>
          </div>
          <div className="flex items-center gap-3">
            {user ? (
              <Link
                to={dashboardPath}
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-sm font-medium transition"
              >
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 rounded-lg text-sm font-medium text-slate-200 hover:text-white transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-sm font-medium transition"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="bg-slate-900 text-white py-16 sm:py-24 px-4 sm:px-6">
          <div className="max-w-5xl mx-auto text-center space-y-6">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-800 text-teal-300 text-xs font-medium border border-slate-700">
              <Sparkles className="w-3.5 h-3.5" />
              Intelligent Appointment Cancellation Recovery
            </span>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-tight">
              Turn Last-Minute Cancellations Into Recovered Clinic Capacity
            </h1>
            <p className="text-slate-300 text-base sm:text-lg max-w-2xl mx-auto">
              SlotRescue automatically matches cancelled appointment slots with eligible
              waiting-list patients, enforces time-limited offers, and eliminates double-bookings.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              <Link
                to={user ? dashboardPath : '/register'}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-teal-600 hover:bg-teal-500 font-medium text-sm transition"
              >
                {user ? 'Open Portal' : 'Register as Patient'}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 font-medium text-sm transition"
              >
                Sign In to Account
              </Link>
            </div>
          </div>
        </section>

        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
          <h2 className="text-2xl font-bold text-slate-900 text-center mb-10">
            How Automated Slot Recovery Works
          </h2>
          <div className="grid md:grid-cols-3 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3 shadow-sm">
              <div className="w-10 h-10 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-slate-900">1. Cancellation Detected</h3>
              <p className="text-sm text-slate-600">
                When a patient cancels, the slot enters recovery and eligible waiting-list
                candidates are matched by service, date, time window, and conflict-free schedule.
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3 shadow-sm">
              <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-slate-900">2. Time-Limited Offer</h3>
              <p className="text-sm text-slate-600">
                The highest-priority candidate receives an exclusive recovery offer with a
                live server-enforced countdown timer.
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3 shadow-sm">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-slate-900">3. Atomic Confirmation</h3>
              <p className="text-sm text-slate-600">
                Accepting refills the slot atomically via MongoDB transactions; declining or
                expiration cascades automatically to the next candidate.
              </p>
            </div>
          </div>
        </section>

        {services.length > 0 && (
          <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16">
            <h2 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-2">
              <Stethoscope className="w-5 h-5 text-teal-600" />
              Available Clinic Services
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {services.slice(0, 6).map((svc) => (
                <div
                  key={svc._id}
                  className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium px-2 py-0.5 rounded bg-teal-50 text-teal-700">
                      {svc.category}
                    </span>
                    <span className="text-xs text-slate-500">{svc.durationMinutes} min</span>
                  </div>
                  <h3 className="font-semibold text-slate-900 mt-2">{svc.name}</h3>
                  <p className="text-sm text-slate-600 mt-1 line-clamp-2">{svc.description}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <footer className="bg-white border-t border-slate-200 py-6 px-4 text-center text-xs text-slate-500">
        SlotRescue — Intelligent Appointment Cancellation Recovery Platform
      </footer>
    </div>
  );
}
