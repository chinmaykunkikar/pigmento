import type { Near, PictureMatch } from "@/lib/match/find";
import { fileNameIn, nameParts } from "@/lib/match/words";
import {
  type Item,
  type Meaning,
  otherStyles,
  type Stock,
  sameMeaning,
  searchNames,
  shareWord,
  similarNames,
} from "./stock";

export const MANY = 160;

export type FilterKey = "copies" | "unused";
export type Picture = { url: string; name: string | null };
export type Check = { picture: Picture; match: PictureMatch };

export type View =
  | { type: "all" }
  | { type: "filter"; key: FilterKey }
  | { type: "search"; text: string; within?: FilterKey }
  | { type: "pick"; item: Item; near: Near | null }
  | { type: "check"; check: Check };

export type Group = { title: string; items: Item[]; lead?: boolean; total: number; count: string };

export type Laid = {
  keep: Set<Item> | null;
  groups: Group[] | null;
  first: Item | null;
  count?: number;
  title?: string;
  mark?: string;
};

type Draft = { title: string; items: Item[]; lead?: boolean; ranked?: boolean; most?: number };

export type Context = { stock: Stock; meanings: Meaning[]; columns: number; project: string };

export function filtered(stock: Stock, key: FilterKey): Item[] {
  return key === "copies" ? stock.repeated : stock.unused;
}

export const FILTER_LABELS: Record<FilterKey, string> = {
  copies: "duplicates",
  unused: "unreferenced images",
};

function distinct(drafts: Draft[], limit: number): Group[] {
  const seen = new Set<Item>();
  return drafts.flatMap(({ title, items, lead, ranked, most = limit }) => {
    const every = [...new Set(items)].filter((i) => !seen.has(i));
    const shown = every.slice(0, most);
    for (const item of every) seen.add(item);
    if (shown.length === 0) return [];
    const whole = ranked || shown.length === every.length;
    const count = whole
      ? `${shown.length}`
      : `${shown.length} of ${every.length.toLocaleString("en")}`;
    return [{ title, lead, items: shown, total: every.length, count }];
  });
}

export function layOut(view: View, context: Context): Laid {
  if (view.type === "all") return { keep: null, groups: null, first: null };
  if (view.type === "filter") {
    const list = filtered(context.stock, view.key);
    return { keep: new Set(list), groups: null, first: null, count: list.length };
  }
  if (view.type === "search") return layOutSearch(view, context);
  if (view.type === "pick") return layOutPick(view, context);
  return layOutCheck(view.check, context);
}

function layOutSearch(
  { text, within }: Extract<View, { type: "search" }>,
  { stock, meanings, columns }: Context,
): Laid {
  const among = within ? filtered(stock, within) : stock.items;
  const found = searchNames(text, among);
  const first = found[0] ?? null;
  if (found.length > MANY) {
    return { keep: new Set(found), groups: null, first, count: found.length };
  }
  const groups = distinct(
    [
      { title: "", items: found },
      {
        title: "Similar meaning",
        items: sameMeaning(text, among, meanings),
        most: columns * 2,
        ranked: true,
      },
    ],
    MANY,
  );
  const place = within ? `, ${FILTER_LABELS[within]} only` : "";
  return {
    keep: new Set(),
    groups,
    first: groups[0]?.items[0] ?? null,
    count: found.length,
    title: `${found.length > 0 ? "Named" : "Nothing named"} “${text}”${place}`,
    mark: nameParts(fileNameIn(text))[0],
  };
}

function known(near: Near, stock: Stock, most: number): Item[] {
  return near.flatMap(([id, gap]) => {
    const item = stock.byId.get(id);
    return item && gap <= most ? [item] : [];
  });
}

function lookAlikes(item: Item, near: Near, stock: Stock): Item[] {
  return near.flatMap(([id, gap]) => {
    const other = stock.byId.get(id);
    const alike = other && (gap <= 0.16 || (gap <= 0.35 && shareWord(item, other)));
    return other && alike ? [other] : [];
  });
}

export function copiesOf(item: Item, stock: Stock): Item[] {
  return (stock.copies.get(item.hash) ?? []).filter((other) => other.id !== item.id);
}

function layOutPick(
  { item, near }: Extract<View, { type: "pick" }>,
  { stock, columns }: Context,
): Laid {
  const groups = distinct(
    [
      { title: "Exact copies", items: copiesOf(item, stock), most: MANY },
      { title: "Other sizes and styles", items: otherStyles(item, stock.items), most: MANY },
      { title: "Look-alikes", items: lookAlikes(item, near ?? [], stock), most: columns * 2 },
      { title: "Similar names", items: similarNames(item, stock.items), ranked: true },
    ],
    columns,
  );
  return { keep: new Set([item]), groups, first: item, title: `Like ${item.name}` };
}

function oneOfEach(items: Item[]): Item[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = item.words.join(" ") || item.name;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function layOutCheck({ picture, match }: Check, { stock, columns, project }: Context): Laid {
  const { near, kind } = match;
  const gaps = new Map(near);
  const lead = match.lead === null ? undefined : stock.byId.get(match.lead);
  const named = match.named.flatMap((id) => stock.byId.get(id) ?? []);
  const related = match.related.flatMap((id) => stock.byId.get(id) ?? []);
  const title = picture.name ? `Your picture, ${picture.name}` : "Your picture";
  if (!lead) {
    const nearest = { title: "Nearest shapes", items: oneOfEach(known(near, stock, 9)) };
    const groups = distinct(
      [
        { ...nearest, most: columns * 2, ranked: true },
        { title: "Similar meaning", items: related, ranked: true },
      ],
      columns,
    );
    return { keep: new Set(), groups, first: null, title };
  }
  const sure = kind === "same" || kind === "near";
  const closestFirst = (items: Item[]) =>
    [...items].sort((a, b) => (gaps.get(a.id) ?? 9) - (gaps.get(b.id) ?? 9));
  const same = sure ? known(near, stock, 0.11) : [];
  const groups = distinct(
    [
      {
        title: sure ? `In ${project}` : "Closest",
        items: [lead, ...copiesOf(lead, stock), ...same],
        lead: true,
        most: MANY,
      },
      {
        title: "Other sizes and styles",
        items: closestFirst(otherStyles(lead, stock.items)),
        most: MANY,
      },
      {
        title: "Similar meaning",
        items: [...closestFirst(named), ...(sure ? [] : related)],
        ranked: true,
      },
      {
        title: "Next closest",
        items: sure ? lookAlikes(lead, near, stock) : oneOfEach(known(near, stock, 0.35)),
        ranked: true,
      },
    ],
    columns,
  );
  return { keep: new Set(), groups, first: lead, title };
}
