// In-memory brute-force guard for login: after MAX_FAILURES wrong passwords for the same
// (email, ip) pair the pair is locked for LOCK_MS. State is per process, which matches the
// one-API-process-per-company deployment; it resets on restart.
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;

const attempts = new Map(); // key -> { count, lockedUntil, last }

const key = (email, ip) => `${email}|${ip}`;

function isLocked(email, ip) {
  const e = attempts.get(key(email, ip));
  if (!e) return false;
  if (e.lockedUntil && e.lockedUntil > Date.now()) return true;
  if (e.lockedUntil) attempts.delete(key(email, ip));
  return false;
}

function recordFailure(email, ip) {
  const k = key(email, ip);
  const e = attempts.get(k) || { count: 0, lockedUntil: 0 };
  e.count += 1;
  e.last = Date.now();
  if (e.count >= MAX_FAILURES) e.lockedUntil = Date.now() + LOCK_MS;
  attempts.set(k, e);
}

function recordSuccess(email, ip) {
  attempts.delete(key(email, ip));
}

// Drop stale entries so the map cannot grow without bound.
setInterval(() => {
  const cutoff = Date.now() - LOCK_MS;
  for (const [k, e] of attempts) if ((e.lockedUntil || e.last) < cutoff) attempts.delete(k);
}, 5 * 60 * 1000).unref();

module.exports = { isLocked, recordFailure, recordSuccess };
