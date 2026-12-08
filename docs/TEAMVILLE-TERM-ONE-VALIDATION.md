# Term 1 validation — 2 November 2026

Production deployment: `dpl_FfaobaTudikxbg498qQdjuVaay2e` on teamvillemontessorischool.com. Applied the term-result and office-module migrations after confirming there were no existing generic assessments or scores to convert.

TypeScript, production build and scoped ESLint passed. Nine test files / 29 tests passed, including PostgreSQL-compatible RLS, transactions, score limits, grade boundaries, zero versus missing marks, tied positions, immutable report versions, corrected subjects, midterm normalization, class isolation, admissions, payroll and partial payable payments.

Live checks used isolated temporary accounts and two explicitly labelled temporary pupils in an otherwise empty Preschool class. Browser CSV upload persisted four marks; authenticated API checks confirmed teacher submission, admin-only publication, A/E grades, positions 1/2, one own report for a linked parent, and no raw parent-accessible marks. The browser upload response stream did not finish reliably in automation, so persistence and approval were verified through authenticated APIs rather than treating the stream as proof of completion.

Headless Edge confirmed dashboard layouts at 1280, 810 and 390 pixels without page overflow, a published report rendered and printed to PDF, and office pages rendered. The public photograph, sitemap and Google verification file returned HTTP 200. Test records, test reports, test audit events and test accounts were removed afterwards. No real pupil marks, fees or staff passwords were changed.

Screenshots and the synthetic test PDF are private QA artifacts, not school reports. Financial figures and notices have no invented seed data. Online payment collection remains unconnected.
