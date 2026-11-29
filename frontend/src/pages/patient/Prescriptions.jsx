import { Fragment, useEffect, useState } from 'react';
import api from '../../lib/api.js';
import { useAuthStore } from '../../store/authStore.js';

function formatDate(value) {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '-';
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getTimestamp(value) {
  const timestamp = new Date(value || 0).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

export default function Prescriptions() {
  const { user } = useAuthStore();
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    const loadPrescriptions = async () => {
      if (!user?.id) {
        setErrorMessage('You must be logged in to view your prescriptions.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setErrorMessage('');

      try {
        const historyRes = await api.get(`/patients/${user.id}/history`, {
          signal: controller.signal,
        });
        const patientId = historyRes?.data?.patient_id;
        if (!patientId) {
          throw new Error('Patient profile not found');
        }

        const prescriptionsRes = await api.get(`/prescriptions/patient/${patientId}`, {
          signal: controller.signal,
        });
        const data = Array.isArray(prescriptionsRes?.data?.prescriptions)
          ? prescriptionsRes.data.prescriptions
          : [];
        setPrescriptions(data.sort((a, b) => getTimestamp(b.created_at) - getTimestamp(a.created_at)));
      } catch (error) {
        if (!controller.signal.aborted) {
          const apiMessage = error?.response?.data?.message || error?.response?.data?.error;
          setErrorMessage(apiMessage || error.message || 'Unable to load your prescriptions. Please try again.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadPrescriptions();
    return () => controller.abort();
  }, [user?.id]);

  const handleDownload = async (prescriptionId) => {
    const pdfWindow = window.open('about:blank', '_blank');
    if (!pdfWindow) {
      setErrorMessage('Allow pop-ups to open the prescription PDF in a new tab.');
      return;
    }

    pdfWindow.opener = null;
    setErrorMessage('');
    setDownloadingId(prescriptionId);

    try {
      const response = await api.get(`/prescriptions/${prescriptionId}?format=pdf`, {
        responseType: 'blob',
      });
      const pdfUrl = URL.createObjectURL(response.data);
      pdfWindow.location.href = pdfUrl;
      window.setTimeout(() => URL.revokeObjectURL(pdfUrl), 60_000);
    } catch (error) {
      pdfWindow.close();
      const apiMessage = error?.response?.data?.message || error?.response?.data?.error;
      setErrorMessage(apiMessage || 'Unable to download this prescription. Please try again.');
    } finally {
      setDownloadingId(null);
    }
  };

  const toggleExpanded = (prescriptionId) => {
    setExpandedId((currentId) => (currentId === prescriptionId ? null : prescriptionId));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div>
        <h1 style={{ margin: 0, fontSize: '28px', fontWeight: 700, color: '#0f172a' }}>Patient Prescriptions</h1>
        <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: '14px' }}>
          Review your prescriptions, medicines, and follow-up dates.
        </p>
      </div>

      {errorMessage && (
        <div
          role="alert"
          style={{
            borderRadius: '12px',
            border: '1px solid #fecaca',
            backgroundColor: '#fef2f2',
            color: '#b91c1c',
            padding: '12px 14px',
            fontSize: '14px',
            fontWeight: 500,
          }}
        >
          {errorMessage}
        </div>
      )}

      <section
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '20px',
          border: '1px solid #e5e7eb',
          boxShadow: '0 6px 20px rgba(15, 23, 42, 0.06)',
          padding: '24px',
        }}
      >
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>My Prescriptions</h2>
        <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: '14px' }}>
          {user?.name ? `${user.name}'s` : 'Your'} prescription history
        </p>

        <div style={{ marginTop: '18px', overflowX: 'auto' }}>
          {loading ? (
            <div style={{ color: '#64748b', fontSize: '14px' }}>Loading prescriptions...</div>
          ) : prescriptions.length === 0 ? (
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
              No prescriptions found.
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '850px', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e5e7eb' }}>
                  {['Date', 'Doctor', 'Diagnosis', 'Medicines', 'Follow-up date', 'Actions'].map((heading) => (
                    <th
                      key={heading}
                      scope="col"
                      style={{
                        padding: '10px 12px',
                        color: '#64748b',
                        fontSize: '12px',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                      }}
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {prescriptions.map((prescription) => {
                  const medicines = Array.isArray(prescription.medicines) ? prescription.medicines : [];
                  const isExpanded = expandedId === prescription.id;
                  const detailId = `prescription-details-${prescription.id}`;

                  return (
                    <Fragment key={prescription.id}>
                      <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '14px 12px', color: '#475569', fontSize: '14px', whiteSpace: 'nowrap' }}>
                          {formatDate(prescription.created_at)}
                        </td>
                        <td style={{ padding: '14px 12px', color: '#0f172a', fontSize: '14px', fontWeight: 600 }}>
                          {prescription.doctors?.users?.name || prescription.doctor_name || '-'}
                        </td>
                        <td style={{ padding: '14px 12px', color: '#475569', fontSize: '14px' }}>
                          {prescription.diagnosis || '-'}
                        </td>
                        <td style={{ padding: '14px 12px', color: '#475569', fontSize: '14px' }}>
                          {medicines.length}
                        </td>
                        <td style={{ padding: '14px 12px', color: '#475569', fontSize: '14px', whiteSpace: 'nowrap' }}>
                          {formatDate(prescription.followup_date)}
                        </td>
                        <td style={{ padding: '14px 12px' }}>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              aria-controls={detailId}
                              onClick={() => toggleExpanded(prescription.id)}
                              style={{
                                border: '1px solid #d1d5db',
                                borderRadius: '9px',
                                padding: '7px 10px',
                                fontSize: '13px',
                                fontWeight: 600,
                                color: '#1f2937',
                                backgroundColor: '#ffffff',
                                cursor: 'pointer',
                              }}
                            >
                              {isExpanded ? 'Hide' : 'View'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownload(prescription.id)}
                              disabled={downloadingId === prescription.id}
                              style={{
                                border: '1px solid #bfdbfe',
                                borderRadius: '9px',
                                padding: '7px 10px',
                                fontSize: '13px',
                                fontWeight: 600,
                                color: '#1d4ed8',
                                backgroundColor: downloadingId === prescription.id ? '#eff6ff' : '#ffffff',
                                cursor: downloadingId === prescription.id ? 'not-allowed' : 'pointer',
                                opacity: downloadingId === prescription.id ? 0.7 : 1,
                              }}
                            >
                              {downloadingId === prescription.id ? 'Preparing...' : 'Download PDF'}
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr id={detailId} style={{ borderBottom: '1px solid #e5e7eb' }}>
                          <td
                            colSpan={6}
                            style={{
                              padding: '14px 12px 18px',
                              color: '#475569',
                              fontSize: '14px',
                              lineHeight: 1.6,
                            }}
                          >
                            <div style={{ fontWeight: 700, color: '#1f2937', marginBottom: '8px' }}>Medicines</div>
                            {medicines.length > 0 ? (
                              <div style={{ display: 'grid', gap: '8px' }}>
                                {medicines.map((medicine, index) => (
                                  <div key={`${prescription.id}-medicine-${index}`}>
                                    <strong style={{ color: '#0f172a' }}>{medicine.name || 'Medicine'}</strong>
                                    <span>
                                      {' — '}
                                      {[
                                        medicine.dosage,
                                        medicine.frequency,
                                        medicine.duration,
                                      ].filter(Boolean).join(' · ') || 'No dosage details'}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div>No medicine details available.</div>
                            )}
                            <div style={{ marginTop: '12px' }}>
                              <strong style={{ color: '#1f2937' }}>Advice: </strong>
                              {prescription.advice || 'No additional advice.'}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
