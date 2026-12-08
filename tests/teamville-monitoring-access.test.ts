import { beforeEach, describe, expect, it, vi } from "vitest";

const context = vi.hoisted(() => ({ role: "teacher", probe: vi.fn(), authenticated: true }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/teamville/server", () => ({ requireTeamvilleAccount: async () => { if (!context.authenticated) throw new Error("Redirect:/teamville-portal/login"); return { id: "test", role: context.role }; } }));
vi.mock("@/lib/teamville/health-server", () => ({ teamvilleHealth: context.probe }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(`Redirect:${path}`); } }));
import WebsiteStatus from "@/app/teamville-portal/status/page";

beforeEach(() => { context.role = "teacher"; context.authenticated = true; context.probe.mockReset(); });
describe("owner monitoring access", () => {
  it("requires authentication before checking dependencies", async () => { context.authenticated = false; await expect(WebsiteStatus()).rejects.toThrow("/login"); expect(context.probe).not.toHaveBeenCalled(); });
  it("does not allow teachers to access administrative monitoring", async () => { await expect(WebsiteStatus()).rejects.toThrow("Redirect:/teamville-portal"); expect(context.probe).not.toHaveBeenCalled(); });
  it("allows the administrator to view real check results", async () => { context.role = "admin"; context.probe.mockResolvedValue({ status: "ok", checkedAt: new Date().toISOString(), database: { status: "ok", responseMs: 1 }, environment: "local" }); expect(await WebsiteStatus()).toBeTruthy(); expect(context.probe).toHaveBeenCalledOnce(); });
});
