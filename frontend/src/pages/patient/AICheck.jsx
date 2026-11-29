import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../lib/api.js';

const triageStyles = {
  emergency: { backgroundColor: '#fee2e2', borderColor: '#fca5a5', color: '#b91c1c' },
  urgent: { backgroundColor: '#ffedd5', borderColor: '#fdba74', color: '#c2410c' },
  routine: { backgroundColor: '#dcfce7', borderColor: '#86efac', color: '#15803d' },
  self_care: { backgroundColor: '#dcfce7', borderColor: '#86efac', color: '#15803d' },
};

const cardStyle = {
  backgroundColor: '#ffffff',
  borderRadius: '20px',
  border: '1px solid #e5e7eb',
  boxShadow: '0 6px 20px rgba(15, 23, 42, 0.06)',
  padding: '24px',
};

export default function AICheck() {
  const [symptoms, setSymptoms] = useState('');
  const [assessment, setAssessment] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    const description = symptoms.trim();
    if (!description) {
      setErrorMessage('Please describe your symptoms before continuing.');
      return;
    }

    setLoading(true);
    setErrorMessage('');
    setAssessment(null);

    try {
      const response = await api.post('/ai/symptom-check', { symptoms: description });
      const result = response?.data?.symptom_check;
      if (!result || result.error) {
        throw new Error(result?.error || 'The symptom assessment could not be completed. Please try again.');
      }
      setAssessment(result);
    } catch (error) {
      const apiMessage = error?.response?.data?.message || error?.response?.data?.error;
      setErrorMessage(apiMessage || error.message || 'Unable to check your symptoms. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const triageLevel = typeof assessment?.triage_level === 'string'
    ? assessment.triage_level.toLowerCase()
    : '';
  const triageStyle = triageStyles[triageLevel] || {
    backgroundColor: '#f1f5f9',
    borderColor: '#cbd5e1',
    color: '#334155',
  };
  const conditions = Array.isArray(assessment?.possible_conditions)
    ? assessment.possible_conditions
    : [];
  const redFlags = Array.isArray(assessment?.red_flags) ? assessment.red_flags : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div>
        <h1 style={{ margin: 0, fontSize: '28px', fontWeight: 700, color: '#0f172a' }}>
          AI Symptom Check
        </h1>
        <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: '14px' }}>
          Describe how you are feeling to receive an initial triage assessment.
        </p>
      </div>

      <div
        role="note"
        style={{
          borderRadius: '12px',
          border: '1px solid #bfdbfe',
          backgroundColor: '#eff6ff',
          color: '#1e40af',
          padding: '12px 14px',
          fontSize: '14px',
          fontWeight: 500,
        }}
      >
        This is an AI assessment, not a medical diagnosis. Consult a doctor for confirmation.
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

      <section style={cardStyle}>
        <form onSubmit={handleSubmit}>
          <label
            htmlFor="symptoms"
            style={{ display: 'block', marginBottom: '8px', color: '#0f172a', fontSize: '15px', fontWeight: 600 }}
          >
            What symptoms are you experiencing?
          </label>
          <textarea
            id="symptoms"
            value={symptoms}
            onChange={(event) => setSymptoms(event.target.value)}
            placeholder="Describe your symptoms, when they started, and how they have changed..."
            rows={6}
            maxLength={3000}
            disabled={loading}
            aria-describedby="symptoms-help"
            style={{
              boxSizing: 'border-box',
              display: 'block',
              width: '100%',
              resize: 'vertical',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              padding: '12px',
              color: '#0f172a',
              fontSize: '14px',
              lineHeight: 1.5,
              fontFamily: 'inherit',
            }}
          />
          <p id="symptoms-help" style={{ margin: '6px 0 16px', color: '#64748b', fontSize: '12px' }}>
            Do not use this tool for emergencies. Call your local emergency services if you need urgent help.
          </p>
          <button
            type="submit"
            disabled={loading}
            style={{
              border: '1px solid #1d4ed8',
              borderRadius: '9px',
              padding: '10px 16px',
              fontSize: '14px',
              fontWeight: 600,
              color: '#ffffff',
              backgroundColor: loading ? '#93c5fd' : '#2563eb',
              cursor: loading ? 'wait' : 'pointer',
            }}
          >
            {loading ? 'Checking symptoms...' : 'Check Symptoms'}
          </button>
        </form>
      </section>

      {loading && (
        <div role="status" aria-live="polite" style={{ color: '#64748b', fontSize: '14px' }}>
          Preparing your symptom assessment...
        </div>
      )}

      {assessment && (
        <section aria-live="polite" style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>
              Assessment
            </h2>
            {triageLevel && (
              <span
                style={{
                  border: `1px solid ${triageStyle.borderColor}`,
                  borderRadius: '999px',
                  padding: '5px 11px',
                  fontSize: '12px',
                  fontWeight: 700,
                  textTransform: 'capitalize',
                  ...triageStyle,
                }}
              >
                {triageLevel.replaceAll('_', ' ')} priority
              </span>
            )}
          </div>

          {triageLevel === 'emergency' && (
            <div
              style={{
                marginTop: '18px',
                borderRadius: '12px',
                border: '1px solid #fca5a5',
                backgroundColor: '#fef2f2',
                padding: '16px',
              }}
            >
              <p style={{ margin: '0 0 12px', color: '#991b1b', fontSize: '15px', fontWeight: 700 }}>
                Seek emergency medical care now.
              </p>
              <Link
                to="/patient/emergency"
                style={{
                  display: 'inline-block',
                  borderRadius: '9px',
                  padding: '10px 14px',
                  backgroundColor: '#b91c1c',
                  color: '#ffffff',
                  fontSize: '14px',
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                Go to Emergency
              </Link>
            </div>
          )}

          <div style={{ display: 'grid', gap: '18px', marginTop: '20px' }}>
            <div>
              <h3 style={{ margin: '0 0 8px', color: '#0f172a', fontSize: '15px', fontWeight: 700 }}>
                Possible conditions
              </h3>
              {conditions.length > 0 ? (
                <ul style={{ margin: 0, paddingLeft: '20px', color: '#475569', fontSize: '14px', lineHeight: 1.7 }}>
                  {conditions.map((condition, index) => <li key={`${condition}-${index}`}>{condition}</li>)}
                </ul>
              ) : (
                <p style={{ margin: 0, color: '#64748b', fontSize: '14px' }}>No possible conditions were listed.</p>
              )}
            </div>

            {assessment.recommended_specialist && (
              <div>
                <h3 style={{ margin: '0 0 6px', color: '#0f172a', fontSize: '15px', fontWeight: 700 }}>
                  Recommended specialist
                </h3>
                <p style={{ margin: 0, color: '#475569', fontSize: '14px' }}>
                  {assessment.recommended_specialist}
                </p>
              </div>
            )}

            {assessment.advice && (
              <div>
                <h3 style={{ margin: '0 0 6px', color: '#0f172a', fontSize: '15px', fontWeight: 700 }}>
                  Advice and next steps
                </h3>
                <p style={{ margin: 0, color: '#475569', fontSize: '14px', lineHeight: 1.6 }}>
                  {assessment.advice}
                </p>
              </div>
            )}

            {redFlags.length > 0 && (
              <div>
                <h3 style={{ margin: '0 0 8px', color: '#991b1b', fontSize: '15px', fontWeight: 700 }}>
                  Seek immediate care if you experience
                </h3>
                <ul style={{ margin: 0, paddingLeft: '20px', color: '#7f1d1d', fontSize: '14px', lineHeight: 1.7 }}>
                  {redFlags.map((flag, index) => <li key={`${flag}-${index}`}>{flag}</li>)}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
