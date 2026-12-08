import { afterEach, describe, expect, it, vi } from "vitest";
import { analyticsMeasurementId, analyticsPermitted, googleVerification, publicPath, publicWebsitePaths, siteOrigin } from "@/lib/site-settings";
import { collectHealth } from "@/lib/teamville/health";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";
import { schoolStructuredData, websiteMetadata } from "@/lib/website-seo";
import { GET as healthGet, HEAD as healthHead } from "@/app/api/health/route";

afterEach(() => vi.unstubAllEnvs());
describe("public-site analytics and search boundaries", () => {
  it("requires consent, a real ID, production, the official host and a public page", () => {
    const permitted = (path = "/", consent = "granted", host = "teamvillemontessorischool.com", id: string | null = "G-ABC123", production = true) => analyticsPermitted(path, consent, host, id, production);
    expect(permitted()).toBe(true);
    expect(permitted("/gallery/")).toBe(true);
    for (const consent of ["unset", "denied", "anything"]) expect(permitted("/", consent)).toBe(false);
    for (const host of ["localhost", "127.0.0.1", "preview.vercel.app", "portal.teamvillemontessorischool.com", "teamvillemontessorischool.com.evil.test"]) expect(permitted("/", "granted", host)).toBe(false);
    for (const path of ["/teamville-portal", "/teamville-portal/activate", "/portal/student", "/demo", "/api/health", "/unknown"]) expect(permitted(path)).toBe(false);
    expect(permitted("/", "granted", "teamvillemontessorischool.com", null)).toBe(false);
    expect(permitted("/", "granted", "teamvillemontessorischool.com", "G-ABC123", false)).toBe(false);
    expect(publicPath("/gallery?token=secret")).toBe(false);
  });
  it("does not accept script-like IDs or verification values", () => {
    expect(analyticsMeasurementId("G-ABC123")).toBe("G-ABC123");
    expect(analyticsMeasurementId('G-ABC\" onload=evil')).toBeNull();
    expect(googleVerification('<script>bad</script>')).toBeUndefined();
  });
  it("uses the official domain instead of indexing local previews", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
    expect(siteOrigin()).toBe("https://teamvillemontessorischool.com");
    const urls = sitemap().map(entry => entry.url);
    expect(urls).toHaveLength(publicWebsitePaths.length);
    expect(urls.every(url => !/localhost|portal\/|demo\/|activate/.test(url))).toBe(true);
    expect(urls).toContain("https://teamvillemontessorischool.com/contact");
    const rules = robots().rules as { disallow: string[] };
    expect(rules.disallow).toContain("/teamville-portal");
    expect(rules.disallow).toContain("/api/");
    expect(websiteMetadata("/about", "About", "School introduction").alternates?.canonical).toBe("/about");
  });
  it("uses school contact information without invented ratings or pupil data", () => {
    const data = schoolStructuredData();
    expect(data["@type"]).toBe("School");
    expect(data.address.streetAddress).toBe("16 University Cres Rd");
    expect(data).not.toHaveProperty("aggregateRating");
    expect(data).not.toHaveProperty("student");
  });
});

describe("health checks", () => {
  it("serves uncached liveness without exposing configuration or records", async () => {
    const response = healthGet();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(Object.keys(await response.json()).sort()).toEqual(["checkedAt", "status"]);
    expect(await healthHead().text()).toBe("");
  });
  it("reports a failed dependency without exception or secret leakage", async () => {
    const result = await collectHealth(() => { throw new Error("postgres://private:secret@host/private-student-data"); }, false);
    expect(result.status).toBe("degraded");
    expect(result.database.status).toBe("error");
    expect(JSON.stringify(result)).not.toMatch(/secret|student|postgres/);
  });
  it("does not claim hosted readiness from credentials alone", async () => {
    const probe = vi.fn(); const result = await collectHealth(probe, true);
    expect(result.database.status).toBe("not_configured"); expect(probe).not.toHaveBeenCalled();
    const local = await collectHealth(() => ({ value: 1 }), false);
    expect(local.status).toBe("ok"); expect(local.database.responseMs).toBeGreaterThanOrEqual(0);
  });
});
