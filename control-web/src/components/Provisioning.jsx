import { Alert, CopyButton, Icon } from './ui';
import { PROVISIONING_STEPS } from '../lib/companies';

// Where provisioning stands, step by step, with what to do next.
export function ProvisioningSteps({ company }) {
  const status = company.provisioning_status;
  const at = PROVISIONING_STEPS.findIndex(([k]) => k === company.provisioning_step);
  const complete = status === 'complete';
  return (
    <ol className="space-y-2.5">
      {PROVISIONING_STEPS.map(([key, label], i) => {
        // provisioning_step is the last step that completed.
        const done = complete || i <= at;
        const failedHere = status === 'failed' && i === at + 1;
        const waiting = status === 'awaiting_api' && key === 'verify';
        return (
          <li key={key} className="flex items-center gap-3 text-sm">
            <span className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${done ? 'bg-success-text text-white' : failedHere ? 'bg-danger-text text-white' : waiting ? 'bg-warning-fill text-warning-text ring-1 ring-warning-text/30' : 'bg-grey-100 text-grey-500 ring-1 ring-grey-300'}`}>
              <Icon name={done ? 'check' : failedHere ? 'close' : waiting ? 'hourglass_top' : 'radio_button_unchecked'} className="text-[15px]" />
            </span>
            <span className={done ? 'text-ink-900' : failedHere ? 'text-danger-text font-medium' : waiting ? 'text-warning-text font-medium' : 'text-grey-600'}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function StartCommand({ company }) {
  if (!company?.next_action && company?.provisioning_status !== 'awaiting_api') return null;
  const m = /npm run start:company -- (\S+)/.exec(company.next_action || '');
  if (!m) return company.next_action ? <Alert tone="warning">{company.next_action}</Alert> : null;
  const cmd = `cd company-api && npm run start:company -- ${m[1]}`;
  return (
    <div className="space-y-2">
      <div className="text-sm text-ink-700">Start the company's API on the server, then select <b>Verify</b>:</div>
      <div className="flex items-center gap-2 rounded-lg bg-navy-950 text-white px-3 py-2.5">
        <code className="flex-1 min-w-0 overflow-x-auto text-xs font-mono whitespace-nowrap">{cmd}</code>
        <CopyButton text={cmd} label="Copy" />
      </div>
    </div>
  );
}

export function OneTimeCredentials({ admin, loginUrl }) {
  if (!admin) return null;
  const text = `Sign-in page: ${loginUrl}\nEmail: ${admin.email}\nTemporary password: ${admin.temporary_password}`;
  return (
    <div className="rounded-xl ring-1 ring-warning-text/30 bg-warning-fill/50 p-4 space-y-3">
      <div className="flex items-center gap-2 text-sm font-semibold text-warning-text"><Icon name="key" className="text-[18px]" />First HR administrator — shown only once</div>
      <dl className="grid grid-cols-[8rem_1fr] gap-y-1.5 text-sm">
        <dt className="text-grey-700">Email</dt><dd className="font-medium break-all">{admin.email}</dd>
        <dt className="text-grey-700">Temporary password</dt><dd className="font-mono font-semibold select-all">{admin.temporary_password}</dd>
      </dl>
      <div className="flex flex-wrap items-center gap-3"><CopyButton text={text} label="Copy sign-in details" /><span className="text-xs text-grey-700">They must choose their own password at first sign-in.</span></div>
    </div>
  );
}
