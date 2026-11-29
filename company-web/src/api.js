import axios from 'axios';
import { endSession } from './lib/session';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5001',
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Only these codes mean "your session is no longer valid". A 401 for a wrong password
// (INVALID_CREDENTIALS, e.g. on login or change-password) must NOT sign the user out.
const SESSION_CODES = new Set(['UNAUTHORIZED', 'INVALID_TOKEN', 'ACCOUNT_INACTIVE']);
const PUBLIC_PATHS = ['/login', '/register', '/accept-invite', '/reset-password'];

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status;
    const code = err.response?.data?.code;
    const onPublicPage = PUBLIC_PATHS.some((p) => window.location.pathname.startsWith(p));

    if (status === 401 && SESSION_CODES.has(code) && !onPublicPage) {
      endSession();
      const reason = code === 'ACCOUNT_INACTIVE' ? 'inactive' : 'expired';
      window.location.assign(`/login?session=${reason}`);
    } else if (status === 423 && code === 'COMPANY_SUSPENDED' && !onPublicPage) {
      endSession();
      window.location.assign('/login?session=suspended');
    }
    return Promise.reject(err);
  }
);

export default api;
