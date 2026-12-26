import { posix } from "node:path";
import { readCode } from "./code";
import { createReader } from "./reader";
import type { Reading } from "./reading";
import { readStyles } from "./styles";
import { blank, blankComments } from "./text";

const STYLE = ["css", "pcss", "scss", "sass", "less", "styl"];
const MARKUP = ["vue", "svelte", "astro", "html"];
const SCRIPT = ["js", "jsx", "ts", "tsx", "mjs", "cjs"];
export const READS = [...STYLE, ...MARKUP, ...SCRIPT];

export const LEFT_OUT =
  /(^|\/)(\.[^/]+|node_modules|dist|build|\.next|\.nuxt|coverage|vendor|__tests__|__mocks__|__snapshots__|__fixtures__|fixtures|tests?|e2e|playwright|cypress)\/|\.(test|spec|stories|story|min|d)\.[a-z]+$/;

const DRAWS_AN_IMAGE = /["'](next\/og|@vercel\/og|satori)["']/;

const extOf = (file: string) => posix.extname(file).slice(1);

export const isRead = (file: string) => READS.includes(extOf(file)) && !LEFT_OUT.test(file);
export const isStyle = (file: string) => STYLE.includes(extOf(file));

const NOTHING: Reading = {
  definitions: [],
  written: [],
  nameUses: [],
  mentioned: [],
  channels: [],
  built: [],
  set: [],
};

export const textOfPackage = (text: string): Reading => ({
  ...NOTHING,
  mentioned: [...new Set(text.match(/--[a-zA-Z_][\w-]*/g))],
});

export function readText(text: string, file: string, themeNames: Set<string>): Reading {
  if (/^\s*\/\*!? tailwindcss v/.test(text)) return NOTHING;
  const reader = createReader(file, text);
  const { reading } = reader;
  const ext = extOf(file);
  if (isStyle(file)) {
    const plain = blankComments(text, { lines: ext !== "css", markup: false });
    readStyles(reader, plain, 0, themeNames);
    return reading;
  }
  const markup = MARKUP.includes(ext);
  if (!markup) {
    const plain = blankComments(text, { lines: true, markup: false });
    readCode(reader, { text: plain, offset: 0, markup, themeNames });
    if (DRAWS_AN_IMAGE.test(plain)) reader.adjust(0, () => ({ part: true }));
    return reading;
  }
  let rest = text;
  for (const { 0: block, 1: body = "", index } of text.matchAll(
    /<style[^>]*>([\s\S]*?)<\/style>/g,
  )) {
    const at = index + block.indexOf(">") + 1;
    const from = reading.written.length;
    readStyles(reader, blankComments(body, { lines: true, markup: false }), at, themeNames);
    if (/^<style[^>]*is:inline/.test(block)) reader.adjust(from, () => ({ part: true }));
    rest = rest.slice(0, at) + blank(body) + rest.slice(at + body.length);
  }
  const plain = blankComments(rest, { lines: true, markup: true });
  const from = reading.written.length;
  readCode(reader, { text: plain, offset: 0, markup, themeNames });
  reader.adjust(from, () => ({ outsideStyles: true }));
  return reading;
}
