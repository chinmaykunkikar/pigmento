import {
  type Aside,
  backedUpBy,
  circumstances,
  type Definition,
  type NameUse,
  type Reading,
  roleOf,
  type Written,
} from "./reading";
import { blank, lineCounter } from "./text";
import { readValue, VALUE } from "./value";

const NAME = /var\(\s*(--[\w-]+)(\s*,)?|(?<![\w$@-])([$@][a-zA-Z_][\w-]*)|\w-\((--[\w-]+)\)/g;
export const WORD = /(?<![\w$@.#-])[a-z]{3,}(?![\w(-])/gi;
const SETS_A_BUILT_NAME =
  /setProperty\(\s*["'`](--[a-zA-Z_][\w-]*-)(?=\$\{|["'`]\s*\+)|(--[a-zA-Z_][\w-]*-)(?=[$#]\{[^{}]*\}[\w-]*["'`\]]*\s*:)/g;
const NOT_COLOURS = new Set(["transparent", "currentcolor", "none", "inherit", "initial", "unset"]);
const EMAIL = /e?mail(er|s)?([./_-]|$)|email/i;

export type Where = { property: string; words?: boolean; inside?: string; dark?: boolean };

export type Reader = {
  file: string;
  reading: Reading;
  lineAt: (at: number) => number;
  take: (value: string, at: number, where: Where) => void;
  drawn: (value: string, at: number) => void;
  define: (definition: Omit<Definition, "file" | "line">, at: number) => void;
  use: (use: Omit<NameUse, "file" | "line">, at: number) => void;
  adjust: (from: number, change: (written: Written) => Partial<Written>) => void;
};

function asideFor(file: string, property: string): { aside?: Aside } {
  if (EMAIL.test(file)) return { aside: "email" };
  return /^(-webkit-)?mask/.test(property) ? { aside: "drawing" } : {};
}

export function createReader(file: string, text: string): Reader {
  const reading: Reading = {
    definitions: [],
    written: [],
    nameUses: [],
    mentioned: [...text.matchAll(/(?<!var\(\s*)(?<![\w-])--[a-zA-Z_][\w-]*/g)].map(([n]) => n),
    channels: [...text.matchAll(/\brgba?\(\s*var\(\s*(--[\w-]+)/g)].flatMap(
      ([, name]) => name ?? [],
    ),
    set: [...text.matchAll(SETS_A_BUILT_NAME)].flatMap(([, a, b]) => a ?? b ?? []),
    built: [...text.matchAll(/--[a-zA-Z_][\w-]*-(?=[$#]\{|["'`]\s*\+)/g)].map(([start]) => start),
  };
  const lineAt = lineCounter(text);

  const use: Reader["use"] = (found, at) => {
    reading.nameUses.push({ ...found, file, line: lineAt(at) });
  };

  const take: Reader["take"] = (value, at, { property, words, inside, dark = false }) => {
    const where = { file, role: roleOf(property), dark, ...(inside ? { inside } : {}) };
    const keep = (raw: string, index: number): boolean => {
      const read = readValue(raw);
      if (!read) return false;
      const line = lineAt(at + index);
      reading.written.push({
        ...read,
        raw,
        line,
        ...where,
        ...asideFor(file, property),
        ...circumstances(value, index, dark),
      });
      return true;
    };
    const rest = value.replace(VALUE, (raw, index: number) =>
      keep(raw, index) ? blank(raw) : raw,
    );
    for (const found of rest.matchAll(NAME)) {
      const name = found[1] ?? found[3] ?? found[4];
      if (!name) continue;
      const behind = backedUpBy(rest, found.index);
      const { role } = where;
      const backup = Boolean(found[2]);
      const more = { ...(inside ? { inside } : {}), ...(behind ? { behind } : {}) };
      use({ name, role, dark, backup, ...more }, at + found.index);
    }
    if (!words) return;
    const bare = rest.replace(/var\([^)]*\)|url\([^)]*\)|(["']).*?\1/g, blank);
    for (const { 0: word, index } of bare.matchAll(WORD)) {
      if (!NOT_COLOURS.has(word.toLowerCase())) keep(word, index);
    }
  };

  return {
    file,
    reading,
    lineAt,
    take,
    use,
    drawn(value, at) {
      const read = readValue(value);
      if (!read) return;
      const line = lineAt(at);
      const drawing = { role: "icon", dark: false, aside: "drawing" } as const;
      reading.written.push({ ...read, raw: value, file, line, ...drawing });
    },
    define(definition, at) {
      reading.definitions.push({ ...definition, file, line: lineAt(at) });
    },
    adjust(from, change) {
      const after = reading.written.splice(from);
      reading.written.push(...after.map((w) => ({ ...w, ...change(w) })));
    },
  };
}
