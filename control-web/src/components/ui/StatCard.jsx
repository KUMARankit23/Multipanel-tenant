export default function StatCard({
  label,
  subLabel,
  value,
  icon,
  variant = 'blue',
  delta,
  deltaType = 'positive', // 'positive' | 'warning' | 'negative' | 'neutral'
  footerLeft,
  footerRight,
}) {
  const VARIANTS = {
    blue: {
      bar: 'bg-blue-600',
      iconBox: 'bg-blue-100 text-blue-700',
    },
    warning: {
      bar: 'bg-warning-text',
      iconBox: 'bg-warning-fill text-warning-text',
    },
    success: {
      bar: 'bg-success-text',
      iconBox: 'bg-success-fill text-success-text',
    },
    danger: {
      bar: 'bg-danger-text',
      iconBox: 'bg-danger-fill text-danger-text',
    },
  };

  const DELTA_STYLES = {
    positive: 'bg-success-fill text-success-text',
    warning: 'bg-warning-fill text-warning-text',
    negative: 'bg-danger-fill text-danger-text',
    neutral: 'bg-grey-100 text-grey-600',
  };

  const current = VARIANTS[variant] || VARIANTS.blue;

  return (
    <div className="bg-surface-white p-space-md lg:p-space-lg rounded-xl shadow-sm border border-grey-300/80 relative overflow-hidden flex flex-col justify-between hover:shadow-md transition-shadow">
      <div className={`absolute top-0 left-0 right-0 h-1 ${current.bar}`} />
      
      <div className="flex items-start justify-between">
        <div className="flex flex-col">
          <span className="font-label-meta text-label-meta text-grey-600 uppercase tracking-wider">{label}</span>
          {subLabel && <span className="font-body-dense text-body-dense text-grey-600 mt-0.5">{subLabel}</span>}
        </div>
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${current.iconBox}`}>
          <span className="material-symbols-outlined text-[20px]">{icon}</span>
        </div>
      </div>

      <div className="mt-4 flex items-baseline justify-between gap-2">
        <span className="font-display-kpi text-display-kpi text-ink-900 font-bold tracking-tight">
          {typeof value === 'number' ? value.toLocaleString() : (value ?? '—')}
        </span>
        {delta && (
          <span className={`inline-flex items-center font-table-cell-bold text-table-cell-bold px-2 py-0.5 rounded text-[12px] ${DELTA_STYLES[deltaType]}`}>
            {delta}
          </span>
        )}
      </div>

      {(footerLeft || footerRight) && (
        <div className="mt-3 pt-2 bg-grey-100/70 rounded p-1.5 flex items-center justify-between text-grey-600 font-label-meta text-[11px] uppercase tracking-wide">
          <span>{footerLeft}</span>
          <span className="font-table-cell-bold text-ink-900">{footerRight}</span>
        </div>
      )}
    </div>
  );
}
