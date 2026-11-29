import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  CreditCard,
  FileText,
  LayoutGrid,
  UserPlus,
} from 'lucide-react';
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

const quickActions = [
  {
    to: '/receptionist/register',
    title: 'New Patient Registration',
    description: 'Add a patient and record their details.',
    Icon: UserPlus,
    iconClassName: 'bg-blue-50 text-blue-700',
  },
  {
    to: '/receptionist/tokens',
    title: 'Manage Tokens',
    description: 'Assign and manage today’s patient tokens.',
    Icon: LayoutGrid,
    iconClassName: 'bg-violet-50 text-violet-700',
  },
  {
    to: '/receptionist/billing',
    title: 'Create Bill',
    description: 'Prepare a bill for a patient visit.',
    Icon: CreditCard,
    iconClassName: 'bg-emerald-50 text-emerald-700',
  },
];

const workflowSteps = [
  { title: 'Register', description: 'Create the patient profile.', Icon: UserPlus },
  { title: 'Assign Token', description: 'Add the patient to the queue.', Icon: LayoutGrid },
  { title: 'Doctor Consult', description: 'Send the patient for consultation.', Icon: CalendarDays },
  { title: 'Billing', description: 'Create and settle the bill.', Icon: FileText },
];

export default function ReceptionistDashboard() {
  const [loading, setLoading] = useState(true);
  const [todayRevenue, setTodayRevenue] = useState(null);
  const [pendingBillsCount, setPendingBillsCount] = useState(null);
  const [patientsRegisteredToday, setPatientsRegisteredToday] = useState(null);
  const [summaryError, setSummaryError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    const loadDashboard = async () => {
      setLoading(true);
      setTodayRevenue(null);
      setPendingBillsCount(null);
      setPatientsRegisteredToday(null);
      setSummaryError('');

      try {
        const response = await api.get('/billing/receptionist-summary', {
          signal: controller.signal,
        });
        const { todayRevenue, pendingBillsCount, patientsRegisteredToday } = response?.data || {};
        const revenue = Number(todayRevenue);
        const pending = Number(pendingBillsCount);
        const registered = Number(patientsRegisteredToday);
        if (
          todayRevenue === null || todayRevenue === undefined || !Number.isFinite(revenue)
          || pendingBillsCount === null || pendingBillsCount === undefined || !Number.isFinite(pending)
          || patientsRegisteredToday === null || patientsRegisteredToday === undefined || !Number.isFinite(registered)
        ) {
          throw new Error('The receptionist summary did not include all dashboard statistics.');
        }

        if (controller.signal.aborted) return;
        setTodayRevenue(revenue);
        setPendingBillsCount(pending);
        setPatientsRegisteredToday(registered);
      } catch (error) {
        if (controller.signal.aborted) return;
        setSummaryError(getApiError(error, 'Unable to load today’s receptionist summary.'));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    loadDashboard();
    return () => controller.abort();
  }, []);

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Receptionist dashboard</h1>
        <p className="mt-2 text-sm text-slate-500">
          Today’s front-desk overview and the tools to keep patient visits moving.
        </p>
      </header>

      <section aria-label="Today's statistics">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {loading ? (
            [1, 2, 3].map((item) => (
              <div
                key={item}
                role="status"
                aria-label="Loading dashboard statistic"
                className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white"
              />
            ))
          ) : (
            <>
              <StatCard
                label="Today's Revenue"
                value={todayRevenue === null ? 'Unavailable' : formatCurrency(todayRevenue)}
                detail={summaryError || 'Collected payments for today.'}
                Icon={CreditCard}
                iconClassName="bg-blue-50 text-blue-700"
              />
              <StatCard
                label="Pending Bills"
                value={pendingBillsCount === null ? 'Unavailable' : pendingBillsCount}
                detail={summaryError || 'Bills awaiting payment.'}
                Icon={FileText}
                iconClassName="bg-amber-50 text-amber-800"
              />
              <StatCard
                label="Patients Registered Today"
                value={patientsRegisteredToday === null ? 'Unavailable' : patientsRegisteredToday}
                detail={summaryError || 'New patient profiles created today.'}
                Icon={CalendarDays}
                iconClassName="bg-violet-50 text-violet-700"
              />
            </>
          )}
        </div>
      </section>

      <section aria-labelledby="quick-actions-heading">
        <div className="mb-4">
          <h2 id="quick-actions-heading" className="text-lg font-bold text-slate-900">Quick actions</h2>
          <p className="mt-1 text-sm text-slate-500">Common tasks for the reception desk.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {quickActions.map(({ to, title, description, Icon, iconClassName }) => (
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

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-bold text-slate-900">Workflow guide</h2>
        <p className="mt-1 text-sm text-slate-500">A typical patient visit from arrival to payment.</p>
        <ol className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {workflowSteps.map(({ title, description, Icon }, index) => (
            <li key={title} className="flex gap-3 rounded-xl bg-slate-50 p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                <Icon aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Step {index + 1}</p>
                <h3 className="mt-1 font-bold text-slate-900">{title}</h3>
                <p className="mt-1 text-sm text-slate-500">{description}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
