import { exec, appHome, shared, setShared } from "herdr";

const pending = new Map();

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
  const key = "manapoint." + field;
  const loading = cards ? "manapoint.loading" : "manapoint.historyLoading";
  setShared(loading, true);
  const request = load(field).then(({ source, items }) => {
    setShared(key, items);
    setShared(cards ? "manapoint.updatedAt" : "manapoint.historyUpdatedAt", Date.now());
    if (cards) setShared("manapoint.source", source);
    return items;
  }).catch(() => shared(key) ?? []).finally(() => {
    pending.delete(field);
    setShared(loading, false);
  });
  pending.set(field, request);
  return request;
}

export const fetchCards = () => refresh("cards");
export const fetchUsageHistory = () => refresh("history");
export const saveEnabledProviders = (ids) => setShared("manapoint.enabledProviders", ids);
