# Term 1 results — 2026/2027

The school-approved rules are A ≥80, B ≥70, C ≥60, D ≥50, E below 50. Midterm is the CA score out of 40, with its own report download. The final end-of-term report combines that same CA /40 with exam /60. Midterm grades use the CA percentage. The maximum is fixed at 40.

## Teacher workflow

1. Sign in at `/school/login` using the assigned surname username and individual password. A temporary password requires a personal replacement before accessing records.
2. Open **Academics & results** at `/school/results`. Only assigned classes are available.
   The main view opens midterm CA reports by default. Type a pupil's name or admission number, select a suggested match and press **Load results**. Use the Final / examination tab for combined results. Partial CA/exam entries stay visible while incomplete totals and grades remain blank. Class upload, editing and approval tools are under **Upload class marks & manage result sheets**.
3. Choose **Midterm results** or **Examination results**. Confirm the class subject list before opening its sheet. Previous exports supply subject-name suggestions only; they do not supply new marks.
4. Download the midterm class CSV template and fill its `midterm` column with CA /40, or enter each pupil's CA on the page. Those marks automatically appear as CA in the linked final sheet. Later, select **Exam only** on the final sheet to upload /60 while keeping CA. Correcting CA on either sheet updates the other sheet's working CA. Keep pupil IDs and subject names unchanged. Blank selected-component rows are skipped; zero is a valid score.
5. Submit the midterm sheet for administrator approval. Parents can download it before exams. Later, submit the completed final sheet. The approved midterm CA must match before final publication.
6. To correct submitted or published marks, choose **Reopen for corrections** and enter a reason. The last approved family downloads stay available while corrections are checked. Submit and approve the corrected midterm before publishing a corrected final that uses changed CA.

## Administrator workflow

Review the submitted marks and subjects, then approve and publish complete reports or return the sheet with feedback. All subjects and components are required for a pupil's report. If some class members are incomplete, positions are labelled provisional. Equal totals share a position using 1, 2, 2, 4 ranking.

Published report cards preserve their original class, period, marks, grading rules and position as a version. Returning results withdraws the current family publication without erasing older versions. Subject-list corrections require an administrator reason. Families see only current published reports linked to their account, not classmates' marks or identities.

An administrator's explicit Return for correction withdraws publication. A teacher's Reopen for corrections keeps the approved version available while editing. Subject-list corrections apply to both linked sheets and withdraw their current publications until reviewed.

## Parent and student views

Administrators can open `/school/parent-preview` and `/school/student-preview`, select a pupil and see that pupil's approved midterm and final download cards. These read-only previews retain administrator authentication and hide draft marks. Actual parents use `/school/parent`; its pupil selector contains only verified linked children. Students use `/school/student` and see their linked profile. Current midterm marks still need to be entered by teachers; the user plans to collect the scores.

Report cards and class sheets support browser **Print / save PDF**. Previous-year exports stay separate and require administrator identity/source/term checks before family publication; current rules do not recalculate historical marks.

## Office modules

The workspace also includes real pupil admissions, notices, salary slips, expense/payable tracking and audit activity. Teachers request admissions; administrators approve them after checking for duplicates. Teachers see only their own linked salary records. Salary, expense, payment and notice figures start empty and are entered from school records. Recorded cash movement is not a bank balance. Online payment collection has not been connected.

The public website remains live. Public portal entry continues to say it is being prepared while invited accounts can sign in privately. No new results or financial amounts are invented or automatically assigned to pupils.

## Lesson PDFs, attendance and response feedback

Lesson notes accept a PDF up to 3 MB, with optional typed notes. PDFs are stored privately and downloaded through authenticated lesson access. Teachers can access their own attachments; administrators can read submitted notes for approval. Submitted notes cannot be edited until returned.

Attendance supports **Mark all present**, individual corrections, and selecting multiple pupils to apply Present, Late, Absent, Excused or Unmarked. Bulk changes are local until **Save attendance** is pressed.

Portal links and saving forms display progress, and route loading displays the school logo. Account lookups are deduplicated within a render request, attendance avoids lesson/assessment queries, and server functions run in the same Paris region as the database. Private records are still checked on every request rather than shared across users.
