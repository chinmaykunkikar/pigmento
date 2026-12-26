import { type Book, isSolidInLight, type OnlyWhen, onlyWhen, worksInLight } from "./book";
import type { PaletteColour, SetAside } from "./palette";
import { apart, SAME } from "./value";

const INVISIBLE = 0.05;
const NEXT = 4;

export type Verdict = "have" | "use-token" | OnlyWhen["why"] | "near" | "new";

export type Answer = {
  verdict: Verdict;
  colour: PaletteColour;
  typedOut: PaletteColour | null;
  name: string | null;
  distance: number;
  aside: SetAside | null;
  next: PaletteColour[];
  lit: Set<string>;
};

type Found = { colour: PaletteColour; name: string | null; exact: PaletteColour | undefined };

function verdictFor({ colour, exact }: Found, distance: number): Verdict {
  if (distance >= SAME) return "new";
  if (exact && exact !== colour) return "use-token";
  return onlyWhen(colour)?.why ?? (exact ? "have" : "near");
}

function find(book: Book, hex: string, nearest: PaletteColour[]): Found | null {
  const exact = book.byHex.get(hex);
  const near = exact?.kind === "token" ? null : exact?.near;
  const twin = near && near.apart < SAME ? book.byHex.get(near.hex) : undefined;
  const name = twin?.names.find((n) => n.name === near?.name && isSolidInLight(n))?.name;
  if (twin && name) return { colour: twin, name, exact };
  const token = nearest.find((c) => worksInLight(c) && apart(hex, c.hex) < SAME);
  const colour = (exact?.kind === "token" ? exact : token) ?? exact ?? nearest[0];
  if (!colour) return null;
  return { colour, name: worksInLight(colour) ? colour.best : null, exact };
}

export function answerFor(book: Book, hex: string): Answer | null {
  const ranked = book.colours
    .map((colour) => ({ colour, distance: apart(hex, colour.hex) }))
    .sort((a, b) => a.distance - b.distance);
  const nearest = ranked.map(({ colour }) => colour);
  const found = find(book, hex, nearest);
  if (!found) return null;
  const { colour, name, exact } = found;
  const distance = apart(hex, colour.hex);
  const verdict = verdictFor(found, distance);
  const alike = ranked.filter((other) => other.distance < SAME).map((other) => other.colour);
  const lit = verdict === "new" ? nearest.slice(0, NEXT + 1) : [colour, ...alike];
  return {
    verdict,
    colour,
    typedOut: verdict === "use-token" ? (exact ?? null) : null,
    name,
    distance: distance < INVISIBLE ? 0 : distance,
    aside: exact ? null : (book.aside.find((a) => a.hex === hex) ?? null),
    next: nearest.filter((other) => other !== colour && other !== exact).slice(0, NEXT),
    lit: new Set(lit.map((c) => c.hex)),
  };
}
