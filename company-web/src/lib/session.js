// The signed-in account, kept in localStorage by the login flow. Every page reads it through here.

export function getUser() {
  try {
    const raw = localStorage.getItem('user');
    return raw && raw !== 'undefined' && raw !== 'null' ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export const isHR = (u = getUser()) => u?.role === 'corporate_hr';
export const isEmployee = (u = getUser()) => u?.role === 'employee';
export const hasToken = () => !!localStorage.getItem('token');
export const mustChangePassword = () => localStorage.getItem('must_change_password') === '1';

export function startSession({ token, user, must_change_password }) {
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user || {}));
  if (must_change_password) localStorage.setItem('must_change_password', '1');
  else localStorage.removeItem('must_change_password');
}

export function endSession() {
  ['token', 'user', 'must_change_password'].forEach((k) => localStorage.removeItem(k));
}

export const companyName = () => import.meta.env.VITE_COMPANY_NAME || 'Employee Loans';
