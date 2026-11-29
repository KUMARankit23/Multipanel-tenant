// Pulls live, aggregate-only figures from every registered company API and records them as
// snapshots. Used by the Super Admin dashboard's "Refresh" action (and on demand per company).
//
//   GET <api_url>/health            -> is the company API up, and is it the company we think it is?
//   GET <api_url>/internal/metrics  -> aggregate counts (header x-internal-key: INTERNAL_METRICS_KEY)
//
// Nothing personal is requested or stored: the company endpoint returns totals only.
const pool = require('../db/pool');
const provisioning = require('./provisioning');

const TIMEOUT_MS = 4000;
const FIELDS = [
  'total_applications', 'pending_applications', 'approved_applications', 'rejected_applications', 'total_customers',
  'applications_last_30_days', 'active_loans', 'completed_loans', 'overdue_installments',
];
const AMOUNTS = ['disbursed_amount', 'outstanding_principal'];

async function fetchMetrics(row) {
  const key = process.env.INTERNAL_METRICS_KEY;
  if (!key) return { ok: false, detail: 'INTERNAL_METRICS_KEY is not configured on the control plane' };
  try {
    const res = await fetch(`${row.api_url}/internal/metrics`, {
      headers: { 'x-internal-key': key },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status === 404) return { ok: false, detail: 'Company API has no metrics key configured' };
    if (res.status === 401) return { ok: false, detail: 'Company API rejected the metrics key' };
    if (!res.ok) return { ok: false, detail: `Metrics request answered HTTP ${res.status}` };
    const body = await res.json();
    if (row.company_key && body.company_id !== row.company_key) {
      return { ok: false, detail: 'Metrics came from a different company' };
    }
    const values = {};
    for (const f of FIELDS) {
      const n = body[f];
      if (!Number.isInteger(n) || n < 0) return { ok: false, detail: `Invalid metrics field ${f}` };
      values[f] = n;
    }
    for (const f of AMOUNTS) {
      const n = Number(body[f]);
      if (!Number.isFinite(n) || n < 0) return { ok: false, detail: `Invalid metrics field ${f}` };
      values[f] = n;
    }
    return { ok: true, values };
  } catch (err) {
    return { ok: false, detail: err.name === 'TimeoutError' ? 'Metrics request timed out' : 'Company API is not reachable' };
  }
}

async function refreshCompany(row) {
  const health = await provisioning.probeHealth(row);
  if (health.ok !== null) await provisioning.recordHealth(row.id, health);

  let metrics = { ok: false, detail: health.detail };
  if (health.ok) metrics = await fetchMetrics(row);

  if (metrics.ok) {
    const cols = [...FIELDS, ...AMOUNTS];
    await pool.query(
      `INSERT INTO metrics_snapshots (company_id, ${cols.join(', ')})
       VALUES ($1, ${cols.map((_, i) => `$${i + 2}`).join(', ')})`,
      [row.id, ...cols.map((c) => metrics.values[c])]);
    await pool.query('UPDATE companies SET last_metrics_at = NOW(), last_metrics_error = NULL WHERE id = $1', [row.id]);
  } else if (row.api_url) {
    await pool.query('UPDATE companies SET last_metrics_error = $2 WHERE id = $1', [row.id, String(metrics.detail).slice(0, 200)]);
  }
  return { id: row.id, name: row.name, health_ok: health.ok, health_detail: health.detail, metrics_ok: metrics.ok, metrics_detail: metrics.ok ? 'Updated' : metrics.detail };
}

// Refreshes every company that has an API registered, in parallel.
async function refreshAll() {
  const rows = (await pool.query('SELECT * FROM companies WHERE api_url IS NOT NULL ORDER BY created_at')).rows;
  const results = await Promise.all(rows.map((r) => refreshCompany(r).catch((err) => ({
    id: r.id, name: r.name, health_ok: false, health_detail: 'Refresh failed', metrics_ok: false, metrics_detail: err.message.slice(0, 200),
  }))));
  return results;
}

module.exports = { refreshAll, refreshCompany };
