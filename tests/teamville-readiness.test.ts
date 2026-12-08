import { beforeEach, describe, expect, it, vi } from "vitest";
const context = vi.hoisted(() => ({ status: "ok", secret: "private-error-must-not-leak" }));
vi.mock("@/lib/teamville/health-server", () => ({ teamvilleHealth: async () => ({ status: context.status, checkedAt: "2026-11-01T12:00:00.000Z", database: { status: "error", detail: context.secret } }) }));
import { GET, HEAD } from "@/app/api/health/ready/route";
beforeEach(() => { context.status = "ok"; });
describe("public readiness responses", () => {
  it("returns a minimal uncached success response", async () => { const response = await GET(); expect(response.status).toBe(200); expect(response.headers.get("cache-control")).toContain("no-store"); expect(await response.json()).toEqual({ status: "ok", checkedAt: "2026-11-01T12:00:00.000Z" }); });
  it("returns 503 for unavailable dependencies without exposing diagnostics", async () => { context.status = "degraded"; const response = await GET(); expect(response.status).toBe(503); expect(await response.text()).not.toContain(context.secret); const head = await HEAD(); expect(head.status).toBe(503); expect(await head.text()).toBe(""); });
});
