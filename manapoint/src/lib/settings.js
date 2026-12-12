// Persisted user preferences (CONTRACT.md §1.5), in %APPDATA%\Manapoint\settings.json.

import { readText, writeAtomicText } from "./io.js";
import { appDataDir } from "./paths.js";
import { clamp, isNumber } from "./values.js";

/** Slider floor. Between this and the 0.80 safe floor the user is on their own. */
export const MIN_OPACITY = 0.3;
export const MAX_OPACITY = 1.0;

export const LAYOUTS = ["Vertical", "Horizontal"];

/** UsageWindow kinds one can hide per provider. The desktop panel and tray obey
 * this; the keyboard widget has its own switches in iCUE and always gets full
 * data from the endpoint. */
export const VISIBLE_KINDS = ["Rolling", "Weekly", "Monthly"];

export function defaults() {
  return {
    themeName: "石墨",
    cardsLayout: "Vertical",
    panelOpacity: 0.85,
    enabledProviders: null, // null = never configured, so everything shows
    providerOrder: null, // null = registry order
    alerts: true, // notify when a window crosses 80% / 95%, or resets after being high
    historyIntervalMinutes: 5,
    visibleWindows: null, // null = never configured; per-provider visible kinds for the panel
  };
}

const idList = (v) => (Array.isArray(v) && v.every((x) => typeof x === "string") ? [...new Set(v)] : null);

/** Anything but an array means "never narrowed": every kind stays visible. */
const visibleKinds = (v) => (Array.isArray(v) ? v.filter((x) => VISIBLE_KINDS.includes(x)) : [...VISIBLE_KINDS]);

const visibleWindows = (v) => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  return Object.fromEntries(Object.entries(v).map(([id, kinds]) => [id, visibleKinds(kinds)]));
};

/**
 * Pull any stored shape back into range. Older files may hold values outside the
 * current range, and a hand-edited one may hold anything at all; losing a single bad
 * field is better than refusing to start.
 */
export function normalize(raw) {
  const d = defaults();
  if (!raw || typeof raw !== "object") return d;
  return {
    themeName: typeof raw.themeName === "string" ? raw.themeName : d.themeName,
    cardsLayout: LAYOUTS.includes(raw.cardsLayout) ? raw.cardsLayout : d.cardsLayout,
    panelOpacity: isNumber(raw.panelOpacity)
      ? clamp(raw.panelOpacity, MIN_OPACITY, MAX_OPACITY)
      : d.panelOpacity,
    enabledProviders: idList(raw.enabledProviders),
    providerOrder: idList(raw.providerOrder),
    alerts: typeof raw.alerts === "boolean" ? raw.alerts : d.alerts,
    historyIntervalMinutes: Number.isInteger(raw.historyIntervalMinutes) && raw.historyIntervalMinutes >= 1 && raw.historyIntervalMinutes <= 1440
      ? raw.historyIntervalMinutes : d.historyIntervalMinutes,
    // 0.4.2 stored this under widgetWindows; honour it once, then persist the new key.
    visibleWindows: visibleWindows(raw.visibleWindows ?? raw.widgetWindows),
  };
}

const file = () => appDataDir() + "/settings.json";

export async function load(fallback = defaults()) {
  const text = await readText(file());
  if (text === null) return { ...fallback };
  try {
    return normalize(JSON.parse(text));
  } catch {
    return { ...fallback };
  }
}

// Serialize edits in this process. Re-read for sequential edits from other clients.
let pending = Promise.resolve();
export function update(edit, current = defaults()) {
  const result = pending.then(async () => {
    const next = await load(current);
    edit(next);
    const settings = normalize(next);
    if (globalThis.tjs) await writeAtomicText(file(), JSON.stringify(settings, null, 2));
    return settings;
  });
  pending = result.catch(() => {});
  return result;
}
