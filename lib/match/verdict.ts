import { colourGap, gap } from "./compare";
import type { KnownIcon } from "./known";
import type { Shape } from "./shape";
import { sameWords } from "./words";

const SAME = 0.05;
const NEAR = 0.11;
const SHAPE_ALONE = 0.16;
const SHAPE_AND_NAME = 0.25;
const KNOWN = 0.3;
const RECOLOURED = 0.35;
const NEAR_LIMIT = 300;

export type VerdictKind = "same" | "near" | "drawn" | "named" | "close" | "none";

export type Verdict = {
  kind: VerdictKind;
  lead: number | null;
  idea: string | null;
  recoloured: boolean;
  near: [id: number, gap: number][];
  named: number[];
  related: number[];
};

export type StockShape = { id: number; hash: string; words: string[]; shapes: Shape[] };
export type Query = { hash: string; words: string[]; shapes: Shape[]; solid: boolean };
export type KnownDrawing = { icon: KnownIcon; shapes: Shape[] };

export function nearest(shapes: Shape[], stock: StockShape[]): [StockShape, number][] {
  return stock
    .filter((s) => s.shapes.length > 0)
    .map((s): [StockShape, number] => [s, gap(shapes, s.shapes)])
    .sort((a, b) => a[1] - b[1]);
}

function recognise(shapes: Shape[], known: KnownDrawing[]): KnownIcon | null {
  let best: KnownIcon | null = null;
  let distance = KNOWN;
  for (const entry of known) {
    const d = gap(shapes, entry.shapes);
    if (d <= distance) [best, distance] = [entry.icon, d];
  }
  return best;
}

function namedFor({ words }: KnownIcon, stock: StockShape[]): StockShape[] {
  if (words.length === 0) return [];
  return stock
    .filter((s) => words.every((w) => s.words.includes(w)) && s.words.length <= words.length + 1)
    .sort((a, b) => a.words.length - b.words.length);
}

function relatedTo({ words, tags }: KnownIcon, stock: StockShape[]): StockShape[] {
  const near = new Set([...words, ...tags]);
  return stock.filter((s) => s.words.length > 0 && s.words.every((w) => near.has(w)));
}

export function judge(query: Query, stock: StockShape[], known: KnownDrawing[]): Verdict {
  const ranked = nearest(query.shapes, stock);
  const far = new Map(ranked.map(([s, d]) => [s.id, d]));
  const closest = (list: StockShape[]) =>
    list.reduce((a, b) => ((far.get(b.id) ?? 9) < (far.get(a.id) ?? 9) ? b : a));

  const copy = stock.find((s) => s.hash === query.hash);
  const icon = recognise(query.shapes, known);
  const named = icon ? namedFor(icon, stock) : [];
  const related = icon ? relatedTo(icon, stock).filter((s) => !named.includes(s)) : [];
  const [first, distance] = ranked[0] ?? [undefined, 9];

  const answer = (kind: VerdictKind, lead?: StockShape): Verdict => ({
    kind,
    lead: lead?.id ?? null,
    idea: icon?.name ?? null,
    recoloured:
      lead !== undefined &&
      (kind === "same" || kind === "near") &&
      isRecoloured(query.shapes, lead.shapes),
    near: ranked.slice(0, NEAR_LIMIT).map(([s, d]) => [s.id, Number(d.toFixed(4))]),
    named: named.map((s) => s.id),
    related: related.map((s) => s.id),
  });

  if (copy) return answer("same", copy);
  if (!first) return answer("none");
  if (distance <= SAME) return answer("same", first);
  if (distance <= NEAR) return answer("near", first);
  if (distance <= SHAPE_AND_NAME && [...named, ...related].includes(first))
    return answer("near", first);

  const called = stock.filter((s) => sameWords(s.words, query.words));
  if (called.length > 0) return answer("named", closest(called));
  if (named.length > 0) return answer("drawn", closest(named));
  const both = ranked.slice(0, 10).find(([s]) => related.includes(s));
  if (both) return answer("close", both[0]);
  if (!query.solid && distance <= SHAPE_ALONE) return answer("close", first);
  return answer("none");
}

function isRecoloured(a: Shape[], b: Shape[]): boolean {
  const [mine] = a;
  return mine !== undefined && b.every((theirs) => colourGap(mine, theirs) > RECOLOURED);
}
