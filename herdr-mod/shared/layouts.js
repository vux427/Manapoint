// Herdr restores its shipped layouts on every start, so the quota bar lives in
// generated copies: "manapoint" from "main", "manapoint-<name>" from the rest.
// Regenerating them on load keeps them current when Herdr changes a layout.

const MOD = "manapoint-status";
const BAR = {
  id: "manapoint-quota", type: "block", size: { px: 30 }, min: 30, max: 30,
  content: { mod: MOD },
};
// Root fields that describe its children move with them when the root is wrapped.
const STRUCTURE = ["type", "children", "content", "active", "header", "gap", "divider", "resizable", "padding", "floating"];

const nodes = (node) => [node, ...[...(node.children ?? []), ...(node.floating ?? [])].flatMap(nodes)];
const generated = (name) => name === "manapoint" || name.startsWith("manapoint-");
export const variantName = (name) => name === "main" ? "manapoint" : "manapoint-" + name;

/** Returns a copy of a layout with the quota bar, or null when it already has one. */
export function withQuotaBar(base, name) {
  const root = JSON.parse(JSON.stringify(base));
  const all = nodes(root);
  if (all.some((node) => node.content?.mod === MOD)) return null;
  root.title = name === "main" ? "Manapoint" : "Manapoint · " + (base.title ?? name);
  delete root.cloned_from;

  // The default layout leaves an empty strip under the panes.
  const spare = all.find((node) => node.id === "work-bottom" && !node.children?.length);
  const parent = spare && all.find((node) => node.children?.includes(spare));
  if (parent?.type === "column") {
    parent.children.splice(parent.children.indexOf(spare), 1, BAR);
  } else if (root.type === "column") {
    // A fixed bar at the bottom, such as a taskbar, keeps the window edge.
    const last = root.children.at(-1);
    const edge = last?.type === "block" && last.size?.px ? 1 : 0;
    root.children.splice(root.children.length - edge, 0, BAR);
  } else {
    const body = { id: "manapoint-body" };
    for (const key of STRUCTURE) {
      if (key in root) body[key] = root[key];
      delete root[key];
    }
    Object.assign(root, { type: "column", resizable: false, children: [body, BAR] });
  }
  return root;
}

/** Writes the generated layouts whose base changed. Returns the names written. */
export async function syncLayouts({ dir, names, read, write }) {
  const written = [];
  for (const name of names) {
    if (generated(name)) continue;
    try {
      const layout = withQuotaBar(JSON.parse(await read(`${dir}/${name}.json`)), name);
      if (!layout) continue;
      const file = `${dir}/${variantName(name)}.json`;
      const text = JSON.stringify(layout, null, 2) + "\n";
      const current = await read(file);
      if (current?.replace(/\r\n/g, "\n") === text) continue;
      await write(file, text, current);
      written.push(variantName(name));
    } catch (error) {
      // One unreadable personal layout must not block the others.
      console.log(`manapoint: layout ${name} skipped: ${error}`);
    }
  }
  return written;
}
