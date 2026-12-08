import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TeamvilleOnboarding, pupilsFromCsv, type PupilInput } from "@/lib/teamville/onboarding";

let db: TeamvilleOnboarding;
const child = (name = "Example Pupil", admission = ""): PupilInput => ({ name, admission, date_of_birth: "2019-05-10", guardian_name: "Example Guardian", guardian_phone: "+2348000000000", guardian_email: "guardian@example.test" });
beforeEach(() => { db = new TeamvilleOnboarding(":memory:"); db.seedDemo(); });
afterEach(() => db.sql.close());
function submitted(name = "Example Pupil", admission = "") { const batch = db.createBatch("demo-teacher", "Grade 1"); db.savePupils("demo-teacher", batch, [child(name, admission)]); db.submit("demo-teacher", batch); return batch; }

describe("Teamville class onboarding and staff boundaries", () => {
  it("requires the active designated class teacher, not just a teacher role", () => {
    expect(() => db.createBatch("demo-teacher", "Grade 2")).toThrow("assigned class");
    expect(() => db.invite("demo-teacher", "A Teacher", "a@example.test", "Grade 3")).toThrow("permission");
    expect(() => db.assignClass("demo-teacher", "demo-teacher", "Grade 2")).toThrow("permission");
    db.sql.prepare("UPDATE staff SET status='Suspended' WHERE id='demo-teacher'").run();
    expect(() => db.createBatch("demo-teacher", "Grade 1")).toThrow("permission");
  });
  it("keeps drafts private, locks submissions and requires administrator approval", () => {
    const batch = submitted();
    expect(db.register("demo-head")).toHaveLength(0);
    expect(() => db.pupils("demo-other", batch)).toThrow("not available");
    expect(() => db.savePupils("demo-teacher", batch, [child("Another Pupil")])).toThrow("locked");
    expect(() => db.review("demo-teacher", batch, "approve", "")).toThrow("permission");
    db.review("demo-head", batch, "approve", "Checked");
    expect(db.register("demo-teacher")).toHaveLength(1);
    expect(db.register("demo-other")).toHaveLength(0);
    expect(db.register("demo-head")[0].admission).toMatch(/^TEAM\/26\//);
    expect(db.sql.prepare("SELECT verified FROM guardian_contacts").get()).toEqual({ verified: 0 });
    expect(() => db.review("demo-head", batch, "approve", "")).toThrow("Only submitted");
    expect(() => db.removePupil("demo-teacher", batch, db.pupils("demo-teacher", batch)[0].id)).toThrow("locked");
  });
  it("supports returned lists, corrections and resubmission without losing pupil drafts", () => {
    const batch = submitted();
    expect(() => db.review("demo-head", batch, "return", "")).toThrow();
    db.review("demo-head", batch, "return", "Correct the pupil name");
    const row = db.pupils("demo-teacher", batch)[0];
    db.savePupils("demo-teacher", batch, [child("Corrected Pupil")], row.id);
    db.submit("demo-teacher", batch);
    db.review("demo-head", batch, "approve", "");
    expect(db.register("demo-head")[0].name).toBe("Corrected Pupil");
  });
  it("rolls back an entire upload when admission numbers or identities conflict", () => {
    const batch = db.createBatch("demo-teacher", "Grade 1");
    expect(() => db.savePupils("demo-teacher", batch, [child("First Pupil", "OLD/001"), child("Second Pupil", "old-001")])).toThrow("admission number");
    expect(db.pupils("demo-teacher", batch)).toHaveLength(0);
    expect(() => db.savePupils("demo-teacher", batch, [child(), child()])).toThrow("duplicate");
    expect(db.pupils("demo-teacher", batch)).toHaveLength(0);
    expect(() => db.savePupils("demo-teacher", batch, [{ ...child(), date_of_birth: "2020-02-31" }])).toThrow("date of birth");
  });
  it("detects duplicate admissions across submitted classes and preserves old numbers", () => {
    const first = submitted("First Pupil", "OLD/001");
    const other = db.createBatch("demo-other", "Grade 2");
    expect(() => db.savePupils("demo-other", other, [child("Other Pupil", "old-001")])).toThrow("awaiting review");
    db.review("demo-head", first, "approve", "");
    expect(db.register("demo-head")[0].admission).toBe("OLD/001");
    expect(() => db.savePupils("demo-other", other, [child("Other Pupil", "OLD001")])).toThrow("already exists");
  });
  it("requires explicit administrator confirmation for possible same-name pupils", () => {
    db.review("demo-head", submitted("Shared Name"), "approve", "");
    const other = db.createBatch("demo-other", "Grade 2");
    db.savePupils("demo-other", other, [{ ...child("Shared Name"), date_of_birth: "2018-04-01" }]); db.submit("demo-other", other);
    expect(db.warnings("demo-head", other)).toHaveLength(1);
    expect(() => db.review("demo-head", other, "approve", "")).toThrow("duplicate names");
    expect(db.register("demo-head")).toHaveLength(1);
    db.review("demo-head", other, "approve", "Different identities confirmed", true);
    expect(db.register("demo-head")).toHaveLength(2);
  });
  it("revokes access and hands over unfinished lists immediately on reassignment", () => {
    const batch = submitted();
    db.assignClass("demo-head", "demo-other", "Grade 1");
    expect(db.batches("demo-teacher")).toHaveLength(0);
    expect(() => db.pupils("demo-teacher", batch)).toThrow("not available");
    expect(db.batch("demo-other", batch).status).toBe("Returned");
    db.submit("demo-other", batch); db.review("demo-head", batch, "approve", "");
    expect(db.register("demo-teacher")).toHaveLength(0);
    expect(db.register("demo-other")).toHaveLength(1);
  });
  it("creates single-use, expiring invitations with server-assigned class and role", () => {
    const token = db.invite("demo-head", "New Teacher", "new@example.test", "Grade 3");
    expect(db.sql.prepare("SELECT token_hash FROM invitations").get()).not.toEqual({ token_hash: token });
    const id = db.activate(token, "long-private-password");
    expect(db.actor(id).role).toBe("teacher"); expect(db.classes(id)).toEqual(["Grade 3"]);
    expect(() => db.activate(token, "long-private-password")).toThrow("invalid or expired");
    expect(db.authenticate("new@example.test", "long-private-password").id).toBe(id);
    const expired = db.invite("demo-head", "Next Teacher", "next@example.test", "Grade 4");
    db.sql.prepare("UPDATE invitations SET expires=0 WHERE used=0").run();
    expect(() => db.activate(expired, "long-private-password")).toThrow("invalid or expired");
    const pending = db.staff("demo-head").find(staff => staff.email === "next@example.test")!;
    const reissued = db.reissueInvitation("demo-head", pending.id);
    expect(() => db.activate(expired, "long-private-password")).toThrow();
    expect(db.activate(reissued, "long-private-password")).toBe(pending.id);
  });
  it("revokes teacher sessions and pending invitations on suspension", () => {
    const session = db.createSession("demo-teacher"); expect(db.session(session.token)?.role).toBe("teacher");
    expect(() => db.suspend("demo-teacher", "demo-other")).toThrow("permission");
    db.suspend("demo-head", "demo-teacher"); expect(db.session(session.token)).toBeUndefined();
    const token = db.invite("demo-head", "Pending Teacher", "pending@example.test", "Grade 3");
    const pending = db.staff("demo-head").find(staff => staff.email === "pending@example.test")!;
    db.suspend("demo-head", pending.id);
    expect(() => db.activate(token, "long-private-password")).toThrow("invalid or expired");
  });
  it("validates the CSV format and applies login throttling", () => {
    expect(pupilsFromCsv('name,admission,date_of_birth,guardian_name,guardian_phone,guardian_email\r\n"Pupil, Example",,2019-01-01,Guardian,+2348000000000,guardian@example.test')).toHaveLength(1);
    expect(() => pupilsFromCsv("name,class\nPupil,Grade 1")).toThrow("template");
    expect(() => pupilsFromCsv("x".repeat(100_001))).toThrow("100 KB");
    for (let i = 0; i < 5; i++) expect(() => db.authenticate("missing@example.test", "incorrect-password")).toThrow("incorrect");
    expect(() => db.authenticate("missing@example.test", "incorrect-password")).toThrow("Too many");
  });
});
