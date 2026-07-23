import axios from 'axios';
import { useAuthStore } from '../store/authStore.js';

const api = axios.create({ baseURL: '/api' });

// Attach token from zustand store on every request
api.interceptors.request.use((config) => {
  try {
    const token = useAuthStore.getState().token;
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch (err) {
    // ignore
  }
  return config;
});

// Global response handler — on 401, clear auth and redirect to login
api.interceptors.response.use(
  (res) => res,
  (error) => {
    const status = error?.response?.status;
    if (status === 401) {
      try {
        const { logout } = useAuthStore.getState();
        if (logout) logout();
      } catch (e) {
        // fallback
        localStorage.removeItem('auth');
      }
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;
