import { useEffect, useState } from 'react';
import api from '../../lib/api.js';
import { useAuthStore } from '../../store/authStore.js';

const statusBadgeStyles = {
  booked: { backgroundColor: '#dbeafe', color: '#1d4ed8' },
  waiting: { backgroundColor: '#fef3c7', color: '#92400e' },
  in_progress: { backgroundColor: '#dcfce7', color: '#166534' },
  completed: { backgroundColor: '#e5e7eb', color: '#374151' },
  cancelled: { backgroundColor: '#fee2e2', color: '#b91c1c' },
};

function formatDateTime(value) {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '-';
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function Appointments() {
  const { user } = useAuthStore();
  const [doctors, setDoctors] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [loadingDoctors, setLoadingDoctors] = useState(true);
  const [loadingAppointments, setLoadingAppointments] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [form, setForm] = useState({
    doctorId: '',
    scheduledAt: '',
    chiefComplaint: '',
  });

  const loadDoctors = async (signal) => {
    setLoadingDoctors(true);
    try {
      const res = await api.get('/appointments/doctors', { signal });
      setDoctors(Array.isArray(res?.data) ? res.data : []);
    } catch (error) {
      if (!signal?.aborted) {
        const apiMessage = error?.response?.data?.message;
        setErrorMessage(apiMessage || 'Unable to load doctors. Please try again.');
      }
    } finally {
      if (!signal?.aborted) {
        setLoadingDoctors(false);
      }
    }
  };

  const loadAppointments = async (patientId, signal) => {
    if (!patientId) {
      setAppointments([]);
      setLoadingAppointments(false);
      return;
    }

    setLoadingAppointments(true);
    try {
      const historyRes = await api.get(`/patients/${patientId}/history`, { signal });
      const historyAppointments = Array.isArray(historyRes?.data?.appointments)
        ? historyRes.data.appointments
        : [];

      historyAppointments.sort((a, b) => {
        const dateA = new Date(a?.scheduled_at || a?.created_at || 0).getTime();
        const dateB = new Date(b?.scheduled_at || b?.created_at || 0).getTime();
        return dateB - dateA;
      });

      setAppointments(historyAppointments);
    } catch (error) {
      if (!signal?.aborted) {
        const apiMessage = error?.response?.data?.message;
        setErrorMessage(apiMessage || 'Unable to load appointment history. Please try again.');
      }
    } finally {
      if (!signal?.aborted) {
        setLoadingAppointments(false);
      }
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    const timerId = setTimeout(() => {
      loadDoctors(controller.signal);
      loadAppointments(user?.id, controller.signal);
    }, 0);

    return () => {
      clearTimeout(timerId);
      controller.abort();
    };
  }, [user?.id]);

  const handleInputChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleBookAppointment = async (event) => {
    event.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (!form.doctorId || !form.scheduledAt || !form.chiefComplaint.trim()) {
      setErrorMessage('Please select a doctor, date/time, and enter your chief complaint.');
      return;
    }

    if (!user?.id) {
      setErrorMessage('You must be logged in to book an appointment.');
      return;
    }

    const selectedDoctor = doctors.find((doctor) => String(doctor.id) === form.doctorId);
    setSubmitting(true);

    try {
      const response = await api.post('/appointments', {
        doctor_id: selectedDoctor ? selectedDoctor.id : form.doctorId,
        scheduled_at: new Date(form.scheduledAt).toISOString(),
        chief_complaint: form.chiefComplaint.trim(),
        type: 'opd',
      });

      const tokenNumber = response?.data?.token_number ?? response?.data?.appointment?.token_number;
      setSuccessMessage(
        tokenNumber
          ? `Appointment booked successfully. Your token number is ${tokenNumber}.`
          : 'Appointment booked successfully.'
      );
      setForm({ doctorId: '', scheduledAt: '', chiefComplaint: '' });

      await loadAppointments(user.id);
    } catch (error) {
      const apiMessage = error?.response?.data?.message;
      setErrorMessage(apiMessage || 'Unable to book appointment. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelAppointment = async (appointmentId) => {
    if (!appointmentId) return;
    setErrorMessage('');
    setSuccessMessage('');
    setCancellingId(appointmentId);

    try {
      await api.delete(`/appointments/${appointmentId}`);
      setSuccessMessage('Appointment cancelled successfully.');
      await loadAppointments(user?.id);
    } catch (error) {
      const apiMessage = error?.response?.data?.message;
      setErrorMessage(apiMessage || 'Unable to cancel appointment. Please try again.');
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div>
        <h1 style={{ margin: 0, fontSize: '28px', fontWeight: 700, color: '#0f172a' }}>Appointments</h1>
        <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: '14px' }}>
          Book OPD consultations and manage your upcoming visits.
        </p>
      </div>

      {(errorMessage || successMessage) && (
        <div
          style={{
            borderRadius: '12px',
            border: `1px solid ${errorMessage ? '#fecaca' : '#bfdbfe'}`,
            backgroundColor: errorMessage ? '#fef2f2' : '#eff6ff',
            color: errorMessage ? '#b91c1c' : '#1d4ed8',
            padding: '12px 14px',
            fontSize: '14px',
            fontWeight: 500,
          }}
        >
          {errorMessage || successMessage}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '24px',
          alignItems: 'start',
        }}
      >
        <section
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            border: '1px solid #e5e7eb',
            boxShadow: '0 6px 20px rgba(15, 23, 42, 0.06)',
            padding: '24px',
          }}
        >
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>Book Appointment</h2>
          <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: '14px' }}>
            Schedule a visit with an available doctor.
          </p>

          <form onSubmit={handleBookAppointment} style={{ marginTop: '18px', display: 'grid', gap: '14px' }}>
            <div style={{ display: 'grid', gap: '6px' }}>
              <label htmlFor="doctor" style={{ fontSize: '14px', fontWeight: 600, color: '#1f2937' }}>
                Doctor
              </label>
              <select
                id="doctor"
                value={form.doctorId}
                onChange={(event) => handleInputChange('doctorId', event.target.value)}
                disabled={loadingDoctors || submitting}
                style={{
                  border: '1px solid #d1d5db',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  fontSize: '14px',
                  color: '#111827',
                  backgroundColor: loadingDoctors ? '#f8fafc' : '#ffffff',
                }}
              >
                <option value="">{loadingDoctors ? 'Loading doctors...' : 'Select a doctor'}</option>
                {doctors.map((doctor) => (
                  <option key={doctor.id} value={String(doctor.id)}>
                    {doctor.name} - {doctor.specialization} (₹{doctor.consultation_fee})
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'grid', gap: '6px' }}>
              <label htmlFor="scheduledAt" style={{ fontSize: '14px', fontWeight: 600, color: '#1f2937' }}>
                Date &amp; Time
              </label>
              <input
                id="scheduledAt"
                type="datetime-local"
                value={form.scheduledAt}
                onChange={(event) => handleInputChange('scheduledAt', event.target.value)}
                disabled={submitting}
                style={{
                  border: '1px solid #d1d5db',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  fontSize: '14px',
                  color: '#111827',
                  backgroundColor: '#ffffff',
                }}
              />
            </div>

            <div style={{ display: 'grid', gap: '6px' }}>
              <label htmlFor="chiefComplaint" style={{ fontSize: '14px', fontWeight: 600, color: '#1f2937' }}>
                Chief Complaint
              </label>
              <textarea
                id="chiefComplaint"
                value={form.chiefComplaint}
                onChange={(event) => handleInputChange('chiefComplaint', event.target.value)}
                disabled={submitting}
                rows={4}
                placeholder="Describe your symptoms..."
                style={{
                  border: '1px solid #d1d5db',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  fontSize: '14px',
                  color: '#111827',
                  backgroundColor: '#ffffff',
                  resize: 'vertical',
                  fontFamily: 'inherit',
                }}
              />
            </div>

            <button
              type="submit"
              disabled={submitting || loadingDoctors}
              style={{
                marginTop: '4px',
                border: 'none',
                borderRadius: '10px',
                padding: '11px 14px',
                fontSize: '14px',
                fontWeight: 600,
                color: '#ffffff',
                backgroundColor: submitting || loadingDoctors ? '#93c5fd' : '#2563eb',
                cursor: submitting || loadingDoctors ? 'not-allowed' : 'pointer',
              }}
            >
              {submitting ? 'Booking...' : 'Book Appointment'}
            </button>
          </form>
        </section>

        <section
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            border: '1px solid #e5e7eb',
            boxShadow: '0 6px 20px rgba(15, 23, 42, 0.06)',
            padding: '24px',
          }}
        >
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>My Appointments</h2>
          <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: '14px' }}>
            {user?.name ? `${user.name}'s` : 'Your'} appointment history
          </p>

          <div style={{ marginTop: '18px', display: 'grid', gap: '12px' }}>
            {loadingAppointments ? (
              <div style={{ color: '#64748b', fontSize: '14px' }}>Loading appointments...</div>
            ) : appointments.length === 0 ? (
              <div
                style={{
                  borderRadius: '12px',
                  border: '1px solid #e5e7eb',
                  backgroundColor: '#f8fafc',
                  padding: '14px',
                  color: '#475569',
                  fontSize: '14px',
                }}
              >
                No appointments found.
              </div>
            ) : (
              appointments.map((appointment) => {
                const statusLabel = (appointment.status || 'unknown').replace(/_/g, ' ');
                const statusColors = statusBadgeStyles[appointment.status] || {
                  backgroundColor: '#f3f4f6',
                  color: '#374151',
                };
                const canCancel = ['booked', 'waiting'].includes(appointment.status);

                return (
                  <article
                    key={appointment.id}
                    style={{
                      borderRadius: '14px',
                      border: '1px solid #e5e7eb',
                      padding: '14px',
                      display: 'grid',
                      gap: '12px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                      <div style={{ minWidth: '220px' }}>
                        <div style={{ fontSize: '15px', fontWeight: 700, color: '#0f172a' }}>
                          {appointment.doctor_name || appointment.doctor?.name || 'Doctor not assigned'}
                        </div>
                        <div style={{ marginTop: '2px', fontSize: '13px', color: '#64748b' }}>
                          {appointment.doctor_specialization || appointment.doctor?.specialization || 'General OPD'}
                        </div>
                        <div style={{ marginTop: '8px', fontSize: '13px', color: '#1f2937' }}>
                          {formatDateTime(appointment.scheduled_at)}
                        </div>
                      </div>

                      <div style={{ display: 'grid', justifyItems: 'end', gap: '8px' }}>
                        <span
                          style={{
                            borderRadius: '999px',
                            padding: '4px 10px',
                            fontSize: '12px',
                            fontWeight: 700,
                            textTransform: 'capitalize',
                            ...statusColors,
                          }}
                        >
                          {statusLabel}
                        </span>
                        <span style={{ fontSize: '13px', color: '#475569' }}>
                          Token #{appointment.token_number ?? '-'}
                        </span>
                      </div>
                    </div>

                    {canCancel && (
                      <div>
                        <button
                          type="button"
                          onClick={() => handleCancelAppointment(appointment.id)}
                          disabled={cancellingId === appointment.id}
                          style={{
                            border: '1px solid #fca5a5',
                            borderRadius: '9px',
                            padding: '8px 12px',
                            fontSize: '13px',
                            fontWeight: 600,
                            color: '#b91c1c',
                            backgroundColor: '#fef2f2',
                            cursor: cancellingId === appointment.id ? 'not-allowed' : 'pointer',
                            opacity: cancellingId === appointment.id ? 0.7 : 1,
                          }}
                        >
                          {cancellingId === appointment.id ? 'Cancelling...' : 'Cancel'}
                        </button>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
