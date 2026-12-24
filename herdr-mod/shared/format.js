import { ALL_PROVIDERS } from "./providers.js";
// Formatting helpers for Manapoint Herdr integration

export const WARNING_AT = 60;
export const CRITICAL_AT = 85;

export function percentText(percent) {
  if (percent === null || percent === undefined || isNaN(percent)) return "--%";
  if (percent === 0) return "0%";
  if (percent > 0 && percent < 1) return "<1%";
  return `${Math.round(percent)}%`;
}

// Themes may be light (Paper, Herdr 98). Colors are #rrggbb or #rrggbbaa.
function luminance(color) {
  const hex = /^#([0-9a-f]{6})/i.exec(color ?? "")?.[1];
  if (!hex) return 0;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const isLight = (theme) => luminance(theme?.surface) > 0.5;

export function statusColor(percent, theme) {
  if (percent === null || percent === undefined || isNaN(percent)) return theme?.muted ?? "#94a3b8";
  const light = isLight(theme);
  if (percent >= CRITICAL_AT) return light ? "#b91c1c" : "#f87171"; // critical red
  if (percent >= WARNING_AT) return light ? "#854d0e" : "#fbbf24";  // warning yellow
  return light ? "#065f46" : "#34d399";                             // healthy green
}

export function statusBg(percent, theme) {
  if (percent === null || percent === undefined || isNaN(percent)) return theme?.surface ?? "#1e293b";
  if (percent >= CRITICAL_AT) return "#f871712e";
  if (percent >= WARNING_AT) return "#fbbf242e";
  return "#34d39922";
}

export function label(kind) {
  switch (kind) {
    case "Rolling": return "5H";
    case "Weekly": return "WEEK";
    case "Monthly": return "MONTH";
    default: return String(kind || "");
  }
}

export function shortLabel(kind) {
  switch (kind) {
    case "Rolling": return "5h";
    case "Weekly": return "7d";
    case "Monthly": return "30d";
    default: return String(kind || "");
  }
}

export function resetsInText(resetsAt, now = new Date()) {
  if (!resetsAt) return "";
  const deltaMs = new Date(resetsAt).getTime() - now.getTime();
  if (deltaMs <= 0) return "now";
  const MINUTE_MS = 60 * 1000;
  const HOUR_MS = 60 * MINUTE_MS;
  const DAY_MS = 24 * HOUR_MS;
  if (deltaMs < HOUR_MS) return `${Math.floor(deltaMs / MINUTE_MS)}m`;
  if (deltaMs < DAY_MS) return `${Math.floor(deltaMs / HOUR_MS)}h`;
  return `${Math.floor(deltaMs / DAY_MS)}d`;
}

const provider = (id) => ALL_PROVIDERS.find((p) => p.id === id);
export const providerShortName = (id, fullName) => provider(id)?.short ?? (fullName || id);
export const providerIcon = (id) => provider(id)?.icon ?? null;
export function providerBrandColor(id, theme) {
  const color = provider(id)?.color ?? "#94A3B8";
  return isLight(theme) && luminance(color) > 0.75 ? theme.foreground : color;
}
export const windowTag = (w) => [w.account, w.quotaGroup].filter(Boolean).map((v) => "[" + v + "] ").join("");

export function cardWorstPercent(card) {
  if (!card || !card.windows || card.windows.length === 0) return null;
  let max = -1;
  for (const w of card.windows) {
    if (typeof w.percent === "number") max = Math.max(max, w.percent);
  }
  return max >= 0 ? max : null;
}

export function remainingText(percent) {
  if (percent === null || percent === undefined || !Number.isFinite(percent)) return "—";
  const rem = Math.max(0, Math.min(100, 100 - percent));
  return `${Math.round(rem * 10) / 10}%`;
}

export function dateText(timestamp) {
  if (!timestamp) return "—";
  const d = new Date(timestamp);
  if (!Number.isFinite(d.getTime())) return "—";
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const h = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${m}/${day} ${h}:${min}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function historyRows(entries, provider = "", days = 7, now = Date.now()) {
  const rows = [];
  if (!Array.isArray(entries)) return rows;
  for (const entry of entries) {
    if (typeof entry?.timestamp !== "number") continue;
    if (entry.timestamp <= now - days * DAY_MS || entry.timestamp > now) continue;
    if (!Array.isArray(entry.cards)) continue;
    for (const card of entry.cards) {
      if (provider && card.id !== provider) continue;
      const wins = Array.isArray(card.windows) && card.windows.length > 0 ? card.windows : [null];
      for (const window of wins) {
        rows.push({ timestamp: entry.timestamp, card, window });
      }
    }
  }
  return rows.sort((a, b) => b.timestamp - a.timestamp);
}
