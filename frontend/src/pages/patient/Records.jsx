import { Fragment, useEffect, useState } from 'react';
import api from '../../lib/api.js';
import { useAuthStore } from '../../store/authStore.js';

const statusBadgeStyles = {
  booked: { backgroundColor: '#dbeafe', color: '#1d4ed8' },
  waiting: { backgroundColor: '#fef3c7', color: '#92400e' },
  in_progress: { backgroundColor: '#dcfce7', color: '#166534' },
  ordered: { backgroundColor: '#dbeafe', color: '#1d4ed8' },
  completed: { backgroundColor: '#e5e7eb', color: '#374151' },
  cancelled: { backgroundColor: '#fee2e2', color: '#b91c1c' },
};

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

function formatLabel(value) {
  if (!value) return '-';
  return value.replace(/_/g, ' ');
}

export default function Records() {
  const { user } = useAuthStore();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [summarizingId, setSummarizingId] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    const loadRecords = async () => {
      if (!user?.id) {
        setErrorMessage('You must be logged in to view your records.');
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

        const recordsRes = await api.get(`/records/patient/${patientId}`, {
          signal: controller.signal,
        });
        setRecords(Array.isArray(recordsRes?.data?.test_records) ? recordsRes.data.test_records : []);
      } catch (error) {
        if (!controller.signal.aborted) {
          const apiMessage = error?.response?.data?.message || error?.response?.data?.error;
          setErrorMessage(apiMessage || error.message || 'Unable to load your records. Please try again.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadRecords();
    return () => controller.abort();
  }, [user?.id]);

  const handleSummarize = async (recordId) => {
    if (!recordId) return;
    setErrorMessage('');
    setSummarizingId(recordId);

    try {
      const response = await api.post(`/records/${recordId}/summarize`);
      const summary = response?.data?.test_record?.report_summary ?? response?.data?.summary ?? '';
      setRecords((currentRecords) => currentRecords.map((record) => (
        record.id === recordId ? { ...record, report_summary: summary } : record
      )));
    } catch (error) {
      const apiMessage = error?.response?.data?.message || error?.response?.data?.error;
      setErrorMessage(apiMessage || 'Unable to summarize this report. Please try again.');
    } finally {
      setSummarizingId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div>
        <h1 style={{ margin: 0, fontSize: '28px', fontWeight: 700, color: '#0f172a' }}>Patient Records</h1>
        <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: '14px' }}>
          View your test results and report summaries.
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
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>My Test Records</h2>
        <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: '14px' }}>
          {user?.name ? `${user.name}'s` : 'Your'} test history
        </p>

        <div style={{ marginTop: '18px', overflowX: 'auto' }}>
          {loading ? (
            <div style={{ color: '#64748b', fontSize: '14px' }}>Loading records...</div>
          ) : records.length === 0 ? (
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
              No test records found.
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '680px', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e5e7eb' }}>
                  {['Test name', 'Category', 'Status', 'Ordered date', 'Report'].map((heading) => (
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
                {records.map((record) => {
                  const status = record.status || 'unknown';
                  const statusColors = statusBadgeStyles[status] || {
                    backgroundColor: '#f3f4f6',
                    color: '#374151',
                  };
                  const reportSummary = typeof record.report_summary === 'string'
                    ? record.report_summary.trim()
                    : '';
                  const canSummarize = status === 'completed' && !reportSummary;

                  return (
                    <Fragment key={record.id}>
                      <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '14px 12px', color: '#0f172a', fontSize: '14px', fontWeight: 600 }}>
                          {record.test_name || '-'}
                        </td>
                        <td style={{ padding: '14px 12px', color: '#475569', fontSize: '14px', textTransform: 'capitalize' }}>
                          {formatLabel(record.test_category)}
                        </td>
                        <td style={{ padding: '14px 12px' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              borderRadius: '999px',
                              padding: '4px 10px',
                              fontSize: '12px',
                              fontWeight: 700,
                              textTransform: 'capitalize',
                              ...statusColors,
                            }}
                          >
                            {formatLabel(status)}
                          </span>
                        </td>
                        <td style={{ padding: '14px 12px', color: '#475569', fontSize: '14px', whiteSpace: 'nowrap' }}>
                          {formatDate(record.created_at)}
                        </td>
                        <td style={{ padding: '14px 12px', fontSize: '14px', whiteSpace: 'nowrap' }}>
                          {record.report_url ? (
                            <a
                              href={record.report_url}
                              target="_blank"
                              rel="noreferrer"
                              style={{ color: '#2563eb', fontWeight: 600, textDecoration: 'none' }}
                            >
                              View report
                            </a>
                          ) : (
                            <span style={{ color: '#94a3b8' }}>Not available</span>
                          )}
                          {canSummarize && (
                            <button
                              type="button"
                              onClick={() => handleSummarize(record.id)}
                              disabled={summarizingId === record.id}
                              style={{
                                display: 'block',
                                marginTop: '8px',
                                border: '1px solid #bfdbfe',
                                borderRadius: '9px',
                                padding: '7px 10px',
                                fontSize: '12px',
                                fontWeight: 600,
                                color: '#1d4ed8',
                                backgroundColor: summarizingId === record.id ? '#eff6ff' : '#ffffff',
                                cursor: summarizingId === record.id ? 'not-allowed' : 'pointer',
                                opacity: summarizingId === record.id ? 0.7 : 1,
                              }}
                            >
                              {summarizingId === record.id ? 'Summarizing...' : 'Summarize Report'}
                            </button>
                          )}
                        </td>
                      </tr>
                      {reportSummary && (
                        <tr style={{ borderBottom: '1px solid #e5e7eb' }}>
                          <td
                            colSpan={5}
                            style={{
                              padding: '0 12px 14px',
                              color: '#475569',
                              fontSize: '14px',
                              lineHeight: 1.6,
                            }}
                          >
                            <strong style={{ color: '#1f2937' }}>Report summary: </strong>
                            {reportSummary}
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
