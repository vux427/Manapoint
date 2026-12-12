// Manapoint backend: providers, settings, the usage snapshot and the polling loop.
//
// The page calls these through tiny.api.call; the shapes are in CONTRACT.md.
// Window geometry, the tray and menus live in the panel page itself (tiny.win,
// tiny.tray, tiny.menu), so this side never has to know where the panel is.

import { notification } from "./lib/alerts.js";
import * as cache from "./lib/cache.js";
import * as cards from "./lib/cards.js";
import { collectBatch } from "./lib/collection.js";
import { materializeFixture } from "./lib/fixture.js";
import { env, readText, setSpawner } from "./lib/io.js";
import * as localApi from "./lib/local_api.js";
import * as relaunch from "./lib/relaunch.js";
import * as settingsFile from "./lib/settings.js";
import * as trend from "./lib/trend.js";
import * as usageHistory from "./lib/usage_history.js";
import * as registry from "./providers/registry.js";

/** Matches the token refresh skew, so a token that expires between polls is renewed
 * before the next request goes out. */
const REFRESH_INTERVAL_MS = 300_000;

const state = {
  settings: settingsFile.defaults(),
  cards: [],
  /** Last successful reading per card: a transient failure keeps showing these. */
  lastGood: {},
  app: null,
  /** One round at a time: a manual refresh during a poll joins it, not doubles it. */
  round: null,
  /** Cards from MANAPOINT_FIXTURE, if set; see loadFixture. */
  fixture: null,
  /** Recent percent samples per window, for the burn-rate projection. */
  history: {},
  usageHistory: [],
  /** { current, latest, notes } once a newer release is known, else null. */
  update: null,
};

/** Settings and the snapshot load as soon as the module does; every handler waits
 * for them, because the page may ask before init() has run. */
const ready = (async () => {
  state.settings = await settingsFile.load();
  state.lastGood = await cache.load();
  state.history = await trend.load();
  state.usageHistory = await usageHistory.load();
  state.cards = cards.seed(registry.enabled(state.settings), state.lastGood);
  state.fixture = await loadFixture();
  if (state.fixture) state.cards = state.fixture;
})();

/**
 * MANAPOINT_FIXTURE=<path to a CardState[] json> serves those cards and never polls —
 * for screenshots and layout work without touching any real account.
 */
async function loadFixture() {
  const path = env("MANAPOINT_FIXTURE");
  if (!path) return null;
  const text = await readText(path);
  if (text === null) throw new Error(`MANAPOINT_FIXTURE not readable: ${path}`);
  return materializeFixture(JSON.parse(text));
}

/** Cards as the page sees them: the stored ones plus the burn-rate projection,
 * narrowed to the panel's window selection. */
const view = () => cards.applyVisibility(trend.annotate(state.cards, state.history, Date.now()), state.settings.visibleWindows);

/** Cards as companions see them: the same annotation, never narrowed, so the
 * keyboard widget (with its own switches) always gets full data. */
const full = () => trend.annotate(state.cards, state.history, Date.now());

function pushCards() {
  state.app?.push("cards", view());
}

async function collectAll() {
  if (state.fixture) return state.cards;
  // A settings edit can land during a request or a cache write. Recheck the
  // selection after every await and collect newly enabled ids only once.
  const results = new Map();
  const alerts = new Map();
  let enabled = registry.enabled(state.settings);
  for (;;) {
    const missing = enabled.filter((p) => !results.has(p.id));
    if (!missing.length) break;
    const batch = await collectBatch(missing, state);
    for (const card of batch.cards) results.set(card.id, card);
    for (const [id, lines] of batch.alerts) alerts.set(id, lines);
    enabled = registry.enabled(state.settings);
  }
  state.cards = enabled.map((p) => results.get(p.id));
  const note = state.settings.alerts && notification(enabled.flatMap((p) => alerts.get(p.id) ?? []));
  if (note) state.app?.notify(note);
  return state.cards;
}

function refresh() {
  state.round ??= collectAll().finally(() => {
    state.round = null;
  });
  return state.round;
}

async function kickRefresh() {
  await refresh();
  pushCards();
}

let historyTimer = null;
let historyRound = null;
let archiveQueue = Promise.resolve();

/** Serialize pruning and recording to avoid overwriting a newly saved sample. */
function editArchive(operation) {
  const result = archiveQueue.then(operation);
  archiveQueue = result.catch(() => {});
  return result;
}

/** Join concurrent requests so changing the interval never duplicates a sample. */
function recordUsage() {
  historyRound ??= (async () => {
    await refresh();
    pushCards();
    const sample = usageHistory.snapshot(state.cards);
    await editArchive(async () => {
      const entries = usageHistory.prune(state.usageHistory);
      entries.push(sample);
      await usageHistory.save(entries);
      state.usageHistory = entries;
      state.app?.push("usage_history", { timestamp: sample.timestamp });
    });
  })().finally(() => { historyRound = null; });
  return historyRound;
}

function scheduleHistory() {
  clearTimeout(historyTimer);
  if (!state.app) return;
  historyTimer = setTimeout(async () => {
    try {
      await recordUsage();
    } catch (err) {
      console.error("[manapoint] usage history not saved:", err?.message ?? err);
    } finally {
      scheduleHistory();
    }
  }, state.settings.historyIntervalMinutes * 60_000);
}

/** Mutate, persist, and hand the result to every window in one step — the settings
 * window and the panel must never disagree about what is stored. */
async function updateSettings(edit) {
  const next = await settingsFile.update(edit, state.settings);
  const previous = state.settings;
  state.settings = next;
  state.app?.push("settings", next);
  const changed = (key) => JSON.stringify(previous[key]) !== JSON.stringify(next[key]);
  if (changed("historyIntervalMinutes")) scheduleHistory();
  if (!state.fixture && (changed("enabledProviders") || changed("providerOrder"))) {
    const result = cards.restack(registry.enabled(next), state.cards, state.lastGood);
    state.cards = result.cards;
    pushCards();
    if (result.incomplete) kickRefresh().catch(() => console.error("[manapoint] refresh failed"));
  } else if (changed("visibleWindows")) {
    pushCards();
  }
  return next;
}

async function autoStart() {
  try {
    const status = await state.app.launchAtLogin.get();
    return { enabled: status === "enabled", supported: status !== "unsupported" };
  } catch {
    return { enabled: false, supported: false };
  }
}

const handlers = {
  async get_state() {
    const login = await autoStart();
    return {
      settings: state.settings,
      providers: registry.inOrder(state.settings.providerOrder).map(registry.descriptor),
      autoStart: login.enabled,
      autoStartSupported: login.supported,
      version: state.app?.info?.version ?? null,
      update: state.update,
    };
  },

  get_cards: () => view(),
  refresh: () => refresh().then(view),
  get_usage_history: () => editArchive(async () => {
    const entries = usageHistory.prune(state.usageHistory);
    if (entries.length !== state.usageHistory.length) {
      await usageHistory.save(entries);
      state.usageHistory = entries;
    }
    return entries;
  }),
  async set_history_interval({ minutes }) {
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
      throw new Error("儲存間隔請輸入 1 至 1440 分鐘的整數。");
    }
    return updateSettings((s) => (s.historyIntervalMinutes = minutes));
  },

  get_update: () => state.update,
  /** A manual check from the settings page; a hit is announced like the daily one. */
  async check_update() {
    const r = await state.app.update.check();
    if (!r.available) return { available: false, current: r.current, latest: r.latest };
    const info = { current: r.current, latest: r.latest, notes: r.notes ?? null };
    state.update = info;
    state.app.push("update", info);
    return { available: true, ...info };
  },
  /** Downloads, verifies the sha256, swaps the files in place and relaunches. */
  async install_update() {
    await relaunch.arm((argv, opts) => state.app.spawnHidden(argv, opts));
    try {
      await state.app.update.install();
    } catch (err) {
      await relaunch.disarm();
      throw err;
    }
    return true;
  },
  async install_herdr_mod() {
    const herdrInstall = await import("./lib/herdr_install.js");
    return herdrInstall.installHerdrMod((argv, opts) => state.app.spawnHidden(argv, opts));
  },
  set_alerts: ({ enabled }) => updateSettings((s) => (s.alerts = Boolean(enabled))),
  set_visible_windows: async ({ id, kinds }) => {
    return updateSettings((s) => {
      const map = { ...(s.visibleWindows ?? {}) };
      map[String(id)] = Array.isArray(kinds) ? kinds.filter((k) => typeof k === "string") : [];
      s.visibleWindows = map;
    });
  },

  set_theme: ({ name }) => updateSettings((s) => (s.themeName = String(name))),
  set_opacity: ({ value }) => updateSettings((s) => (s.panelOpacity = Number(value))),
  set_layout: ({ layout }) => updateSettings((s) => (s.cardsLayout = layout)),

  async set_provider_enabled({ id, enabled }) {
    return updateSettings((s) => {
      const ids = (s.enabledProviders ?? registry.defaultEnabled()).filter((x) => x !== id);
      if (enabled) ids.push(id);
      s.enabledProviders = ids;
    });
  },

  set_provider_order: ({ ids }) => updateSettings((s) => (s.providerOrder = ids)),

  async set_auto_start({ enabled }) {
    let error = null;
    try {
      await state.app.launchAtLogin.set(Boolean(enabled));
    } catch (err) {
      error = err?.message ?? String(err);
    }
    // Report what the system actually says, not what was asked for.
    return { enabled: (await autoStart()).enabled, error };
  },
};

export const api = Object.fromEntries(
  Object.entries(handlers).map(([name, fn]) => [
    name,
    async (params) => {
      await ready;
      return fn(params ?? {});
    },
  ]),
);

/**
 * tinyjs.json "update": { "auto": "daily" } checks the release manifest at launch and
 * every day after. The menus offer the install; a notification says so once per version.
 */
export async function onUpdateAvailable(info, app) {
  state.update = info;
  app.push("update", info);
  const KEY = "notifiedUpdate";
  try {
    if ((await app.store.get(KEY)) === info.latest) return;
    await app.store.set(KEY, info.latest);
  } catch {}
  app.notify({ title: `Manapoint ${info.latest} 可更新`, body: "在面板上按右鍵，選「更新到 " + info.latest + "」。" });
}

export async function init(app) {
  state.app = app;
  setSpawner((argv, opts) => app.spawnHidden(argv, opts));
  await ready;
  pushCards();
  // Read-only loopback feed for companions (the iCUE LCD widget): full cards,
  // never narrowed — the widget has its own switches. /v1/cards serves the panel's
  // own view (narrowed, with account labels) for the Herdr status bar.
  // Never blocks startup when the port is taken.
  localApi.start(() => full(), env, (m) => console.log(m), () => view(), () => state.usageHistory);

  try {
    await recordUsage();
  } catch (err) {
    console.error("[manapoint] usage history not saved:", err?.message ?? err);
  }
  scheduleHistory();

  const poll = async () => {
    try {
      await kickRefresh();
    } catch (err) {
      console.error("[manapoint] poll failed:", err?.message ?? err);
    }
    setTimeout(poll, REFRESH_INTERVAL_MS);
  };
  setTimeout(poll, REFRESH_INTERVAL_MS);
}
