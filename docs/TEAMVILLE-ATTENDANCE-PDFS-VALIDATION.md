# Attendance, lesson PDFs and separate component uploads — 2 November 2026

Deployed `dpl_A7L8G3Moe7CT3V3Tg1TQi984kSaV`. Applied `20261102220000_lesson_pdf_attachments.sql` and `20261102221000_separate_ca_exam_uploads.sql`. School functions now target `cdg1`, matching the existing Paris database. Account queries use React's request-scoped cache, without shared pupil-data caching. Attendance does not load lesson notes or assessment data. Old score-tab URLs redirect to the Term 1 workflow.

TypeScript, scoped ESLint and standalone production build passed. Five targeted test files / 12 tests passed, including PDF validation/storage policies, class restrictions, separate CA/exam preservation, result publishing, existing attendance and account access.

Live isolated Edge checks passed:

- Mark all present, select one pupil as absent, save and verify both persisted statuses.
- Save a PDF-only lesson without typed body; download through authenticated route; unrelated teacher and parent denied; admin allowed.
- Upload CA /40, then exam /60 via separate browser CSV uploads; both values persist and total 80/100.
- Attendance fits a 390px viewport.

Warm authenticated page-ready samples after deployment were 814–1182ms for teaching/results routes. This is a small smoke-check sample, not a latency guarantee or a controlled before/after benchmark. Progress feedback is provided independently of server latency.

Temporary accounts, pupils, attendance, lesson PDFs, result sheets and audit events were removed. No real pupil attendance, marks or teacher passwords were changed. PDFs are private downloads, limited to 3 MB; they are not automatically converted into structured scores or scanned by an antivirus service.
