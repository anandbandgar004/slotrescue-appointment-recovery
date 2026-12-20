import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Activity, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';
import api from './services/api';

function BootstrapHome() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const checkHealth = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/health');
      setHealth(response.data?.data || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to reach backend API.');
      setHealth(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkHealth();
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-slate-900 text-white px-6 py-4 shadow-sm">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-teal-500 flex items-center justify-center">
              <Activity className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight">SlotRescue</h1>
              <p className="text-xs text-slate-300">Intelligent Appointment Cancellation Recovery</p>
            </div>
          </div>
          <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-800 text-teal-300 border border-slate-700">
            Stage 1 Initialized
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">System Health Check</h2>
            <button
              type="button"
              onClick={checkHealth}
              disabled={loading}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {loading ? (
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-600">
              Checking backend API connectivity...
            </div>
          ) : error ? (
            <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-sm text-rose-800">
                <p className="font-medium">Backend Unreachable</p>
                <p className="text-rose-700 mt-0.5">{error}</p>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-lg bg-teal-50 border border-teal-200 space-y-2">
              <div className="flex items-center gap-2 text-teal-900 font-medium text-sm">
                <CheckCircle2 className="w-5 h-5 text-teal-600" />
                API Connected ({health?.status})
              </div>
              <dl className="grid grid-cols-2 gap-2 text-xs text-teal-800 pt-1">
                <div>
                  <dt className="text-teal-600">Database</dt>
                  <dd className="font-medium capitalize">{health?.db}</dd>
                </div>
                <div>
                  <dt className="text-teal-600">Environment</dt>
                  <dd className="font-medium capitalize">{health?.environment}</dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="*" element={<BootstrapHome />} />
      </Routes>
    </BrowserRouter>
  );
}
