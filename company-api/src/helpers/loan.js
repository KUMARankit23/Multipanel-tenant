// Loan arithmetic and company-policy checks. Pure functions: no database, no clock.
// All money maths is done in integer paise so installments always add up exactly.

const toPaise = (rupees) => Math.round(Number(rupees) * 100);
const toRupees = (paise) => paise / 100;

// Equated monthly installment on a reducing balance. Returns paise.
function emiPaise(principalRupees, annualRatePercent, months) {
  const P = toPaise(principalRupees);
  const r = Number(annualRatePercent) / 12 / 100;
  if (!(months >= 1)) throw new Error('months must be at least 1');
  if (r === 0) return Math.round(P / months);
  const f = Math.pow(1 + r, months);
  return Math.round((P * r * f) / (f - 1));
}

const monthlyEmi = (principal, annualRatePercent, months) => toRupees(emiPaise(principal, annualRatePercent, months));

// Adds whole months to a 'YYYY-MM-DD' date, clamping to the end of shorter months (31 Jan + 1 month = 28/29 Feb).
function addMonths(dateStr, months) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const index = (m - 1) + months;
  const year = y + Math.floor(index / 12);
  const month = ((index % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = Math.min(d, lastDay);
  return `${String(year).padStart(4, '0')}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// Full amortisation schedule. The last installment clears the remaining balance exactly.
function buildSchedule({ principal, annualRatePercent, months, firstDueDate }) {
  const r = Number(annualRatePercent) / 12 / 100;
  const emi = emiPaise(principal, annualRatePercent, months);
  let balance = toPaise(principal);
  const rows = [];
  for (let n = 1; n <= months; n++) {
    const interest = Math.round(balance * r);
    const principalPart = n === months ? balance : Math.min(balance, emi - interest);
    balance -= principalPart;
    rows.push({
      installment_number: n,
      due_date: addMonths(firstDueDate, n - 1),
      principal_amount: toRupees(principalPart),
      interest_amount: toRupees(interest),
      total_amount: toRupees(principalPart + interest)
    });
  }
  return rows;
}

// Checks a request against the company's loan policy (any NULL rule is not applied).
// `monthlySalary` is the salary HR has on record for the employee.
function policyProblems(policy, { amount, tenureMonths, monthlySalary }) {
  const out = [];
  const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
  const p = policy || {};

  if (p.min_amount != null && amount != null && Number(amount) < Number(p.min_amount)) {
    out.push({ field: 'loan_amount', message: `The minimum loan amount is ${inr(p.min_amount)}` });
  }
  if (p.max_amount != null && amount != null && Number(amount) > Number(p.max_amount)) {
    out.push({ field: 'loan_amount', message: `The maximum loan amount is ${inr(p.max_amount)}` });
  }
  if (p.salary_multiple != null && amount != null) {
    if (!monthlySalary) {
      out.push({ field: 'loan_amount', message: 'Your monthly salary is not on record, so your eligible amount cannot be checked. Ask your HR team to add it.' });
    } else {
      const cap = Number(p.salary_multiple) * Number(monthlySalary);
      if (Number(amount) > cap) out.push({ field: 'loan_amount', message: `Your maximum eligible amount is ${inr(cap)} (${p.salary_multiple} × your monthly salary)` });
    }
  }
  if (p.max_tenure_months != null && tenureMonths != null && Number(tenureMonths) > Number(p.max_tenure_months)) {
    out.push({ field: 'loan_tenure_months', message: `The maximum tenure is ${p.max_tenure_months} months` });
  }
  return out;
}

// The most an employee may borrow under the policy right now, or null when no rule limits it.
function maxEligibleAmount(policy, monthlySalary) {
  const p = policy || {};
  const caps = [];
  if (p.max_amount != null) caps.push(Number(p.max_amount));
  if (p.salary_multiple != null && monthlySalary) caps.push(Number(p.salary_multiple) * Number(monthlySalary));
  return caps.length ? Math.min(...caps) : null;
}

// Advisory affordability figure for HR: (new EMI + existing obligations) as a percentage of declared income.
function emiToIncomePercent({ emi, obligations, income }) {
  if (!income || Number(income) <= 0 || emi == null) return null;
  return Math.round(((Number(emi) + Number(obligations || 0)) / Number(income)) * 1000) / 10;
}

module.exports = { monthlyEmi, emiPaise, buildSchedule, addMonths, policyProblems, maxEligibleAmount, emiToIncomePercent, toPaise, toRupees };
