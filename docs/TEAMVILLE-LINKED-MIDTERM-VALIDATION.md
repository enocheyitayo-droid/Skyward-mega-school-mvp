# Linked midterm CA and family previews — 4 November 2026

Midterm is now CA /40. Its marks are mirrored into the final sheet's CA column, while exam /60 is entered later. Opening either sheet creates the matching sheet with the same subjects. A separate midterm report can be approved and downloaded before examinations. Final publication requires matching approved midterm CA for each complete report.

Teachers can reopen submitted or published sheets with a correction reason. Working CA corrections mirror in either direction and return the affected paired sheet for checking. Approved snapshots remain unchanged and available to linked families during that correction. The administrator's explicit Return for correction or subject-list correction can withdraw publication. Subject-list corrections apply to both linked sheets. Publication locks the paired cycles while checking and generating the new version.

Midterm tables show subject CA /40 and percentage-based grades, without exam/total columns. Final tables show CA /40, exam /60, total /100 and grade. Midterm class sheet totals use the raw CA scale. Parent and student dashboards show separate approved-download groups. Administrator-only `/school/parent-preview` and `/school/student-preview` let the owner select a pupil without changing authentication or exposing drafts. Actual parent dashboards show only verified linked children.

Before applying the migration, production had two empty draft sheets and no current marks. Empty midterm sheets changed from maximum 100 to 40. No entered marks were rescaled. Migrations: `20261103010000_link_midterm_ca.sql` and `20261103011000_ca_publication_lock.sql`.

Validation: TypeScript, scoped ESLint and standalone production build passed; 11 targeted tests passed across five files. The new database test covers 32/40 CA becoming 80% A, automatic paired CA, final 32+48=80, separate family publications, immutable old versions, corrections to 36/40 preserving old family downloads, matching-midterm-first final publication, and exam-only edits leaving approved midterm unchanged.

Current deployment: `dpl_3Ec4cBigxgGid3NNGZHyZCE4MCop`. The school still needs teachers to enter/upload the current CA marks; the user plans to collect them. No real marks were invented.
