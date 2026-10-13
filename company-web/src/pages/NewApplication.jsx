import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';

export default function NewApplication() {
  const [form, setForm] = useState({ loan_amount: '', loan_purpose: '', loan_tenure_months: '', notes: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault(); 
    setError(''); 
    setLoading(true);
    try {
      const { data } = await api.post('/api/applications', form);
      navigate(`/applications/${data.data?.id || data.id}`);
    } catch (err) { 
      setError(err.response?.data?.error || err.response?.data?.message || 'Failed to create application'); 
    }
    finally { 
      setLoading(false); 
    }
  }

  return (
    <div className="min-h-screen bg-grey-100">
      <div className="bg-surface-white border-b border-grey-300 px-7 py-4 sticky top-0 z-40">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-slate-800">New Loan Application</h1>
            <p className="text-xs text-slate-400">Complete your loan application form</p>
          </div>
        </div>
      </div>

      <div className="px-6 lg:px-8 py-6">
        <div className="max-w-2xl mx-auto bg-surface-white rounded-xl border border-grey-300/80 p-6 shadow-sm">
          {error && (
            <div className="bg-danger-fill border border-danger-text/30 text-danger-text text-sm px-4 py-3 rounded-lg mb-5 flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">error</span>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block font-label-field text-ink-900 text-sm mb-2 font-semibold">
                  Loan Amount (₹) *
                </label>
                <input 
                  className="w-full px-4 py-2.5 bg-surface-white border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600" 
                  type="number" 
                  min="1000" 
                  step="1000"
                  value={form.loan_amount}
                  onChange={e => setForm(f=>({...f,loan_amount:e.target.value}))} 
                  required 
                  placeholder="e.g. 100000"
                />
              </div>
              <div>
                <label className="block font-label-field text-ink-900 text-sm mb-2 font-semibold">
                  Tenure (months) *
                </label>
                <input 
                  className="w-full px-4 py-2.5 bg-surface-white border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600" 
                  type="number" 
                  min="6" 
                  max="60"
                  value={form.loan_tenure_months}
                  onChange={e => setForm(f=>({...f,loan_tenure_months:e.target.value}))} 
                  placeholder="e.g. 12"
                />
              </div>
            </div>

            <div>
              <label className="block font-label-field text-ink-900 text-sm mb-2 font-semibold">
                Loan Purpose *
              </label>
              <input 
                className="w-full px-4 py-2.5 bg-surface-white border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600" 
                value={form.loan_purpose}
                onChange={e => setForm(f=>({...f,loan_purpose:e.target.value}))} 
                required 
                placeholder="e.g. Home renovation, Education, Medical, Business expansion" 
              />
            </div>

            <div>
              <label className="block font-label-field text-ink-900 text-sm mb-2 font-semibold">
                Additional Information
              </label>
              <textarea 
                className="w-full px-4 py-2.5 bg-surface-white border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600" 
                rows={5} 
                value={form.notes}
                onChange={e => setForm(f=>({...f,notes:e.target.value}))} 
                placeholder="Any additional information relevant to your loan application..." 
              />
            </div>

            <div className="flex items-center gap-3 pt-4">
              <button 
                type="button" 
                onClick={() => navigate('/applications')}
                className="flex-1 px-4 py-2.5 border border-grey-300 hover:bg-grey-100 text-ink-900 rounded-lg font-label-field text-sm font-semibold uppercase tracking-wider transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button 
                type="submit" 
                disabled={loading}
                className="flex-1 px-4 py-2.5 bg-blue-700 hover:bg-navy-900 text-surface-white rounded-lg font-label-field text-sm font-semibold uppercase tracking-wider transition-colors shadow-sm disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-surface-white border-t-transparent rounded-full animate-spin" />
                    <span>Creating...</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[18px]">check_circle</span>
                    <span>Submit Application</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
