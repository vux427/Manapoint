/** Explicit field allowlist for the archive and companion feeds. No projections. */
export function usageCard(c, includeAccount) {
  return {
    id: c.id, name: c.name, note: c.note ?? null, error: c.error ?? null,
    windows: (c.windows ?? []).map((w) => ({
      kind: w.kind, percent: w.percent, resetsAt: w.resetsAt ?? null,
      ...(includeAccount && typeof w.account === "string" ? { account: w.account } : {}),
      ...(typeof w.quotaGroup === "string" ? { quotaGroup: w.quotaGroup } : {}),
    })),
  };
}
