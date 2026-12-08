# Teacher username accounts — 2 November 2026

The owner authorised individual teacher accounts using uppercase surnames and temporary passwords. All ten teaching staff in the approved directory have been provisioned and linked to their specified classes. Non-teaching staff and HOS accounts were not granted teacher or administrator access by this operation. The existing owner email/password login is unchanged.

| Username | Teacher | Assigned class |
| --- | --- | --- |
| ADEBAYO | Mrs Elizabeth Adebayo | LDC 1 |
| UZOCHUKWU | Ms Kelechi Uzochukwu | LDC 1 |
| ELIAS | Ms Vivian Elias | LDC 2 |
| ODEYEMI | Ms Oluwakemi Odeyemi | Nursery 1 |
| IGE | Ms Oluwafunmilayo Ige | Nursery 2 |
| ADEDOKUN | Ms Oluwaseun Adedokun | Grade 1 |
| EMEH | Mr Ubong-Abasi Emeh | Grade 2 |
| ERAKUMEH | Mr Godswill Erakumeh | Grade 3 |
| OGUNLADE | Ms Oluwapelumi Ogunlade | Grade 4 |
| ODUOLA | Mr Samuel Oduola | Grade 5 |

## Sign-in and handout

Teachers open https://teamvillemontessorischool.com/school/login and enter their username and individually generated temporary password. Username matching is case-insensitive; the assigned/displayed username is uppercase. The password is case-sensitive. Temporary passwords expire after seven days and must be replaced with a new password of 12–128 characters before any pupil data becomes available. The Change password navigation link supports later changes.

The initial private login cards are in .data/teamville-teacher-access-2026-11-02/Teacher-login-sheet.html. Give each teacher only their own card. These files contain credentials and must never be copied to public/, the deployment directory, source control or public messages. The initial cards become obsolete once a teacher changes their password or an administrator resets it. No teacher password is included in this document.

Supabase Auth is still the password provider. It uses server-only technical identifiers under the reserved teamville-login.invalid domain for username accounts; these are not contact email addresses, real mailboxes or claims that a teacher verified a personal email. No invitation email was sent. Real verified contact addresses can be collected separately for future email recovery. Username-to-provider mapping and the temporary-password hash snapshot are service-only data; roles and class assignments remain trusted database rows.

## Administrator reset

In Accounts & access, use Reset temporary password for an active username teacher. The action first blocks data access and revokes that teacher's sessions, then generates and sets a different temporary password. A private display shows it only to the administrator for ten minutes. The teacher must choose a fresh personal password on their next sign-in. Administrators cannot retrieve a teacher's chosen password; they issue a replacement instead. A provider failure keeps the account blocked until the reset is retried, rather than restoring an uncertain password.

The auth session ID is checked against auth.sessions for username accounts, so a revoked JWT cannot regain school data access after a later password setup. RLS treats password-ready=false accounts as having no school role. The setup RPC checks that the underlying Auth password hash has changed from the issued temporary hash and that its issue period is still valid. Account metadata cannot bypass this requirement. The hash snapshot is cleared after setup, and credentials are never stored in plain text in the database.

Applied migration: 20261102180000_teacher_username_accounts.sql. The server-only directory provisioner is scripts/provision-teamville-teachers.mjs; it skips already linked staff rather than resetting existing accounts. Do not use it as a password-reset tool. Its private credential handout output is intentionally outside the deployment allowlist.

Database tests cover forced change, expiry, raw-RPC bypass denial, class restrictions, role/credential permissions, reset authorisation and stale-session denial. Live tests used separate temporary accounts to verify lowercase username sign-in, zero pupil access before setup, Grade 2-only access afterwards, the administrator reset screen, rejection of the previous password, revoked-session data denial and repeated forced setup. No real teacher's temporary password was consumed or changed during testing.
