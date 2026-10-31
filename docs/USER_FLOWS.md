# User flows

How each of the three roles moves through the platform, and what the system records at every step.
(Diagrams use Mermaid; GitHub and most Markdown viewers render them.)

> **Nothing here moves money.** There is no bank or lender integration. "Disbursed" and "installment paid" exist only
> because an authorised Corporate HR user *confirmed* that the real-world payment happened and entered its reference.
> The employee sees them only after that confirmation.

## 1. The loan journey

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> submitted: Employee submits (profile, documents, declaration, policy all OK)
    submitted --> under_review: HR starts review
    submitted --> more_information_required: HR asks for information (reason)
    under_review --> more_information_required: HR asks for information (reason)
    more_information_required --> submitted: Employee updates and resubmits
    under_review --> approved: HR approves and records the offer terms
    under_review --> rejected: HR rejects (reason)
    approved --> approved: HR revises the offer terms
    approved --> disbursement_pending: Employee accepts the offer
    disbursement_pending --> disbursed: HR confirms the funds were sent (payment reference)
    disbursed --> completed: HR records the last installment
    approved --> cancelled: HR cancels the offer (reason)
    disbursement_pending --> cancelled: HR cancels the offer (reason)
    submitted --> withdrawn: Employee withdraws
    under_review --> withdrawn: Employee withdraws
    more_information_required --> withdrawn: Employee withdraws
    approved --> withdrawn: Employee declines the offer
    disbursement_pending --> withdrawn: Employee withdraws
    rejected --> [*]
    withdrawn --> [*]
    cancelled --> [*]
    completed --> [*]
```

Every arrow is a dedicated action on the server with its own permission, validation and audit entry. There is no
"set status" endpoint, and an action that is not allowed from the current status is refused with `409`.

## 2. Employee

```mermaid
flowchart TD
    A[Receive invitation link from HR, or self-register] --> B[Set password]
    B --> C{Employment verified by HR?}
    C -- no --> C1[Can prepare drafts, cannot submit]
    C1 --> C
    C -- yes --> D[Profile: phone, address, date of birth, PAN]
    D --> E[Apply: 7-step wizard<br/>personal, employment, loan, financial, documents, declaration, review]
    E --> E1[Limits from the company's loan policy are shown and checked]
    E1 --> F[Submit - reference number LN-YYMM-nnnnn issued]
    F --> G{HR decision}
    G -- needs information --> G1[Update application and resubmit] --> G
    G -- rejected --> Z1[Closed: reason shown]
    G -- approved --> H[Offer: amount, rate, tenure, EMI]
    H --> H1{Accept?}
    H1 -- decline --> Z2[Closed: withdrawn]
    H1 -- accept --> I[Wait for HR to confirm the disbursement]
    I --> J[Disbursed - repayment schedule appears]
    J --> K[Installments recorded as HR receives them; overdue ones are flagged]
    K --> L[Last installment recorded: loan fully repaid]
```

| Step | What the employee does | What happens / is recorded |
|---|---|---|
| Join | Opens the invitation link (or registers) and sets a password | Invitation is single-use, 7 days; self-registered accounts start **unverified** |
| Verify | Waits for HR | `employment_verified` notification when HR confirms |
| Profile | Fills phone, address, date of birth, PAN | Validated; audited as `PROFILE_UPDATED` |
| Apply | Wizard; can save a draft and resume later; uploads salary slip + identity proof | Draft gets its reference number immediately; uploads are signature-checked |
| Submit | Presses submit | Server lists anything missing (`422`); checks verification, completeness and company policy; locks against double-submit |
| Respond | Answers an information request and resubmits | History keeps every round |
| Offer | Reads the approved terms (separate from what was requested) and accepts or declines | `OFFER_ACCEPTED` / `APPLICATION_WITHDRAWN` |
| Repay | Watches the schedule, outstanding principal, next due date | Only recorded installments are shown; "overdue" is computed from the due date |
| Change of mind | Withdraws any time **before disbursement**; discards a draft | Closed with a reason; drafts delete their files |

## 3. Corporate HR

```mermaid
flowchart TD
    A[Sign in] --> B[Set the loan policy: min/max amount, max tenure, salary multiple]
    B --> C[Add employees: create, invite, or import a CSV; verify employment]
    C --> D[Review queue: submitted applications]
    D --> E[Start review - policy check and affordability shown]
    E --> F{Decide}
    F -- more information --> F1[Reason required; employee notified]
    F -- reject --> F2[Reason required; closed]
    F -- approve --> G[Record terms: amount, rate, tenure - EMI calculated]
    G --> G1[Optionally revise terms until the employee accepts]
    G1 --> H[Employee accepts]
    H --> I[Pay the employee outside the platform]
    I --> J[Record disbursement: method, payment reference, date, amount]
    J --> K[Repayment schedule generated from the real principal]
    K --> L[Record each installment received; mark overdue ones missed]
    L --> M[Last installment: loan completed]
    G --> X[Cancel the offer - reason required]
    H --> X
```

| Step | Rule enforced by the server |
|---|---|
| Approve | Needs approved amount (≤ requested) and interest rate; tenure defaults to the requested one; EMI calculated on a reducing balance |
| Revise offer | Only before the employee accepts; employee notified |
| Disburse | Only after acceptance; method + payment reference required (the same reference cannot be reused on another loan); amount ≤ approved; date not in the future and not before acceptance; schedule is generated in one transaction; exactly one of two simultaneous requests wins |
| Record installment | Loan must be disbursed; installments are settled in order; the full installment amount only (no partial payments); not twice; the last one completes the loan |
| Mark missed | Only an unpaid installment that is past its due date; employee notified; it can still be paid later |
| Cancel offer | Only after approval and before disbursement; reason required |
| Collections | `Repayments` page lists overdue / upcoming / missed installments across all loans |
| Reporting | Rates, amounts, **disbursed amount, outstanding principal, collected, overdue**, monthly trend, CSV export |

## 4. Super Admin

```mermaid
flowchart TD
    A[Sign in to the control plane] --> B[Register a company: name, domain, HR admin email]
    B --> C[Provisioning: reserve key and port, create database role and database,<br/>apply schema and migrations, create the first HR login, write the env file]
    C --> D{Succeeded?}
    D -- no --> E[Stored as failed with the step and a safe error] --> F[Retry provisioning - finished steps are skipped] --> C
    D -- yes --> G[Company is awaiting its API; temporary HR password shown once]
    G --> H[Start the company API with the shown command]
    H --> I[Verify: the API must answer /health with the matching company id]
    I --> J[Company becomes active]
    J --> K[Suspend: the company's API refuses every request]
    K --> L[Resume]
    L --> J
```

The Super Admin sees companies, their provisioning and health, the platform audit log and aggregate figures. They do **not**
see individual employees' loans or documents, and cannot approve loans.

## 5. Notifications the employee receives

`employment_verified` · `application_submitted` · `application_under_review` · `application_more_info` ·
`application_approved` (with the terms) · `offer_revised` · `application_rejected` · `offer_accepted` ·
`loan_disbursed` (amount, date, reference, first due date) · `installment_paid` · `installment_missed` ·
`loan_completed` · `application_cancelled` · `application_withdrawn`.

## 6. What is deliberately not part of the flow

* **No money movement, no bank/NBFC calls.** Disbursement and repayment are recorded confirmations (see the note at the top).
* **No loan products, no credit scoring.** Eligibility is only what the company's own policy says; if a rule needs data that is
  missing (for example the salary on record) the screen says so instead of guessing.
* **No automatic late fees or penalty interest**, partial-payment handling, foreclosure, or restructuring.
* **No email/SMS** — notifications are in-app; invitation and reset links are passed on by HR.
