// Never serialize untrusted property names, paths, parser messages or response bodies.
import { NOT_READY, TRANSIENT, FAILED } from "./errors.js";

export function fileSummary(text, now = Date.now()) {
  if (text === null) return "unreadable";
  try {
    const root = JSON.parse(text.replace(/^\uFEFF/, ""));
    const oauth = root?.claudeAiOauth;
    const expires = oauth?.expiresAt ?? oauth?.expires_at ?? root?.xai?.expires;
    return Number.isFinite(expires) ? { expired: expires <= now } : "json";
  } catch {
    return "invalid-json";
  }
}

export async function providerSummary(provider) {
  try {
    const { windows, note } = await provider.collect();
    return { windows: windows.length, hasNote: Boolean(note) };
  } catch (err) {
    const kind = [NOT_READY, TRANSIENT, FAILED].includes(err?.kind) ? err.kind : "Error";
    const status = err?.status;
    return Number.isInteger(status) && status >= 100 && status <= 599 ? { kind, status } : { kind };
  }
}
