// Windows host for the panel, tray, menus and geometry.
import { renderPanel } from "./panel_renderer.js";
import { keepEdges, snap, thresholdFor, workAreaFor } from "./snap.js";
import { trayLevel, trayTooltip } from "./format.js";

const call = (method, params) => tiny.api.call(method, params);

/** Countdowns are the only thing that changes between polls; re-render them each minute. */
const COUNTDOWN_INTERVAL = 60_000;

const panel = document.getElementById("panel");
const cardsHost = document.getElementById("cards");

let settings = null;
let cards = [];
let lastSize = { width: 0, height: 0 };
/** { current, latest, notes } when a newer release is available. */
let update = null;

function render() {
  renderPanel(panel, cardsHost, cards, settings);
  syncWindowSize();
}

// ── window geometry ──────────────────────────────────────────────────────────
// tinyjs positions and sizes windows in its own units (win.setPosition, getState,
// app.screens all agree). The page lays out in CSS pixels, so every conversion goes
// through the ratio between the page box as the window reports it and as the page
// sees it — correct at any display scale without assuming which unit either side uses.

const unitsPerCssPx = (state) =>
  state && state.width > 0 && window.innerWidth > 0 ? state.width / window.innerWidth : 1;

const outerSize = (s) => [s.outer?.width ?? s.width, s.outer?.height ?? s.height];

/** The OS window has no fixed height; it follows whatever the content just became. */
function syncWindowSize() {
  requestAnimationFrame(() => {
    const rect = panel.getBoundingClientRect();
    const width = Math.ceil(rect.width);
    const height = Math.ceil(rect.height);
    if (width < 1 || height < 1) return;
    if (width === lastSize.width && height === lastSize.height) return;

    lastSize = { width, height };
    resizeKeepingEdges(width, height).catch(reportFailure).finally(revealOnce);
  });
}

let revealed = false;

/** "activation": "accessory" launches hidden, so the first paint the user sees is
 * already the right size instead of the manifest's placeholder box. */
function revealOnce() {
  if (revealed) return;
  revealed = true;
  tiny.win.center();
  tiny.win.show();
}

/** Growing content must not push a bottom-anchored panel off the screen, so any edge
 * the window was already flush against is preserved. */
async function resizeKeepingEdges(width, height) {
  const before = await tiny.win.getState();
  const k = unitsPerCssPx(before);
  tiny.win.setSize(Math.round(width * k), Math.round(height * k));

  const [after, screens] = await Promise.all([tiny.win.getState(), tiny.app.screens()]);
  const area = workAreaFor(screens, [before.x, before.y], outerSize(before));
  if (!area) return;
  const [x, y] = keepEdges([after.x, after.y], outerSize(before), outerSize(after), area);
  if (x !== after.x || y !== after.y) tiny.win.setPosition(x, y);
}

function reportFailure(err) {
  // Nowhere to surface this in a chromeless panel; the backend terminal is the one
  // place a broken call can be diagnosed from.
  console.error("[manapoint]", err);
  tiny.log(`[panel] ${err && err.message ? err.message : err}`);
}

// ── drag with live edge snapping ─────────────────────────────────────────────
// The page moves the window itself so it can snap *during* the drag: the panel
// visibly grips an edge while the user is still holding it. Positions derive from
// the pointer's travel since pointerdown, never from where the window was last put —
// deriving from the snapped position would compound, welding the panel to the edge.
// Escaping therefore always costs exactly one threshold of movement.

let drag = null;

function beginDrag(event) {
  panel.setPointerCapture(event.pointerId);
  const d = { startX: event.screenX, startY: event.screenY, x: event.screenX, y: event.screenY };
  drag = d;
  // Moves that arrive before the window state does are folded into the first apply.
  Promise.all([tiny.win.getState(), tiny.app.screens()])
    .then(([state, screens]) => {
      if (drag !== d) return;
      Object.assign(d, {
        k: unitsPerCssPx(state),
        origin: [state.x, state.y],
        size: outerSize(state),
        screens,
        sent: [state.x, state.y],
      });
      applyDrag();
    })
    .catch(reportFailure);
}

let dragFrame = 0;

function applyDrag() {
  dragFrame = 0;
  const d = drag;
  if (!d || !d.origin) return;
  const raw = [
    Math.round(d.origin[0] + (d.x - d.startX) * d.k),
    Math.round(d.origin[1] + (d.y - d.startY) * d.k),
  ];
  const area = workAreaFor(d.screens, raw, d.size);
  const [x, y] = area ? snap(raw, d.size, area, thresholdFor(d.k)) : raw;
  if (x === d.sent[0] && y === d.sent[1]) return;
  d.sent = [x, y];
  tiny.win.setPosition(x, y);
}

function wireDrag() {
  panel.addEventListener("pointerdown", (event) => {
    if (event.button === 0) beginDrag(event);
  });
  panel.addEventListener("pointermove", (event) => {
    if (!drag) return;
    drag.x = event.screenX;
    drag.y = event.screenY;
    // One window move per frame: pointer events can outpace what is worth sending.
    dragFrame ||= requestAnimationFrame(applyDrag);
  });
  const end = () => {
    drag = null;
  };
  panel.addEventListener("pointerup", end);
  panel.addEventListener("pointercancel", end);
  panel.addEventListener("lostpointercapture", end);

  // Text selection during a drag looks like a glitch on a widget with no text input.
  panel.addEventListener("selectstart", (event) => event.preventDefault());
}

// ── menus, tray, minimise ────────────────────────────────────────────────────
// Native menus rather than HTML ones: the panel is only a couple of hundred pixels
// tall, so an in-page menu would be clipped by the window bounds.

/** An update, once known, heads both menus: it is the one thing worth acting on. */
const updateItems = () => (update ? [{ id: "update", label: `更新到 ${update.latest}` }, { separator: true }] : []);

const panelMenu = () => [
  ...updateItems(),
  { id: "refresh", label: "重新整理" },
  { id: "history", label: "用量歷史…" },
  { separator: true },
  { id: "install_herdr", label: "安裝 Herdr 內嵌版…" },
  { separator: true },
  { id: "minimize", label: "最小化" },
  { id: "settings", label: "設定…" },
  { separator: true },
  { id: "quit", label: "結束" },
];

const trayMenu = () => [
  ...updateItems(),
  { id: "show", label: "顯示面板" },
  { id: "history", label: "用量歷史…" },
  { id: "install_herdr", label: "安裝 Herdr 內嵌版…" },
  { id: "settings", label: "設定…" },
  { separator: true },
  { id: "quit", label: "結束" },
];

const TRAY_ICONS = { good: "tray.png", warning: "tray-warning.png", critical: "tray-critical.png" };

/** tray.set wants a real file path; the page knows where its own files live. */
function trayIconPath(level) {
  const name = TRAY_ICONS[level] ?? TRAY_ICONS.good;
  const path = decodeURIComponent(new URL(`./${name}`, location.href).pathname);
  return path.replace(/^\/([A-Za-z]:)/, "$1");
}

let minimized = false;

/** The tray icon exists only while minimised; its colour and tooltip follow the cards. */
function syncTray() {
  if (!minimized) return;
  tiny.tray.set({
    icon: trayIconPath(trayLevel(cards)),
    template: false,
    tooltip: trayTooltip(cards),
    menu: trayMenu(),
    primaryAction: true,
  });
}

/** Show both ways home only while hidden: a permanent tray icon plus a taskbar button
 * would occupy two slots for a widget that normally sits on the desktop. */
function minimizePanel() {
  minimized = true;
  syncTray();
  tiny.app.presence("normal");
  tiny.win.minimize();
}

function showPanel() {
  tiny.win.restore();
  tiny.win.show();
}

/** Back from the tray or taskbar: stop occupying either again. */
function settleRestored() {
  if (!minimized) return;
  minimized = false;
  tiny.tray.remove();
  tiny.app.presence("menubar");
}

function openSettings() {
  // Opens, or focuses the one already open.
  tiny.win.open("settings", { page: "settings.html", title: "Manapoint 設定", size: "420x640" });
}

async function handleMenu(id) {
  switch (id) {
    case "history":
      tiny.win.open("history", { page: "history.html", title: "Manapoint 用量歷史", size: "920x640" });
      break;
    case "install_herdr":
      await installHerdrMod();
      break;
    case "refresh":
      cards = await call("refresh");
      render();
      break;
    case "minimize":
      minimizePanel();
      break;
    case "settings":
      showPanel();
      openSettings();
      break;
    case "show":
      showPanel();
      break;
    case "quit":
      tiny.quit();
      break;
    case "update":
      await installUpdate();
      break;
  }
}

let installing = false;

/** On success the app relaunches as the new version; this page never hears back. */
async function installUpdate() {
  if (installing) return;
  installing = true;
  try {
    await call("install_update");
  } catch (err) {
    tiny.notify("Manapoint 更新失敗", String(err && err.message ? err.message : err));
    reportFailure(err);
  } finally {
    installing = false;
  }
}

let installingHerdr = false;

async function installHerdrMod() {
  if (installingHerdr) return;
  installingHerdr = true;
  tiny.notify("Manapoint", "正在安裝 Herdr 內嵌版模組，請稍候…");
  try {
    const res = await call("install_herdr_mod");
    if (res && res.ok) {
      tiny.notify("Manapoint", "Herdr 內嵌版安裝完成！已將 Herdr 切換至 manapoint 佈局。");
    } else {
      tiny.notify("Manapoint", "Herdr 模組安裝失敗：" + (res?.error ?? "未知錯誤"));
    }
  } catch (err) {
    tiny.notify("Manapoint", "Herdr 模組安裝失敗：" + (err?.message ?? err));
    reportFailure(err);
  } finally {
    installingHerdr = false;
  }
}

function setUpdate(next) {
  update = next;
  tiny.menu.setContext(panelMenu());
  syncTray();
}

function wireMenus() {
  tiny.menu.setContext(panelMenu());
  tiny.menu.onContext((id) => handleMenu(id).catch(reportFailure));
  tiny.tray.on((id) => handleMenu(id).catch(reportFailure));
  tiny.tray.onClick(showPanel);
  tiny.win.onState(({ win, minimized: isMin, focused }) => {
    if (win === "main" && !isMin && focused) settleRestored();
  });
}

// ── startup ──────────────────────────────────────────────────────────────────

async function start() {
  const state = await call("get_state");
  settings = state.settings;
  cards = await call("get_cards");
  update = state.update ?? null;

  tiny.win.setAlwaysOnTop(true);
  tiny.win.setResizable(false);
  render();
  wireDrag();
  wireMenus();

  tiny.api.on("cards", (next) => {
    cards = next;
    render();
    syncTray();
  });
  tiny.api.on("update", setUpdate);
  tiny.api.on("settings", (next) => {
    settings = next;
    render();
  });

  setInterval(() => {
    if (cards.length > 0) render();
  }, COUNTDOWN_INTERVAL);
}

start().catch(reportFailure);
