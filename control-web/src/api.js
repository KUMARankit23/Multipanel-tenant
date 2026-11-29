import axios from 'axios';
import { endSession } from './lib/session';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000',
  timeout: 60000, // provisioning a company can take several seconds
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('admin_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// A 401 from any endpoint other than login means the session is no longer valid.
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const url = err.config?.url || '';
    if (err.response?.status === 401 && !url.includes('/api/auth/login') && window.location.pathname !== '/login') {
      endSession();
      window.location.assign('/login?session=expired');
    }
    return Promise.reject(err);
  }
);

export default api;
