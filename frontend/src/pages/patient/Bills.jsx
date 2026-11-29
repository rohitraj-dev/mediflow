import { useEffect, useState } from 'react';
import api from '../../lib/api.js';
import { useAuthStore } from '../../store/authStore.js';

const paymentStatusStyles = {
  pending: { backgroundColor: '#fef3c7', color: '#92400e' },
  completed: { backgroundColor: '#dcfce7', color: '#166534' },
  paid: { backgroundColor: '#dcfce7', color: '#166534' },
  failed: { backgroundColor: '#fee2e2', color: '#b91c1c' },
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

function getTimestamp(value) {
  const timestamp = new Date(value || 0).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

function formatCurrency(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '-';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount);
}

function getPaymentStatusLabel(status) {
  if (status === 'completed') return 'Paid';
  if (!status) return 'Unknown';
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export default function Bills() {
  const { user } = useAuthStore();
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    const loadBills = async () => {
      if (!user?.id) {
        setErrorMessage('You must be logged in to view your bills.');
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

        const billsRes = await api.get(`/billing/patient/${patientId}`, {
          signal: controller.signal,
        });
        const data = Array.isArray(billsRes?.data?.bills) ? billsRes.data.bills : [];
        setBills(data.sort((a, b) => getTimestamp(b.created_at) - getTimestamp(a.created_at)));
      } catch (error) {
        if (!controller.signal.aborted) {
          const apiMessage = error?.response?.data?.message || error?.response?.data?.error;
          setErrorMessage(apiMessage || error.message || 'Unable to load your bills. Please try again.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadBills();
    return () => controller.abort();
  }, [user?.id]);

  const handleDownload = async (billId) => {
    const pdfWindow = window.open('about:blank', '_blank');
    if (!pdfWindow) {
      setErrorMessage('Allow pop-ups to open the invoice PDF in a new tab.');
      return;
    }

    pdfWindow.opener = null;
    setErrorMessage('');
    setDownloadingId(billId);

    try {
      const response = await api.get(`/billing/${billId}/invoice`, {
        responseType: 'blob',
      });
      const pdfUrl = URL.createObjectURL(response.data);
      pdfWindow.location.href = pdfUrl;
      window.setTimeout(() => URL.revokeObjectURL(pdfUrl), 60_000);
    } catch (error) {
      pdfWindow.close();
      const apiMessage = error?.response?.data?.message || error?.response?.data?.error;
      setErrorMessage(apiMessage || 'Unable to download this invoice. Please try again.');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div>
        <h1 style={{ margin: 0, fontSize: '28px', fontWeight: 700, color: '#0f172a' }}>Patient Bills</h1>
        <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: '14px' }}>
          Review your billing history and download invoices.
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
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>My Bills</h2>
        <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: '14px' }}>
          {user?.name ? `${user.name}'s` : 'Your'} billing history
        </p>

        <div style={{ marginTop: '18px', overflowX: 'auto' }}>
          {loading ? (
            <div style={{ color: '#64748b', fontSize: '14px' }}>Loading bills...</div>
          ) : bills.length === 0 ? (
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
              No bills found.
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '900px', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e5e7eb' }}>
                  {['Date', 'Items', 'Subtotal', 'GST', 'Total', 'Payment status', 'Invoice'].map((heading) => (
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
                        textAlign: heading === 'Subtotal' || heading === 'GST' || heading === 'Total' ? 'right' : 'left',
                      }}
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bills.map((bill) => {
                  const status = (bill.payment_status || 'unknown').toLowerCase();
                  const statusColors = paymentStatusStyles[status] || {
                    backgroundColor: '#f3f4f6',
                    color: '#374151',
                  };
                  const itemCount = Array.isArray(bill.items) ? bill.items.length : 0;

                  return (
                    <tr key={bill.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '14px 12px', color: '#475569', fontSize: '14px', whiteSpace: 'nowrap' }}>
                        {formatDate(bill.created_at)}
                      </td>
                      <td style={{ padding: '14px 12px', color: '#475569', fontSize: '14px' }}>
                        {itemCount}
                      </td>
                      <td style={{ padding: '14px 12px', color: '#475569', fontSize: '14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {formatCurrency(bill.subtotal)}
                      </td>
                      <td style={{ padding: '14px 12px', color: '#475569', fontSize: '14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {formatCurrency(bill.gst_total)}
                      </td>
                      <td style={{ padding: '14px 12px', color: '#0f172a', fontSize: '14px', fontWeight: 600, textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {formatCurrency(bill.total)}
                      </td>
                      <td style={{ padding: '14px 12px' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            borderRadius: '999px',
                            padding: '4px 10px',
                            fontSize: '12px',
                            fontWeight: 700,
                            ...statusColors,
                          }}
                        >
                          {getPaymentStatusLabel(status)}
                        </span>
                      </td>
                      <td style={{ padding: '14px 12px' }}>
                        <button
                          type="button"
                          onClick={() => handleDownload(bill.id)}
                          disabled={downloadingId === bill.id}
                          style={{
                            border: '1px solid #bfdbfe',
                            borderRadius: '9px',
                            padding: '7px 10px',
                            fontSize: '13px',
                            fontWeight: 600,
                            color: '#1d4ed8',
                            backgroundColor: downloadingId === bill.id ? '#eff6ff' : '#ffffff',
                            cursor: downloadingId === bill.id ? 'not-allowed' : 'pointer',
                            opacity: downloadingId === bill.id ? 0.7 : 1,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {downloadingId === bill.id ? 'Preparing...' : 'Download Invoice'}
                        </button>
                      </td>
                    </tr>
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
