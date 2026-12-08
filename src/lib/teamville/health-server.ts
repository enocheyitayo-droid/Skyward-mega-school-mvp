import "server-only";
import { collectHealth } from "./health";
import { teamvilleDb } from "./server";

export function teamvilleHealth() {
  // The Teamville hosted PostgreSQL adapter is not connected yet. Keys alone do not prove readiness.
  return collectHealth(() => teamvilleDb().sql.prepare("SELECT 1").get(), process.env.VERCEL === "1" || process.env.NETLIFY === "true");
}
