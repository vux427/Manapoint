// Every supported provider (CONTRACT.md §1.3). Adding one means registering it here.

import * as antigravity from "./antigravity.js";
import * as claude from "./claude.js";
import * as codex from "./codex.js";
import * as cursor from "./cursor.js";
import * as grok from "./grok.js";
import * as muse from "./muse.js";
import * as opencodeGo from "./opencode_go.js";

/** Google blue, from the Antigravity mark. */
const GOOGLE_BLUE = "#4285F4";
const ON_DARK = "#FFFFFF";
const ON_LIGHT = "#16181C";

const badge = (icon, background, foreground) => ({ icon, text: null, background, foreground });

/**
 * Three brand colours are near-black and are told apart by glyph shape; opencode gets
 * a white ground so the row is not one solid black block, and Antigravity's cards
 * share one mark because their independent quota pools belong to one subscription.
 */
const PROVIDERS = [
  {
    id: "opencode-go",
    kinds: ["Rolling", "Weekly", "Monthly"],
    herdr: { short: "OpenCode", icon: "opencode", color: "#38BDF8" },
    name: "opencode Go",
    credentialHint: "Go 金鑰或 OpenCode Console 登入",
    badge: badge("OpenCode", "#F2F2F2", ON_LIGHT),
    collect: opencodeGo.collect,
  },
  {
    id: "claude-code",
    kinds: ["Rolling", "Weekly"],
    herdr: { short: "Claude", icon: "claude", color: "#D97757" },
    name: "Claude Code",
    credentialHint: "Claude Code 登入狀態",
    badge: badge("Claude", "#D97757", ON_DARK),
    collect: claude.collect,
  },
  {
    id: "codex",
    kinds: ["Rolling", "Weekly", "Monthly"],
    herdr: { short: "Codex", icon: "openai", color: "#10A37F" },
    name: "Codex",
    credentialHint: "Codex CLI 登入狀態",
    badge: badge("OpenAI", "#000000", ON_DARK),
    collect: codex.collect,
  },
  {
    id: "grok",
    kinds: ["Weekly", "Monthly"],
    herdr: { short: "Grok", icon: "grok", color: "#E2E8F0" },
    name: "Grok",
    credentialHint: "Pi 或 OpenCode 的 xAI 訂閱登入",
    badge: badge("Grok", "#1A1A1A", ON_DARK),
    collect: grok.collect,
  },
  {
    id: "antigravity-gemini",
    kinds: ["Rolling", "Weekly"],
    herdr: { short: "Gemini", icon: "gemini", color: "#60A5FA" },
    name: antigravity.GEMINI_NAME,
    credentialHint: "Antigravity 登入狀態",
    badge: badge("Antigravity", GOOGLE_BLUE, ON_DARK),
    collect: () => antigravity.collect(antigravity.POOLS.gemini),
  },
  {
    id: "antigravity-3p",
    kinds: ["Rolling", "Weekly"],
    herdr: { short: "Agy 3P", icon: "antigravity", color: "#A78BFA" },
    name: antigravity.THIRD_PARTY_NAME,
    credentialHint: "Antigravity 登入狀態",
    badge: badge("Antigravity", GOOGLE_BLUE, ON_DARK),
    collect: () => antigravity.collect(antigravity.POOLS.thirdParty),
  },
  {
    id: "muse-code",
    kinds: ["Rolling", "Weekly"],
    herdr: { short: "Muse", icon: "muse", color: "#0866FF" },
    name: muse.PROVIDER_NAME,
    credentialHint: "Muse Code CLI 登入狀態（muse login）",
    badge: { icon: null, text: "M", background: "#0866FF", foreground: ON_DARK },
    collect: muse.collect,
  },
  {
    id: "cursor",
    kinds: ["Monthly"],
    herdr: { short: "Cursor", icon: "cursor", color: "#E2E8F0" },
    name: cursor.PROVIDER_NAME,
    credentialHint: "Cursor 桌面程式或 cursor-agent login 的本機登入",
    badge: badge("Cursor", "#14120B", ON_DARK),
    collect: cursor.collect,
  },
];

/** The wire shape: exclude host-specific styling and collectors. */
export const descriptor = ({ id, name, credentialHint, badge, kinds }) => ({ id, name, credentialHint, badge, kinds });

export const all = () => PROVIDERS;
export const byId = (id) => PROVIDERS.find((p) => p.id === id) ?? null;

/** Everything is on until the user says otherwise. */
export const defaultEnabled = () => PROVIDERS.map((p) => p.id);

/** All providers in the user's order. Anything the stored order does not mention (a
 * newly added provider) goes last; ids that no longer exist are skipped. */
export function inOrder(order) {
  if (!order) return [...PROVIDERS];
  const listed = order.map(byId).filter(Boolean);
  return [...listed, ...PROVIDERS.filter((p) => !listed.includes(p))];
}

/** Providers the user has ticked, in the order they arranged them. */
export function enabled(settings) {
  const on = settings.enabledProviders ?? defaultEnabled();
  return inOrder(settings.providerOrder).filter((p) => on.includes(p.id));
}
