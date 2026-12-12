import { alertsFor } from "./alerts.js";
import * as cache from "./cache.js";
import { fromOutcomes } from "./cards.js";
import { transient } from "./errors.js";
import * as trend from "./trend.js";

/** A provider still out at the deadline reads as a transient failure: its card keeps
 * the last good numbers with a note, exactly like a timed-out request in the app. */
function withDeadline(promise, ms) {
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(transient("連線逾時，顯示上次數字")), ms);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

/** One parallel batch. Only new measurements affect trends and threshold alerts. */
export async function collectBatch(providers, { lastGood, history }, { deadlineMs, now = Date.now } = {}) {
  const outcomes = await Promise.allSettled(providers.map((provider) => {
    const pending = Promise.resolve().then(() => provider.collect());
    return deadlineMs ? withDeadline(pending, deadlineMs) : pending;
  }));
  const before = { ...lastGood };
  const cards = fromOutcomes(providers, outcomes, lastGood);
  const timestamp = now();
  const alerts = new Map();
  providers.forEach(({ id, name }, i) => {
    const result = outcomes[i];
    if (result.status !== "fulfilled" || !result.value.windows.length) return;
    const { windows } = result.value;
    for (const w of windows) trend.record(history, trend.windowKey(id, w), timestamp, w.percent);
    alerts.set(id, alertsFor(name, before[id]?.windows, windows));
  });
  trend.prune(history, timestamp);
  await Promise.all([cache.save(lastGood), trend.save(history)]);
  return { cards, alerts, timestamp };
}
