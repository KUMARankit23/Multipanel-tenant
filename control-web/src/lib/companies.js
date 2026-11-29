// One place that turns a company row (status + provisioning state + last health check) into a label.

export function companyState(c) {
  if (c.status === 'suspended') return { label: 'Suspended', tone: 'danger', icon: 'block' };
  if (c.provisioning_status === 'failed') return { label: 'Provisioning failed', tone: 'danger', icon: 'error' };
  if (c.provisioning_status === 'awaiting_api') return { label: 'Awaiting API', tone: 'warning', icon: 'hourglass_top' };
  if (['pending', 'running'].includes(c.provisioning_status) || c.status === 'provisioning') return { label: 'Provisioning', tone: 'info', icon: 'sync' };
  if (!c.api_url) return { label: 'Not connected', tone: 'neutral', icon: 'link_off' };
  if (c.last_health_ok === false) return { label: 'API down', tone: 'danger', icon: 'cloud_off' };
  if (c.last_health_ok === true) return { label: 'Live', tone: 'success', icon: 'check_circle' };
  return { label: 'Active · not checked', tone: 'info', icon: 'help' };
}

export const PROVISIONING_STEPS = [
  ['allocate', 'Reserve key and port'],
  ['db_role', 'Create database role'],
  ['database', 'Create isolated database'],
  ['schema', 'Apply schema and migrations'],
  ['admin', 'Create first HR account'],
  ['config', 'Write API configuration'],
  ['verify', 'Verify the API is running'],
];

// Free-text fields from the API are shown as-is; this keeps very long errors readable.
export const short = (s, n = 160) => (s && s.length > n ? `${s.slice(0, n)}…` : s);
