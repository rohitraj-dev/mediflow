import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { HeartPulse } from 'lucide-react';
import api from '../../lib/api.js';
import { useAuthStore } from '../../store/authStore.js';

const statusStyles = {
  booked: 'bg-blue-100 text-blue-700',
  waiting: 'bg-yellow-100 text-yellow-800',
  in_progress: 'bg-green-100 text-green-800',
  completed: 'bg-emerald-100 text-emerald-700',
  cancelled: 'bg-rose-100 text-rose-700',
  no_show: 'bg-rose-100 text-rose-700',
};

function formatDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function StatusBadge({ status }) {
  const classes = statusStyles[status] || 'bg-gray-100 text-gray-700';
  const label = (status || 'unknown').replace('_', ' ');
  return <span className={`rounded-full px-3 py-1 text-sm font-medium ${classes}`}>{label}</span>;
}

export default function PatientDashboard() {
  const { user } = useAuthStore();
  const [tokenStatus, setTokenStatus] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user?.id) return;
    const controller = new AbortController();

    async function loadDashboard() {
      setLoading(true);
      setError('');

      try {
        const historyRes = await api.get(`/patients/${user.id}/history`, { signal: controller.signal });
        const historyData = historyRes?.data || {};
        const recentAppointments = Array.isArray(historyData.appointments) ? historyData.appointments : [];
        setAppointments(recentAppointments.slice(0, 3));

        const activeAppointment = recentAppointments.find((appt) => ['booked', 'waiting', 'in_progress'].includes(appt.status));
        if (activeAppointment) {
          const tokenRes = await api.get(`/appointments/token/${activeAppointment.id}`, { signal: controller.signal });
          setTokenStatus(tokenRes?.data || null);
        } else {
          setTokenStatus(null);
        }
      } catch {
        if (!controller.signal.aborted) {
          setError('Unable to load dashboard details. Please try again later.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadDashboard();
    return () => controller.abort();
  }, [user?.id]);

  const hasActiveToken = useMemo(() => {
    return Boolean(tokenStatus?.appointment?.token_number || tokenStatus?.token_number);
  }, [tokenStatus]);

  const tokenInfo = tokenStatus?.appointment || tokenStatus || {};

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Welcome header */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Welcome back, {user?.name || 'Patient'}</h1>
              <p className="mt-2 text-sm text-gray-500">Your personalised MediFlow health dashboard.</p>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-sm text-gray-500 text-right">
                <div className="font-medium text-gray-900">{appointments.length} recent</div>
                <div className="text-xs">appointments</div>
              </div>
              <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-blue-50">
                <HeartPulse className="h-6 w-6 text-blue-600" />
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Token status */}
          <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Token status</h2>
                <p className="mt-1 text-sm text-gray-500">Current appointment progress</p>
              </div>
              <div className="text-sm text-gray-500 uppercase">Patient</div>
            </div>

            {loading ? (
              <div className="mt-6 animate-pulse">
                <div className="h-6 w-40 bg-gray-200 rounded mb-4" />
                <div className="h-36 bg-gray-200 rounded" />
              </div>
            ) : hasActiveToken ? (
              <div className="mt-6 flex items-center gap-8">
                <div className="w-20 h-20 rounded-full bg-blue-600 text-white text-3xl font-bold flex items-center justify-center">
                  {tokenInfo.token_number}
                </div>

                <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <p className="text-sm text-gray-500">Status</p>
                    <div className="mt-2">
                      <StatusBadge status={tokenInfo.status} />
                    </div>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">Tokens ahead</p>
                    <div className="mt-2 text-lg font-semibold text-gray-900">{tokenInfo.tokens_ahead ?? 0}</div>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">ETA</p>
                    <div className="mt-2 text-lg font-semibold text-gray-900">~{tokenInfo.eta_minutes ?? 0} min</div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-6 flex items-center justify-center">
                <div className="text-center text-gray-500 bg-gray-50 border border-gray-100 rounded-xl p-6">
                  <div className="text-3xl">📅</div>
                  <div className="mt-3 font-semibold">No active appointment today</div>
                  <div className="mt-1 text-sm">Book a new appointment to get a token and see your expected wait time.</div>
                </div>
              </div>
            )}
          </div>

          {/* Quick actions */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">Quick actions</h3>
              <div className="text-sm text-gray-500">Tools</div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4">
              <Link to="/patient/appointments" className="block bg-white rounded-2xl border border-gray-100 p-5 hover:shadow-md transition-shadow cursor-pointer">
                <div className="flex items-center gap-4">
                  <div className="h-12 w-12 rounded-lg bg-blue-50 flex items-center justify-center text-2xl">📅</div>
                  <div>
                    <div className="text-sm font-semibold text-gray-900">Book Appointment</div>
                    <div className="text-xs text-gray-500">Find a doctor and secure your token.</div>
                  </div>
                </div>
              </Link>

              <Link to="/patient/records" className="block bg-white rounded-2xl border border-gray-100 p-5 hover:shadow-md transition-shadow cursor-pointer">
                <div className="flex items-center gap-4">
                  <div className="h-12 w-12 rounded-lg bg-indigo-50 flex items-center justify-center text-2xl">🗂️</div>
                  <div>
                    <div className="text-sm font-semibold text-gray-900">My Records</div>
                    <div className="text-xs text-gray-500">View lab results and reports.</div>
                  </div>
                </div>
              </Link>

              <Link to="/patient/ai-check" className="block bg-white rounded-2xl border border-gray-100 p-5 hover:shadow-md transition-shadow cursor-pointer">
                <div className="flex items-center gap-4">
                  <div className="h-12 w-12 rounded-lg bg-emerald-50 flex items-center justify-center text-2xl">🤖</div>
                  <div>
                    <div className="text-sm font-semibold text-gray-900">AI Symptom Check</div>
                    <div className="text-xs text-gray-500">Get triage guidance from Claude.</div>
                  </div>
                </div>
              </Link>
            </div>
          </div>
        </div>

        {/* Recent appointments */}
        <div className="mt-6 bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">Recent appointments</h3>
            <Link to="/patient/appointments" className="text-sm font-semibold text-blue-600 hover:text-blue-700">View all</Link>
          </div>

          <div className="mt-4">
            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-20 bg-gray-50 rounded-xl border border-gray-100" />
                ))}
              </div>
            ) : error ? (
              <div className="rounded-xl bg-red-50 border border-red-100 p-4 text-red-700">{error}</div>
            ) : appointments.length === 0 ? (
              <div className="rounded-xl bg-gray-50 border border-gray-100 p-6 text-gray-600">No recent appointments available.</div>
            ) : (
              <div className="mt-2">
                {appointments.map((appointment) => (
                  <div key={appointment.id} className="bg-white rounded-xl border border-gray-100 p-4 mb-3 flex justify-between items-center">
                    <div>
                      <div className="text-sm text-gray-500">Dr. {appointment.doctor_name || appointment.doctor_id || 'Unknown'}</div>
                      <div className="mt-1 text-sm text-gray-600">{formatDate(appointment.scheduled_at)}</div>
                    </div>
                    <div>
                      <StatusBadge status={appointment.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
