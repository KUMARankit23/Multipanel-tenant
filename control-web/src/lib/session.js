// The signed-in Super Admin, kept in localStorage by the login page.

export function getAdmin() {
  try {
    const raw = localStorage.getItem('admin_info');
    return raw && raw !== 'undefined' && raw !== 'null' ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export const hasToken = () => !!localStorage.getItem('admin_token');

export function startSession({ token, admin }) {
  localStorage.setItem('admin_token', token);
  localStorage.setItem('admin_info', JSON.stringify(admin || {}));
}

export function endSession() {
  ['admin_token', 'admin_info'].forEach((k) => localStorage.removeItem(k));
}
