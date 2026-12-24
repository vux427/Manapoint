import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { runInNewContext } from "node:vm";
import { buildHerdr } from "../../scripts/build-herdr.mjs";
import { syncLayouts, withQuotaBar } from "../../herdr-mod/shared/layouts.js";
import { all, descriptor } from "../src/providers/registry.js";
import { payload } from "../src/lib/local_api.js";
import { materializeFixture } from "../src/lib/fixture.js";
import { renderPanel } from "../src/frontend/panel_renderer.js";
import { THEMES } from "../src/frontend/themes.js";
import { ICONS } from "../src/frontend/icons.js";
import { defaults } from "../src/lib/settings.js";

const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const clock = Date.UTC(2030, 0, 1);
const fixture = (name) => materializeFixture(JSON.parse(read("./fixtures/" + name + ".json")), clock);
const cards = fixture("multi-account");

it("stages self-contained Herdr catalogs with each mod's own assets", async (t) => {
  const ids = all().map((provider) => provider.id);
  assert.equal(new Set(ids).size, ids.length);
  const temp = mkdtempSync(join(tmpdir(), "manapoint-stage-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  buildHerdr(temp, import.meta.filename);
  assert.ok(existsSync(join(temp, "mods/manapoint-status/bin/manapoint-cli.exe")));
  for (const mod of ["manapoint-popup", "manapoint-status"]) {
    const base = join(temp, "mods", mod);
    const format = await import(pathToFileURL(join(base, "format.js")));
    const { ALL_PROVIDERS } = await import(pathToFileURL(join(base, "providers.js")));
    assert.deepEqual(ALL_PROVIDERS.map((p) => p.id), all().map((p) => p.id));
    for (const provider of all()) {
      const { badge, kinds, id } = descriptor(provider);
      assert.ok((badge.icon && ICONS[badge.icon]) || badge.text);
      assert.ok(kinds.length && new Set(kinds).size === kinds.length);
      assert.equal(format.providerIcon(id), "mods/" + mod + "/icons/" + provider.herdr.icon + ".svg");
      assert.ok(existsSync(join(temp, format.providerIcon(id))));
    }
    for (const theme of [{ surface: "#c0c0c0", foreground: "#000000" }, { surface: "#17191c" }]) {
      const dark = theme.surface === "#17191c";
      assert.equal(format.statusColor(0, theme) === "#34d399", dark);
      assert.equal(format.providerBrandColor("grok", theme) === "#E2E8F0", dark);
    }
    const rows = format.historyRows([{ timestamp: clock, cards }], "", 7, clock);
    const argon = rows.find((row) => row.window?.quotaGroup === "Argon");
    assert.equal(format.windowTag(argon.window), "[agy] [Argon] ");
  }
});

it("accepts empty Herdr feeds and display preferences without invoking the global CLI setter", async (t) => {
  const state = new Map();
  const calls = [];
  const context = {
    appHome: () => "X:/isolated", shared: (key) => state.get(key),
    setShared: (key, value) => state.set(key, value),
    exec: async (file, args) => {
      calls.push([file, ...args]);
      return { code: 0, stdout: JSON.stringify({ cards, history: [] }), stderr: "private" };
    },
    fetch: async () => ({ ok: true, json: async () => ({ cards: [], history: [] }) }),
  };
  globalThis.modHost = context;
  t.after(() => { delete globalThis.modHost; });
  const source = read("../../herdr-mod/shared/data.js")
    .replace(/import (\{.*\}) from "herdr";/, "const $1 = globalThis.modHost;")
    .replace("await fetch(", "await globalThis.modHost.fetch(");
  const mod = await import("data:text/javascript," + encodeURIComponent(source));
  assert.deepEqual(await mod.fetchCards(), []);
  assert.deepEqual(await mod.fetchUsageHistory(), []);
  await mod.saveEnabledProviders([]);
  assert.deepEqual(state.get("manapoint.enabledProviders"), []);
  assert.deepEqual(calls, []);
  context.fetch = async () => ({ ok: false });
  const first = mod.fetchCards();
  assert.equal(first, mod.fetchCards());
  assert.deepEqual(await first, cards);
  await mod.fetchUsageHistory();
  const cli = "X:/isolated/mods/manapoint-status/bin/manapoint-cli.exe";
  assert.deepEqual(calls, [[cli, "--deadline", "15000"], [cli, "--history"]]);
  assert.ok(!JSON.stringify([...state]).includes("private"));
});

it("keeps usage history out of Herdr shared state and drops the old copy", async (t) => {
  const history = [{ timestamp: clock, cards }];
  const state = new Map([["manapoint.history", history]]);
  globalThis.modHost = {
    appHome: () => "X:/isolated", shared: (key) => state.get(key),
    setShared: (key, value) => state.set(key, value), exec: async () => ({ code: 1 }),
    fetch: async () => ({ ok: true, json: async () => ({ history }) }),
  };
  t.after(() => { delete globalThis.modHost; });
  const source = read("../../herdr-mod/shared/data.js")
    .replace(/import (\{.*\}) from "herdr";/, "const $1 = globalThis.modHost;")
    .replace("await fetch(", "await globalThis.modHost.fetch(");
  const mod = await import("data:text/javascript," + encodeURIComponent(source + "\n// history"));
  mod.dropSharedHistory();
  await mod.fetchUsageHistory();
  assert.deepEqual(mod.usageHistory(), history);
  assert.equal(state.get("manapoint.history"), null);
  globalThis.modHost.fetch = async () => ({ ok: false });
  assert.deepEqual(await mod.fetchUsageHistory(), history);
});

it("builds the Herdr layout from the shipped 0.1.19+ blocks", () => {
  const layout = JSON.parse(read("../../herdr-mod/layouts/manapoint.json"));
  const flat = [];
  (function walk(node) { flat.push(node); node.children?.forEach(walk); })(layout);
  const ids = flat.map((node) => node.id);
  assert.equal(new Set(ids).size, ids.length);
  const mods = new Set(flat.flatMap((node) => [node.content?.mod, node.content?.pane?.header?.content?.mod]).filter(Boolean));
  assert.deepEqual([...mods].sort(), ["changes", "files", "manapoint-status", "sheet-pane", "sheet-side", "sheet-tabs"]);
  // The sidebar mods and the option patches address nodes by id.
  const patched = Object.values(layout.options).flatMap((o) => Object.values(o.set ?? {}).flatMap(Object.keys));
  for (const id of ["sidebar", "sheet-left-margin", ...patched]) assert.ok(ids.includes(id), id);
});

it("adds the quota bar to any Herdr layout shape", () => {
  const pane = { id: "main", type: "block", content: { tab: "active" } };
  const ids = (layout) => layout.children.map((node) => node.id);
  const column = withQuotaBar({ id: "root", type: "column", gap: 8, children: [pane] }, "terminals");
  assert.deepEqual(ids(column), ["main", "manapoint-quota"]);
  assert.equal(column.title, "Manapoint · terminals");
  const taskbar = { id: "taskbar", type: "block", size: { px: 40 }, content: { mod: "win98" } };
  assert.deepEqual(ids(withQuotaBar({ id: "root", type: "column", children: [pane, taskbar] }, "win98")),
    ["main", "manapoint-quota", "taskbar"]);
  const base = { id: "root", type: "row", theme: "graphite", gap: 4, title: "Mine", children: [pane, taskbar] };
  const row = withQuotaBar(base, "mine");
  assert.deepEqual(ids(row), ["manapoint-body", "manapoint-quota"]);
  assert.equal(row.theme, "graphite");
  assert.equal(row.gap, undefined);
  assert.deepEqual([row.children[0].type, row.children[0].gap, ids(row.children[0])], ["row", 4, ["main", "taskbar"]]);
  assert.deepEqual(ids(base), ["main", "taskbar"]);
  assert.equal(withQuotaBar(row, "again"), null);
});

it("regenerates layouts only when their base changes and skips broken ones", async (t) => {
  t.mock.method(console, "log", () => {});
  const pane = { id: "main", type: "block", content: { tab: "active" } };
  const files = new Map([
    ["L/main.json", JSON.stringify({ id: "root", type: "column", children: [pane] })],
    ["L/broken.json", "{"],
    ["L/mine.json", JSON.stringify({ id: "root", type: "row", children: [pane] })],
  ]);
  const host = {
    dir: "L", names: ["main", "broken", "mine", "manapoint", "manapoint-mine"],
    read: async (path) => files.get(path) ?? null,
    write: async (path, text, expected) => {
      assert.equal(files.get(path) ?? null, expected);
      files.set(path, text);
    },
  };
  assert.deepEqual(await syncLayouts(host), ["manapoint", "manapoint-mine"]);
  assert.deepEqual(await syncLayouts(host), []);
  files.set("L/mine.json", JSON.stringify({ id: "root", type: "column", children: [pane] }));
  assert.deepEqual(await syncLayouts(host), ["manapoint-mine"]);
});

it("renders widget quota pools without account labels and honors Muse switches", () => {
  const target = {};
  const host = { document: { getElementById: () => target }, show_muse_code_rolling: false };
  runInNewContext(read("../icue-widget/scripts/main.js"), host);
  const muse = { id: "muse-code", windows: [{ kind: "Rolling", percent: 99 }, { kind: "Weekly", percent: 98 }] };
  host.render(payload([...cards, muse]));
  assert.match(target.innerHTML, /Argon/);
  assert.match(target.innerHTML, /98%/);
  assert.doesNotMatch(target.innerHTML, /99%|b@example.com|agy/);
});

function element() {
  return {
    children: [], dataset: {}, setAttribute() {}, style: { setProperty() {} }, classList: { add() {} },
    appendChild(child) { this.children.push(child); },
    append(...children) { this.children.push(...children); },
    replaceChildren(next) { this.children = next.children; },
  };
}
const nodes = (node) => [node, ...node.children.flatMap(nodes)];

it("uses the real panel renderer for every theme, account, pool, reset and projection", (t) => {
  globalThis.document = {
    createElement: element, createElementNS: element, createDocumentFragment: element,
    createTextNode: (textContent) => ({ ...element(), textContent }),
  };
  t.after(() => { delete globalThis.document; });
  for (const theme of THEMES) {
    const host = element();
    const render = (list) => renderPanel(element(), host, list, { ...defaults(), themeName: theme.name }, new Date(clock));
    render(cards);
    const content = nodes(host);
    assert.ok(content.some((n) => n.textContent === "Argon"));
    assert.ok(content.some((n) => n.textContent === "agy" || n.dataset.account === "agy"));
    const resets = content.filter((n) => n.className === "meter__reset");
    if (theme.meterStyle !== "text") assert.equal(resets.length, cards.flatMap((c) => c.windows).length);
    assert.ok(resets.every((n) => n.textContent && n.textContent !== "now"));
    render(fixture("projection"));
    assert.ok(nodes(host).some((n) => n.title?.includes("2h")));
    render([]);
    assert.deepEqual(host.children, []);
  }
});
