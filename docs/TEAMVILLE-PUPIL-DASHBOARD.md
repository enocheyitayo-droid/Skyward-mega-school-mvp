# Teamville school portal — current status, 2 November 2026

Teacher account update: the owner authorised surname usernames and individual temporary passwords. All ten approved directory teachers have been provisioned with their listed classes and mandatory first-login password change. Administer resets through Accounts & access; see TEAMVILLE-TEACHER-USERNAMES.md. Earlier email-only onboarding notes do not apply to these ten username accounts. The owner's administrator login is unchanged.

The app is at https://teamville-school-website.vercel.app/school and https://teamvillemontessorischool.com/school. Vercel source-view pages are deployment tools, not the school app. The public website is live; its portal page clearly states that the private portal is being prepared before school-wide invitations. Already-invited users can still sign in. Administrator-only teacher/student previews and the Head of School overview support private review before launch.

Supabase migration is already applied: 91 pupil profiles and 273 historical records for the confirmed 2025/2026 session. The owner confirmed Preschool → LDC 1 → LDC 2 → Nursery 1 → Nursery 2 → Grade 1, followed by Grades 2–5. All 84 continuing pupils now have next-class placements for 2026/2027. Seven former Grade 5 pupils are leavers. Original classes and historical reports remain intact. Term mapping is still unconfirmed, so all historical reports remain unpublished.

The owner has completed portal password setup. Administrators can use Accounts & access to create teacher, student and parent invitations, change assignments and suspend accounts. Invitations return private activation links; automated invitation email is not configured. Teachers see assigned active classes; students see one linked profile; parents see verified linked children, including leavers. Families see published reports only. Database RLS enforces access, including denying whole-cohort CSV exports to non-admin roles. Real accounts require school-verified contacts and relationships.

Admin-only CSV exports provide the full 91-pupil cohort and 273 historical records. New intake, admission numbers and guardian details still require school information. No current-year exams or marks were invented. Daily attendance, typed lesson notes with review, configurable assessment sheets with score publication, term billing and verified manual payment records are now implemented. See TEAMVILLE-DAILY-OPERATIONS.md for the workflow and remaining requirements.

The supplied design reference is adapted into a white rounded workspace, compact sidebar, cobalt summary, lavender panels, class bars and a progression chart using real account-visible counts. Mobile navigation and search preserve role restrictions. Exact public-photo exemptions keep the website images accessible under /school without exposing pupil routes.

Applied migrations: 20261102003000_website_enquiries.sql, 20261102010000_school_records.sql, 20261102090000_session_progression_family_access.sql and 20261102140000_school_daily_operations.sql. Do not reapply them blindly. Read operations use the signed-in user's JWT; privileged invitation credentials remain server-only.

## Earlier pilot notes — superseded where they conflict with the current status above

The hosted pilot lives at /school on the existing Teamville Vercel project. It is separate from the older local SQLite onboarding screens at /teamville-portal and the unrelated legacy applications at /portal. The public portal chooser still uses the previous external links while the owner reviews this pilot; real teacher and student rollout is not complete.

## Imported records and progression

The owner requested a pupil dashboard from the previous-year exports and explicitly confirmed that a pupil previously in Grade 1 should now be in Grade 2. The reviewed import produced 91 provisional pupil profiles and 273 historical result records from the 30 source CSV files. No admission numbers, birth dates or guardian contacts were inferred.

- 31 pupils in historical Grades 1–4 now have the next grade recorded as their current class for 2026/2027.
- 53 early-years pupils need confirmation of the school's progression sequence.
- 7 historical Grade 5 pupils need confirmation of their next step or leaver status.
- All 91 identities remain flagged for school checking, because matching used names and historical classes rather than admission numbers.

Historical original_class values do not change when current_class changes. Historical session_label and term remain null because the owner has not confirmed the calendar year or file-to-term mapping. All 273 reports remain unverified and unpublished. Source subject components, reported totals, cumulative values, subject positions and source_overall summaries are preserved as supplied. The UI excludes automatic zero totals where no component marks were entered and shows missing components as a dash. It does not recalculate grades or cumulative totals.

No current-session exam results were created. Each pupil profile has a separate empty current-year results section, with historical exports below it. New admissions, leavers and the final current class list still need checking against the school.

The one-time, idempotent importer is scripts/prepare-teamville-roster.ts. It reads the private review files under .data/teamville-migration-review/2026-11-01, generates SQL only under .data/teamville-roster-import and refuses inconsistent candidate links or unexpected record counts. Conflicts do nothing, preserving any subsequent staff corrections. Do not reuse its one-batch candidate keys for unrelated academic-year imports; future records must be matched to verified pupil IDs.

## Account and access model

Supabase Auth handles individual email/password accounts. Portal membership and roles are stored in trusted database rows, never taken from visitor-supplied metadata. There is no public registration form or role selector.

- Active administrators can see the whole imported cohort.
- Active teachers can read pupils and archives only for their assigned current classes.
- Active students can read only profiles explicitly linked by a trusted operator, and only verified historical reports.
- Suspended accounts and authenticated users without membership have no record access.

All pupil, archive, membership, class-assignment and student-link tables enable RLS. Anonymous roles have no table grants. Authenticated roles have read-only grants; they cannot assign roles, change class access, link themselves to pupils or publish reports. The setup RPC changes only the caller's password-ready flag. Provisioning and later review/publishing tools require a separate trusted admin workflow.

The school owner account admin@teamvillemontessorischool.com has an application membership and a private, one-use activation link saved locally under .data/teamville-owner-activation.txt. No invitation email was sent and no password was chosen for the owner. That portal password is separate from the Supabase platform login. After activation the owner chooses their password on /school/setup. No real teacher or student accounts have been provisioned from guessed names or contacts.

Server-side Supabase sessions use Secure, HttpOnly, SameSite=Strict cookies limited to /school. Cookie chunk names are preserved. The proxy validates sessions, sends anonymous users to /school/login, and sets no-store/noindex headers. Referrer-Policy is same-origin, retaining Origin on native POST forms while keeping private URLs off external sites. RLS is the final data boundary. Private pages are dynamic, excluded from the sitemap, and excluded from public analytics and cookie-banner flows. The deployment source contains application code, not embedded pupil data.

## Operation

Existing server settings TEAMVILLE_SUPABASE_URL and the enquiry endpoint secrets remain. The portal uses the separate low-privilege TEAMVILLE_SUPABASE_PUBLISHABLE_KEY setting; normal pupil reads use the signed-in user's JWT rather than the server secret. The school-record schema is supabase/migrations/20261102010000_school_records.sql. Only this reviewed migration and the enquiry migration were run against the school project; legacy migrations were not applied.

The current pilot is a register and historical-review dashboard. It does not yet include teacher invitations/assignment UI, current-term mark entry, report approval/publishing UI, guardian onboarding, attendance, fees or payments. Those are follow-up features after the owner checks the cohort and supplies approved staff/contact details.

## Verification

Database permission tests cover admin access, two separate teacher classes, linked-student isolation, hidden unverified results, suspension, unknown accounts and denied self-promotion. Progression tests cover primary advancement and early-years/leaver review. Production builds, lint and TypeScript checks are required. Live browser checks use temporary fake accounts, then remove those accounts and their access links; they must not publish or modify actual pupil reports.

Completed live checks: admin overview/search/class filters and pupil histories at 1280px and 390px; all 91 profiles and 273 archives remain intact. A teacher with a deliberately larger multi-cookie session could read only the assigned Grade 2 class; another class's profile remained inaccessible. A linked student could read only the linked profile, with unverified archives hidden. A native student login POST succeeded with JavaScript initially disabled, followed by normal hydrated rendering. A separate temporary invitation passed activation, password selection, empty unassigned-class access and one-use replay rejection. All temporary accounts and their access links were removed; only the owner's pending administrator account remains. No actual pupil report was published or altered by these checks.
