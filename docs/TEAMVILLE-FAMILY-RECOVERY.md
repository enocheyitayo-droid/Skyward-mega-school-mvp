# Family profiles and recovery — 6 November 2026

Public parent and pupil portal cards remain School invitations coming soon. No public registration was added. The school invites one parent/guardian using a verified email, then selects every verified child belonging to that account in People & permissions. The existing multi-child access RPC and RLS are retained; no links are inferred from shared surnames.

The real parent dashboard now shows My children cards for every linked pupil, with class and session. Selecting a card opens that pupil’s profile, approved current/historical results, attendance, fees, payment history and statements. Only RLS-visible children appear. Student accounts still link to one pupil; developer previews retain their separate read-only behavior.

Login includes Forgot your password?, which directs users to verified school-office recovery. Automatic recovery emails are not configured by this change. The school admin can issue an active email-based parent/student/teacher account a private one-use recovery link from People & permissions after confirming identity. Existing surname-username teachers retain the temporary-password reset option. No reset emails were sent automatically.

The recipient verifies the recovery link, chooses a matching 12–128 character password, and signs in again. Already-active accounts are globally signed out after resetting. Initial invitations/temporary-password setup preserve the new current session while signing out other sessions. Recovery links and passwords are not written into the audit trail; only issuance target/actor and identity-check acknowledgement are recorded.

The session validity function now verifies auth.sessions for all account types, not only username staff. This makes revoked parent sessions lose database and application access before JWT expiry. The migration does not revoke sessions or reset any real user's password on deployment.

Migration: 20261106020000_family_session_recovery.sql. Database test passed for three linked children, one unrelated child, admin-only recovery issuance and immediate denial of revoked session claims. Isolated Teamville production build passed. Deployment dpl_2YQUBfymHTAaEDenZjgnwuArZBmF is Ready at teamvillemontessorischool.com. Source commit f95166b. Live QA results are recorded separately after completion.

Live browser QA passed: three child cards with correct profile switching and unrelated-child exclusion; admin identity-confirmed recovery-link issuance; recipient password change/sign-out; new password accepted and old password rejected; used token rejected; previous session denied by database and application access checks; linked children preserved. Public recovery help remains accessible and both family launch cards still say invitations coming soon. All disposable family/recovery accounts and pupils removed after verification. No real staff/parent password was reset for QA.
