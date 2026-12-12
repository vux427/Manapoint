// Manapoint headless: one polling round, printed as JSON on stdout, then exit.
//
// For companions that cannot host the panel, chiefly the Herdr desktop mod
// (herdr-mod/): it runs this when no Manapoint app answers on the loopback feed.
//
//   tjs run src/cli.js [--deadline <ms>]
//   manapoint-cli.exe   [--deadline <ms>]      (tjs compile of the bundle)
//
// --history and --set-enabled-providers <csv> never poll. An empty CSV disables all.
// stdout carries one JSON object. Diagnostics go to stderr.

import { collectBatch } from "./lib/collection.js";
import * as cache from "./lib/cache.js";
import * as cards from "./lib/cards.js";
import { fullPayload } from "./lib/local_api.js";
import * as settingsFile from "./lib/settings.js";
import * as trend from "./lib/trend.js";
import * as usageHistory from "./lib/usage_history.js";
import * as registry from "./providers/registry.js";

/** Callers such as Herdr's exec stop waiting at 30 s; finish well before that. */
const DEFAULT_DEADLINE_MS = 25_000;

export async function round({ deadlineMs = DEFAULT_DEADLINE_MS, now = Date.now } = {}) {
  const settings = await settingsFile.load();
  const lastGood = await cache.load();
  const history = await trend.load();
  const providers = registry.enabled(settings);

  const batch = await collectBatch(providers, { lastGood, history }, { deadlineMs, now });
  const { cards: stored, timestamp } = batch;
  const entries = await usageHistory.load(timestamp);
  if (!entries.length || timestamp - entries.at(-1).timestamp >= settings.historyIntervalMinutes * 60_000) {
    entries.push(usageHistory.snapshot(stored, timestamp));
    try {
      await usageHistory.save(entries);
    } catch {
      console.error("[manapoint-cli] usage history not saved");
    }
  }
  return {
    ...fullPayload(cards.applyVisibility(stored, settings.visibleWindows), timestamp),
    source: "cli",
    alerts: settings.alerts ? [...batch.alerts.values()].flat() : [],
  };
}

export async function runCli(args) {
  const [flag, value] = args;
  if (!args.length) return round();
  if (flag === "--history" && args.length === 1) return { ok: true, history: await usageHistory.load() };
  if (flag === "--set-enabled-providers" && args.length === 2) {
    const ids = value.split(",").map((s) => s.trim()).filter(Boolean);
    if (ids.some((id) => !registry.byId(id))) throw new Error("Unknown provider");
    const settings = await settingsFile.update((s) => { s.enabledProviders = ids; });
    return { ok: true, enabledProviders: settings.enabledProviders };
  }
  if (flag === "--deadline" && args.length === 2) {
    const ms = Number(value);
    if (Number.isInteger(ms) && ms >= 1000 && ms <= 120_000) return round({ deadlineMs: ms });
  }
  throw new Error("Expected --history, --deadline <1000..120000> or --set-enabled-providers <csv>");
}

async function main() {
  // txiki includes the executable and (in source mode) script path.
  const argv = globalThis.tjs.args;
  const args = argv.slice(argv[1] === "run" ? 3 : 1);
  try {
    console.log(JSON.stringify(await runCli(args)));
  } catch (err) {
    console.error("[manapoint-cli]", err?.message ?? err);
    console.log(JSON.stringify({ app: "manapoint", version: 1, source: "cli", error: "Command failed" }));
    return globalThis.tjs.exit(1);
  }
  // Pending keep-alive sockets or timers must not hold the caller hostage.
  globalThis.tjs?.exit?.(0);
}

if (globalThis.tjs) main();
