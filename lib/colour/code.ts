import { readNamedClasses, readTypedClasses } from "./classes";
import type { Reader } from "./reader";
import { takesColour } from "./reading";
import { readStyles } from "./styles";
import { blank, cut } from "./text";
import { FUNCTION, HEX, readValue, VALUE } from "./value";

const DRAWING = /<svg[\s>][\s\S]*?<\/svg>/g;
const TEMPLATE = /(?:styled[\w.()]*|css|createGlobalStyle|keyframes)(?:<[^>]*>)?`([^`]*)`/g;
const TEXT = /(["'`])((?:(?!\1)[^\n\\]){3,300})\1/g;
const COLOURFUL = /#[0-9a-f]{3}|\b(rgb|hsl|hwb|lab|lch|oklab|oklch)a?\(|var\(--/i;
const ALONE = new RegExp(`^\\s*(?:${HEX}|${FUNCTION})\\s*$`);
const STYLED = /\b(solid|dashed|gradient|px|rem|inset|color-mix)\b|var\(--|[\w-]+\s*:\s*[^;]+/;
const LINK = /https?:|&#/;
const SCRIPT = /<script[^>]*>[\s\S]*?<\/script>|^---[\s\S]*?^---/gm;
const THEME_FILE = /(^|[/.-])(colou?rs?|theme|tokens?|palette|tailwind\.config)\.[cm]?[jt]sx?$/i;
const WRAPPERS = /^(exports|theme|extend|colors|module)$/;
const MOST_THEME_COLOURS = 2000;
const TAKES_NO_NAME = /^(fillStyle|strokeStyle|shadowColor|background_color|theme_color|bgcolor)$/;
const IN_THE_HEAD = /<(link|meta)\b[^>]*$/;

type Code = { text: string; offset: number; markup: boolean; themeNames: Set<string> };

function keyBefore(text: string, end: number): string | undefined {
  const before = text.slice(Math.max(0, end - 120), end);
  return /([\w-]+)["']?\]?\s*(?::[^:=,{}()]*)?[:=]\s*[([]?\s*$/.exec(before)?.[1];
}

function keyFinder(text: string): (at: number) => string {
  const open: (string | undefined)[] = [];
  let seen = 0;
  return (at) => {
    for (; seen < at; seen++) {
      const char = text[seen] ?? "";
      if (char === "{" || char === "[") open.push(keyBefore(text, seen));
      else if (char === "}" || char === "]") open.pop();
    }
    const startsList = /\[\s*$/.test(text.slice(Math.max(0, at - 60), at));
    const keys = startsList ? open : [...open, keyBefore(text, at)];
    return keys.filter((key) => key && !WRAPPERS.test(key)).join(".");
  };
}

const isThemeFile = (file: string, text: string) =>
  THEME_FILE.test(file) && (text.match(VALUE)?.length ?? 0) <= MOST_THEME_COLOURS;

function readDrawing(reader: Reader, [drawing]: RegExpExecArray, at: number): void {
  for (const { 0: value, index } of drawing.matchAll(VALUE)) reader.drawn(value, at + index);
  for (const { 1: name = "", index } of drawing.matchAll(/var\(\s*(--[\w-]+)/g)) {
    reader.use({ name, role: "icon", dark: false, backup: false }, at + index);
  }
}

function scriptsIn({ text, markup }: Code): (at: number) => boolean {
  if (!markup) return () => true;
  const spans = [...text.matchAll(SCRIPT)].map(({ 0: all, index }) => [index, index + all.length]);
  return (at) => spans.some(([from = 0, to = 0]) => at >= from && at < to);
}

function readTexts(reader: Reader, code: Code, rest: string): void {
  const inScript = scriptsIn(code);
  const isTheme = isThemeFile(reader.file, rest);
  const keysAt = keyFinder(rest);
  for (const { 2: value = "", index } of rest.matchAll(TEXT)) {
    if (!COLOURFUL.test(value)) continue;
    const alone = ALONE.test(value);
    if (!alone && (!STYLED.test(value) || LINK.test(value))) continue;
    const before = rest.slice(Math.max(0, index - 200), index);
    const property = /([\w-]+)["']?\s*[:=]\s*[{([]?\s*$/.exec(before)?.[1] ?? "";
    const defines = /["'](--[\w-]+)["']\]?\s*[:,]\s*$/.exec(before)?.[1];
    const at = code.offset + index;
    const from = reader.reading.written.length;
    reader.take(value, at + 1, { property: defines ?? property, inside: defines });
    if (defines) {
      reader.define({ name: defines, value, dark: false, shared: false }, at);
      continue;
    }
    if (TAKES_NO_NAME.test(property) || IN_THE_HEAD.test(before)) {
      reader.adjust(from, () => ({ part: true }));
    }
    if (alone && inScript(index) && !takesColour(property)) {
      reader.adjust(from, ({ aside }) => ({ aside: aside ?? "data" }));
    }
    const name = alone && isTheme && readValue(value) ? keysAt(index) : "";
    if (name) {
      reader.define({ name, value, dark: false, shared: true, code: true }, at);
      reader.adjust(from, () => ({ inside: name }));
    }
  }
}

export function readCode(reader: Reader, code: Code): void {
  const { offset, themeNames } = code;
  let rest = cut(code.text, DRAWING, (found) => readDrawing(reader, found, offset + found.index));
  rest = cut(rest, TEMPLATE, ({ 0: all, 1: body = "", index }) => {
    const css = body.replace(/\$\{[^}]*\}/g, blank);
    readStyles(reader, css, offset + index + all.indexOf(body), themeNames);
  });
  rest = readTypedClasses(reader, rest, offset);
  readNamedClasses(reader, rest, offset, themeNames);
  readTexts(reader, code, rest);
}
