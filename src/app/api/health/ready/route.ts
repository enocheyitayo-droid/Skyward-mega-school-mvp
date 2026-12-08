import { teamvilleHealth } from "@/lib/teamville/health-server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function response(head: boolean) {
  const report = await teamvilleHealth();
  const options = { status: report.status === "ok" ? 200 : 503, headers: { "Cache-Control": "no-store, max-age=0", "X-Robots-Tag": "noindex" } };
  return head ? new Response(null, options) : Response.json({ status: report.status, checkedAt: report.checkedAt }, options);
}
export async function GET() { return response(false); }
export async function HEAD() { return response(true); }
