import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  IndianRupee,
  Tag,
  Users,
} from 'lucide-react';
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

function getApiError(error, fallback) {
  if (error?.response?.status === 403) {
    return 'You do not have permission to view this summary.';
  }
  return error?.response?.data?.message || error?.response?.data?.error || error.message || fallback;
}

function formatDay(value) {
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short' });
}

function formatMonth(value) {
  return new Date(`${value}-01T00:00:00`).toLocaleDateString('en-IN', {
    month: 'short',
    year: '2-digit',
  });
}

function StatCard({ label, value, detail, Icon, iconClassName }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-600">{label}</h2>
          <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">{value}</p>
        </div>
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconClassName}`}>
          <Icon aria-hidden="true" className="h-5 w-5" />
        </span>
      </div>
      <p className="mt-3 text-sm text-slate-500">{detail}</p>
    </section>
  );
}

const quickLinks = [
  {
    to: '/admin/analytics',
    title: 'Analytics',
    description: 'Explore detailed performance and revenue reports.',
    Icon: BarChart3,
    iconClassName: 'bg-blue-50 text-blue-700',
  },
  {
    to: '/admin/pricing',
    title: 'Service pricing',
    description: 'Manage service rates and GST settings.',
    Icon: Tag,
    iconClassName: 'bg-violet-50 text-violet-700',
  },
  {
    to: '/admin/staff',
    title: 'Staff',
    description: 'Review and manage clinic staff accounts.',
    Icon: Users,
    iconClassName: 'bg-emerald-50 text-emerald-700',
  },
];

export default function AdminDashboard() {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    const loadDashboard = async () => {
      setLoading(true);
      setSummary(null);
      setSummaryError('');

      try {
        const response = await api.get('/billing/admin-summary', {
          signal: controller.signal,
        });
        const data = response?.data || {};
        const totalPatients = Number(data.total_patients);
        const totalDoctors = Number(data.total_doctors);
        const todayRevenue = Number(data.today_revenue);
        const todayAppointments = Number(data.today_appointments);

        if (
          ![totalPatients, totalDoctors, todayRevenue, todayAppointments].every(Number.isFinite)
          || !Array.isArray(data.weekly_appointments)
          || !Array.isArray(data.monthly_revenue)
          || !data.weekly_appointments.every(
            (item) => typeof item.day === 'string' && Number.isFinite(Number(item.count)),
          )
          || !data.monthly_revenue.every(
            (item) => typeof item.month === 'string' && Number.isFinite(Number(item.total)),
          )
        ) {
          throw new Error('The admin summary did not include all dashboard statistics.');
        }

        if (controller.signal.aborted) return;
        setSummary({
          totalPatients,
          totalDoctors,
          todayRevenue,
          todayAppointments,
          weeklyAppointments: data.weekly_appointments.map((item) => ({
            ...item,
            count: Number(item.count),
          })),
          monthlyRevenue: data.monthly_revenue.map((item) => ({
            ...item,
            total: Number(item.total),
          })),
        });
      } catch (error) {
        if (controller.signal.aborted) return;
        setSummaryError(getApiError(error, 'Unable to load the admin summary.'));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    loadDashboard();
    return () => controller.abort();
  }, []);

  const stats = [
    {
      label: 'Total Patients',
      value: summary ? summary.totalPatients.toLocaleString('en-IN') : 'Unavailable',
      detail: 'Patient profiles in the clinic.',
      Icon: Users,
      iconClassName: 'bg-blue-50 text-blue-700',
    },
    {
      label: 'Total Doctors',
      value: summary ? summary.totalDoctors.toLocaleString('en-IN') : 'Unavailable',
      detail: 'Doctors on the clinic roster.',
      Icon: Users,
      iconClassName: 'bg-violet-50 text-violet-700',
    },
    {
      label: "Today's Revenue",
      value: summary ? formatCurrency(summary.todayRevenue) : 'Unavailable',
      detail: 'Collected payments for today.',
      Icon: IndianRupee,
      iconClassName: 'bg-emerald-50 text-emerald-700',
    },
    {
      label: "Today's Appointments",
      value: summary ? summary.todayAppointments.toLocaleString('en-IN') : 'Unavailable',
      detail: 'Appointments scheduled for today.',
      Icon: CalendarDays,
      iconClassName: 'bg-amber-50 text-amber-800',
    },
  ];

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Admin dashboard</h1>
        <p className="mt-2 text-sm text-slate-500">
          A snapshot of clinic activity, appointments, and revenue.
        </p>
      </header>

      <section aria-label="Clinic statistics">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {loading ? (
            [1, 2, 3, 4].map((item) => (
              <div
                key={item}
                role="status"
                aria-label="Loading dashboard statistic"
                className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white"
              />
            ))
          ) : (
            stats.map(({ label, value, detail, Icon, iconClassName }) => (
              <StatCard
                key={label}
                label={label}
                value={value}
                detail={summaryError || detail}
                Icon={Icon}
                iconClassName={iconClassName}
              />
            ))
          )}
        </div>
      </section>

      {summaryError && !loading && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {summaryError}
        </p>
      )}

      <section aria-label="Appointments and revenue trends" className="grid gap-4 xl:grid-cols-2">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-bold text-slate-900">Appointments this week</h2>
          <p className="mt-1 text-sm text-slate-500">Daily appointments over the last seven days.</p>
          {loading ? (
            <div role="status" aria-label="Loading weekly appointments chart" className="mt-5 h-64 animate-pulse rounded-xl bg-slate-100" />
          ) : (
            <div className="mt-5 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary?.weeklyAppointments || []} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="day"
                    tickFormatter={formatDay}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: '#64748b', fontSize: 12 }}
                  />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                  <Tooltip
                    labelFormatter={(value) => new Date(`${value}T00:00:00`).toLocaleDateString('en-IN')}
                    formatter={(value) => [value, 'Appointments']}
                  />
                  <Bar dataKey="count" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-bold text-slate-900">Monthly revenue</h2>
          <p className="mt-1 text-sm text-slate-500">Collected payments over the last six months.</p>
          {loading ? (
            <div role="status" aria-label="Loading monthly revenue chart" className="mt-5 h-64 animate-pulse rounded-xl bg-slate-100" />
          ) : (
            <div className="mt-5 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary?.monthlyRevenue || []} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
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
          )}
        </article>
      </section>

      <section aria-labelledby="quick-links-heading">
        <div className="mb-4">
          <h2 id="quick-links-heading" className="text-lg font-bold text-slate-900">Quick links</h2>
          <p className="mt-1 text-sm text-slate-500">Manage key areas of the clinic.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {quickLinks.map(({ to, title, description, Icon, iconClassName }) => (
            <Link
              key={to}
              to={to}
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-200 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${iconClassName}`}>
                <Icon aria-hidden="true" className="h-5 w-5" />
              </div>
              <h3 className="mt-4 flex items-center justify-between gap-3 font-bold text-slate-900">
                {title}
                <ArrowRight
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-1 group-hover:text-blue-700"
                />
              </h3>
              <p className="mt-1.5 text-sm text-slate-500">{description}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
