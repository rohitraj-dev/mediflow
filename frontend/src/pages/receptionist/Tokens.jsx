import { useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  Clock3,
  RefreshCw,
  Stethoscope,
  UserRound,
  XCircle,
} from 'lucide-react';
import api from '../../lib/api.js';

const nextStatus = {
  booked: { value: 'waiting', label: 'Mark waiting' },
  waiting: { value: 'in_progress', label: 'Start visit' },
  in_progress: { value: 'completed', label: 'Complete' },
};

const statusStyles = {
  booked: 'bg-blue-50 text-blue-700',
  waiting: 'bg-amber-50 text-amber-800',
  in_progress: 'bg-emerald-50 text-emerald-800',
  completed: 'bg-slate-100 text-slate-700',
  cancelled: 'bg-red-50 text-red-700',
  no_show: 'bg-orange-50 text-orange-800',
};

function getLocalDayRange() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start: start.getTime(), end: end.getTime() };
}

function getApiError(error, fallback) {
  return error?.response?.data?.message
    || error?.response?.data?.error
    || error.message
    || fallback;
}

function getPatientName(appointment) {
  return appointment?.patients?.users?.name
    || appointment?.patients?.name
    || appointment?.patient_name
    || 'Unknown patient';
}

function formatTime(value) {
  if (!value) return 'Time not set';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Time not set';
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getDoctorName(doctor) {
  return doctor?.users?.name || doctor?.name || 'Doctor';
}

export default function Tokens() {
  const [doctors, setDoctors] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const refreshRef = useRef(null);
  const isLoadingRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    const loadTodayAppointments = async (initial = false) => {
      if (isLoadingRef.current || controller.signal.aborted) return;
      isLoadingRef.current = true;
      if (initial) setLoading(true);
      else setRefreshing(true);

      try {
        const doctorsResponse = await api.get('/appointments/doctors', {
          signal: controller.signal,
        });
        const doctorList = Array.isArray(doctorsResponse?.data?.doctors)
          ? doctorsResponse.data.doctors.filter((doctor) => doctor?.id)
          : [];
        const queueResponses = await Promise.all(doctorList.map((doctor) => (
          api.get(`/appointments/queue/${encodeURIComponent(doctor.id)}`, {
            signal: controller.signal,
          })
        )));

        if (controller.signal.aborted) return;

        const { start, end } = getLocalDayRange();
        const todayAppointments = queueResponses.flatMap((response) => (
          Array.isArray(response?.data?.queue) ? response.data.queue : []
        )).filter((appointment) => {
          const date = appointment?.scheduled_at || appointment?.created_at;
          const timestamp = new Date(date || '').getTime();
          return Number.isFinite(timestamp) && timestamp >= start && timestamp < end;
        }).sort((a, b) => {
          const tokenDifference = Number(a.token_number) - Number(b.token_number);
          if (Number.isFinite(tokenDifference) && tokenDifference !== 0) return tokenDifference;
          return new Date(a.scheduled_at || a.created_at) - new Date(b.scheduled_at || b.created_at);
        });

        setDoctors(doctorList);
        setAppointments(todayAppointments);
        setErrorMessage('');
      } catch (error) {
        if (!controller.signal.aborted) {
          setErrorMessage(getApiError(error, 'Unable to load today’s tokens.'));
        }
      } finally {
        isLoadingRef.current = false;
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };

    refreshRef.current = () => loadTodayAppointments(false);
    loadTodayAppointments(true);
    const intervalId = window.setInterval(() => loadTodayAppointments(false), 15_000);

    return () => {
      window.clearInterval(intervalId);
      controller.abort();
      refreshRef.current = null;
    };
  }, []);

  const handleStatusChange = async (appointment, status) => {
    setBusyId(appointment.id);
    setErrorMessage('');
    try {
      await api.patch(`/appointments/${appointment.id}/status`, { status });
      await refreshRef.current?.();
    } catch (error) {
      setErrorMessage(getApiError(error, 'Unable to update the appointment status.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (appointment) => {
    if (!window.confirm(`Cancel ${getPatientName(appointment)}’s appointment?`)) return;

    setBusyId(appointment.id);
    setErrorMessage('');
    try {
      await api.delete(`/appointments/${appointment.id}`);
      await refreshRef.current?.();
    } catch (error) {
      setErrorMessage(getApiError(error, 'Unable to cancel the appointment.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDoctorChange = async (appointment, doctorId) => {
    if (!doctorId || doctorId === appointment.doctor_id) return;
    if (!appointment.patient_id) {
      setErrorMessage('This appointment is missing its patient ID and cannot be reassigned.');
      return;
    }
    if (!['booked', 'waiting'].includes(appointment.status)) {
      setErrorMessage('Only booked or waiting appointments can be reassigned.');
      return;
    }

    const selectedDoctor = doctors.find((doctor) => String(doctor.id) === String(doctorId));
    if (!selectedDoctor) return;

    setBusyId(appointment.id);
    setErrorMessage('');

    let replacementId;
    try {
      const response = await api.post('/appointments', {
        patient_id: appointment.patient_id,
        doctor_id: selectedDoctor.id,
        scheduled_at: appointment.scheduled_at,
        appointment_type: appointment.appointment_type,
        chief_complaint: appointment.chief_complaint,
      });
      replacementId = response?.data?.appointment?.id;
      if (!replacementId) throw new Error('The replacement appointment was not returned by the server.');

      if (appointment.status === 'waiting') {
        await api.patch(`/appointments/${replacementId}/status`, { status: 'waiting' });
      }
      await api.delete(`/appointments/${appointment.id}`);
      await refreshRef.current?.();
    } catch (error) {
      if (replacementId) {
        try {
          await api.delete(`/appointments/${replacementId}`);
        } catch {
          setErrorMessage(
            `${getApiError(error, 'Unable to reassign the appointment.')} The replacement appointment could not be removed; please check the queue.`
          );
          setBusyId(null);
          return;
        }
      }
      setErrorMessage(getApiError(error, 'Unable to reassign the appointment.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Today’s tokens</h1>
          <p className="mt-2 text-sm text-slate-500">
            Manage today’s patient queue. Updates automatically every 15 seconds.
          </p>
        </div>
        <button
          type="button"
          onClick={() => refreshRef.current?.()}
          disabled={loading || refreshing}
          className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60 sm:self-auto"
        >
          <RefreshCw aria-hidden="true" className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </header>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {errorMessage}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-label="Today's appointment queue">
        {loading ? (
          <div role="status" aria-live="polite" className="space-y-3 p-6">
            <p className="text-sm font-medium text-slate-600">Loading today’s tokens…</p>
            <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
            <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
            <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
          </div>
        ) : appointments.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-700">
              <CalendarDays aria-hidden="true" className="h-6 w-6" />
            </span>
            <h2 className="mt-4 text-base font-semibold text-slate-900">No tokens for today</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
              Appointments scheduled for today will appear here. Register a patient and assign them to a doctor to get started.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  {['Token', 'Patient', 'Doctor', 'Status', 'Scheduled', 'Actions'].map((heading) => (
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
                {appointments.map((appointment) => {
                  const statusAction = nextStatus[appointment.status];
                  const isBusy = busyId === appointment.id;

                  return (
                    <tr key={appointment.id} className="border-b border-slate-100 last:border-0">
                      <td className="px-4 py-4">
                        <span className="inline-flex min-w-9 items-center justify-center rounded-lg bg-slate-100 px-2.5 py-1.5 text-sm font-bold text-slate-900">
                          {appointment.token_number ?? '—'}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2.5">
                          <UserRound aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
                          <span className="text-sm font-semibold text-slate-800">{getPatientName(appointment)}</span>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <label className="sr-only" htmlFor={`doctor-${appointment.id}`}>
                          Assigned doctor for {getPatientName(appointment)}
                        </label>
                        <div className="flex items-center gap-2">
                          <Stethoscope aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
                          <select
                            id={`doctor-${appointment.id}`}
                            value={appointment.doctor_id || ''}
                            onChange={(event) => handleDoctorChange(appointment, event.target.value)}
                            disabled={isBusy || !['booked', 'waiting'].includes(appointment.status)}
                            className="max-w-48 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
                          >
                            {doctors.map((item) => (
                              <option key={item.id} value={item.id}>{getDoctorName(item)}</option>
                            ))}
                          </select>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${statusStyles[appointment.status] || 'bg-slate-100 text-slate-700'}`}>
                          {(appointment.status || 'unknown').replaceAll('_', ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-sm text-slate-600">
                        <span className="inline-flex items-center gap-2">
                          <Clock3 aria-hidden="true" className="h-4 w-4 text-slate-400" />
                          {formatTime(appointment.scheduled_at)}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2">
                          {statusAction && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(appointment, statusAction.value)}
                              disabled={busyId !== null}
                              className="min-h-9 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {isBusy ? 'Saving…' : statusAction.label}
                            </button>
                          )}
                          {appointment.status !== 'completed' && appointment.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => handleCancel(appointment)}
                              disabled={busyId !== null}
                              aria-label={`Cancel appointment for ${getPatientName(appointment)}`}
                              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-red-700 transition hover:border-red-200 hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              <XCircle aria-hidden="true" className="h-4 w-4" />
                              Cancel
                            </button>
                          )}
                        </div>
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
