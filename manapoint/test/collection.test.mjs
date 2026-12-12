import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { round, runCli } from "../src/cli.js";
import { all, byId } from "../src/providers/registry.js";
import { materializeFixture } from "../src/lib/fixture.js";
import { transient } from "../src/lib/errors.js";

function profile(t, settings) {
  const key = "/test/Manapoint/settings.json";
  const files = new Map([[key, JSON.stringify(settings)]]);
  const original = globalThis.tjs;
  globalThis.tjs = {
    env: { APPDATA: "/test", MANAPOINT_LOCAL_API: "0" },
    async makeDir() {},
    async readFile(path) {
      if (!files.has(path)) throw new Error("missing");
      return new TextEncoder().encode(files.get(path));
    },
    async writeFile(path, bytes) { files.set(path, new TextDecoder().decode(bytes)); },
    async rename(from, to) { files.set(to, files.get(from)); files.delete(from); },
  };
  t.after(() => { globalThis.tjs = original; });
  for (const p of all()) t.mock.method(p, "collect", () => ({
    windows: [{ kind: p.kinds[0], percent: 45, resetsAt: null }], note: null,
  }));
  return () => JSON.parse(files.get(key));
}

it("joins a delayed poll, drops disabled results and follows the latest order including new cards", async (t) => {
  profile(t, { enabledProviders: ["codex", "grok"] });
  const { api } = await import("../src/main.js");
  const started = Promise.withResolvers();
  const delayed = Promise.withResolvers();
  byId("codex").collect.mock.mockImplementation(() => { started.resolve(); return delayed.promise; });
  const first = api.refresh();
  const joined = api.refresh();
  await started.promise;
  await api.set_provider_enabled({ id: "codex", enabled: false });
  await api.set_provider_enabled({ id: "cursor", enabled: true });
  await api.set_provider_order({ ids: ["cursor", "grok", "cursor"] });
  delayed.resolve({ windows: [{ kind: "Weekly", percent: 91 }], note: null });
  for (const result of [await first, await joined, await api.get_cards()]) {
    assert.deepEqual(result.map((c) => c.id), ["cursor", "grok"]);
    assert.equal(result[0].windows[0].percent, 45);
  }
  for (const id of ["grok", "codex", "cursor"]) assert.equal(byId(id).collect.mock.callCount(), 1);
  await api.set_provider_enabled({ id: "cursor", enabled: false });
  await api.set_provider_enabled({ id: "grok", enabled: false });
  assert.deepEqual(await api.get_cards(), []);
});

it("preserves CLI changes on desktop edits and acknowledges only successful writes", async (t) => {
  const saved = profile(t, { enabledProviders: ["claude-code"] });
  const { api } = await import("../src/main.js?edits");
  await api.get_state();
  await runCli(["--set-enabled-providers", "cursor,cursor"]);
  await Promise.all([api.set_theme({ name: "紙白" }), api.set_alerts({ enabled: false })]);
  assert.deepEqual(saved().enabledProviders, ["cursor"]);
  assert.equal(saved().themeName, "紙白");
  assert.equal(saved().alerts, false);
  await api.refresh();
  assert.deepEqual((await api.get_cards()).map((c) => c.id), ["cursor"]);
  const rename = t.mock.method(globalThis.tjs, "rename", async () => { throw new Error("full"); });
  await assert.rejects(api.set_theme({ name: "石墨" }), /full/);
  assert.equal((await api.get_state()).settings.themeName, "紙白");
  rename.mock.restore();
  await api.set_theme({ name: "石墨" });
  assert.equal(saved().themeName, "石墨");
});

it("never polls on selection, invalid input or history, including an explicit empty list", async (t) => {
  const saved = profile(t, { enabledProviders: ["codex"] });
  for (const args of [["--set-enabled-providers"], ["--set-enabled-providers", "typo"], ["--deadline", "10"], ["--unknown"]]) {
    await assert.rejects(runCli(args));
  }
  assert.deepEqual(saved().enabledProviders, ["codex"]);
  assert.deepEqual(await runCli(["--set-enabled-providers", ""]), { ok: true, enabledProviders: [] });
  assert.deepEqual(saved().enabledProviders, []);
  assert.deepEqual((await runCli(["--history"])).history, []);
  assert.ok(all().every((p) => !p.collect.mock.callCount()));
});

it("archives hidden pools only when due, keeps stale readings and alerts on fresh crossings", async (t) => {
  const id = "antigravity-gemini";
  profile(t, { enabledProviders: [id], visibleWindows: { [id]: ["Weekly"] }, historyIntervalMinutes: 60 });
  const fixture = JSON.parse(readFileSync(new URL("./fixtures/multi-account.json", import.meta.url)));
  const now = Date.now();
  const card = materializeFixture(fixture, now).find((c) => c.id === id);
  const collect = byId(id).collect;
  collect.mock.mockImplementation(() => card);
  const first = await round({ now: () => now - 1000 });
  assert.ok(first.cards[0].windows.every((w) => w.kind === "Weekly"));
  const pool = first.cards[0].windows.find((w) => w.quotaGroup);
  assert.equal(pool.account, "agy");
  assert.equal(pool.quotaGroup, "Argon");
  card.windows.find((w) => w.quotaGroup).percent = 97;
  const next = await round({ now: () => now });
  assert.match(next.alerts[0], /agy.*Argon/);
  collect.mock.mockImplementation(() => { throw transient("retry"); });
  const stale = await round();
  assert.equal(stale.cards[0].note, "retry");
  assert.deepEqual(stale.alerts, []);
  const { history } = await runCli(["--history"]);
  assert.equal(history.length, 1);
  assert.equal(history[0].cards[0].windows.length, card.windows.length);
});

it("times out a slow CLI provider without replacing the last good reading", async (t) => {
  profile(t, { enabledProviders: ["cursor"] });
  await round();
  byId("cursor").collect.mock.mockImplementation(() => new Promise(() => {}));
  const result = await round({ deadlineMs: 5 });
  assert.equal(result.cards[0].windows[0].percent, 45);
  assert.match(result.cards[0].note, /逾時/);
  assert.deepEqual(result.alerts, []);
});
