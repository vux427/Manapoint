// Token rules, ported from the Rust *_token modules: when to refresh, how a refresh
// reply folds in, and that write-back never disturbs anything else in the file.

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import * as ag from "../src/providers/antigravity_token.js";
import * as claude from "../src/providers/claude_token.js";
import * as codex from "../src/providers/codex_token.js";
import * as xai from "../src/providers/xai_token.js";
import { jwtExp, parseDatetime } from "../src/lib/values.js";

const now = 1788624612000;
const min = (m) => now + m * 60_000;

function jwt(payload) {
  const b64 = (s) => Buffer.from(s).toString("base64url");
  return `${b64('{"alg":"none"}')}.${b64(JSON.stringify(payload))}.sig`;
}

describe("expiry skew (Claude, xAI)", () => {
  for (const [name, mod] of [["claude", claude], ["xai", xai]]) {
    it(`${name}: refreshes within five minutes, or with no expiry`, () => {
      const e = (expiresMs, access = "a") => ({ access, refresh: "r", expiresMs });
      assert.equal(mod.needsRefresh(e(min(120)), now), false);
      assert.equal(mod.needsRefresh(e(min(-60)), now), true);
      assert.equal(mod.needsRefresh(e(min(4)), now), true);
      assert.equal(mod.needsRefresh(e(min(6)), now), false);
      assert.equal(mod.needsRefresh(e(0), now), true);
      assert.equal(mod.needsRefresh(e(min(120), ""), now), true);
    });
  }
});

describe("Claude token", () => {
  it("rotates tokens; keeps old refresh and expiry when absent", () => {
    const old = { access: "a", refresh: "old-r", expiresMs: min(30) };
    const rotated = claude.applyRefresh(old, `{"access_token":"new","refresh_token":"new-r","expires_in":7200}`, now);
    assert.deepEqual(rotated, { access: "new", refresh: "new-r", expiresMs: min(120) });
    const partial = claude.applyRefresh(old, `{"access_token":"new"}`, now);
    assert.equal(partial.refresh, "old-r");
    assert.equal(partial.expiresMs, min(30));
  });

  it("a reply without access_token is transient", () => {
    assert.throws(
      () => claude.applyRefresh({ access: "a", refresh: "r", expiresMs: 0 }, `{"refresh_token":"x"}`, now),
      (err) => err.keepsLastGood && /access_token/.test(err.message),
    );
  });

  it("merge preserves sibling metadata and drops snake_case aliases", () => {
    const original = `{"claudeAiOauth":{"accessToken":"old","refreshToken":"old-r","expiresAt":1,
      "access_token":"stale","scopes":["user:inference"],"subscriptionType":"max"},"other":1}`;
    const node = JSON.parse(claude.mergeEntry(original, { access: "new", refresh: "new-r", expiresMs: 2 })).claudeAiOauth;
    assert.equal(node.accessToken, "new");
    assert.equal(node.expiresAt, 2);
    assert.equal(node.subscriptionType, "max");
    assert.equal(node.access_token, undefined);
  });

  it("parses snake_case and rejects a blank access token", () => {
    assert.deepEqual(
      claude.parseEntry({ claudeAiOauth: { access_token: "a", refresh_token: "r", expires_at: 5 } }),
      { access: "a", refresh: "r", expiresMs: 5 },
    );
    assert.equal(claude.parseEntry({ claudeAiOauth: { accessToken: "  " } }), null);
  });

  it("sends the public client in the refresh form", () => {
    assert.deepEqual(claude.refreshForm("s"), { grant_type: "refresh_token", refresh_token: "s", client_id: claude.CLIENT_ID });
  });
});

describe("Codex token", () => {
  const entry = (access, lastRefreshMs = now) => ({ access, refresh: "r", idToken: "id", accountId: "acc", lastRefreshMs });

  it("reads exp from the JWT payload, rejects malformed tokens", () => {
    assert.equal(jwtExp(jwt({ exp: 1788628212 })), 1788628212);
    assert.equal(jwtExp("not-a-jwt"), null);
    assert.equal(jwtExp("a.b.c.d"), null);
    assert.equal(jwtExp(jwt({ no_exp: 1 })), null);
  });

  it("refreshes a JWT within the skew, or a stale session without one", () => {
    const soon = Math.floor(min(4) / 1000);
    const later = Math.floor(min(6) / 1000);
    assert.equal(codex.needsRefresh(entry(jwt({ exp: soon })), now), true);
    assert.equal(codex.needsRefresh(entry(jwt({ exp: later })), now), false);
    assert.equal(codex.needsRefresh(entry("opaque", now - 9 * 86_400_000), now), true);
    assert.equal(codex.needsRefresh(entry("opaque", now - 2 * 86_400_000), now), false);
    assert.equal(codex.needsRefresh(entry("", null), now), true);
  });

  it("folds a reply in, keeping what it omits and stamping the time", () => {
    const u = codex.applyRefresh(entry("old"), `{"access_token":"new-a"}`, now);
    assert.deepEqual(u, { access: "new-a", refresh: "r", idToken: "id", accountId: "acc", lastRefreshMs: now });
    assert.throws(() => codex.applyRefresh(entry(""), `{}`, now), (e) => e.keepsLastGood);
  });

  it("merge only touches tokens and last_refresh", () => {
    const original = `{"auth_mode":"chatgpt","OPENAI_API_KEY":"keep-me",
      "tokens":{"id_token":"old-id","access_token":"old","refresh_token":"old-r","account_id":"acc"},
      "last_refresh":"2026-01-01T00:00:00.000Z"}`;
    const root = JSON.parse(codex.mergeEntry(original, { ...entry("new"), refresh: "new-r" }));
    assert.equal(root.OPENAI_API_KEY, "keep-me");
    assert.equal(root.tokens.access_token, "new");
    assert.equal(root.tokens.refresh_token, "new-r");
    assert.equal(parseDatetime(root.last_refresh), now);
  });
});

describe("xAI token", () => {
  it("rotates, defaults a missing expires_in to an hour", () => {
    const old = { type: "oauth", access: "a", refresh: "old-r", expiresMs: now };
    assert.equal(xai.applyRefresh(old, `{"access_token":"n","refresh_token":"n-r","expires_in":7200}`, now).expiresMs, min(120));
    const d = xai.applyRefresh(old, `{"access_token":"n"}`, now);
    assert.equal(d.refresh, "old-r");
    assert.equal(d.expiresMs, min(60));
  });

  it("merge only touches the xai node", () => {
    const original = `{"opencode-go":{"key":"sk-keep"},"xai":{"type":"oauth","access":"old","refresh":"old-r","expires":1}}`;
    const root = JSON.parse(xai.mergeEntry(original, { type: "oauth", access: "new", refresh: "new-r", expiresMs: 2 }));
    assert.equal(root["opencode-go"].key, "sk-keep");
    assert.deepEqual(root.xai, { type: "oauth", access: "new", refresh: "new-r", expires: 2 });
  });

  it("requires an xai section with a real access token", () => {
    assert.equal(xai.parseEntry({ "opencode-go": { key: "k" } }), null);
    assert.equal(xai.parseEntry({ xai: { access: "  " } }), null);
  });
});

describe("Antigravity token", () => {
  const REAL_BLOB = `{"token":{"access_token":"ya29.token","token_type":"Bearer",
    "refresh_token":"1//refresh","expiry":"2026-09-09T00:37:23.7530207+08:00"},"auth_method":"consumer"}`;
  const bytes = (s) => new TextEncoder().encode(s);

  it("parses the real blob, a BOM, and the flat older shape", () => {
    const e = ag.parseEntry(bytes(REAL_BLOB));
    assert.equal(e.access, "ya29.token");
    assert.equal(e.refresh, "1//refresh");
    assert.equal(e.expiresMs, Date.UTC(2026, 8, 8, 16, 37, 23, 753));
    assert.ok(ag.parseEntry(bytes("﻿" + REAL_BLOB)));
    const flat = ag.parseEntry(bytes(`{"access_token":"flat","refresh_token":"fr"}`));
    assert.equal(flat.access, "flat");
    assert.equal(flat.expiresMs, null);
  });

  it("rejects blobs without an access token", () => {
    assert.equal(ag.parseEntry(bytes(`{"token":{"refresh_token":"r"}}`)), null);
    assert.equal(ag.parseEntry(bytes(`{"token":{"access_token":"  "}}`)), null);
    assert.equal(ag.parseEntry(bytes("not json")), null);
  });

  it("refreshes within the skew or with an unknown expiry", () => {
    const e = (m) => ({ access: "a", refresh: "r", expiresMs: m === null ? null : min(m) });
    assert.equal(ag.needsRefresh(e(120), now), false);
    assert.equal(ag.needsRefresh(e(4), now), true);
    assert.equal(ag.needsRefresh(e(6), now), false);
    assert.equal(ag.needsRefresh(e(null), now), true);
  });

  it("sends the public installed-app client for legacy and unified logins", () => {
    const legacy = ag.refreshForm("s");
    assert.equal(legacy.client_id, ag.CLIENT_ID);
    assert.ok(legacy.client_secret.startsWith("GOCSPX-"));
    assert.equal(legacy.grant_type, "refresh_token");
    const unified = ag.refreshForm("s", ag.UNIFIED_CLIENT);
    assert.equal(unified.client_id, ag.UNIFIED_CLIENT_ID);
    assert.notEqual(unified.client_id, legacy.client_id);
    assert.ok(unified.client_secret.startsWith("GOCSPX-"));
    assert.notEqual(unified.client_secret, legacy.client_secret);
    assert.equal(unified.grant_type, "refresh_token");
  });

  it("parses a refresh reply, defaulting a missing expiry", () => {
    assert.deepEqual(ag.parseRefresh(`{"access_token":"fresh","expires_in":1800}`, "r", now),
      { access: "fresh", expiresMs: now + 1_800_000, mintedFrom: "r" });
    assert.equal(ag.parseRefresh(`{"access_token":"fresh"}`, "r", now).expiresMs, now + 3_600_000);
    assert.throws(() => ag.parseRefresh(`{"expires_in":1800}`, "r", now), (e) => e.keepsLastGood);
  });

  it("parses the unified keyring blob without carrying account email", () => {
    const unified = `{"token":{"access_token":"ya29.unified","token_type":"Bearer",
      "refresh_token":"1//unified","expiry":"2026-12-25T17:29:39.9340261+08:00"},
      "auth_method":"consumer","unified":true,"id_token_email":"user@example.invalid"}`;
    const e = ag.parseEntry(bytes(unified));
    assert.equal(e.access, "ya29.unified");
    assert.equal(e.refresh, "1//unified");
    assert.equal(e.expiresMs, Date.UTC(2026, 11, 25, 9, 29, 39, 934));
    assert.equal(e.authMethod, "consumer");
    assert.equal(e.unified, true);
    assert.equal("id_token_email" in e, false);
  });

  it("reads the unified keyring target before the legacy one", async () => {
    const unifiedBlob = bytes(`{"token":{"access_token":"ya29.unified","refresh_token":"1//u"},"unified":true}`);
    const legacyBlob = bytes(`{"token":{"access_token":"ya29.legacy","refresh_token":"1//l"}}`);
    const seen = [];
    const entry = await ag.readEntry(async (target) => {
      seen.push(target);
      if (target === ag.UNIFIED_KEYRING_TARGET) return unifiedBlob;
      if (target === ag.KEYRING_TARGET) return legacyBlob;
      return null;
    });
    assert.deepEqual(seen, [ag.UNIFIED_KEYRING_TARGET]);
    assert.equal(entry.access, "ya29.unified");
    assert.equal(entry.refresh, "1//u");
  });

  it("falls back to the legacy keyring target when unified is absent", async () => {
    const legacyBlob = bytes(`{"token":{"access_token":"ya29.legacy","refresh_token":"1//l"}}`);
    const seen = [];
    const entry = await ag.readEntry(async (target) => {
      seen.push(target);
      return target === ag.KEYRING_TARGET ? legacyBlob : null;
    });
    assert.deepEqual(seen, [ag.UNIFIED_KEYRING_TARGET, ag.KEYRING_TARGET]);
    assert.equal(entry.access, "ya29.legacy");
    assert.equal(entry.refresh, "1//l");
  });

  it("asks to sign in again when unified exists but is malformed instead of reading legacy", async () => {
    const legacyBlob = bytes(`{"token":{"access_token":"ya29.legacy","refresh_token":"1//l"}}`);
    await assert.rejects(
      ag.readEntry(async (target) => (target === ag.UNIFIED_KEYRING_TARGET ? bytes("not json") : legacyBlob)),
      (err) => err.kind === "NotReady" && /重新登入/.test(err.message),
    );
  });

  it("reports not signed in when neither keyring target exists", async () => {
    await assert.rejects(
      ag.readEntry(async () => null),
      (err) => err.kind === "NotReady" && /尚未登入/.test(err.message),
    );
  });

  it("preserves a Credential Manager error when the fallback target is absent", async () => {
    await assert.rejects(
      ag.readEntry(async (target) => {
        if (target === ag.UNIFIED_KEYRING_TARGET) throw new Error("CredReadW failed (5)");
        return null;
      }),
      (err) => err.kind === "NotReady" && /Windows 憑證管理員/.test(err.message),
    );
  });

  it("refreshes unified keyring entries with the unified OAuth client and falls back once on unauthorized_client", async () => {
    const originalTjs = globalThis.tjs;
    const originalFetch = globalThis.fetch;
    globalThis.tjs = { env: {} };
    const sent = [];
    const runWith = async (entry, responses) => {
      sent.length = 0;
      globalThis.fetch = async (url, options) => {
        assert.equal(url, ag.TOKEN_URL);
        sent.push(new URLSearchParams(options.body).get("client_id"));
        const next = responses.shift();
        return { status: next.status, text: async () => JSON.stringify(next.body) };
      };
      return ag.accessToken(entry);
    };
    try {
      const ok = await runWith(
        { access: "", refresh: "r-unified-1", expiresMs: null, unified: true, source: "keyring" },
        [{ status: 200, body: { access_token: "fresh-u", expires_in: 3600 } }],
      );
      assert.equal(ok, "fresh-u");
      assert.deepEqual(sent, [ag.UNIFIED_CLIENT_ID]);

      const recovered = await runWith(
        { access: "", refresh: "r-keyring-no-flag", expiresMs: null, source: "keyring" },
        [
          { status: 401, body: { error: "unauthorized_client", error_description: "Unauthorized" } },
          { status: 200, body: { access_token: "fresh-fallback", expires_in: 3600 } },
        ],
      );
      assert.equal(recovered, "fresh-fallback");
      assert.deepEqual(sent, [ag.CLIENT_ID, ag.UNIFIED_CLIENT_ID]);

      await assert.rejects(
        () => runWith(
          { access: "", refresh: "r-unified-bad", expiresMs: null, unified: true, source: "keyring" },
          [
            { status: 401, body: { error: "unauthorized_client" } },
            { status: 401, body: { error: "unauthorized_client" } },
          ],
        ),
        (err) => err.kind === "Transient" && err.keepsLastGood && /unauthorized_client/.test(err.detail) &&
          !/unauthorized_client|重新登入/.test(err.message),
      );
      assert.deepEqual(sent, [ag.UNIFIED_CLIENT_ID, ag.CLIENT_ID]);

      await assert.rejects(
        () => runWith(
          { access: "", refresh: "r-plugin-bad", expiresMs: null, source: "plugin" },
          [{ status: 401, body: { error: "unauthorized_client" } }],
        ),
        (err) => err.kind === "Transient" && err.keepsLastGood,
      );
      assert.deepEqual(sent, [ag.CLIENT_ID]);
    } finally {
      globalThis.tjs = originalTjs;
      globalThis.fetch = originalFetch;
    }
  });
});
