const pool = require('../db/pool');

// Blocks every /api request while the control plane has this company suspended
// (tenant_state.suspended, flipped by control-api). Data is untouched; resuming restores access.
// The flag is cached for a few seconds so it is not read on every request.
const CACHE_MS = 5000;
let cache = { at: 0, suspended: false };
let warnedMissing = false;

async function isSuspended() {
  if (Date.now() - cache.at < CACHE_MS) return cache.suspended;
  try {
    const r = await pool.query('SELECT suspended FROM tenant_state WHERE id = true');
    cache = { at: Date.now(), suspended: !!r.rows[0]?.suspended };
  } catch (err) {
    // 42P01 = table missing (database not yet migrated): do not lock everyone out, but say so.
    if (err.code === '42P01') {
      if (!warnedMissing) { console.warn('tenant_state table missing - run src/db/run-migrations.js'); warnedMissing = true; }
      cache = { at: Date.now(), suspended: false };
    } else {
      throw err;
    }
  }
  return cache.suspended;
}

async function tenantGate(req, res, next) {
  try {
    if (await isSuspended()) {
      return res.status(423).json({ error: 'This company account is suspended', code: 'COMPANY_SUSPENDED' });
    }
    next();
  } catch (err) {
    console.error('tenantGate failed:', err.message);
    res.status(500).json({ error: 'Internal server error', code: 'SERVER_ERROR' });
  }
}

module.exports = { tenantGate };
