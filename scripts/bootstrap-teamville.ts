import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { TeamvilleOnboarding } from "../src/lib/teamville/onboarding";

const name = process.env.TEAMVILLE_ADMIN_NAME;
const email = process.env.TEAMVILLE_ADMIN_EMAIL;
const password = process.env.TEAMVILLE_ADMIN_PASSWORD;
if (!name || !email || !password) throw new Error("Set TEAMVILLE_ADMIN_NAME, TEAMVILLE_ADMIN_EMAIL and TEAMVILLE_ADMIN_PASSWORD before bootstrapping.");
const directory = process.env.TEAMVILLE_DB_DIRECTORY || join(process.cwd(), ".data");
mkdirSync(directory, { recursive: true });
const db = new TeamvilleOnboarding(join(directory, "teamville-onboarding.sqlite"));
try { db.bootstrapAdmin(name, email, password); console.log("Teamville administrator created. Sign in at /teamville-portal/login. No password is printed."); }
finally { db.sql.close(); }
