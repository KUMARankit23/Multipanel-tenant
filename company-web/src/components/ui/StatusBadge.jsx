export default function StatusBadge({ status, label, size = 'sm' }) {
  const norm = (status || '').toLowerCase();
  
  const STYLES = {
    active: {
      bg: 'bg-success-fill',
      text: 'text-success-text',
      dot: 'bg-success-text',
      label: 'Active',
    },
    approved: {
      bg: 'bg-success-fill',
      text: 'text-success-text',
      dot: 'bg-success-text',
      label: 'Approved',
    },
    healthy: {
      bg: 'bg-success-fill',
      text: 'text-success-text',
      dot: 'bg-success-text',
      label: 'Healthy',
    },
    pending: {
      bg: 'bg-warning-fill',
      text: 'text-warning-text',
      dot: 'bg-warning-text',
      label: 'Pending',
    },
    under_review: {
      bg: 'bg-warning-fill',
      text: 'text-warning-text',
      dot: 'bg-warning-text',
      label: 'Under Review',
    },
    degraded: {
      bg: 'bg-warning-fill',
      text: 'text-warning-text',
      dot: 'bg-warning-text',
      label: 'Degraded',
    },
    suspended: {
      bg: 'bg-danger-fill',
      text: 'text-danger-text',
      dot: 'bg-danger-text',
      label: 'Suspended',
    },
    rejected: {
      bg: 'bg-danger-fill',
      text: 'text-danger-text',
      dot: 'bg-danger-text',
      label: 'Rejected',
    },
    critical: {
      bg: 'bg-danger-fill',
      text: 'text-danger-text',
      dot: 'bg-danger-text',
      label: 'Critical',
    },
    draft: {
      bg: 'bg-blue-100',
      text: 'text-info-text',
      dot: 'bg-info-text',
      label: 'Draft',
    },
  };

  const current = STYLES[norm] || {
    bg: 'bg-grey-100',
    text: 'text-grey-600',
    dot: 'bg-grey-600',
    label: status || 'Unknown',
  };

  const displayText = label || current.label;

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider ${current.bg} ${current.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${current.dot} ${norm === 'active' || norm === 'degraded' ? 'animate-pulse' : ''}`} />
      <span>{displayText}</span>
    </span>
  );
}
