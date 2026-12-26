const GENERIC = new Set(
  "icon svg outline solid dark light small big large the and new logo alt with simple duotone fill line status black white color bg img".split(
    " ",
  ),
);

const EXTENSION = /\.(svg|png|jpe?g|webp|gif)$/i;

function singular(word: string): string {
  return word.length > 4 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word;
}

function withoutAccents(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC");
}

export function withoutExtension(name: string): string {
  return name.replace(EXTENSION, "") || name;
}

export function fileNameIn(text: string): string {
  return withoutExtension(text.trim().split("/").filter(Boolean).pop() ?? "");
}

export function meaningfulWords(name: string): string[] {
  const words = withoutAccents(withoutExtension(name))
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, "$1 $2")
    .toLowerCase()
    .split(/[^\p{L}\p{M}]+/u)
    .filter((w) => (w.length > 1 || w === "x") && !GENERIC.has(w));
  return [...new Set(words.map(singular))];
}

export function nameParts(text: string): string[] {
  return splitName(withoutAccents(text));
}

export function splitName(text: string): string[] {
  return text
    .normalize("NFC")
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, "$1 $2")
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}\p{Emoji_Presentation}]+/u)
    .filter(Boolean);
}

export function withoutSizes(parts: string[]): string[] {
  return parts.filter((p) => !/^\d+$/.test(p));
}

export function coreParts(parts: string[]): string[] {
  return withoutSizes(parts).filter((p) => !GENERIC.has(p));
}

export function sameWords(a: string[], b: string[]): boolean {
  if (a.length === 0) return false;
  return a.join("") === b.join("") || (a.length === b.length && a.every((w) => b.includes(w)));
}
