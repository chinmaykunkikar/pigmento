import type { StockImage } from "@/lib/db/queries/stock";
import type { Kind } from "@/lib/match/kind";
import {
  coreParts,
  fileNameIn,
  meaningfulWords,
  nameParts,
  sameWords,
  withoutExtension,
  withoutSizes,
} from "@/lib/match/words";

export type Item = StockImage & {
  written: string;
  index: number;
  name: string;
  title: string;
  folders: string[];
  parts: string[];
  core: string[];
  words: string[];
  place: string | null;
};

export type Stock = {
  items: Item[];
  byId: Map<number, Item>;
  copies: Map<string, Item[]>;
  unsettled: Item[][];
  repeated: Item[];
  unused: Item[];
};

export type Stocks = Record<Kind, Stock>;

export type Meaning = [words: string[], tags: string[]];

function groupBy(items: Item[], key: (item: Item) => string): Map<string, Item[]> {
  const out = new Map<string, Item[]>();
  for (const item of items) {
    const list = out.get(key(item));
    if (list) list.push(item);
    else out.set(key(item), [item]);
  }
  return out;
}

function toItem(image: StockImage, index: number): Item {
  const folders = image.path.split("/");
  const name = folders.pop() ?? image.path;
  const title = withoutExtension(name);
  const parts = nameParts(title);
  const words = meaningfulWords(name);
  return {
    ...image,
    written: image.written ?? image.path,
    index,
    name,
    title,
    folders,
    parts,
    core: coreParts(parts),
    words,
    place: null,
  };
}

function distinctFolder(item: Item, sameTitle: Item[]): string | null {
  if (sameTitle.length < 2) return null;
  const others = sameTitle.filter((o) => o !== item);
  const own = [...item.folders].reverse();
  return own.find((f) => others.every((o) => !o.folders.includes(f))) ?? own[0] ?? null;
}

export function buildStock(images: StockImage[]): Stock {
  const items = images.map(toItem);
  const byTitle = groupBy(items, (i) => i.title.toLowerCase());
  for (const item of items) {
    item.place = distinctFolder(item, byTitle.get(item.title.toLowerCase()) ?? []);
  }
  const copies = groupBy(items, (i) => i.hash);
  const unsettled = [...copies.values()].filter(
    (set) => set.length > 1 && set.some(({ apart }) => !apart),
  );
  return {
    items,
    byId: new Map(items.map((i) => [i.id, i])),
    copies,
    unsettled,
    repeated: unsettled.flat(),
    unused: items.filter((i) => i.uses + i.maybe === 0),
  };
}

export function buildStocks(images: StockImage[]): Stocks {
  return {
    icon: buildStock(images.filter((i) => i.kind === "icon")),
    picture: buildStock(images.filter((i) => i.kind === "picture")),
  };
}

function rank({ parts, core }: Item, wanted: string[]): number {
  const [first = ""] = wanted;
  if (wanted.every((p) => parts.includes(p))) {
    if (core.join("") === coreParts(wanted).join("")) return 0;
    return core[0] === first ? 1 : 2;
  }
  if (wanted.every((p) => parts.some((w) => w.startsWith(p)))) {
    return core[0]?.startsWith(first) ? 3 : 4;
  }
  return wanted.length === 1 && parts.join("").includes(first) ? 5 : 9;
}

export function searchNames(text: string, among: Item[]): Item[] {
  const wanted = nameParts(fileNameIn(text));
  const look = (words: string[]) => {
    if (words.length === 0) return [];
    return among
      .map((item): [Item, number] => [item, rank(item, words)])
      .filter(([, r]) => r < 9)
      .sort(([a, ra], [b, rb]) => ra - rb || a.core.length - b.core.length || b.uses - a.uses)
      .map(([item]) => item);
  };
  const found = look(wanted);
  return found.length > 0 ? found : look(withoutSizes(wanted));
}

export function sameMeaning(text: string, among: Item[], meanings: Meaning[]): Item[] {
  const wanted = meaningfulWords(fileNameIn(text));
  if (wanted.length === 0) return [];
  const near = new Map<string, number>();
  const add = (word: string) => near.set(word, (near.get(word) ?? 0) + 1);
  for (const [words, tags] of meanings) {
    if (sameWords(words, wanted)) tags.forEach(add);
    const [only] = words;
    if (only && words.length === 1 && wanted.every((w) => tags.includes(w))) add(only);
  }
  const strength = (item: Item) => Math.min(...item.words.map((w) => near.get(w) ?? 0));
  return among
    .filter((item) => item.words.length > 0 && strength(item) > 0)
    .sort((a, b) => strength(b) - strength(a) || b.uses - a.uses);
}

export function otherStyles(item: Item, items: Item[]): Item[] {
  return items.filter((other) => other.id !== item.id && sameWords(other.words, item.words));
}

export function similarNames(item: Item, items: Item[]): Item[] {
  const overlap = (other: Item) => {
    const shared = other.words.filter((w) => item.words.includes(w)).length;
    return shared / (item.words.length + other.words.length - shared || 1);
  };
  return items
    .filter((other) => other.id !== item.id)
    .map((other): [Item, number] => [other, overlap(other)])
    .filter(([, share]) => share >= 0.5)
    .sort((a, b) => b[1] - a[1])
    .map(([other]) => other);
}

export function shareWord(a: Item, b: Item): boolean {
  return a.words.some((w) => b.words.includes(w));
}
