// The same DOM renderer serves live readings and offline fixture tests (CONTRACT `5).
import { ICONS } from "./icons.js";
import { themeByName } from "./themes.js";
import { compactWindows, quotaGroups } from "./quota_groups.js";
import { alertText, label, litCells, percentText, resetsInText, runOutText, shortLabel, statusColor } from "./format.js";

const SYSTEM_FONT =
  'system-ui, "Segoe UI", "Microsoft JhengHei UI", "Noto Sans TC", sans-serif';

/** Fixed slot order for the compact theme so columns line up across providers. */
const COMPACT_SLOTS = ["Rolling", "Weekly", "Monthly"];

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function badgeNode(badge) {
  const host = el("span", "badge");
  host.style.setProperty("--badge-bg", badge.background);
  host.style.setProperty("--badge-fg", badge.foreground);

  const icon = badge.icon ? ICONS[badge.icon] : null;
  if (!icon) {
    host.appendChild(el("b", "badge__text", badge.text ?? ""));
    return host;
  }

  // Built as real SVG nodes rather than innerHTML: the path data is static, but keeping
  // one code path that never parses markup means no injection surface at all.
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "badge__icon");
  svg.setAttribute("viewBox", "0 0 24 24");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", icon.d);
  path.setAttribute("fill-rule", icon.rule);
  path.setAttribute("fill", "currentColor");
  svg.appendChild(path);
  host.appendChild(svg);
  return host;
}

function meterNode(window_, now, theme, mini = false) {
  const item = el("li", mini ? "meter meter--mini" : "meter");
  item.dataset.kind = window_.kind;
  item.style.setProperty("--meter-fill", statusColor(theme, window_.percent));

  item.appendChild(el("span", "meter__label", mini ? shortLabel(window_.kind) : label(window_.kind)));

  if (theme.meterStyle === "segmented") {
    const cells = el("div", "meter__cells");
    if (theme.brackets) cells.appendChild(el("span", "meter__bracket", "["));

    const lit = litCells(window_.percent, theme.segmentCells);
    for (let i = 0; i < theme.segmentCells; i++) {
      cells.appendChild(el("i", i < lit ? "cell is-lit" : "cell"));
    }

    if (theme.brackets) cells.appendChild(el("span", "meter__bracket", "]"));
    item.appendChild(cells);
  } else {
    const track = el("div", "meter__track");
    const fill = el("div", "meter__fill");
    fill.style.width = `${Math.max(0, Math.min(100, window_.percent))}%`;
    track.appendChild(fill);
    item.appendChild(track);
  }

  const value = el("span", "meter__value");
  const alert = alertText(window_.percent, theme.coloring);
  if (alert) value.appendChild(el("b", "meter__alert", alert));
  value.appendChild(document.createTextNode(percentText(window_.percent)));
  item.appendChild(value);

  // The projection stays a hover-only reference: the countdown always shows the
  // reset, and the pace note lives in the tooltip when this pace empties early.
  const runOut = runOutText(window_, now);
  const reset = el("span", "meter__reset", resetsInText(window_.resetsAt, now));
  if (runOut) item.title = runOut.title;
  if (mini) {
    const resetText = resetsInText(window_.resetsAt, now);
    item.title = [window_.quotaGroup ?? "共用", label(window_.kind),
      resetText ? `${resetText} 後重置` : "", runOut?.title].filter(Boolean).join(" · ");
  }
  item.appendChild(reset);
  return item;
}

/** Each model pool gets one short row, with its cadences side by side. */
function quotaRowNode(group, now, theme) {
  const row = el("li", "quota-row");
  row.appendChild(el("span", "quota-row__name", group.name ?? "共用"));
  const meters = el("ul", "quota-row__windows");
  if (group.windows.length === 1) {
    meters.classList.add("quota-row__windows--single");
    meters.appendChild(meterNode(group.windows[0], now, theme, true));
    row.appendChild(meters);
    return row;
  }
  for (const kind of COMPACT_SLOTS) {
    if (kind === "Monthly" && !group.windows.some((w) => w.kind === kind)) continue;
    const window_ = group.windows.find((window) => window.kind === kind);
    meters.appendChild(window_ ? meterNode(window_, now, theme, true) : el("li", "quota-row__empty"));
  }
  row.appendChild(meters);
  return row;
}

/**
 * Windows grouped by account, in first-seen order. Windows without an `account` tag
 * (every single-account provider) form one unlabelled group, so those cards render
 * exactly as they always have.
 */
function accountGroups(windows) {
  const groups = [];
  for (const w of windows) {
    const account = w.account ?? null;
    let group = groups.find((g) => g.account === account);
    if (!group) groups.push((group = { account, windows: [] }));
    group.windows.push(w);
  }
  return groups.length ? groups : [{ account: null, windows: [] }];
}

function meterCard(card, now, theme) {
  const article = el("article", "card");
  article.dataset.provider = card.id;

  const head = el("header", "card__head");
  head.appendChild(badgeNode(card.badge));
  head.appendChild(el("h2", "card__name", card.name));
  article.appendChild(head);

  if (card.error) article.appendChild(el("p", "card__error", card.error));
  if (card.note) article.appendChild(el("p", "card__note", card.note));

  if (card.windows.length > 0) {
    const meters = el("ul", "meters");
    const groups = accountGroups(card.windows);
    for (const group of groups) {
      // Label a group only when there is more than one: a lone account needs no name.
      if (groups.length > 1) meters.appendChild(el("li", "meter-group", group.account));
      if (group.windows.some((window) => window.quotaGroup)) {
        for (const pool of quotaGroups(group.windows)) meters.appendChild(quotaRowNode(pool, now, theme));
      } else {
        for (const w of group.windows) meters.appendChild(meterNode(w, now, theme));
      }
    }
    article.appendChild(meters);
  }
  return article;
}

/** One compact row per account, so every account keeps the same aligned columns. */
function compactCards(card, now, theme) {
  const groups = accountGroups(card.windows);
  return groups.map((group, i) => compactCard(card, group, i === 0, now, theme));
}

function compactCard(card, group, first, now, theme) {
  const article = el("article", "card card--compact");
  // Sequel account rows of one provider carry a hook for the hairline divider.
  if (!first) article.classList.add("is-account-sequel");
  article.dataset.provider = card.id;
  if (group.account) {
    article.dataset.account = group.account;
    article.title = `${card.name} · ${group.account}`;
  }
  article.appendChild(badgeNode(card.badge));

  // Extra pool windows fill unused columns before extending the row. A Gemini
  // account with 5h + weekly + Argon weekly therefore still takes one compact row.
  const slots = compactWindows(group.windows, COMPACT_SLOTS);
  for (const [index, window_] of slots.entries()) {
    const kind = window_?.kind ?? COMPACT_SLOTS[index];
    const slot = el("span", window_ ? "compact__slot" : "compact__slot is-empty");
    slot.dataset.kind = kind;

    // An absent window still occupies its column: that is what keeps the numbers
    // aligned across providers when one of them reports fewer windows.
    if (window_) {
      slot.style.setProperty("--meter-fill", statusColor(theme, window_.percent));
      // Projection is hover-only here too: no inline mark, just the tooltip.
      const runOut = runOutText(window_, now);
      slot.title = [window_.quotaGroup, label(kind),
        window_.resetsAt ? `${resetsInText(window_.resetsAt, now)} 後重置` : "", runOut?.title].filter(Boolean).join(" · ");
      slot.appendChild(el("i", null, window_.quotaGroup ?? shortLabel(kind)));
      slot.appendChild(el("b", null, percentText(window_.percent)));
    }
    article.appendChild(slot);
  }

  // The card-level note or error belongs to the provider: show it once, on the first row.
  const aside = first ? card.error ?? card.note : null;
  if (aside) {
    const note = el("span", "compact__note", "—");
    note.title = aside;
    article.appendChild(note);
  }
  return article;
}

export function renderPanel(panel, cardsHost, cards, settings, now = new Date()) {
  const theme = themeByName(settings.themeName);
  const compact = theme.meterStyle === "text";

  panel.dataset.layout = settings.cardsLayout === "Horizontal" ? "horizontal" : "vertical";
  panel.dataset.meter = theme.meterStyle;
  panel.dataset.mono = String(theme.monospace);

  panel.style.setProperty("--panel", theme.panel);
  panel.style.setProperty("--panel-alpha", String(settings.panelOpacity));
  panel.style.setProperty("--accent", theme.accent);
  panel.style.setProperty("--text-primary", theme.textPrimary);
  panel.style.setProperty("--text-secondary", theme.textSecondary);
  panel.style.setProperty("--text-muted", theme.textMuted);
  panel.style.setProperty("--track", theme.track);
  panel.style.setProperty("--border", theme.border);
  panel.style.setProperty("--critical", theme.status.critical);
  panel.style.setProperty("--segment-radius", `${theme.segmentRadius}px`);
  panel.style.setProperty("--segment-width", `${theme.segmentWidth}px`);
  panel.style.setProperty("--panel-width", `${theme.panelWidth}px`);
  panel.style.setProperty("--font", SYSTEM_FONT);

  const next = document.createDocumentFragment();
  for (const card of cards) {
    if (compact) next.append(...compactCards(card, now, theme));
    else next.appendChild(meterCard(card, now, theme));
  }
  cardsHost.replaceChildren(next);
}
