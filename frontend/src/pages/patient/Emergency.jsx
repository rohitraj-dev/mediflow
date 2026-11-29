import { useEffect, useState } from 'react';
import api from '../../lib/api.js';
import { useAuthStore } from '../../store/authStore.js';

const helplines = [
  { name: 'National Emergency', number: '112' },
  { name: 'Ambulance', number: '108' },
  { name: 'Women Helpline', number: '1091' },
];

export default function Emergency() {
  const { user } = useAuthStore();
  const [patientId, setPatientId] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [roomUrl, setRoomUrl] = useState('');
  const [isMock, setIsMock] = useState(false);
  const [loading, setLoading] = useState(true);
  const [startingCall, setStartingCall] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    const loadEmergencyData = async () => {
      if (!user?.id) {
        setErrorMessage('You must be logged in to start an emergency call.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setErrorMessage('');

      try {
        const [historyResponse, doctorsResponse] = await Promise.all([
          api.get(`/patients/${user.id}/history`, { signal: controller.signal }),
          api.get('/calls/available-doctors', { signal: controller.signal }),
        ]);

        setPatientId(historyResponse?.data?.patient_id || null);
        setDoctors(Array.isArray(doctorsResponse?.data?.doctors) ? doctorsResponse.data.doctors : []);

        if (!historyResponse?.data?.patient_id) {
          setErrorMessage('Your patient profile could not be found.');
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          const apiMessage = error?.response?.data?.message || error?.response?.data?.error;
          setErrorMessage(apiMessage || error.message || 'Unable to load emergency call details. Please try again.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadEmergencyData();
    return () => controller.abort();
  }, [user?.id]);

  const handleStartEmergencyCall = async () => {
    setErrorMessage('');
    setRoomUrl('');
    setIsMock(false);

    if (doctors.length === 0) {
      setErrorMessage('No emergency doctors are currently available. Please call 112 or 108 immediately.');
      return;
    }

    if (!patientId) {
      setErrorMessage('Your patient profile could not be found. Please try again.');
      return;
    }

    setStartingCall(true);

    try {
      const response = await api.post('/calls/create', {
        patient_id: patientId,
        doctor_id: doctors[0].id,
        call_type: 'emergency',
      });

      const call = response?.data?.call;
      if (!call?.room_url) {
        throw new Error('The emergency call room could not be created.');
      }

      setRoomUrl(call.room_url);
      setIsMock(response?.data?.is_mock === true);
    } catch (error) {
      const apiMessage = error?.response?.data?.message || error?.response?.data?.error;
      setErrorMessage(apiMessage || error.message || 'Unable to start the emergency video call. Please try again.');
    } finally {
      setStartingCall(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="m-0 text-2xl font-bold text-slate-900">Emergency Support</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Start an emergency video call or contact an emergency helpline.
        </p>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          {errorMessage}
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {loading ? (
          <div role="status" aria-live="polite" className="text-sm text-slate-500">
            Loading emergency call options...
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Emergency video call</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {doctors.length > 0
                    ? `${doctors.length} emergency ${doctors.length === 1 ? 'doctor' : 'doctors'} available`
                    : 'No emergency doctors are currently available'}
                </p>
              </div>

              <button
                type="button"
                onClick={handleStartEmergencyCall}
                disabled={startingCall}
                className="min-h-12 w-full rounded-xl border border-red-700 bg-red-600 px-6 py-3 text-base font-bold text-white shadow-sm disabled:cursor-wait disabled:opacity-60 sm:w-auto"
              >
                {startingCall ? 'Starting Emergency Call...' : 'Start Emergency Video Call'}
              </button>
            </div>

            {isMock && roomUrl && (
              <div
                role="status"
                className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-700"
              >
                Demo mode: video call simulated
              </div>
            )}

            {!isMock && roomUrl && (
              <iframe
                title="Emergency video call"
                src={roomUrl}
                allow="camera; microphone; fullscreen; speaker"
                className="h-[600px] w-full rounded-xl border border-slate-200"
              />
            )}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Emergency Helplines</h2>
        <ul className="mt-4 divide-y divide-slate-100">
          {helplines.map((helpline) => (
            <li key={helpline.number} className="flex items-center justify-between gap-4 py-3">
              <span className="text-sm font-medium text-slate-700">{helpline.name}</span>
              <a
                href={`tel:${helpline.number}`}
                className="text-base font-bold text-blue-700 hover:text-blue-800"
              >
                {helpline.number}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
