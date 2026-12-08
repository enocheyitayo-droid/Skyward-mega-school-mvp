# Pupil report search — 3 November 2026

The results screen follows the supplied report reference: examination and midterm tabs, name suggestions, a Load results button, pupil identity, percentage, class position, and subject CA /40, exam /60, total /100 and grade. Examination reports are the default view; explicitly selected midterm URLs remain midterm.

Current-session reports appear above the collapsed class upload/edit/review tools. Complete draft reports are clearly labelled unpublished. Partial CA/exam entries show their actual values, while incomplete totals/grades remain blank. No current-term marks are inferred from the old session. Published snapshots remain unchanged.

Name suggestions use the roster already returned through the authenticated client's RLS. A teacher's picker contains only assigned active-class pupils. A selected pupil routes to that pupil's current class and result kind. Family accounts continue to see only their own linked published reports. Searching from the global bar while on Results opens the pupil's results view; elsewhere it opens their pupil profile.

Compact on-screen report cards retain the school header when printed. CSV upload, separate component preservation, submission and publication logic are unchanged. No schema migration was required.

Deployment: `dpl_AHFuK5a1DEQgvMameKN95wddHxq5`. TypeScript, scoped ESLint, standalone build and 8 targeted search/result/access tests passed.
