import { useEffect, useState } from 'react';
import api from '../../lib/api.js';

export default function Calls() {
  const [doctorId, setDoctorId] = useState(null);
  const [patientId, setPatientId] = useState('');
  const [callType, setCallType] = useState('scheduled');
  const [activeCall, setActiveCall] = useState(null);
  const [isMock, setIsMock] = useState(false);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [creatingCall, setCreatingCall] = useState(false);
  const [endingCall, setEndingCall] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmationMessage, setConfirmationMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    const loadDoctor = async () => {
      setLoading(true);
      setErrorMessage('');

      try {
        const response = await api.get('/auth/me', { signal: controller.signal });
        const resolvedDoctorId = response?.data?.doctor_id;
        if (!resolvedDoctorId) {
          setDoctorId(null);
          setErrorMessage('No doctor profile found.');
          return;
        }
        setDoctorId(resolvedDoctorId);
      } catch (error) {
        if (!controller.signal.aborted) {
          const apiMessage = error?.response?.data?.message || error?.response?.data?.error;
          setErrorMessage(apiMessage || error.message || 'Unable to load your doctor profile. Please try again.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadDoctor();
    return () => controller.abort();
  }, []);

  const handleCreateCall = async (event) => {
    event.preventDefault();
    setErrorMessage('');
    setConfirmationMessage('');

    if (!patientId.trim()) {
      setErrorMessage('Enter a patient ID to create a call.');
      return;
    }

    if (!doctorId) {
      setErrorMessage('A doctor profile is required to create a call.');
      return;
    }

    setCreatingCall(true);
    try {
      const response = await api.post('/calls/create', {
        patient_id: patientId.trim(),
        doctor_id: doctorId,
        call_type: callType,
      });
      const call = response?.data?.call;

      if (!call?.id || !call?.room_url) {
        throw new Error('The call room could not be created. Please try again.');
      }

      setActiveCall(call);
      setIsMock(response?.data?.is_mock === true);
      setNotes('');
    } catch (error) {
      const apiMessage = error?.response?.data?.message || error?.response?.data?.error;
      setErrorMessage(apiMessage || error.message || 'Unable to create the call. Please try again.');
    } finally {
      setCreatingCall(false);
    }
  };

  const handleEndCall = async () => {
    if (!activeCall?.id) return;

    setErrorMessage('');
    setConfirmationMessage('');
    setEndingCall(true);
    try {
      await api.patch(`/calls/${encodeURIComponent(activeCall.id)}/end`, { notes });
      setActiveCall(null);
      setIsMock(false);
      setNotes('');
      setConfirmationMessage('Call ended successfully. Notes have been saved.');
    } catch (error) {
      const apiMessage = error?.response?.data?.message || error?.response?.data?.error;
      setErrorMessage(apiMessage || error.message || 'Unable to end the call. Please try again.');
    } finally {
      setEndingCall(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Doctor calls</h1>
        <p className="mt-1.5 text-sm text-slate-500">Create a patient call and record notes when it ends.</p>
      </header>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          {errorMessage}
        </div>
      )}

      {confirmationMessage && (
        <div
          role="status"
          className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-800"
        >
          {confirmationMessage}
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-bold text-slate-900">Create a call</h2>
        {loading ? (
          <div role="status" aria-live="polite" className="mt-4 text-sm text-slate-500">
            Loading doctor profile...
          </div>
        ) : (
          <form onSubmit={handleCreateCall} className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end">
            <div>
              <label htmlFor="patient-id" className="mb-1.5 block text-sm font-semibold text-slate-700">
                Patient ID
              </label>
              <input
                id="patient-id"
                type="text"
                value={patientId}
                onChange={(event) => setPatientId(event.target.value)}
                placeholder="Enter patient ID"
                required
                disabled={Boolean(activeCall)}
                className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
              />
            </div>
            <div>
              <label htmlFor="call-type" className="mb-1.5 block text-sm font-semibold text-slate-700">
                Call type
              </label>
              <select
                id="call-type"
                value={callType}
                onChange={(event) => setCallType(event.target.value)}
                disabled={Boolean(activeCall)}
                className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
              >
                <option value="emergency">Emergency</option>
                <option value="scheduled">Scheduled</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={loading || !doctorId || creatingCall || Boolean(activeCall)}
              className="min-h-11 rounded-xl border border-blue-700 bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              {creatingCall ? 'Creating call...' : 'Create Call'}
            </button>
          </form>
        )}
      </section>

      {activeCall && (
        <>
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Active call</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {activeCall.call_type === 'emergency' ? 'Emergency' : 'Scheduled'} call with patient {activeCall.patient_id || patientId}
                </p>
              </div>
              <span className="w-fit rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-800">
                In progress
              </span>
            </div>

            <div className="p-4 sm:p-6">
              {isMock ? (
                <div
                  role="status"
                  className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-4 text-sm font-medium text-blue-800"
                >
                  Demo mode: video call simulated
                </div>
              ) : (
                <iframe
                  title="Doctor patient video call"
                  src={activeCall.room_url}
                  allow="camera; microphone; fullscreen; speaker"
                  className="h-[420px] w-full rounded-xl border border-slate-200 sm:h-[600px]"
                />
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <label htmlFor="call-notes" className="block text-lg font-bold text-slate-900">
              Call notes
            </label>
            <p className="mt-1 text-sm text-slate-500">Notes are saved when you end the call.</p>
            <textarea
              id="call-notes"
              rows="5"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Add relevant notes from the call..."
              className="mt-4 w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={handleEndCall}
                disabled={endingCall}
                className="min-h-11 rounded-xl border border-red-700 bg-red-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
              >
                {endingCall ? 'Ending call...' : 'End Call'}
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
