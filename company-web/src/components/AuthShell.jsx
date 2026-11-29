import { Icon } from './ui';
import { companyName } from '../lib/session';

// Layout for the signed-out pages (sign in, register, invitation, password reset/change).
// The left panel describes how the programme actually works — no rates, speeds or offers are promised,
// because those are decided by each employer.
const POINTS = [
  { icon: 'edit_document', title: 'Apply online', body: 'A guided application with document upload. Save a draft and finish it later.' },
  { icon: 'fact_check', title: 'Reviewed by your HR team', body: 'Your employer checks every request against its loan policy and records any offer.' },
  { icon: 'timeline', title: 'Track every step', body: 'See the status, notes from HR, your offer and your repayment schedule in one place.' },
  { icon: 'lock', title: 'Private to your company', body: 'Each company runs in its own isolated environment. Other companies never see your data.' },
];

export default function AuthShell({ title, subtitle, children, footer, wide }) {
  return (
    <div className="min-h-screen flex bg-white">
      <aside className="hidden lg:flex w-[44%] max-w-[620px] flex-col justify-between bg-navy-950 text-white p-12 relative overflow-hidden">
        <div aria-hidden="true" className="absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '28px 28px' }} />
        <div aria-hidden="true" className="absolute -right-32 -bottom-32 w-[28rem] h-[28rem] rounded-full bg-blue-700/40 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-blue-700 flex items-center justify-center shadow-lg"><Icon name="account_balance" className="text-[22px]" /></span>
          <div>
            <div className="font-semibold leading-tight">{companyName()}</div>
            <div className="text-xs text-white/60">Employee loan programme</div>
          </div>
        </div>
        <div className="relative">
          <h2 className="text-3xl font-semibold tracking-tight leading-tight max-w-md">Borrow through your employer, with every step in view.</h2>
          <ul className="mt-8 space-y-5 max-w-md">
            {POINTS.map((p) => (
              <li key={p.title} className="flex gap-4">
                <span className="w-9 h-9 rounded-lg bg-white/10 ring-1 ring-white/15 flex items-center justify-center shrink-0"><Icon name={p.icon} className="text-[20px]" /></span>
                <div>
                  <div className="text-sm font-semibold">{p.title}</div>
                  <div className="text-sm text-white/65 mt-0.5 leading-relaxed">{p.body}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="relative text-xs text-white/45">Loan amounts, rates and terms are set by your employer's loan policy.</div>
      </aside>

      <main className="flex-1 flex flex-col">
        <div className="lg:hidden flex items-center gap-2.5 px-6 h-16 border-b border-grey-200">
          <span className="w-8 h-8 rounded-lg bg-blue-700 text-white flex items-center justify-center"><Icon name="account_balance" className="text-[18px]" /></span>
          <span className="font-semibold text-ink-900">{companyName()}</span>
        </div>
        <div className="flex-1 flex items-center justify-center px-6 py-10">
          <div className={`w-full ${wide ? 'max-w-lg' : 'max-w-sm'} animate-slide-up-fade`}>
            <h1 className="text-2xl font-semibold tracking-tight text-ink-900">{title}</h1>
            {subtitle && <p className="text-sm text-grey-600 mt-1.5">{subtitle}</p>}
            <div className="mt-7">{children}</div>
            {footer && <div className="mt-8 pt-6 border-t border-grey-200 text-sm text-grey-600 space-y-2">{footer}</div>}
          </div>
        </div>
      </main>
    </div>
  );
}
