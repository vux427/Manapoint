import { exec, appHome, shared, setShared } from "herdr";

const pending = new Map();
// Herdr rewrites all shared state to disk on every change, so the multi-megabyte
// history stays in this module instead.
let history = [];

async function load(field) {
  try {
    const res = await fetch("http://127.0.0.1:47901/v1/" + field);
    const json = res?.ok && await res.json();
    if (Array.isArray(json?.[field])) return { source: "app", items: json[field] };
  } catch {
    // No desktop listener. The release includes the same revision of the CLI.
  }
  const bin = appHome().replace(/\\/g, "/") + "/mods/manapoint-status/bin/manapoint-cli.exe";
  const result = await exec(bin, field === "history" ? ["--history"] : ["--deadline", "15000"]);
  if (result?.code !== 0) throw new Error("collector unavailable");
  const items = JSON.parse(result.stdout.trim().split("\n").pop())[field];
  if (!Array.isArray(items)) throw new Error("invalid collector response");
  return { source: "cli", items };
}

function refresh(field) {
  if (pending.has(field)) return pending.get(field);
  const cards = field === "cards";
  const loading = cards ? "manapoint.loading" : "manapoint.historyLoading";
  setShared(loading, true);
  const request = load(field).then(({ source, items }) => {
    if (cards) {
      setShared("manapoint.cards", items);
      setShared("manapoint.updatedAt", Date.now());
      setShared("manapoint.source", source);
    } else {
      history = items;
    }
    return items;
  }).catch(() => cards ? shared("manapoint.cards") ?? [] : history).finally(() => {
    pending.delete(field);
    setShared(loading, false);
  });
  pending.set(field, request);
  return request;
}

export const usageHistory = () => history;
// Drops the copy that v0.4.22 and earlier left in shared state.
export function dropSharedHistory() {
  if (shared("manapoint.history") != null) setShared("manapoint.history", null);
}
export const fetchCards = () => refresh("cards");
export const fetchUsageHistory = () => refresh("history");
export const saveEnabledProviders = (ids) => setShared("manapoint.enabledProviders", ids);
