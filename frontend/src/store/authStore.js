import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useAuthStore = create(
  persist(
    (set) => ({
      user: null,
      token: null,

      sendOtp: async (phone) => {
        const res = await fetch('/api/auth/send-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone }),
        });
        const data = await res.json();
        return { ok: res.ok, ...data };
      },

      verifyOtp: async (phone, otp) => {
        const res = await fetch('/api/auth/verify-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone, otp }),
        });
        const data = await res.json();
        if (res.ok && data.token) {
          set({ token: data.token, user: data.user });
        }
        return { ok: res.ok, ...data };
      },

      logout: () => {
        set({ user: null, token: null });
        localStorage.removeItem('auth');
        window.location.href = '/login';
      },
    }),
    {
      name: 'auth',
    }
  )
);

export default useAuthStore;
