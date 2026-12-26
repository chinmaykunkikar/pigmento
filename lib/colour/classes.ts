import type { Reader } from "./reader";
import { roleOf } from "./reading";
import { cut } from "./text";

const PREFIX =
  "bg|text-shadow|text|border(?:-(?:bs|be|[trblxyse]))?|fill|stroke|inset-ring|inset-shadow|ring-offset|ring|from|via|to|drop-shadow|shadow|outline|decoration|accent|caret|divide|placeholder";
const TYPED = new RegExp(
  String.raw`(?<![\w-])(${PREFIX})-(?:\[(?:color:)?([^\]\s]+)\]|(\(--[\w-]+\)))`,
  "g",
);
const NAMED = new RegExp(String.raw`(?<![\w-])(${PREFIX})-([a-z][\w-]*)(?![\w-])`, "g");
const DARK_VARIANT = /(?<![\w-])dark:(?:[^\s"'`]*:)?$/;
const LONGEST_VARIANT = 80;
const THEME_NAME = /--(?:[a-z-]+-)?(?:color|fill|stroke)-[\w-]+(?=\s*:)/g;

const OWN_NAMES: Record<string, string[]> = {
  bg: ["--background-color"],
  from: ["--background-color"],
  via: ["--background-color"],
  to: ["--background-color"],
  text: ["--text-color"],
  "text-shadow": ["--text-shadow-color"],
  border: ["--border-color"],
  divide: ["--divide-color", "--border-color"],
  ring: ["--ring-color"],
  "inset-ring": ["--ring-color"],
  "ring-offset": ["--ring-offset-color"],
  shadow: ["--box-shadow-color"],
  "inset-shadow": ["--box-shadow-color"],
  "drop-shadow": ["--drop-shadow-color"],
  outline: ["--outline-color"],
  decoration: ["--text-decoration-color"],
  accent: ["--accent-color"],
  caret: ["--caret-color"],
  placeholder: ["--placeholder-color"],
  fill: ["--fill"],
  stroke: ["--stroke"],
};

export const themeNamesIn = (css: string): string[] => css.match(THEME_NAME) ?? [];

const isDarkAt = (text: string, at: number) =>
  DARK_VARIANT.test(text.slice(Math.max(0, at - LONGEST_VARIANT), at));

export function readTypedClasses(reader: Reader, text: string, offset: number): string {
  return cut(text, TYPED, ({ 1: property = "", 2: typed, 3: name, index }) => {
    const value = (typed ?? `var${name}`).replaceAll("_", " ");
    reader.take(value, offset + index, { property, dark: isDarkAt(text, index) });
  });
}

export function readNamedClasses(
  reader: Reader,
  text: string,
  offset: number,
  themeNames: Set<string>,
): void {
  if (themeNames.size === 0) return;
  for (const { 1: prefix = "", 2: word, index } of text.matchAll(NAMED)) {
    const own = OWN_NAMES[prefix.startsWith("border") ? "border" : prefix] ?? [];
    const name = [...own, "--color"]
      .map((start) => `${start}-${word}`)
      .find((n) => themeNames.has(n));
    if (!name) continue;
    const dark = isDarkAt(text, index);
    reader.use({ name, role: roleOf(prefix), dark, backup: false }, offset + index);
  }
}
