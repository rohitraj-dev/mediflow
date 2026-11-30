import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../../lib/api.js';

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

function formatMonth(value) {
  return new Date(`${value}-01T00:00:00`).toLocaleDateString('en-IN', {
    month: 'short',
    year: '2-digit',
  });
}

function getApiError(error) {
  if (error?.response?.status === 403) {
    return 'You do not have permission to view these analytics.';
  }
  return error?.response?.data?.message
    || error?.response?.data?.error
    || error.message
    || 'Unable to load analytics.';
}

function ChartLoadingState({ label }) {
  return (
    <div
      role="status"
      aria-label={`Loading ${label} chart`}
      className="mt-5 h-72 animate-pulse rounded-xl bg-slate-100"
    />
  );
}

export default function Analytics() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    const loadAnalytics = async () => {
      setLoading(true);
      setAnalytics(null);
      setError('');

      try {
        const response = await api.get('/billing/analytics', {
          signal: controller.signal,
        });
        const data = response?.data || {};

        if (
          !Array.isArray(data.revenue_trend)
          || !Array.isArray(data.speciality_breakdown)
          || !data.revenue_trend.every(
            (item) => item
              && typeof item.month === 'string'
              && Number.isFinite(Number(item.total)),
          )
          || !data.speciality_breakdown.every(
            (item) => item
              && (item.specialization === null || typeof item.specialization === 'string')
              && Number.isFinite(Number(item.appointment_count)),
          )
        ) {
          throw new Error('The analytics response did not include valid chart data.');
        }

        if (controller.signal.aborted) return;
        setAnalytics({
          revenueTrend: data.revenue_trend.map((item) => ({
            ...item,
            total: Number(item.total),
          })),
          specialityBreakdown: data.speciality_breakdown.map((item) => ({
            specialization: item.specialization ?? 'Unspecified',
            appointment_count: Number(item.appointment_count),
          })),
        });
      } catch (requestError) {
        if (controller.signal.aborted) return;
        setError(getApiError(requestError));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    loadAnalytics();
    return () => controller.abort();
  }, []);

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Admin analytics</h1>
        <p className="mt-2 text-sm text-slate-500">
          Review revenue trends and appointment volume by specialty.
        </p>
      </header>

      {error && !loading && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <section aria-label="Revenue and specialty analytics" className="grid gap-4 xl:grid-cols-2">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-bold text-slate-900">Revenue trend</h2>
          <p className="mt-1 text-sm text-slate-500">Collected payments over the last 12 months.</p>
          {loading ? (
            <ChartLoadingState label="revenue trend" />
          ) : analytics ? (
            <div className="mt-5 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.revenueTrend} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                  <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tickFormatter={formatMonth}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: '#64748b', fontSize: 12 }}
                  />
                  <YAxis
                    tickFormatter={(value) => new Intl.NumberFormat('en-IN', { notation: 'compact' }).format(value)}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: '#64748b', fontSize: 12 }}
                  />
                  <Tooltip
                    labelFormatter={formatMonth}
                    formatter={(value) => [formatCurrency(Number(value)), 'Revenue']}
                  />
                  <Bar dataKey="total" fill="#7c3aed" radius={[6, 6, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : null}
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-bold text-slate-900">Appointments by specialty</h2>
          <p className="mt-1 text-sm text-slate-500">Appointment counts grouped by doctor specialization.</p>
          {loading ? (
            <ChartLoadingState label="specialty appointments" />
          ) : analytics ? (
            <div className="mt-5 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.specialityBreakdown}
                  layout="vertical"
                  margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
                >
                  <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: '#64748b', fontSize: 12 }}
                  />
                  <YAxis
                    type="category"
                    dataKey="specialization"
                    width={130}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: '#64748b', fontSize: 12 }}
                  />
                  <Tooltip formatter={(value) => [value, 'Appointments']} />
                  <Bar dataKey="appointment_count" fill="#2563eb" radius={[0, 6, 6, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : null}
        </article>
      </section>
    </div>
  );
}
