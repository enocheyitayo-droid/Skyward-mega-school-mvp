import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { parseCsv } from "@/lib/demo/csv";

export const teamvilleClasses = ["Nursery 1", "Nursery 2", "Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5"];
export const pupilColumns = ["name", "admission", "date_of_birth", "guardian_name", "guardian_phone", "guardian_email"];
export type Staff = { id: string; name: string; email: string; role: "admin" | "teacher"; status: string };
export type PupilInput = { name: string; admission: string; date_of_birth: string; guardian_name: string; guardian_phone: string; guardian_email: string };
export type DraftPupil = PupilInput & { id: string; batch_id: string };
export type ClassBatch = { id: string; teacher_id: string; class_name: string; session: string; status: "Draft" | "Submitted" | "Returned" | "Approved"; review_note: string; teacher_name: string; count: number };
export type EnrolledPupil = { id: string; name: string; admission: string; class_name: string; session: string };

class InputError extends Error {}
function fail(message: string): never { throw new InputError(message); }
export function onboardingMessage(error: unknown) { return error instanceof InputError ? error.message : "Unable to save. Please try again or contact the school administrator."; }
function text(value: string, max: number, required = false) {
  if (typeof value !== "string") fail("Check the information entered.");
  const clean = value.trim().replace(/\s+/g, " ");
  if (clean.length > max || required && !clean || /[\u0000-\u001f\u007f]/.test(clean)) fail("Check the length and format of the information entered.");
  return clean;
}
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const nameKey = (value: string) => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const admissionKey = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, "");
function email(value: string, required = false) {
  const clean = text(value, 200, required).toLowerCase();
  if (clean && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) fail("Enter a valid email address.");
  return clean;
}
function passwordHash(password: string) {
  if (password.length < 12 || password.length > 128) fail("Use a password between 12 and 128 characters.");
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}
function passwordMatches(password: string, stored: string) {
  const [salt, digest] = stored.split(":");
  return password.length <= 128 && Boolean(salt && digest?.length === 128) && timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(digest, "hex"));
}
function pupil(input: PupilInput): PupilInput {
  const row = { name: text(input.name, 120, true), admission: text(input.admission, 50).toUpperCase(), date_of_birth: text(input.date_of_birth, 10), guardian_name: text(input.guardian_name, 120), guardian_phone: text(input.guardian_phone, 30), guardian_email: email(input.guardian_email) };
  if (row.name.length < 2) fail("Enter the pupil’s full name.");
  if (row.admission && (!/^[A-Z0-9/ ._-]+$/.test(row.admission) || !admissionKey(row.admission))) fail("Check the admission number.");
  if (row.date_of_birth && (!/^\d{4}-\d{2}-\d{2}$/.test(row.date_of_birth) || !Number.isFinite(Date.parse(`${row.date_of_birth}T00:00:00Z`)) || new Date(`${row.date_of_birth}T00:00:00Z`).toISOString().slice(0, 10) !== row.date_of_birth || row.date_of_birth > new Date().toISOString().slice(0, 10) || row.date_of_birth < "1990-01-01")) fail("Enter a valid pupil date of birth.");
  if (row.guardian_phone && !/^\+?[\d ()-]{7,30}$/.test(row.guardian_phone)) fail("Check the guardian phone number.");
  return row;
}

export function pupilsFromCsv(input: string): PupilInput[] {
  if (Buffer.byteLength(input, "utf8") > 100_000) fail("The CSV must be smaller than 100 KB.");
  let rows: string[][];
  try { rows = parseCsv(input); } catch { fail("The CSV could not be read. Use the supplied template."); }
  if (rows.length < 2 || rows.length > 101 || rows[0].join(",") !== pupilColumns.join(",")) fail("Use the CSV template with 1–100 pupil rows.");
  return rows.slice(1).map(row => {
    if (row.length !== pupilColumns.length) fail("Every CSV row must contain all six columns.");
    return pupil(Object.fromEntries(pupilColumns.map((key, index) => [key, row[index]])) as PupilInput);
  });
}

export class TeamvilleOnboarding {
  readonly sql: DatabaseSync;
  constructor(path: string) {
    this.sql = new DatabaseSync(path);
    this.sql.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS staff(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE COLLATE NOCASE,role TEXT NOT NULL CHECK(role IN ('admin','teacher')),status TEXT NOT NULL CHECK(status IN ('Pending','Active','Suspended')),password_hash TEXT);
      CREATE TABLE IF NOT EXISTS class_teachers(class_name TEXT PRIMARY KEY,teacher_id TEXT NOT NULL REFERENCES staff(id));
      CREATE TABLE IF NOT EXISTS invitations(token_hash TEXT PRIMARY KEY,staff_id TEXT NOT NULL REFERENCES staff(id),expires INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,staff_id TEXT NOT NULL REFERENCES staff(id),expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS login_attempts(identifier TEXT NOT NULL,created INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS attempt_lookup ON login_attempts(identifier,created);
      CREATE TABLE IF NOT EXISTS batches(id TEXT PRIMARY KEY,teacher_id TEXT NOT NULL REFERENCES staff(id),class_name TEXT NOT NULL,session TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('Draft','Submitted','Returned','Approved')),review_note TEXT NOT NULL DEFAULT '',reviewed_by TEXT REFERENCES staff(id));
      CREATE TABLE IF NOT EXISTS drafts(id TEXT PRIMARY KEY,batch_id TEXT NOT NULL REFERENCES batches(id),name TEXT NOT NULL,admission TEXT NOT NULL,date_of_birth TEXT NOT NULL,guardian_name TEXT NOT NULL,guardian_phone TEXT NOT NULL,guardian_email TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS pupils(id TEXT PRIMARY KEY,name TEXT NOT NULL,name_key TEXT NOT NULL,admission TEXT NOT NULL,admission_key TEXT NOT NULL UNIQUE,date_of_birth TEXT NOT NULL,class_name TEXT NOT NULL,session TEXT NOT NULL,source_draft TEXT NOT NULL UNIQUE REFERENCES drafts(id));
      CREATE TABLE IF NOT EXISTS guardian_contacts(pupil_id TEXT PRIMARY KEY REFERENCES pupils(id),name TEXT NOT NULL,phone TEXT NOT NULL,email TEXT NOT NULL,verified INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS audit(id TEXT PRIMARY KEY,actor_id TEXT NOT NULL,action TEXT NOT NULL,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    `);
  }
  transaction<T>(work: () => T): T { this.sql.exec("BEGIN IMMEDIATE"); try { const result = work(); this.sql.exec("COMMIT"); return result; } catch (error) { this.sql.exec("ROLLBACK"); throw error; } }
  private log(id: string, action: string) { this.sql.prepare("INSERT INTO audit(id,actor_id,action) VALUES(?,?,?)").run(randomUUID(), id, action); }
  actor(id: string, role?: Staff["role"]): Staff {
    const actor = this.sql.prepare("SELECT id,name,email,role,status FROM staff WHERE id=? AND status='Active'").get(id) as Staff | undefined;
    if (!actor || role && actor.role !== role) fail("Your account does not have permission for this action.");
    return actor;
  }
  bootstrapAdmin(name: string, address: string, password: string) {
    return this.transaction(() => {
      if (this.sql.prepare("SELECT 1 FROM staff WHERE role='admin'").get()) fail("An administrator already exists.");
      const id = randomUUID();
      this.sql.prepare("INSERT INTO staff VALUES(?,?,?,'admin','Active',?)").run(id, text(name, 120, true), email(address, true), passwordHash(password));
      return id;
    });
  }
  seedDemo() {
    this.transaction(() => {
      for (const [id, name, role, address] of [["demo-head", "Head of School (demo)", "admin", "head@example.test"], ["demo-teacher", "Grade 1 teacher (demo)", "teacher", "teacher@example.test"], ["demo-other", "Grade 2 teacher (demo)", "teacher", "other@example.test"]]) this.sql.prepare("INSERT OR IGNORE INTO staff VALUES(?,?,?,?,'Active',NULL)").run(id, name, address, role);
      this.sql.prepare("INSERT OR IGNORE INTO class_teachers VALUES('Grade 1','demo-teacher')").run();
      this.sql.prepare("INSERT OR IGNORE INTO class_teachers VALUES('Grade 2','demo-other')").run();
    });
  }
  assignment(id: string, className: string) {
    this.actor(id, "teacher");
    if (!this.sql.prepare("SELECT 1 FROM class_teachers WHERE class_name=? AND teacher_id=?").get(className, id)) fail("You may manage only your assigned class.");
  }
  classes(id: string): string[] {
    const actor = this.actor(id);
    return actor.role === "admin" ? teamvilleClasses : (this.sql.prepare("SELECT class_name FROM class_teachers WHERE teacher_id=? ORDER BY class_name").all(id) as { class_name: string }[]).map(row => row.class_name);
  }
  staff(id: string) { this.actor(id, "admin"); return this.sql.prepare("SELECT s.id,s.name,s.email,s.role,s.status,c.class_name FROM staff s LEFT JOIN class_teachers c ON c.teacher_id=s.id ORDER BY s.name").all() as (Staff & { class_name: string | null })[]; }
  assignClass(id: string, teacherId: string, className: string) {
    this.actor(id, "admin"); this.actor(teacherId, "teacher");
    if (!teamvilleClasses.includes(className)) fail("Choose a valid Teamville class.");
    this.transaction(() => {
      this.sql.prepare("INSERT INTO class_teachers VALUES(?,?) ON CONFLICT(class_name) DO UPDATE SET teacher_id=excluded.teacher_id").run(className, teacherId);
      this.sql.prepare("UPDATE batches SET teacher_id=?,status='Returned',review_note='Class reassigned. Review this list before submitting.',reviewed_by=NULL WHERE class_name=? AND teacher_id!=? AND status!='Approved'").run(teacherId, className, teacherId);
      this.log(id, `Assigned ${className} and handed over unfinished lists to staff ${teacherId}`);
    });
  }
  reissueInvitation(id: string, staffId: string) {
    this.actor(id, "admin");
    return this.transaction(() => {
      if (!this.sql.prepare("SELECT 1 FROM staff WHERE id=? AND role='teacher' AND status='Pending'").get(staffId)) fail("Only a pending teacher account can receive a replacement invitation.");
      const token = randomBytes(32).toString("hex");
      this.sql.prepare("UPDATE invitations SET used=1 WHERE staff_id=?").run(staffId);
      this.sql.prepare("INSERT INTO invitations VALUES(?,?,?,0)").run(hash(token), staffId, Date.now() + 48 * 60 * 60 * 1000);
      this.log(id, `Reissued invitation for staff ${staffId}`); return token;
    });
  }
  suspend(id: string, staffId: string) {
    this.actor(id, "admin");
    this.transaction(() => {
      if (!this.sql.prepare("SELECT 1 FROM staff WHERE id=? AND role='teacher'").get(staffId)) fail("Choose a teacher account.");
      this.sql.prepare("UPDATE staff SET status='Suspended' WHERE id=?").run(staffId);
      this.sql.prepare("DELETE FROM sessions WHERE staff_id=?").run(staffId);
      this.sql.prepare("UPDATE invitations SET used=1 WHERE staff_id=?").run(staffId);
      this.log(id, `Suspended staff ${staffId} and revoked account access`);
    });
  }
  invite(id: string, name: string, address: string, className: string) {
    this.actor(id, "admin"); name = text(name, 120, true); address = email(address, true);
    if (!teamvilleClasses.includes(className)) fail("Choose a valid Teamville class.");
    return this.transaction(() => {
      if (this.sql.prepare("SELECT 1 FROM staff WHERE email=?").get(address)) fail("This staff email already has an account.");
      if (this.sql.prepare("SELECT 1 FROM class_teachers WHERE class_name=?").get(className)) fail("This class already has a designated teacher. Use class reassignment instead.");
      const staffId = randomUUID(), token = randomBytes(32).toString("hex");
      this.sql.prepare("INSERT INTO staff VALUES(?,?,?,'teacher','Pending',NULL)").run(staffId, name, address);
      this.sql.prepare("INSERT INTO class_teachers VALUES(?,?)").run(className, staffId);
      this.sql.prepare("INSERT INTO invitations VALUES(?,?,?,0)").run(hash(token), staffId, Date.now() + 48 * 60 * 60 * 1000);
      this.log(id, `Invited teacher ${staffId} for ${className}`);
      return token;
    });
  }
  activate(token: string, password: string) {
    if (!/^[a-f0-9]{64}$/.test(token)) fail("This invitation is invalid or expired.");
    const encoded = passwordHash(password);
    return this.transaction(() => {
      const invite = this.sql.prepare("SELECT i.staff_id FROM invitations i JOIN staff s ON s.id=i.staff_id WHERE i.token_hash=? AND i.used=0 AND i.expires>? AND s.status='Pending'").get(hash(token), Date.now()) as { staff_id: string } | undefined;
      if (!invite) fail("This invitation is invalid or expired.");
      this.sql.prepare("UPDATE staff SET password_hash=?,status='Active' WHERE id=?").run(encoded, invite.staff_id);
      this.sql.prepare("UPDATE invitations SET used=1 WHERE token_hash=?").run(hash(token));
      this.log(invite.staff_id, "Activated teacher account"); return invite.staff_id;
    });
  }
  authenticate(address: string, password: string) {
    address = email(address, true);
    this.sql.prepare("DELETE FROM login_attempts WHERE created<?").run(Date.now() - 900_000);
    if ((this.sql.prepare("SELECT count(*) n FROM login_attempts WHERE identifier=?").get(address) as { n: number }).n >= 5) fail("Too many attempts. Try again in 15 minutes.");
    const account = this.sql.prepare("SELECT id,password_hash,status FROM staff WHERE email=?").get(address) as { id: string; password_hash: string | null; status: string } | undefined;
    const valid = passwordMatches(password, account?.password_hash || `unavailable:${"0".repeat(128)}`);
    if (!valid || account?.status !== "Active") { this.sql.prepare("INSERT INTO login_attempts VALUES(?,?)").run(address, Date.now()); fail("The sign-in details are incorrect or the account is not active."); }
    this.sql.prepare("DELETE FROM login_attempts WHERE identifier=?").run(address); return this.actor(account.id);
  }
  createSession(id: string) { this.actor(id); const token = randomBytes(32).toString("hex"), expires = Date.now() + 8 * 60 * 60 * 1000; this.sql.prepare("DELETE FROM sessions WHERE expires<?").run(Date.now()); this.sql.prepare("INSERT INTO sessions VALUES(?,?,?)").run(hash(token), id, expires); return { token, expires }; }
  session(token: string) { const row = this.sql.prepare("SELECT s.id,s.name,s.email,s.role,s.status FROM sessions t JOIN staff s ON s.id=t.staff_id WHERE t.token_hash=? AND t.expires>? AND s.status='Active'").get(hash(token), Date.now()) as Staff | undefined; return row ? { ...row } : undefined; }
  logout(token: string) { this.sql.prepare("DELETE FROM sessions WHERE token_hash=?").run(hash(token)); }
  batch(id: string, batchId: string): ClassBatch {
    const actor = this.actor(id);
    const row = this.sql.prepare("SELECT b.*,s.name teacher_name,(SELECT count(*) FROM drafts d WHERE d.batch_id=b.id) count FROM batches b JOIN staff s ON s.id=b.teacher_id WHERE b.id=?").get(batchId) as ClassBatch | undefined;
    if (!row) fail("This class list is not available to your account.");
    if (actor.role === "teacher") { if (row.teacher_id !== id) fail("This class list is not available to your account."); this.assignment(id, row.class_name); }
    return row;
  }
  batches(id: string): ClassBatch[] {
    const actor = this.actor(id);
    return this.sql.prepare(`SELECT b.*,s.name teacher_name,(SELECT count(*) FROM drafts d WHERE d.batch_id=b.id) count FROM batches b JOIN staff s ON s.id=b.teacher_id WHERE ?='admin' OR (b.teacher_id=? AND EXISTS(SELECT 1 FROM class_teachers c WHERE c.teacher_id=? AND c.class_name=b.class_name)) ORDER BY b.rowid DESC`).all(actor.role, id, id) as ClassBatch[];
  }
  createBatch(id: string, className: string) {
    this.assignment(id, className);
    return this.transaction(() => {
      const existing = this.sql.prepare("SELECT id FROM batches WHERE teacher_id=? AND class_name=? AND session='2026/2027' AND status!='Approved'").get(id, className) as { id: string } | undefined;
      if (existing) return existing.id;
      const batchId = randomUUID(); this.sql.prepare("INSERT INTO batches(id,teacher_id,class_name,session,status) VALUES(?,?,?,'2026/2027','Draft')").run(batchId, id, className); this.log(id, `Started class list ${batchId}`); return batchId;
    });
  }
  pupils(id: string, batchId: string) { this.batch(id, batchId); return this.sql.prepare("SELECT * FROM drafts WHERE batch_id=? ORDER BY rowid").all(batchId) as DraftPupil[]; }
  private editable(id: string, batchId: string) { this.actor(id, "teacher"); const batch = this.batch(id, batchId); if (!["Draft", "Returned"].includes(batch.status)) fail("This class list is locked. Ask the administrator to return it for corrections."); return batch; }
  savePupils(id: string, batchId: string, input: PupilInput[], pupilId?: string) {
    if (!input.length || input.length > 100 || pupilId && input.length !== 1) fail("Add between 1 and 100 pupils at a time.");
    const rows = input.map(pupil);
    this.transaction(() => {
      this.editable(id, batchId);
      if (pupilId && !this.sql.prepare("SELECT 1 FROM drafts WHERE id=? AND batch_id=?").get(pupilId, batchId)) fail("Pupil draft not found.");
      if (!pupilId && (this.sql.prepare("SELECT count(*) n FROM drafts WHERE batch_id=?").get(batchId) as { n: number }).n + rows.length > 100) fail("A class list may contain at most 100 pupils.");
      for (const row of rows) {
        if (pupilId) this.sql.prepare("UPDATE drafts SET name=?,admission=?,date_of_birth=?,guardian_name=?,guardian_phone=?,guardian_email=? WHERE id=? AND batch_id=?").run(...pupilColumns.map(key => row[key as keyof PupilInput]), pupilId, batchId);
        else this.sql.prepare("INSERT INTO drafts VALUES(?,?,?,?,?,?,?,?)").run(randomUUID(), batchId, ...pupilColumns.map(key => row[key as keyof PupilInput]));
      }
      this.duplicateCheck(id, batchId); this.log(id, `Saved ${rows.length} pupil drafts in ${batchId}`);
    });
  }
  removePupil(id: string, batchId: string, pupilId: string) { this.transaction(() => { this.editable(id, batchId); const result = this.sql.prepare("DELETE FROM drafts WHERE id=? AND batch_id=?").run(pupilId, batchId); if (!result.changes) fail("Pupil draft not found."); this.log(id, `Removed draft from class list ${batchId}`); }); }
  private duplicateCheck(id: string, batchId: string) {
    const rows = this.pupils(id, batchId), admissions = new Set<string>(), identities = new Set<string>();
    for (const row of rows) {
      if (row.admission) {
        const key = admissionKey(row.admission);
        if (admissions.has(key) || this.sql.prepare("SELECT 1 FROM pupils WHERE admission_key=?").get(key)) fail("An admission number already exists. Check the class list or ask the administrator to resolve it.");
        const others = this.sql.prepare("SELECT d.admission FROM drafts d JOIN batches b ON b.id=d.batch_id WHERE d.batch_id!=? AND b.status='Submitted' AND d.admission!=''").all(batchId) as { admission: string }[];
        if (others.some(other => admissionKey(other.admission) === key)) fail("An admission number is already awaiting review. Ask the administrator to resolve it.");
        admissions.add(key);
      }
      const identity = `${nameKey(row.name)}:${row.date_of_birth}`;
      if (identities.has(identity)) fail("Possible duplicate pupils in this list. Check names and dates of birth."); identities.add(identity);
    }
  }
  warnings(id: string, batchId: string) {
    this.batch(id, batchId);
    return this.pupils(id, batchId).filter(row => {
      const registered = this.sql.prepare("SELECT 1 FROM pupils WHERE name_key=?").get(nameKey(row.name));
      const pending = this.sql.prepare("SELECT d.name FROM drafts d JOIN batches b ON b.id=d.batch_id WHERE d.batch_id!=? AND b.status='Submitted'").all(batchId) as { name: string }[];
      return registered || pending.some(other => nameKey(other.name) === nameKey(row.name));
    }).map(row => `${row.name}: a pupil with the same name exists in another list or the register. Confirm identity before approval.`);
  }
  submit(id: string, batchId: string) { this.transaction(() => { this.editable(id, batchId); if (!this.pupils(id, batchId).length) fail("Add at least one pupil before submitting."); this.duplicateCheck(id, batchId); this.sql.prepare("UPDATE batches SET status='Submitted',review_note='',reviewed_by=NULL WHERE id=?").run(batchId); this.log(id, `Submitted class list ${batchId}`); }); }
  review(id: string, batchId: string, decision: string, note: string, acknowledgeDuplicates = false) {
    this.actor(id, "admin");
    if (!["approve", "return"].includes(decision)) fail("Choose a valid review decision.");
    note = text(note, 1000, decision === "return");
    return this.transaction(() => {
      const batch = this.batch(id, batchId);
      if (batch.status !== "Submitted") fail("Only submitted lists can be reviewed.");
      if (decision === "return") { this.sql.prepare("UPDATE batches SET status='Returned',review_note=?,reviewed_by=? WHERE id=?").run(note, id, batchId); this.log(id, `Returned class list ${batchId}`); return; }
      this.assignment(batch.teacher_id, batch.class_name);
      this.duplicateCheck(id, batchId);
      if (this.warnings(id, batchId).length && !acknowledgeDuplicates) fail("Review the possible duplicate names and confirm they are different pupils before approving.");
      const rows = this.pupils(id, batchId);
      if (!rows.length) fail("Cannot approve an empty class list.");
      for (const row of rows) {
        const pupilId = randomUUID(), admission = row.admission || `TEAM/26/${randomBytes(6).toString("hex").toUpperCase()}`;
        this.sql.prepare("INSERT INTO pupils VALUES(?,?,?,?,?,?,?,?,?)").run(pupilId, row.name, nameKey(row.name), admission, admissionKey(admission), row.date_of_birth, batch.class_name, batch.session, row.id);
        this.sql.prepare("INSERT INTO guardian_contacts VALUES(?,?,?,?,0)").run(pupilId, row.guardian_name, row.guardian_phone, row.guardian_email);
      }
      this.sql.prepare("UPDATE batches SET status='Approved',review_note=?,reviewed_by=? WHERE id=?").run(note, id, batchId); this.log(id, `Approved ${rows.length} pupils from class list ${batchId}`);
    });
  }
  register(id: string): EnrolledPupil[] { const actor = this.actor(id); return this.sql.prepare("SELECT p.id,p.name,p.admission,p.class_name,p.session FROM pupils p WHERE ?='admin' OR EXISTS(SELECT 1 FROM class_teachers c WHERE c.teacher_id=? AND c.class_name=p.class_name) ORDER BY p.class_name,p.name").all(actor.role, id) as EnrolledPupil[]; }
}
