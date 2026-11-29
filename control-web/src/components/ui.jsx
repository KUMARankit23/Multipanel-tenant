// The company portal's UI kit. Every page is built from these pieces so spacing, colour, focus states
// and wording stay consistent for HR and employees alike.
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { initials, statusMeta } from '../lib/format';

const cx = (...c) => c.filter(Boolean).join(' ');

export function Icon({ name, className = '', filled = false, ...rest }) {
  return (
    <span aria-hidden="true" className={cx('material-symbols-outlined select-none', className)}
      style={filled ? { fontVariationSettings: "'FILL' 1" } : undefined} {...rest}>{name}</span>
  );
}

// ---------------------------------------------------------------- buttons
const BTN_VARIANT = {
  primary: 'bg-blue-700 text-white hover:bg-navy-900 shadow-sm',
  secondary: 'bg-white text-ink-900 border border-grey-300 hover:bg-grey-50 hover:border-grey-400',
  outline: 'bg-white text-blue-700 border border-blue-700/40 hover:bg-blue-50',
  ghost: 'text-ink-700 hover:bg-grey-100',
  danger: 'bg-danger-text text-white hover:bg-red-800 shadow-sm',
  'danger-outline': 'bg-white text-danger-text border border-danger-text/40 hover:bg-danger-fill',
  success: 'bg-success-text text-white hover:bg-green-800 shadow-sm',
};
const BTN_SIZE = { sm: 'h-8 px-3 text-xs gap-1.5', md: 'h-10 px-4 text-sm gap-2', lg: 'h-11 px-5 text-sm gap-2' };

export function Button({ variant = 'primary', size = 'md', icon, iconRight, loading, disabled, className, children, to, href, type = 'button', ...rest }) {
  const cls = cx('inline-flex items-center justify-center rounded-lg font-semibold whitespace-nowrap transition-colors',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2',
    'disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer', BTN_VARIANT[variant], BTN_SIZE[size], className);
  const content = (
    <>
      {loading ? <Spinner size="sm" className="border-current border-t-transparent" /> : icon && <Icon name={icon} className="text-[18px]" />}
      {children}
      {iconRight && !loading && <Icon name={iconRight} className="text-[18px]" />}
    </>
  );
  if (to) return <Link to={to} className={cls} {...rest}>{content}</Link>;
  if (href) return <a href={href} className={cls} {...rest}>{content}</a>;
  return <button type={type} className={cls} disabled={disabled || loading} {...rest}>{content}</button>;
}

export function IconButton({ icon, label, className, ...rest }) {
  return (
    <button type="button" aria-label={label} title={label}
      className={cx('w-9 h-9 inline-flex items-center justify-center rounded-lg text-ink-700 hover:bg-grey-100 cursor-pointer',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600', className)} {...rest}>
      <Icon name={icon} className="text-[20px]" />
    </button>
  );
}

// ---------------------------------------------------------------- layout
export function Page({ children, width = 'max-w-7xl', className }) {
  return <div className={cx('mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6', width, className)}>{children}</div>;
}

export function PageHeader({ eyebrow, title, subtitle, actions, back, children }) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="flex items-start gap-3 min-w-0">
        {back && (
          <Link to={back} aria-label="Back" className="mt-1 w-9 h-9 shrink-0 rounded-lg border border-grey-300 bg-white flex items-center justify-center hover:bg-grey-50">
            <Icon name="arrow_back" className="text-[20px]" />
          </Link>
        )}
        <div className="min-w-0">
          {eyebrow && <div className="text-[11px] font-semibold uppercase tracking-wider text-grey-600 mb-1">{eyebrow}</div>}
          <h1 className="text-2xl font-semibold tracking-tight text-ink-900 break-words">{title}</h1>
          {subtitle && <p className="text-sm text-grey-600 mt-1 max-w-3xl">{subtitle}</p>}
          {children}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function Card({ children, className, padded = true, tone, ...rest }) {
  const border = { action: 'border-blue-600/40 ring-1 ring-blue-600/10', danger: 'border-danger-text/30', success: 'border-success-text/30', warning: 'border-warning-text/30' }[tone] || 'border-grey-300';
  return <section className={cx('relative min-w-0 bg-white rounded-xl border shadow-[0_1px_2px_rgba(16,24,40,0.04)]', border, padded && 'p-5', className)} {...rest}>{children}</section>;
}

export function CardHeader({ title, subtitle, icon, action, className }) {
  return (
    <div className={cx('flex items-start justify-between gap-3 mb-4', className)}>
      <div className="flex items-start gap-3 min-w-0">
        {icon && <span className="w-9 h-9 shrink-0 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center"><Icon name={icon} className="text-[20px]" /></span>}
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-ink-900">{title}</h2>
          {subtitle && <p className="text-xs text-grey-600 mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

// ---------------------------------------------------------------- badges
const TONE = {
  neutral: 'bg-grey-100 text-grey-700 ring-grey-300',
  info: 'bg-info-fill text-info-text ring-info-text/20',
  success: 'bg-success-fill text-success-text ring-success-text/20',
  warning: 'bg-warning-fill text-warning-text ring-warning-text/20',
  danger: 'bg-danger-fill text-danger-text ring-danger-text/20',
  brand: 'bg-blue-50 text-blue-700 ring-blue-700/20',
};

export function Badge({ tone = 'neutral', icon, children, className }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset whitespace-nowrap', TONE[tone], className)}>
      {icon && <Icon name={icon} className="text-[14px]" />}{children}
    </span>
  );
}

export function StatusBadge({ status, label }) {
  const m = statusMeta(status);
  return <Badge tone={m.tone} icon={m.icon}>{label || m.label}</Badge>;
}

// ---------------------------------------------------------------- KPI tiles
const KPI_ICON = { brand: 'bg-blue-50 text-blue-700', success: 'bg-success-fill text-success-text', warning: 'bg-warning-fill text-warning-text', danger: 'bg-danger-fill text-danger-text', neutral: 'bg-grey-100 text-grey-700' };

export function Kpi({ label, value, hint, icon, tone = 'brand', to, emphasis }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-grey-600">{label}</span>
        {icon && <span className={cx('w-8 h-8 rounded-lg flex items-center justify-center shrink-0', KPI_ICON[tone])}><Icon name={icon} className="text-[18px]" /></span>}
      </div>
      <div className={cx('mt-2 text-[28px] leading-9 font-semibold tracking-tight tabular-nums', emphasis ? 'text-danger-text' : 'text-ink-900')}>{value}</div>
      {hint && <div className="text-xs text-grey-600 mt-1">{hint}</div>}
    </>
  );
  const cls = 'block bg-white rounded-xl border border-grey-300 p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]';
  return to
    ? <Link to={to} className={cx(cls, 'hover:border-blue-600/50 hover:shadow-md transition-all no-underline text-inherit')}>{body}</Link>
    : <div className={cls}>{body}</div>;
}

// ---------------------------------------------------------------- feedback
export function Spinner({ size = 'md', className }) {
  const s = { sm: 'w-4 h-4 border-2', md: 'w-6 h-6 border-2', lg: 'w-9 h-9 border-[3px]' }[size];
  return <span role="status" aria-label="Loading" className={cx('inline-block rounded-full animate-spin border-blue-700 border-t-transparent', s, className)} />;
}

export function PageLoading({ label = 'Loading' }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 gap-3 text-grey-600">
      <Spinner size="lg" />
      <span className="text-sm">{label}…</span>
    </div>
  );
}

export function SkeletonRows({ rows = 5, cols = 5 }) {
  return (
    <div className="divide-y divide-grey-200" aria-hidden="true">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex gap-4 px-4 py-4">
          {Array.from({ length: cols }).map((__, c) => <div key={c} className="h-3.5 flex-1 rounded bg-grey-100 animate-pulse" />)}
        </div>
      ))}
    </div>
  );
}

const ALERT_ICON = { info: 'info', success: 'check_circle', warning: 'warning', danger: 'error' };
export function Alert({ tone = 'info', title, children, onClose, action, className }) {
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'}
      className={cx('flex items-start gap-3 rounded-lg px-4 py-3 text-sm ring-1 ring-inset', TONE[tone], className)}>
      <Icon name={ALERT_ICON[tone]} className="text-[20px] mt-px" filled />
      <div className="flex-1 min-w-0">
        {title && <div className="font-semibold">{title}</div>}
        {children && <div className={cx(title && 'mt-0.5', 'text-[13px] leading-5 break-words')}>{children}</div>}
      </div>
      {action}
      {onClose && <button type="button" onClick={onClose} aria-label="Dismiss" className="opacity-70 hover:opacity-100 cursor-pointer"><Icon name="close" className="text-[18px]" /></button>}
    </div>
  );
}

export function EmptyState({ icon = 'inbox', title, body, action, compact }) {
  return (
    <div className={cx('flex flex-col items-center text-center px-6', compact ? 'py-8' : 'py-16')}>
      <span className="w-12 h-12 rounded-full bg-grey-100 text-grey-500 flex items-center justify-center mb-3"><Icon name={icon} className="text-[26px]" /></span>
      <div className="text-sm font-semibold text-ink-900">{title}</div>
      {body && <p className="text-sm text-grey-600 mt-1 max-w-sm">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <EmptyState icon="cloud_off" title="Could not load this page" body={message}
      action={onRetry && <Button variant="secondary" icon="refresh" onClick={onRetry}>Try again</Button>} />
  );
}

// ---------------------------------------------------------------- forms
const inputBase = 'w-full rounded-lg border bg-white px-3 text-sm text-ink-900 placeholder:text-grey-500 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600 disabled:bg-grey-50 disabled:text-grey-600';
export const inputCls = (error) => cx(inputBase, 'h-10', error ? 'border-danger-text' : 'border-grey-300 hover:border-grey-400');

export function Field({ label, hint, error, required, children, className, htmlFor }) {
  return (
    <div className={className}>
      {label && <label htmlFor={htmlFor} className="block text-[13px] font-medium text-ink-900 mb-1.5">{label}{required && <span className="text-danger-text"> *</span>}</label>}
      {children}
      {error ? <p role="alert" className="text-xs text-danger-text mt-1.5 flex items-center gap-1"><Icon name="error" className="text-[14px]" />{error}</p>
        : hint && <p className="text-xs text-grey-600 mt-1.5">{hint}</p>}
    </div>
  );
}

// Text/number/date input with its label wired up.
export function TextField({ label, hint, error, required, className, prefix, ...props }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} required={required} className={className} htmlFor={id}>
      <div className="relative">
        {prefix && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-grey-600 pointer-events-none">{prefix}</span>}
        <input id={id} required={required} aria-invalid={!!error} className={cx(inputCls(error), prefix && 'pl-7')} {...props} />
      </div>
    </Field>
  );
}

export function TextArea({ label, hint, error, required, className, rows = 3, ...props }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} required={required} className={className} htmlFor={id}>
      <textarea id={id} rows={rows} required={required} aria-invalid={!!error} className={cx(inputBase, 'py-2', error ? 'border-danger-text' : 'border-grey-300')} {...props} />
    </Field>
  );
}

export function SelectField({ label, hint, error, required, className, options, placeholder, ...props }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} required={required} className={className} htmlFor={id}>
      <select id={id} required={required} className={cx(inputCls(error), 'pr-8 cursor-pointer')} {...props}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o} value={o}>{o}</option>))}
      </select>
    </Field>
  );
}

export function PasswordField({ label = 'Password', className, hint, error, ...props }) {
  const [show, setShow] = useState(false);
  const id = useId();
  return (
    <Field label={label} htmlFor={id} required={props.required} hint={hint} error={error} className={className}>
      <div className="relative">
        <input id={id} type={show ? 'text' : 'password'} aria-invalid={!!error} {...props} className={cx(inputCls(error), 'pr-10')} />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}
          className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-grey-600 hover:text-ink-900 cursor-pointer">
          <Icon name={show ? 'visibility_off' : 'visibility'} className="text-[18px]" />
        </button>
      </div>
    </Field>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search', className, ...rest }) {
  return (
    <div className={cx('relative', className)}>
      <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-grey-500 pointer-events-none" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        className={cx(inputCls(), 'pl-9')} {...rest} />
    </div>
  );
}

// ---------------------------------------------------------------- data display
export function Tabs({ tabs, value, onChange, className }) {
  return (
    <div role="tablist" className={cx('flex gap-1 overflow-x-auto -mx-1 px-1 pb-px', className)}>
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button key={t.id} role="tab" aria-selected={active} type="button" onClick={() => onChange(t.id)}
            className={cx('inline-flex items-center gap-2 h-9 px-3 rounded-lg text-sm whitespace-nowrap transition-colors cursor-pointer',
              active ? 'bg-blue-700 text-white font-semibold shadow-sm' : 'text-ink-700 hover:bg-grey-100')}>
            {t.label}
            {t.count !== undefined && t.count !== null && (
              <span className={cx('min-w-5 h-5 px-1.5 rounded-full text-[11px] font-semibold flex items-center justify-center tabular-nums',
                active ? 'bg-white/20 text-white' : t.alert && Number(t.count) > 0 ? 'bg-danger-fill text-danger-text' : 'bg-grey-100 text-grey-700')}>{t.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Pagination({ page, pageSize, total, onChange, noun = 'results' }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-grey-200 text-sm text-grey-600">
      <span>Showing <b className="text-ink-900 tabular-nums">{from}–{to}</b> of <b className="text-ink-900 tabular-nums">{total.toLocaleString('en-IN')}</b> {noun}</span>
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" icon="chevron_left" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</Button>
        <span className="tabular-nums px-1">Page {page} of {pages}</span>
        <Button variant="secondary" size="sm" iconRight="chevron_right" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</Button>
      </div>
    </div>
  );
}

// Table helpers: <table className={table.base}> <th className={table.th}> <td className={table.td}>
export const table = {
  wrap: 'relative overflow-x-auto', // relative: keeps absolutely positioned cell content (sr-only labels, menus) inside the scroll box
  base: 'w-full text-left text-sm border-collapse',
  thead: 'bg-grey-50 border-b border-grey-200',
  th: 'px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-grey-600 whitespace-nowrap',
  tr: 'border-b border-grey-200 last:border-0 hover:bg-blue-50/40 transition-colors',
  td: 'px-4 py-3 align-middle text-ink-900',
};

export function Avatar({ name, size = 'md', tone = 'brand' }) {
  const s = { sm: 'w-7 h-7 text-[10px]', md: 'w-9 h-9 text-xs', lg: 'w-12 h-12 text-base' }[size];
  const t = tone === 'dark' ? 'bg-navy-900 text-white' : 'bg-blue-50 text-blue-700';
  return <span aria-hidden="true" className={cx('rounded-full flex items-center justify-center font-semibold shrink-0', s, t)}>{initials(name)}</span>;
}

// Definition list: [[label, value], ...]
export function Facts({ items, cols = 2, className }) {
  const grid = { 1: 'sm:grid-cols-1', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' }[cols];
  return (
    <dl className={cx('grid grid-cols-1 gap-x-6 gap-y-4', grid, className)}>
      {items.filter(Boolean).map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs text-grey-600">{k}</dt>
          <dd className="text-sm font-medium text-ink-900 mt-0.5 break-words">{v === null || v === undefined || v === '' ? '—' : v}</dd>
        </div>
      ))}
    </dl>
  );
}

// ---------------------------------------------------------------- modal
export function Modal({ open = true, title, subtitle, onClose, children, footer, size = 'md', dismissable = true }) {
  const panel = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.activeElement;
    const onKey = (e) => { if (e.key === 'Escape' && dismissable) onClose?.(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    // Focus the first field (or the panel) so keyboard users land inside the dialog.
    setTimeout(() => (panel.current?.querySelector('input:not([type=hidden]),select,textarea') || panel.current)?.focus(), 0);
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [open, onClose, dismissable]);
  if (!open) return null;
  const w = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }[size];
  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-navy-950/50 backdrop-blur-[2px]"
      onMouseDown={(e) => { if (e.target === e.currentTarget && dismissable) onClose?.(); }}>
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
        className={cx('w-full bg-white sm:rounded-xl rounded-t-2xl shadow-2xl flex flex-col max-h-[92vh] outline-none', w)}>
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-grey-200">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-ink-900">{title}</h2>
            {subtitle && <p className="text-xs text-grey-600 mt-0.5">{subtitle}</p>}
          </div>
          {dismissable && <IconButton icon="close" label="Close" onClick={onClose} className="-mr-2 -mt-1" />}
        </div>
        <div className="px-5 py-4 overflow-y-auto">{children}</div>
        {footer && <div className="px-5 py-3 border-t border-grey-200 bg-grey-50 sm:rounded-b-xl flex flex-col-reverse sm:flex-row sm:justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- confirm dialog (replaces window.confirm)
const ConfirmCtx = createContext(null);

// const confirm = useConfirm();
// if (await confirm({ title, body, confirmLabel, tone: 'danger' })) ...
// With reason: const r = await confirm({ ..., reason: { label, required: true, min: 5 } }); if (r) use(r.reason)
export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null);
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);

  const confirm = useCallback((opts) => new Promise((resolve) => {
    setReason(''); setTouched(false);
    setState({ ...opts, resolve });
  }), []);

  const close = (value) => { state?.resolve(value); setState(null); };
  const r = state?.reason;
  const reasonError = r && r.required && reason.trim().length < (r.min || 1) ? `Please enter at least ${r.min || 1} characters` : '';

  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      {state && (
        <Modal title={state.title} onClose={() => close(false)} size="sm"
          footer={<>
            <Button variant="secondary" onClick={() => close(false)}>{state.cancelLabel || 'Cancel'}</Button>
            <Button variant={state.tone === 'danger' ? 'danger' : state.tone === 'success' ? 'success' : 'primary'}
              onClick={() => { setTouched(true); if (reasonError) return; close(r ? { reason: reason.trim() } : true); }}>
              {state.confirmLabel || 'Confirm'}
            </Button>
          </>}>
          <form onSubmit={(e) => { e.preventDefault(); setTouched(true); if (!reasonError) close(r ? { reason: reason.trim() } : true); }} className="space-y-4">
            {state.body && <div className="text-sm text-ink-700 leading-6">{state.body}</div>}
            {r && <TextArea label={r.label || 'Reason'} required={r.required} rows={3} maxLength={r.max || 2000} value={reason}
              onChange={(e) => setReason(e.target.value)} placeholder={r.placeholder} hint={r.hint} error={touched ? reasonError : ''} />}
          </form>
        </Modal>
      )}
    </ConfirmCtx.Provider>
  );
}

export const useConfirm = () => useContext(ConfirmCtx);

// ---------------------------------------------------------------- toasts
const ToastCtx = createContext(null);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const remove = useCallback((id) => setItems((xs) => xs.filter((x) => x.id !== id)), []);
  const push = useCallback((tone, text) => {
    const id = Math.random().toString(36).slice(2);
    setItems((xs) => [...xs.slice(-3), { id, tone, text }]);
    setTimeout(() => remove(id), tone === 'danger' ? 7000 : 4500);
  }, [remove]);
  const api = useRef({ success: (t) => push('success', t), error: (t) => push('danger', t), info: (t) => push('info', t) });
  return (
    <ToastCtx.Provider value={api.current}>
      {children}
      <div aria-live="polite" className="fixed z-[110] bottom-4 right-4 left-4 sm:left-auto sm:w-96 flex flex-col gap-2 pointer-events-none">
        {items.map((t) => (
          <div key={t.id} className="pointer-events-auto shadow-lg rounded-lg bg-white animate-slide-up-fade">
            <Alert tone={t.tone} onClose={() => remove(t.id)}>{t.text}</Alert>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);

// Copy-to-clipboard button with feedback.
export function CopyButton({ text, label = 'Copy' }) {
  const [done, setDone] = useState(false);
  return (
    <Button variant="secondary" size="sm" icon={done ? 'check' : 'content_copy'}
      onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); } catch { /* user can select the text */ } }}>
      {done ? 'Copied' : label}
    </Button>
  );
}

// Triggers a browser download for an in-memory string or blob.
export function downloadBlob(name, data, type = 'text/csv') {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
