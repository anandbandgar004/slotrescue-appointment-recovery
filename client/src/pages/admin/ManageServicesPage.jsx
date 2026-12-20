import { useEffect, useState, useCallback } from 'react';
import { Stethoscope } from 'lucide-react';
import { serviceApi } from '../../services/clinicApi';
import { getErrorMessage } from '../../services/api';
import LoadingSpinner from '../../components/LoadingSpinner';
import EmptyState from '../../components/EmptyState';

export default function ManageServicesPage() {
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [form, setForm] = useState({
    name: '',
    category: '',
    description: '',
    durationMinutes: 30,
  });
  const [editingId, setEditingId] = useState(null);

  const loadServices = useCallback(async () => {
    setLoading(true);
    try {
      const res = await serviceApi.list(true);
      setServices(res.data?.data?.services || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      if (editingId) {
        await serviceApi.update(editingId, form);
        setSuccess('Service updated successfully.');
      } else {
        await serviceApi.create(form);
        setSuccess('Service created successfully.');
      }
      setForm({ name: '', category: '', description: '', durationMinutes: 30 });
      setEditingId(null);
      await loadServices();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const toggleActive = async (svc) => {
    setError('');
    try {
      await serviceApi.update(svc._id, { isActive: !svc.isActive });
      await loadServices();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const startEdit = (svc) => {
    setEditingId(svc._id);
    setForm({
      name: svc.name,
      category: svc.category,
      description: svc.description,
      durationMinutes: svc.durationMinutes,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Manage Clinic Services</h1>
        <p className="text-sm text-slate-500">Create, edit, or deactivate services offered by the clinic.</p>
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
        onSubmit={handleSubmit}
        className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4"
      >
        <h2 className="font-semibold text-slate-900">
          {editingId ? 'Edit Service' : 'Create New Service'}
        </h2>
        <div className="grid sm:grid-cols-3 gap-4">
          <input
            type="text"
            required
            placeholder="Service Name (e.g., Cardiology)"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Category (e.g., Specialist)"
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <input
            type="number"
            required
            min={10}
            max={240}
            placeholder="Duration (min)"
            value={form.durationMinutes}
            onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })}
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            required
            minLength={5}
            placeholder="Service description..."
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <div className="flex gap-2">
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setForm({ name: '', category: '', description: '', durationMinutes: 30 });
                }}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-sm font-medium transition"
            >
              {editingId ? 'Update Service' : 'Add Service'}
            </button>
          </div>
        </div>
      </form>

      {loading ? (
        <LoadingSpinner />
      ) : services.length === 0 ? (
        <EmptyState icon={Stethoscope} title="No services configured" />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {services.map((svc) => (
                <tr key={svc._id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{svc.name}</p>
                    <p className="text-xs text-slate-500">{svc.description}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{svc.category}</td>
                  <td className="px-4 py-3 text-slate-600">{svc.durationMinutes} min</td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        svc.isActive
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {svc.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => startEdit(svc)}
                      className="text-xs font-medium text-teal-600 hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(svc)}
                      className="text-xs font-medium text-slate-600 hover:underline"
                    >
                      {svc.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
