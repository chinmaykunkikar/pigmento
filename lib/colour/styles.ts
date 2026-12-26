import { posix } from "node:path";
import { readNamedClasses, readTypedClasses } from "./classes";
import type { Reader } from "./reader";
import { takesColour } from "./reading";

type Statement = { property: string; value: string; at: number; around: string[] };

const SHARED =
  /^(:root|:host|html|body|::?backdrop|@theme|@layer|@media|@supports|@mixin|\*|&?\s*\[data-|&?\s*\.(dark|light|theme))/i;
const STATEMENT = /^\s*(--[\w-]+|[$@][\w-]+|[a-zA-Z-]+)\s*:\s*([\s\S]+)$/;
const INDENTED_FILE = /\.(sass|styl)$/;
const INDENTED = /^\s*(?:(--[\w-]+|[$@]?[a-zA-Z][\w-]*)\s*\??[:=]|([a-zA-Z-]+)\s)\s*(.+)$/;
const ONE_THEME = /\[data-|\.[a-z]|prefers-/i;
const WIDE_GAMUT = /color-gamut|display-p3/;
const APPLIED = /@apply\s+([^;}]+)/g;

const LIGHT_THEME = /light|default/i;
const APP_ROOT = /^[.#](app|root|[\w-]+-themes)$/i;

const withoutNot = (prelude: string) => prelude.replace(/:not\([^()]*\)/gi, "");
const isShared = (prelude: string) => SHARED.test(prelude) || APP_ROOT.test(prelude);
const isBase = (prelude: string) =>
  APP_ROOT.test(prelude) ||
  withoutNot(prelude)
    .split(",")
    .some((part) => !ONE_THEME.test(part) || LIGHT_THEME.test(part));

function* statementsIn(text: string): Generator<Statement> {
  const around: string[] = [];
  let from = 0;
  let depth = 0;
  let quote = "";
  const read = (end: number): Statement[] => {
    const [, property, value] = STATEMENT.exec(text.slice(from, end)) ?? [];
    if (!property || !value) return [];
    return [{ property, value, at: end - value.length, around: [...around] }];
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i] ?? "";
    if (quote) {
      if (char === quote || char === "\n") quote = "";
      continue;
    }
    if (char === '"' || char === "'") quote = char;
    else if (char === "(") depth++;
    else if (char === ")") depth = Math.max(0, depth - 1);
    if (depth > 0 || !/[;{}]/.test(char)) continue;
    if (char === "{") around.push(text.slice(from, i).trim());
    else yield* read(i);
    if (char === "}") around.pop();
    from = i + 1;
  }
  yield* read(text.length);
}

function* indentedStatementsIn(text: string): Generator<Statement> {
  const around: { depth: number; prelude: string }[] = [];
  let start = 0;
  for (const line of text.split("\n")) {
    const depth = line.search(/\S/);
    if (depth >= 0) {
      while ((around.at(-1)?.depth ?? -1) >= depth) around.pop();
      const [, named, spaced, value] = INDENTED.exec(line) ?? [];
      const property = named ?? spaced;
      if (property && value) {
        const at = start + line.length - value.length;
        yield { property, value, at, around: around.map(({ prelude }) => prelude) };
      }
      around.push({ depth, prelude: line.trim() });
    }
    start += line.length + 1;
  }
}

export function readStyles(
  reader: Reader,
  css: string,
  offset: number,
  themeNames: Set<string>,
): void {
  const darkFile = /dark/i.test(posix.basename(reader.file));
  const text = css.replace(/#\{([^{}]*)\}/g, "  $1 ");
  const statements = INDENTED_FILE.test(reader.file)
    ? indentedStatementsIn(text)
    : statementsIn(text);
  for (const { property, value, at, around } of statements) {
    const isName = /^(--|\$|@)/.test(property);
    const isWider = around.some((prelude) => WIDE_GAMUT.test(prelude));
    if (isName && isWider && !value.includes("var(")) continue;
    const dark = darkFile || around.some((prelude) => /dark/i.test(withoutNot(prelude)));
    if (isName) {
      const shared = around.every(isShared);
      const plain = value.replace(/\s*(!default\s*)?[;,]?\s*$/, "").trim();
      const base = shared && around.every(isBase);
      const under = around.join(" ");
      reader.define({ name: property, value: plain, dark, shared, base, under }, offset + at);
    }
    const inside = isName ? property : undefined;
    reader.take(value, offset + at, { property, words: takesColour(property), inside, dark });
  }
  for (const { 0: all, 1: classes = "", index } of text.matchAll(APPLIED)) {
    const at = offset + index + all.length - classes.length;
    readNamedClasses(reader, readTypedClasses(reader, classes, at), at, themeNames);
  }
}
