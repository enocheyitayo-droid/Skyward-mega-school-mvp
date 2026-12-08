import { requireTeamvilleAccount } from "@/lib/teamville/server";
import { pupilColumns } from "@/lib/teamville/onboarding";

export async function GET() {
  await requireTeamvilleAccount();
  return new Response(`${pupilColumns.join(",")}\r\nExample Pupil,,2019-05-10,Example Guardian,+2348000000000,guardian@example.test\r\n`, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="teamville-class-template.csv"', "Cache-Control": "private, no-store" } });
}
