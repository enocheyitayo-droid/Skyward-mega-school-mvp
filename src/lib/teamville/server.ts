import "server-only";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { TeamvilleOnboarding } from "./onboarding";

export const teamvilleCookie = "teamville_staff";
export function teamvilleDemoEnabled() { return process.env.NODE_ENV !== "production" && process.env.TEAMVILLE_DEMO !== "false"; }
let database: TeamvilleOnboarding | undefined;
export function teamvilleDb() {
  if (!database) {
    if (process.env.NETLIFY === "true" || process.env.VERCEL === "1") throw new Error("Teamville onboarding needs a persistent server database before deployment.");
    const dir = process.env.TEAMVILLE_DB_DIRECTORY || join(process.cwd(), ".data");
    mkdirSync(dir, { recursive: true });
    database = new TeamvilleOnboarding(join(dir, teamvilleDemoEnabled() ? "teamville-onboarding-demo.sqlite" : "teamville-onboarding.sqlite"));
    if (teamvilleDemoEnabled()) database.seedDemo();
  }
  return database;
}
export async function teamvilleAccount() {
  const token = (await cookies()).get(teamvilleCookie)?.value;
  return token ? teamvilleDb().session(token) : undefined;
}
export async function requireTeamvilleAccount() { const actor = await teamvilleAccount(); if (!actor) redirect("/teamville-portal/login"); return actor; }
export async function setTeamvilleSession(id: string) {
  const session = teamvilleDb().createSession(id);
  (await cookies()).set(teamvilleCookie, session.token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/teamville-portal", expires: new Date(session.expires) });
}
