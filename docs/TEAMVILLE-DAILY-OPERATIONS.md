# Teamville daily operations — 2 November 2026

Updated rollout: the school-approved Term 1 grading and teacher CSV workflow are now implemented; see [Term 1 results](TEAMVILLE-TERM-ONE-RESULTS.md). Ten separate surname teacher accounts have also been provisioned, each requiring a personal password on first login. Historical grading observations below apply only to the old exports and do not override the approved new-term rules.

The public site and private portal are deployed on Vercel. The production Supabase project is bhruwbwvizegjqzrhxab. No fictional pupil marks, attendance, debts or payments were inserted. The supplied directory contains 16 staff members, including ten teachers and two teachers assigned to LDC 1. Directory entries do not create authentication accounts or grant permissions.

## Open the workspaces

- Administrator dashboard: https://teamvillemontessorischool.com/school
- Read-only teacher preview under the existing administrator login: https://teamvillemontessorischool.com/school/teacher-preview
- Teaching tools and administrator reviews: https://teamvillemontessorischool.com/school/teaching
- Fee accounts: https://teamvillemontessorischool.com/school/finance
- Staff directory: https://teamvillemontessorischool.com/school/directory
- Individual account invitations: https://teamvillemontessorischool.com/school/staff
- Head of School overview and submission inbox: https://teamvillemontessorischool.com/school/leadership
- Student preview under the administrator login: https://teamvillemontessorischool.com/school/student-preview
- Real student dashboard, restricted to the linked pupil: https://teamvillemontessorischool.com/school/student
- Official spreadsheet grading reference: https://teamvillemontessorischool.com/school/grading

Pupil-name autocomplete is available in the administrator's student preview, pupil register and global portal search. Suggestions show the current class or archived/leaver status, support partial/reordered names and admission numbers, and keep duplicate names as separate pupil IDs. Arrow keys, Enter and Escape are supported. The global search endpoint uses the signed-in client's RLS permissions, never service credentials, and returns private/no-store responses. Student accounts cannot use it to enumerate unrelated pupils.

The owner confirmed the supplied CSV result files as the school's official grading reference. Their report structure is CA 1, CA 2, CA 3, Exam, subject Sum/Cumulative/Position and Overall Sum/Position/Promotion Status. Read-only review of all 30 exports found no stored formulas or letter-grade boundary rules; CA 3 has no entered marks. Observed maxima (20, 21, 60) are not being converted into configured caps or grading weights. A possible 20/20/60 weighting remains an inference, particularly because CA 2 contains an observed 21. Source figures remain intact, and declaring the source official does not fill missing term labels or silently publish flagged records.

Teachers sign into the same school login and land in their teaching workspace. The owner subsequently authorised uppercase surname usernames and individual temporary passwords: all ten directory teachers now have these accounts and their assigned classes, without needing contact email addresses. They must choose a personal password before data access; administrators can reset them. See TEAMVILLE-TEACHER-USERNAMES.md. Other invited email accounts continue to work. Accessible pupils and writes remain restricted by database class assignments. Parents and students see only linked pupils. The administrator preview uses the administrator's existing identity, displays a selected real class and disables saving; it does not downgrade the account or share a teacher password.

## Public website first, portal invitations later

The public website is live on teamvillemontessorischool.com. The public /school-portal page now states that the portal is being prepared, with no public signup or launch claim. An already-invited account can still sign in through the smaller login link. The owner can review all private screens while school records, emails and fee amounts are being confirmed.

The Head of School overview includes the pupil count, fee totals from recorded bills, staff, attendance and inboxes for submitted lesson notes and assessment sheets. It links to account management and both dashboard previews. It is administrator-only. A separate named HOS account has not been created because her verified email has not been supplied; this is not a shared-login invitation or an automatic grant of permissions based on her directory name. A distinct HOS role/delegation policy can be agreed before onboarding; this screen currently uses existing trusted administrator access.

Student sign-in now leads to /school/student. The real student dashboard and administrator preview share the same rendering component. The real route reads only the account's RLS-linked pupil, ignores attempts to select someone else by URL, and has no school-wide pupil selector. The administrator preview deliberately filters historical results to verified reports and assessment displays to published marks. Printed report cards are still pending the official school format and grading rules. CBT terminology remains unclear and no testing or chat module has been implemented from that wording.

## Teaching workflow

1. Attendance: select an assigned class, school date and term. Choose present, late, absent or excused for each child, then save. Unmarked is not absent; clearing a mark removes that day's entry. Future dates are rejected. Database operations are atomic and audited.
2. Lesson notes: enter subject, week, term, title, objectives/materials/activities and other content in the text editor. Save a draft or submit for review. Submitted notes are locked. The administrator approves or returns them with feedback. A returned draft can be revised and resubmitted by its author. Teachers see their own notes, administrators see class notes.
3. Assessment setup: the administrator creates a class subject assessment, specifies its term and maximum mark, and labels it midterm, continuous assessment or exam. No grading weights, subjects or marks were guessed.
4. Teachers enter class marks, save a draft, then submit. Blank marks remain unentered and zero is a valid score. Values above the configured maximum are rejected. Submitted scores are locked until the administrator returns the sheet.
5. The administrator reviews and publishes scores, or returns the sheet with feedback. Parents and students see published assessment marks on their linked pupil profile, alongside recent attendance. Returning a published sheet hides it until it is approved again. Combined grades, report-card calculations and printable end-of-term reports still require the school's grading scheme.

## Fees and paper records

The Head of School approves fee amounts; an administrator enters them. This version records the administrator's confirmation of that approval rather than implementing a separate HOS approval login workflow. Teachers cannot issue bills, record payments, read fee accounts or download fee exports.

- Issue an approved fee to every active pupil in a selected class for the chosen term, or issue an individual fee for transport, extras or an opening balance.
- The same active fee description cannot be charged twice to the same pupil for the same session and term. Per-request IDs protect retries.
- Enter only the verified outstanding opening debt from paper records. Do not charge the full previous-year fee again if some of it was already paid. Keep the paper ledger as the reference while reconciling.
- Open a bill and record an independently verified cash, bank-transfer or POS payment, its actual date and unique bank/paper receipt reference. Partial payments are supported. Payments cannot exceed the remaining bill amount.
- The fee register filters outstanding, overdue, term, class and pupil/description. The CSV export is administrator-only. Figures summarize recorded bills, not unentered school debts. Unbilled pupils are not asserted to be paid up.
- Correct errors by voiding a record with a reason, preserving its original details and audit event. Active payments must be voided before a bill can be voided and reissued. Payments are never silently deleted or modified.
- Parents/students have read-only access to bills for linked children; they cannot verify their own payments.

Online collection is not connected. The next payment phase needs a school-owned, verified provider account and school bank settlement details. Use provider-hosted checkout; verify the transaction server-side, authenticate webhooks, validate amount/currency/bill ownership, and apply payment references idempotently. Design refund/reversal reconciliation before accepting live money. A browser redirect alone must never clear a balance.

## Still needed from the school

Verified staff and family email addresses, pupil identity/admission details and current intake, fee schedules and the paper opening-balance/payment ledger, assessment subjects/maxima and final grading weights, historical term mapping and review, and the payment-provider account if online collection is desired. Support-staff permissions, bursar delegation, payroll, school expenses, notices, lesson file attachments and printable final report cards are not part of this implementation. The older demo's simulated purse and salary figures have not been imported as real finance data.

## Validation

The new migration was tested with PGlite before being applied to production. Tests cover cross-class denial and transactional rollback, invalid attendance dates, locked lesson/score submission, admin-only review, publication visibility, score bounds and zero marks, finance RLS, payment idempotency, partial payments/overpayment denial, corrections, unique billing, bulk class billing, and account suspension. All 22 automated tests passed; TypeScript, lint and production builds passed. Live desktop/mobile checks verified the read-only teacher preview, real teacher restrictions, all 16 directory entries, empty initial fee records, CSV access, and family profile views. Temporary test accounts were removed; live tests did not write pupil marks, attendance, bills or payments.
