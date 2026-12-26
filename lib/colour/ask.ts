import type { Book } from "./book";
import { findMissing } from "./book";
import type { PaletteColour } from "./palette";
import { type Family, readValue, type Value } from "./value";

export type Asked =
  | ({ type: "answer" } & Value)
  | { type: "missing"; name: string }
  | { type: "words"; text: string };

const ANY_VALUE =
  /var\(\s*(--[\w-]+)|#[0-9a-f]{3,8}\b|\b(?:rgb|hsl|hwb|lab|lch|oklab|oklch|color)a?\([^()]*\)/i;
const ANY_NAME = /(?:--|\$)[a-z][\w-]*/i;
const BARE_HEX = /^(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

export const FAMILIES: Family[] = [
  "white",
  "black",
  "grey",
  "red",
  "orange",
  "yellow",
  "green",
  "teal",
  "blue",
  "purple",
  "pink",
];

export function familyIn(text: string): Family | undefined {
  const word = text.trim().toLowerCase().replace(/s$/, "").replace("gray", "grey");
  return FAMILIES.find((family) => family === word);
}

export const holdsColour = (text: string) => ANY_VALUE.test(text);

function colourIn(text: string): string {
  const value = ANY_VALUE.exec(text);
  return value?.[1] ?? value?.[0] ?? ANY_NAME.exec(text)?.[0] ?? text.trim();
}

export function valueIn(text: string): Value | null {
  const plain = colourIn(text);
  return readValue(BARE_HEX.test(plain) ? `#${plain}` : plain);
}

export function ask(typed: string, book: Book): Asked | null {
  const text = colourIn(typed);
  if (!text.replace(/^[#\s]+/, "")) return null;
  const value = familyIn(text) ? null : valueIn(text);
  if (value) return { type: "answer", ...value };
  if (findMissing(book, text)) return { type: "missing", name: text };
  return { type: "words", text };
}

export type Hit = { colour: PaletteColour; name: string | null };

export function searchColours(text: string, { colours }: Book): Hit[] {
  const family = familyIn(text);
  if (family) {
    return colours
      .filter((colour) => colour.family === family)
      .map((colour) => ({ colour, name: null }))
      .sort((a, b) => b.colour.uses - a.colour.uses);
  }
  const words = text
    .toLowerCase()
    .split(/[^a-z0-9#]+/)
    .filter(Boolean);
  const nameIn = ({ names }: PaletteColour): string | null => {
    const exact = names.find(({ name }) => name === text);
    const partly = names.find(({ name }) => words.every((w) => name.toLowerCase().includes(w)));
    return (exact ?? partly)?.name ?? null;
  };
  return colours
    .map((colour) => ({ colour, name: words.length > 0 ? nameIn(colour) : null }))
    .filter(({ colour, name }) => name || colour.hex.includes(text.toLowerCase()))
    .sort(
      (a, b) => Number(b.name === text) - Number(a.name === text) || b.colour.uses - a.colour.uses,
    );
}
