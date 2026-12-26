import { answerFor } from "./answer";
import { type Asked, ask, searchColours } from "./ask";
import { type Book, findMissing, type ListKey, mergeOf } from "./book";

export type View =
  | Asked
  | { type: "home" }
  | { type: "colour"; hex: string }
  | { type: "list"; of: ListKey }
  | { type: "merged" };

export type Left = { scroll: number; button: number };
export type Stop = { view: View; text: string; typed: boolean; left: Left };

const START: Left = { scroll: 0, button: -1 };
const HOME: Stop = { view: { type: "home" }, text: "", typed: false, left: START };

export const topOf = (trail: Stop[]): Stop => trail.at(-1) ?? HOME;

function leaving(trail: Stop[], left: Left): Stop[] {
  const top = topOf(trail);
  return top.view.type === "merged" ? [HOME] : [...trail.slice(0, -1), { ...top, left }];
}

export function go(trail: Stop[], view: View, left = START): Stop[] {
  const { text } = topOf(trail);
  return [...leaving(trail, left), { view, text, typed: false, left: START }];
}

export function type(trail: Stop[], text: string, book: Book, left = START): Stop[] {
  const view = ask(text, book);
  if (!view) return [{ ...HOME, text }];
  const below = topOf(trail).typed ? trail.slice(0, -1) : leaving(trail, left);
  return [...below, { view, text, typed: true, left: START }];
}

export function pick(trail: Stop[], hex: string, left = START): Stop[] {
  const top = topOf(trail);
  const view: View = { type: "colour", hex };
  if (top.view.type !== "colour") return go(trail, view, left);
  return [...trail.slice(0, -1), { ...top, view }];
}

export const back = (trail: Stop[]): Stop[] => (trail.length > 1 ? trail.slice(0, -1) : [HOME]);

export function stillThere({ view }: Stop, book: Book): boolean {
  if (view.type === "colour") return book.byHex.has(view.hex);
  return view.type !== "missing" || findMissing(book, view.name) !== undefined;
}

export const colourful = (hexes: (string | null | undefined)[]) =>
  new Set(hexes.filter((hex) => typeof hex === "string"));

function listed(of: ListKey, { byKind, skipping, missing, repeats, idle }: Book): Set<string> {
  if (of === "skips") return colourful(skipping.map(({ hex }) => hex));
  if (of === "missing") return colourful(missing.map(({ hex }) => hex));
  if (of === "repeats") {
    return colourful(repeats.flatMap(({ hex, others }) => [hex, ...others.map((o) => o.hex)]));
  }
  if (of === "idle") return colourful(idle.map(({ hex }) => hex));
  return colourful(byKind[of].map(({ hex }) => hex));
}

export function litBy(trail: Stop[], book: Book): Set<string> | null {
  const { view } = trail.findLast((stop) => stop.view.type !== "colour") ?? HOME;
  if (view.type === "list") return listed(view.of, book);
  if (view.type === "missing") return colourful([findMissing(book, view.name)?.hex]);
  if (view.type === "answer") return answerFor(book, view.hex)?.lit ?? null;
  if (view.type === "words") {
    return colourful(searchColours(view.text, book).map(({ colour }) => colour.hex));
  }
  return null;
}

export function chosenIn(trail: Stop[], book: Book): string | null {
  const { view } = topOf(trail);
  if (view.type === "colour") return view.hex;
  const answer = view.type === "answer" ? answerFor(book, view.hex) : null;
  return answer && answer.verdict !== "new" ? answer.colour.hex : null;
}

export function mergesIn(trail: Stop[], book: Book, skipped: Set<string>): Map<string, string> {
  if (topOf(trail).view.type !== "merged") return new Map();
  return new Map(
    mergeOf(book, skipped).leaving.flatMap(({ hex, near }) => (near ? [[hex, near.hex]] : [])),
  );
}
