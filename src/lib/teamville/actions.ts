"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { onboardingMessage, pupilsFromCsv, type PupilInput } from "./onboarding";
import { requireTeamvilleAccount, setTeamvilleSession, teamvilleCookie, teamvilleDb, teamvilleDemoEnabled } from "./server";

function field(form: FormData, key: string) { return String(form.get(key) || ""); }
function result(path: string, message: string, error = false): never { redirect(`${path}${path.includes("?") ? "&" : "?"}${new URLSearchParams({ [error ? "error" : "success"]: message })}`); }

export async function teamvilleLogin(form: FormData) {
  let id = "";
  try { id = teamvilleDb().authenticate(field(form, "email"), field(form, "password")).id; }
  catch (error) { result("/teamville-portal/login", onboardingMessage(error), true); }
  await setTeamvilleSession(id); redirect("/teamville-portal");
}
export async function teamvilleDemo(form: FormData) {
  if (!teamvilleDemoEnabled()) throw new Error("Local demonstrations are disabled.");
  const id = field(form, "account");
  if (!["demo-head", "demo-teacher", "demo-other"].includes(id)) throw new Error("Invalid demonstration account.");
  await setTeamvilleSession(id); redirect("/teamville-portal");
}
export async function teamvilleLogout() {
  const jar = await cookies(), token = jar.get(teamvilleCookie)?.value;
  if (token) teamvilleDb().logout(token);
  jar.set(teamvilleCookie, "", { path: "/teamville-portal", maxAge: 0 });
  redirect("/teamville-portal/login");
}
export async function activateTeamville(form: FormData) {
  let id = "";
  if (field(form, "password") !== field(form, "confirm_password")) result("/teamville-portal/activate", "Passwords do not match. Reopen your invitation and try again.", true);
  try {
    id = teamvilleDb().activate(field(form, "token"), field(form, "password"));
  } catch (error) { result("/teamville-portal/activate", onboardingMessage(error), true); }
  await setTeamvilleSession(id); redirect("/teamville-portal");
}
export async function onboardingAction(form: FormData) {
  const actor = await requireTeamvilleAccount(), db = teamvilleDb(), op = field(form, "operation"), batchId = field(form, "batch");
  let path = batchId ? `/teamville-portal?batch=${encodeURIComponent(batchId)}` : "/teamville-portal", message = "Saved.";
  try {
    if (op === "start") { const id = db.createBatch(actor.id, field(form, "class_name")); path = `/teamville-portal?batch=${id}`; message = "Class list started. Add pupils below."; }
    else if (op === "save") { const row = Object.fromEntries(["name", "admission", "date_of_birth", "guardian_name", "guardian_phone", "guardian_email"].map(key => [key, field(form, key)])) as PupilInput; db.savePupils(actor.id, batchId, [row], field(form, "pupil") || undefined); message = "Pupil draft saved. It is not yet an official record."; }
    else if (op === "csv") {
      const file = form.get("file");
      if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".csv") || !file.size || file.size > 100_000) throw new Error("Invalid CSV upload");
      const rows = pupilsFromCsv(await file.text()); db.savePupils(actor.id, batchId, rows); message = `${rows.length} pupil drafts imported. Review before submitting.`;
    }
    else if (op === "remove") { db.removePupil(actor.id, batchId, field(form, "pupil")); message = "Draft removed."; }
    else if (op === "submit") { db.submit(actor.id, batchId); message = "Submitted to the head of school. This list is now locked."; }
    else if (op === "review") { db.review(actor.id, batchId, field(form, "decision"), field(form, "note"), form.get("duplicates_checked") === "yes"); message = field(form, "decision") === "approve" ? "Approved. Pupils have joined the official class register." : "Returned to the teacher for corrections."; }
    else if (op === "assign") { db.assignClass(actor.id, field(form, "teacher"), field(form, "class_name")); message = "Class assignment updated. Access follows the current assignment."; }
    else if (op === "suspend") { db.suspend(actor.id, field(form, "teacher")); message = "Teacher access suspended. Existing sessions and invitations have been revoked."; }
    else if (op === "invite" || op === "reissue") {
      const token = op === "invite" ? db.invite(actor.id, field(form, "name"), field(form, "email"), field(form, "class_name")) : db.reissueInvitation(actor.id, field(form, "teacher"));
      const jar = await cookies();
      // Invitation is shown only to its administrator via an HTTP-only flash cookie, never a URL query.
      jar.set("teamville_invite", JSON.stringify({ owner: actor.id, token }), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/teamville-portal", maxAge: 600 });
      message = "Invitation created. Share the private activation link with this teacher; it expires in 48 hours. No email has been sent.";
    }
    else if (op === "dismiss-invite") { (await cookies()).set("teamville_invite", "", { path: "/teamville-portal", maxAge: 0 }); message = "Invitation hidden from this screen."; }
    else throw new Error("Unknown action");
  } catch (error) { result(path, onboardingMessage(error), true); }
  revalidatePath("/teamville-portal", "layout"); result(path, message);
}
