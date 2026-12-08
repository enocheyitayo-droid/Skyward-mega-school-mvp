# Dated, itemised pupil payments — 6 November 2026

Office administrators and HOS can open a pupil profile, expand Record a payment for this pupil, choose the existing bill and payment purpose, then enter amount, received date, cash/bank/POS method, unique school/bank reference and an optional note. Confirm the source record before saving. The payment reduces that bill immediately. Each payment can cover one named purpose; use distinct references for split entries, or combined fees with a breakdown note. Invalid/future dates, duplicate differing requests and amounts above the remaining balance are rejected by the existing locked ledger recorder. Identical request replay is idempotent.

Add a missing fee / activity charge is separate. Use this only for charges not already on the pupil account. Optional swimming/clubs are assigned individually. Adding a charge increases debt; receiving money reduces debt. Existing imported opening payments are unchanged, including unknown original dates. Corrections continue through void-and-replace with an audit reason.

Parents/students see their linked child's payment purpose, note, date, amount and updated outstanding. Existing unknown-purpose records use their bill description, never an invented allocation. Individual receipts include the recorded purpose/note.

The full pupil statement is at /school/finance/statement?pupil=UUID, with a CSV endpoint /school/finance/statement/export?pupil=UUID. Both enforce admin/parent/student roles plus pupil RLS. Teacher/developer downloads are not enabled. CSV has separate bill and payment rows, dates, purposes, references and outstanding; spreadsheet formula cells are escaped. Printable statements list charges and dated payments, include school branding and paginate tables for PDF. Voids are retained and excluded from totals.

Additive migration: 20261106010000_itemised_pupil_payments.sql. New nullable purpose/note fields do not rewrite existing financial records. New RPC performs admin authentication, purpose whitelist/pupil-bill match checks and delegates lock/date/balance/reference/idempotency validation to the established recorder; purpose and note save atomically with an additional audit entry.

Checks: itemised payment and statement tests passed; existing finance expansion/HOS-opening-payment tests passed; isolated Teamville production build passed. Live verification is recorded after deployment.

Live deployment dpl_5etW18AWnmMLVh7RxvTKchRZReTs is Ready at https://teamvillemontessorischool.com. Browser QA passed: admin created one optional Swimming charge for a disposable pupil, recorded a dated cash part-payment with purpose/note, and parent saw the correct reduced balance. Parent statement PDF/CSV generation, 390px mobile layout and unrelated-parent CSV denial passed. Disposable financial records, guardian access, pupil and auth accounts removed afterward. Source commit 8fbfff1 in the isolated Teamville repository (no Git remote configured).
