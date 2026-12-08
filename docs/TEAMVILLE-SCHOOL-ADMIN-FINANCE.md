# School administrator and finance — 4 November 2026

Ms Martha Patrick's directory entry now has a separate administrator account, username `PATRICK`. It includes pupil administration, results and lesson reviews, attendance overview, notices, approved fee billing, verified payments, debtors/outstanding balances, expenses/payables and salary records. Finance uses the existing administrator permissions and is part of the same sidebar and dashboard; no second finance account is required.

The owner account `admin@teamvillemontessorischool.com` and the user's view-only account remain separate. Their passwords were not reset. The new school-admin account uses an internal Auth identifier, not an invented contact mailbox. Username login now resolves active administrator usernames as well as teacher usernames.

Initial access requires changing the individual random temporary password. Until then the account's effective database role is null and school/finance records are unavailable. The temporary credential expires after seven days and is stored only in the gitignored private onboarding folder. The login card is `.data/teamville-admin-access-2026-11-04/Martha-Patrick-login.html`; no password is printed in this guide, tool output or deployed files.

Migration `20261104020000_school_admin_username.sql` adds a service-only directory administrator provisioner, checks an existing active owner administrator, locks the unassigned School Admin directory row and records provisioning in the audit trail. Ordinary authenticated callers cannot provision administrators.

TypeScript, scoped ESLint, standalone build and five targeted tests passed. The new database test confirms forced password replacement and fee-billing authority after setup. Current deployment: `dpl_2Nkf1E23Biv3W9LuxtMSQqTddR92`. No real fee balances, payments or marks were entered as part of provisioning.


## 5 November 2026 permission update

The office administrator no longer has salary records/slips, leadership overview, grading reference or portal previews. Payroll is restricted by both application checks and database permissions to the named Head of School account. See TEAMVILLE-HOS-OPENING-FEE-PAYMENTS.md for the current permission and opening-payment workflow.
