import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../lib/api.js';
import { useAuthStore } from '../../store/authStore.js';

function getPatientName(appointment) {
  return appointment?.patients?.users?.name
    || appointment?.patient_name
    || appointment?.patients?.name
    || 'Unknown patient';
}

export default function DoctorDashboard() {
  const { user } = useAuthStore();
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    const loadDashboard = async () => {
      if (!user?.id) {
        setError('You must be logged in to view your dashboard.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError('');

      try {
        const meResponse = await api.get('/auth/me', { signal: controller.signal });
        const doctorId = meResponse?.data?.doctor_id;

        if (!doctorId) {
          setError('No doctor profile found');
          setQueue([]);
          setLoading(false);
          return;
        }

        const queueResponse = await api.get(`/appointments/queue/${doctorId}`, {
          signal: controller.signal,
        });
        setQueue(Array.isArray(queueResponse?.data?.queue) ? queueResponse.data.queue : []);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          const apiMessage = loadError?.response?.data?.message || loadError?.response?.data?.error;
          setError(apiMessage || loadError.message || 'Unable to load the doctor dashboard. Please try again.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadDashboard();
    return () => controller.abort();
  }, [user?.id]);

  const waitingCount = queue.filter((appointment) => appointment.status === 'waiting').length;
  const inProgressCount = queue.filter((appointment) => appointment.status === 'in_progress').length;
  const activePatient = queue.find((appointment) => appointment.status === 'in_progress');
  const nextWaitingPatient = queue
    .filter((appointment) => appointment.status === 'waiting')
    .reduce((next, appointment) => {
      if (!next) return appointment;
      return Number(appointment.token_number) < Number(next.token_number) ? appointment : next;
    }, null);

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome back, {user?.name || 'Doctor'}
          </h1>
          <p className="mt-2 text-sm text-slate-500">Your MediFlow queue overview for today.</p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[1, 2, 3].map((item) => (
                <div key={item} className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white" />
              ))}
            </div>
            <div className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          </div>
        ) : !error ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-medium text-slate-500">Total in queue</p>
                <p className="mt-2 text-3xl font-bold text-slate-900">{queue.length}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-medium text-slate-500">Waiting</p>
                <p className="mt-2 text-3xl font-bold text-yellow-700">{waitingCount}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-medium text-slate-500">In progress</p>
                <p className="mt-2 text-3xl font-bold text-green-700">{inProgressCount}</p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="lg:col-span-2 space-y-6">
                {activePatient ? (
                  <section
                    role="alert"
                    className="rounded-2xl border border-green-200 bg-green-50 p-6 shadow-sm"
                  >
                    <h2 className="text-lg font-bold text-green-900">Active Patient</h2>
                    <div className="mt-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm text-green-700">Patient</p>
                        <p className="mt-1 text-xl font-bold text-green-950">
                          {getPatientName(activePatient)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm text-green-700">Token</p>
                        <p className="mt-1 text-2xl font-bold text-green-950">
                          {activePatient.token_number ?? '-'}
                        </p>
                      </div>
                    </div>
                  </section>
                ) : (
                  <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                    <h2 className="text-lg font-bold text-slate-900">Active Patient</h2>
                    <p className="mt-3 rounded-xl bg-slate-50 px-4 py-5 text-sm text-slate-500">
                      No patient is currently in progress.
                    </p>
                  </section>
                )}

                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-bold text-slate-900">Next Up</h2>
                  {nextWaitingPatient ? (
                    <div className="mt-4 flex items-center justify-between gap-4 rounded-xl bg-slate-50 p-4">
                      <div>
                        <p className="text-sm text-slate-500">Waiting patient</p>
                        <p className="mt-1 font-bold text-slate-900">
                          {getPatientName(nextWaitingPatient)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm text-slate-500">Token</p>
                        <p className="mt-1 text-xl font-bold text-slate-900">
                          {nextWaitingPatient.token_number ?? '-'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-4 rounded-xl bg-slate-50 px-4 py-5 text-sm text-slate-500">
                      No waiting patients.
                    </p>
                  )}
                </section>
              </div>

              <aside className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">Quick actions</h2>
                <div className="mt-4 grid grid-cols-1 gap-3">
                  <Link
                    to="/doctor/queue"
                    className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 hover:border-slate-300 hover:text-slate-900"
                  >
                    View Queue
                  </Link>
                  <Link
                    to="/doctor/prescribe"
                    className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 hover:border-slate-300 hover:text-slate-900"
                  >
                    Prescribe
                  </Link>
                  <Link
                    to="/doctor/calls"
                    className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 hover:border-slate-300 hover:text-slate-900"
                  >
                    Video Calls
                  </Link>
                </div>
              </aside>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
