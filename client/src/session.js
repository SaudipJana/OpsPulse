const KEY = 'opspulse.session.v1';

// Tab-scoped storage survives reloads without leaving a persistent token on disk.
// The server remains the authority for token validity.
export function readSession() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    if (!saved || typeof saved.token !== 'string' || typeof saved.email !== 'string') return null;
    const encoded = saved.token.split('.')[1];
    const payload = JSON.parse(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')));
    if (!Number.isFinite(payload.exp) || payload.exp * 1000 <= Date.now()) {
      clearSession(); return null;
    }
    return saved;
  } catch { clearSession(); return null; }
}
export function saveSession(session) {
  try { sessionStorage.setItem(KEY, JSON.stringify(session)); } catch { /* Storage may be disabled. */ }
}
export function clearSession() {
  try { sessionStorage.removeItem(KEY); } catch { /* Storage may be disabled. */ }
}
