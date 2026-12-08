# Teamville teacher-led pupil onboarding

No custom domain is needed to build or test this workflow. Local entry: `/teamville-portal/login`.

## Try the workflow

1. Run `npm run dev`, then open `/teamville-portal/login`.
2. Select **Grade 1 teacher** in the local demonstration. Start a class list, add fictional pupils individually or upload the CSV template, then submit it.
3. Sign out. Select **Head of School**, open the submitted list, and approve it or return it with a correction note.
4. Sign back in as the teacher. Approved pupils appear in their official register; returned lists can be corrected and submitted again.
5. Grade 2 teacher is a separate demonstration account for checking class isolation.

These development shortcuts are server-disabled in production. Local demonstrations have a separate `.data/teamville-onboarding-demo.sqlite` database. The real-account database is `.data/teamville-onboarding.sqlite`; neither is included in public ZIP exports.

## Account and class access

- Only the head/admin can invite teachers, assign/reassign classes, replace pending invitations or suspend staff. New accounts are always teachers; no submitted role is trusted.
- Invitations are private random single-use tokens, stored hashed, with a 48-hour expiry. Teachers choose a 12–128 character password. Invitation links are displayed only to the inviting administrator through a ten-minute HTTP-only flash cookie. No email is sent automatically.
- Staff sign in individually using an HTTP-only, SameSite=Strict session cookie. Failed logins are limited per email. Suspension revokes sessions and invitations; every store operation checks current account status.
- One designated class teacher manages each class. Class assignments are checked on every list read and mutation. Reassignment removes the previous teacher's access and hands unfinished lists to the new teacher for review and resubmission.
- Teachers see only lists they own in their currently assigned classes, and approved registers for their assigned classes. They cannot approve lists, grant roles or manage another class.

## Pupil list workflow

Draft → Submitted → Approved, or Submitted → Returned → Submitted.

- Individual entry and CSV upload use the same server validation. CSV fields: `name,admission,date_of_birth,guardian_name,guardian_phone,guardian_email`. Maximum 100 KB and 100 pupils per list. CSV can be prepared in Excel and saved as CSV; `.xlsx` files are not accepted.
- The pupil name is required. Missing historical admission numbers and guardian details are permitted, and remain explicitly missing rather than guessed.
- Existing admission numbers are preserved. Missing numbers are generated once on approval. Normalised duplicate admissions are blocked within a list, against other submitted lists, and against the official register. Duplicate name/date combinations within a list are blocked; name matches across lists/registers require administrator confirmation.
- Submitted lists are locked. Administrators may return a list with a required note. Only approved lists create official pupils. Approval is transactional and cannot be repeated. Invalid bulk imports save no rows.
- Approval never creates fees, historical results, attendance records, student passwords or guardian accounts. Guardian contacts remain unverified; they grant no record access.
- Class setup currently uses Nursery 1–2, Grades 1–5 and session 2026/2027. Session administration and subject-teacher assignments are separate follow-up modules.
- All list, staff and approval mutations create audit records without passwords or invitation tokens.

## Real staff setup on a persistent server

Set `TEAMVILLE_DEMO=false` before starting the app to use the real-account database. To create the first head/admin, set `TEAMVILLE_ADMIN_NAME`, `TEAMVILLE_ADMIN_EMAIL`, and `TEAMVILLE_ADMIN_PASSWORD` securely, then run:

```powershell
node --import tsx scripts/bootstrap-teamville.ts
```

The command refuses to create another administrator if one exists. Remove the bootstrap password from the environment afterwards. `TEAMVILLE_DB_DIRECTORY` may point to a persistent private data directory. Never place it under `public`.

## Deployment boundary

This is an isolated, locally persistent onboarding implementation, not a completed school management platform. The current static Netlify ZIP and public Schoolcube links are unchanged. A static ZIP cannot run this database-backed workflow. Netlify serverless use is explicitly blocked until a durable hosted database is integrated. Backups/restores, real staff delivery/recovery, contact verification, production rate limiting across instances and a school pilot are required before live pupil use. The existing Skyward/BABC portal and its database are not modified or reused as Teamville records.

## Verification

`npx vitest run tests/teamville-onboarding.test.ts` checks class isolation, submission locks, administrator-only approval, CSV rollback, duplicate handling, retained admission numbers, class handovers, one-time/expired invitations, invitation replacement, session revocation and login throttling.
