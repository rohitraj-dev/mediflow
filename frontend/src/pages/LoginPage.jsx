import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore.js';

const ROLE_REDIRECT_MAP = {
  patient: '/patient',
  doctor: '/doctor',
  receptionist: '/receptionist',
  admin: '/admin',
};

export default function LoginPage() {
  const navigate = useNavigate();
  const { user, token, sendOtp, verifyOtp } = useAuthStore();

  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [stage, setStage] = useState('send');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('Enter your phone number to receive an OTP.');

  useEffect(() => {
    if (user && token) {
      const redirectPath = ROLE_REDIRECT_MAP[user.role] || '/login';
      navigate(redirectPath, { replace: true });
    }
  }, [user, token, navigate]);

  const isPhoneValid = useMemo(() => /^[6-9]\d{9}$/.test(phone), [phone]);
  const isOtpValid = useMemo(() => /^\d{6}$/.test(otp), [otp]);

  const handleSend = async () => {
    setError('');
    setLoading(true);
    try {
      const result = await sendOtp(phone);
      if (result.ok) {
        setStage('verify');
        setMessage('OTP sent. Enter the 6-digit code received on your phone.');
      } else {
        setError(result.error || 'Unable to send OTP. Please try again.');
      }
    } catch {
      setError('Unable to send OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    setError('');
    setLoading(true);
    try {
      const result = await verifyOtp(phone, otp);
      if (result.ok && result.token && result.user) {
        const redirectPath = ROLE_REDIRECT_MAP[result.user.role] || '/login';
        navigate(redirectPath, { replace: true });
      } else {
        setError(result.error || 'Invalid OTP. Please try again.');
      }
    } catch {
      setError('Verification failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError('');
    setLoading(true);
    try {
      const result = await sendOtp(phone);
      if (result.ok) {
        setMessage('A fresh OTP has been sent to your phone.');
      } else {
        setError(result.error || 'Unable to resend OTP. Please try again.');
      }
    } catch {
      setError('Unable to resend OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white shadow-xl rounded-3xl border border-slate-200 overflow-hidden">
        <div className="bg-gradient-to-r from-cyan-600 to-sky-500 p-8 text-white text-center">
          <p className="text-sm uppercase tracking-[0.3em] opacity-80">MediFlow</p>
          <h1 className="mt-4 text-3xl font-semibold">Healthcare Sign In</h1>
          <p className="mt-2 text-slate-200 text-sm">Secure access for patients, doctors, staff and administrators.</p>
        </div>

        <div className="p-8">
          <div className="space-y-4">
            <div className="rounded-3xl bg-slate-50 border border-slate-200 p-4">
              <p className="text-sm text-slate-500">{message}</p>
            </div>

            {error ? (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-800">
                {error}
              </div>
            ) : null}

            <div>
              <label className="block text-sm font-medium text-slate-700">Phone number</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                maxLength={10}
                placeholder="Enter 10-digit phone"
                className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900 shadow-sm outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
              />
            </div>

            {stage === 'verify' ? (
              <div>
                <label className="block text-sm font-medium text-slate-700">OTP code</label>
                <input
                  type="text"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  maxLength={6}
                  placeholder="Enter 6-digit OTP"
                  className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900 shadow-sm outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                />
              </div>
            ) : null}

            <button
              type="button"
              onClick={stage === 'send' ? handleSend : handleVerify}
              disabled={loading || (stage === 'send' ? !isPhoneValid : !isOtpValid)}
              className="w-full rounded-2xl bg-sky-600 px-4 py-3 text-white font-semibold shadow-sm transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {loading ? 'Please wait...' : stage === 'send' ? 'Send OTP' : 'Verify OTP'}
            </button>

            {stage === 'verify' ? (
              <button
                type="button"
                onClick={handleResend}
                disabled={loading}
                className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-700 font-medium transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? 'Resending...' : 'Resend OTP'}
              </button>
            ) : null}

            {stage === 'verify' ? (
              <button
                type="button"
                onClick={() => {
                  setStage('send');
                  setOtp('');
                  setError('');
                  setMessage('Enter your phone number to receive an OTP.');
                }}
                className="w-full text-center text-sm text-slate-500 hover:text-slate-700"
              >
                Use a different number
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
