import { useEffect, useState } from 'react';
import api from '../../lib/api.js';
import supabase from '../../lib/supabaseClient.js';

const statusStyles = {
  booked: 'bg-blue-100 text-blue-700',
  waiting: 'bg-yellow-100 text-yellow-800',
  in_progress: 'bg-green-100 text-green-800',
};

function getPatientName(appointment) {
  return appointment?.patients?.users?.name
    || appointment?.patient_name
    || appointment?.patients?.name
    || 'Unknown patient';
}

export default function Queue() {
  const [doctorId, setDoctorId] = useState(null);
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    const loadDoctorQueue = async () => {
      setLoading(true);
      setErrorMessage('');

      try {
        const meResponse = await api.get('/auth/me', { signal: controller.signal });
        const resolvedDoctorId = meResponse?.data?.doctor_id;

        if (!resolvedDoctorId) {
          setDoctorId(null);
          setQueue([]);
          setErrorMessage('No doctor profile found');
          return;
        }

        setDoctorId(resolvedDoctorId);
        const queueResponse = await api.get(`/appointments/queue/${resolvedDoctorId}`, {
          signal: controller.signal,
        });
        const appointments = Array.isArray(queueResponse?.data?.queue)
          ? queueResponse.data.queue
          : [];
        setQueue(appointments.sort((a, b) => Number(a.token_number) - Number(b.token_number)));
      } catch (error) {
        if (!controller.signal.aborted) {
          const apiMessage = error?.response?.data?.message || error?.response?.data?.error;
          setErrorMessage(apiMessage || error.message || 'Unable to load the queue. Please try again.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadDoctorQueue();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!doctorId) return undefined;

    const controller = new AbortController();
    const channel = supabase
      .channel(`appointments-queue-${doctorId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'appointments',
          filter: `doctor_id=eq.${doctorId}`,
        },
        async () => {
          try {
            const response = await api.get(`/appointments/queue/${doctorId}`, {
              signal: controller.signal,
            });
            const appointments = Array.isArray(response?.data?.queue) ? response.data.queue : [];
            setQueue(appointments.sort((a, b) => Number(a.token_number) - Number(b.token_number)));
            setErrorMessage('');
          } catch (error) {
            if (!controller.signal.aborted) {
              const apiMessage = error?.response?.data?.message || error?.response?.data?.error;
              setErrorMessage(apiMessage || error.message || 'Unable to refresh the queue.');
            }
          }
        }
      )
      .subscribe();

    return () => {
      controller.abort();
      supabase.removeChannel(channel);
    };
  }, [doctorId]);

  const refreshQueue = async () => {
    if (!doctorId) return;

    try {
      const response = await api.get(`/appointments/queue/${doctorId}`);
      const appointments = Array.isArray(response?.data?.queue) ? response.data.queue : [];
      setQueue(appointments.sort((a, b) => Number(a.token_number) - Number(b.token_number)));
      setErrorMessage('');
    } catch (error) {
      const apiMessage = error?.response?.data?.message || error?.response?.data?.error;
      setErrorMessage(apiMessage || error.message || 'Unable to refresh the queue.');
    }
  };

  const handleCallNext = async () => {
    const nextPatient = queue
      .filter((appointment) => appointment.status === 'waiting')
      .sort((a, b) => Number(a.token_number) - Number(b.token_number))[0];

    if (!nextPatient) {
      setErrorMessage('No waiting patients are available.');
      return;
    }

    setUpdatingId(nextPatient.id);
    setErrorMessage('');

    try {
      await api.patch(`/appointments/${nextPatient.id}/status`, { status: 'in_progress' });
      await refreshQueue();
    } catch (error) {
      const apiMessage = error?.response?.data?.message || error?.response?.data?.error;
      setErrorMessage(apiMessage || error.message || 'Unable to call the next patient.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleComplete = async (appointmentId) => {
    setUpdatingId(appointmentId);
    setErrorMessage('');

    try {
      await api.patch(`/appointments/${appointmentId}/status`, { status: 'completed' });
      await refreshQueue();
    } catch (error) {
      const apiMessage = error?.response?.data?.message || error?.response?.data?.error;
      setErrorMessage(apiMessage || error.message || 'Unable to complete the appointment.');
    } finally {
      setUpdatingId(null);
    }
  };

  const waitingPatients = queue.filter((appointment) => appointment.status === 'waiting');

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Live Queue</h1>
          <p className="mt-1.5 text-sm text-slate-500">Refreshes automatically every 15 seconds.</p>
        </div>
        <button
          type="button"
          onClick={handleCallNext}
          disabled={loading || !doctorId || updatingId !== null || waitingPatients.length === 0}
          className="min-h-11 rounded-xl border border-blue-700 bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-60"
        >
          Call Next
        </button>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          {errorMessage}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div role="status" aria-live="polite" className="p-6 text-sm text-slate-500">
            Loading queue...
          </div>
        ) : queue.length === 0 ? (
          <div className="p-8 text-center">
            <p className="font-semibold text-slate-700">Queue is empty</p>
            <p className="mt-1 text-sm text-slate-500">New appointments will appear here automatically.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  {['Token', 'Patient', 'Status', 'Chief complaint', 'Action'].map((heading) => (
                    <th
                      key={heading}
                      scope="col"
                      className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-slate-500"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {queue.map((appointment) => {
                  const isInProgress = appointment.status === 'in_progress';
                  return (
                    <tr
                      key={appointment.id}
                      className={isInProgress
                        ? 'border-b border-green-200 bg-green-50'
                        : 'border-b border-slate-100 bg-white'}
                    >
                      <td className="px-4 py-4 text-sm font-bold text-slate-900">
                        {appointment.token_number ?? '-'}
                      </td>
                      <td className="px-4 py-4 text-sm font-semibold text-slate-800">
                        {getPatientName(appointment)}
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${
                            statusStyles[appointment.status] || 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {(appointment.status || 'unknown').replace('_', ' ')}
                        </span>
                      </td>
                      <td className="max-w-xs px-4 py-4 text-sm text-slate-600">
                        {appointment.chief_complaint || '-'}
                      </td>
                      <td className="px-4 py-4">
                        {isInProgress ? (
                          <button
                            type="button"
                            onClick={() => handleComplete(appointment.id)}
                            disabled={updatingId !== null}
                            className="rounded-lg border border-green-700 bg-green-600 px-3 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {updatingId === appointment.id ? 'Completing...' : 'Complete'}
                          </button>
                        ) : (
                          <span className="text-sm text-slate-400">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
