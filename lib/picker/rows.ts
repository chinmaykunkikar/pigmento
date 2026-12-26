import type { Source } from "@/lib/db/schema";
import type { Folder, Typed } from "@/lib/find-projects";
import { relativeTime } from "@/lib/time";

export type Choice =
  { do: "add"; path: string } | { do: "open"; id: number } | { do: "enter"; text: string };

export type Row = { key: string; name: string; where: string; note: string; pick: Choice };

type Known = { id: Source["id"]; root: Source["root"]; label: Source["label"] };

const PATH = /^(~|[/\\]|[a-z]:[/\\])/i;
const slashIn = (path: string) => (path.includes("\\") ? "\\" : "/");

export const insideOf = (path: string): string => path.replace(/[/\\]$/, "") + slashIn(path);

const withoutQuotes = (text: string) => text.trim().replace(/^(["'])(.*)\1$/, "$2");

export function pathIn(text: string): string | null {
  const plain = withoutQuotes(text);
  return PATH.test(plain) ? plain : null;
}

function projectRow({ path, name, parent, usedAt, isWorktree }: Folder): Row {
  const used = usedAt ? `used ${relativeTime(usedAt)}` : "";
  const note = isWorktree ? "git worktree" : used;
  return { key: path, name, where: parent, note, pick: { do: "add", path } };
}

function folderRow({ path, name, shown, parent }: Folder): Row {
  const slash = slashIn(shown);
  const text = `${shown}${slash}`;
  return {
    key: `${path}${slash}`,
    name: `${name}${slash}`,
    where: parent,
    note: "",
    pick: { do: "enter", text },
  };
}

export const rowsInside = (root: string, found: Folder[]): Row[] =>
  found.filter(({ path }) => path.startsWith(insideOf(root))).map(projectRow);

const isListing = (path: string) => /[/\\]$/.test(path) || path === "~";

export function rowsAt(path: string, { exact, inside }: Typed, sources: Known[]): Row[] {
  const known = new Map(sources.map(({ root, id }) => [root, id]));
  const markKnown = (row: Row): Row => {
    const id = known.get(row.key);
    return id === undefined ? row : { ...row, note: "Already added", pick: { do: "open", id } };
  };
  const others = inside.map((f) => markKnown(f.isProject ? projectRow(f) : folderRow(f)));
  if (!exact) return others;
  const self = markKnown({ ...projectRow(exact), note: "Add this folder" });
  if (exact.isProject) return [self, ...others];
  return [...(isListing(path) ? [] : [folderRow(exact)]), ...others, self];
}

function shownParent(home: string, root: string, label: string): string {
  const shown = home && root.startsWith(home) ? `~${root.slice(home.length)}` : root;
  return shown.endsWith(label) ? shown.slice(0, -label.length - 1) : shown;
}

type Nearby = { home: string; found: Folder[] };

export function rowsNamed(text: string, { home, found }: Nearby, sources: Known[]): Row[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const known = new Set(sources.map(({ root }) => root));
  const fresh = found.filter(({ path }) => !known.has(path));
  if (words.length === 0) return fresh.filter((f) => !f.isWorktree).map(projectRow);
  const added = sources.map(({ id, root, label }) => ({
    key: root,
    name: label,
    where: shownParent(home, root, label),
    note: "Already added",
    pick: { do: "open", id } as const,
  }));
  const [first = ""] = words;
  const rank = ({ name }: Row) => {
    const at = name.toLowerCase().indexOf(first);
    if (at < 0) return 3;
    if (at > 0) return 2;
    return name.length === first.length ? 0 : 1;
  };
  return [...fresh.map(projectRow), ...added]
    .filter(({ name, where }) => {
      const all = `${where}/${name}`.toLowerCase();
      return words.every((word) => all.includes(word));
    })
    .sort((a, b) => rank(a) - rank(b));
}
