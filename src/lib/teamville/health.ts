export type DatabaseHealth = "ok" | "error" | "not_configured";
export type HealthReport = { status: "ok" | "degraded"; checkedAt: string; database: { status: DatabaseHealth; responseMs: number | null }; environment: "local" | "hosted" };

/** No exception text, credentials, record counts or personal data leave this check. */
export async function collectHealth(probe: () => unknown | Promise<unknown>, hostedWithoutAdapter: boolean): Promise<HealthReport> {
  const checkedAt = new Date().toISOString();
  if (hostedWithoutAdapter) return { status: "degraded", checkedAt, database: { status: "not_configured", responseMs: null }, environment: "hosted" };
  const start = performance.now();
  try { await probe(); return { status: "ok", checkedAt, database: { status: "ok", responseMs: Math.round(performance.now() - start) }, environment: "local" }; }
  catch { return { status: "degraded", checkedAt, database: { status: "error", responseMs: null }, environment: "local" }; }
}
