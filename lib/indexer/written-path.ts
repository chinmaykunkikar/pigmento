const NEAR = 300;
const BREAK = /["'`(\s<>{}=,|!]/;
const QUOTE = /["'`]/;
const WEB = /^(?:(?!file:)[a-z][\w+.-]*:)?\/\//i;
const FILE_SCHEME = /^file:/i;
const SCHEME = /^[a-z][\w+.-]*:/i;
const CLIMBS = /^\.\.?\//;
const ALIAS = /^[@~#]{1,2}\//;
const NAMED_ALIAS = /^~?[@~#$](?=(?:assets|static|public|lib)\/)/;
const PACKAGE = /^[@~#$]/;
const ROOTED = /^(?:\/|\.\.?\/|[@~#$])/;

const PAGES = /\.(?:html?|mdx?|css|s[ac]ss|less|styl)$/i;
const SCRIPTS = /\.(?:[cm]?[jt]sx?|vue|svelte|astro)$/i;
const SCRIPTS_WITH_STYLES = /\.(?:vue|svelte|astro)$/i;

const AFTER_VARIABLE = /(?:\}|[%?]>)$/;
const AFTER_ANOTHER_PIECE = /[+,]\s*["'`]$/;
const ENDS_IN_ANOTHER_PIECE = /[+,]\s*$/;
const IMPORTED = /(?:\bfrom|\bimport|\brequire\(|\brequire\.resolve\(|\bimport\()\s*["'`]$/;
const NEW_URL = /\bnew URL\(\s*["'`]$/;
const FROM_THIS_MODULE = /^[^"'`]*["'`]\s*,\s*import\.meta\.url/;
const CSS_URL = /\burl\(\s*["']?$/i;
const LINK = /(?:\burl\(|\]\()\s*$/i;
const NEXT_IN_LIST = /(?:,\s*|\(\s*|!)$/;
const PROSE = /(?:^|[\s`])$/;

export type Mention = { codeFile: string; previous: string; line: string; index: number };

export type WrittenPath = {
  from: "web" | "piece" | "string" | "here" | "page" | "site" | "alias" | "package" | "text";
  folder: string;
};

export function writtenPaths(mention: Mention): WrittenPath[] {
  const start = pathStart(mention);
  const quote = openQuote(mention);
  if (quote === -1 || quote + 1 === start) return [classify(mention, start)];
  const whole = classify(mention, quote + 1);
  if (whole.from === "web") return [whole];
  const inner = classify(mention, start);
  return [whole, isWhole(mention, start) ? inner : { ...inner, from: "piece" }];
}

export function writtenAs(mention: Mention, nameLength: number): string | null {
  const from = writtenPaths(mention).at(-1)?.from;
  if (from === "piece" || from === "web") return null;
  return mention.line.slice(pathStart(mention), mention.index + nameLength);
}

function classify({ codeFile, previous, line, index }: Mention, start: number): WrittenPath {
  const before = line.slice(Math.max(0, start - NEAR), start);
  const text = decoded(line.slice(start, index)).replace(/\\+/g, "/");
  const web = WEB.test(text);
  const path = web ? text : text.replace(SCHEME, "");
  const folder = path.slice(0, path.lastIndexOf("/") + 1);
  const script = SCRIPTS.test(codeFile);
  const imported = IMPORTED.test(before);

  if (web) return { from: "web", folder };
  if (AFTER_VARIABLE.test(before)) return { from: "piece", folder };
  if (FILE_SCHEME.test(text)) return { from: "here", folder };
  if (NEW_URL.test(before)) {
    return { from: FROM_THIS_MODULE.test(line.slice(index)) ? "here" : "piece", folder };
  }
  if (script && followsAnotherPiece(before, previous)) return { from: "piece", folder };
  if (CLIMBS.test(folder)) {
    const fromFile = !script || imported || /\.vue$/i.test(codeFile);
    return { from: fromFile ? "here" : "string", folder };
  }
  if (ALIAS.test(folder)) return { from: "alias", folder: folder.replace(ALIAS, "") };
  if (folder.startsWith("/")) return { from: "site", folder: folder.slice(1) };
  if (PACKAGE.test(folder) || imported) {
    return { from: "package", folder: folder.replace(NAMED_ALIAS, "") };
  }
  if (PROSE.test(before)) return { from: folder ? "piece" : "text", folder };
  if (PAGES.test(codeFile) || inStyleBlock(codeFile, before)) return { from: "page", folder };
  return { from: "text", folder };
}

function followsAnotherPiece(before: string, previous: string): boolean {
  const startsLine = before.trim().length === 1 && QUOTE.test(before);
  if (startsLine) return ENDS_IN_ANOTHER_PIECE.test(previous.slice(-NEAR));
  return AFTER_ANOTHER_PIECE.test(before);
}

function inStyleBlock(codeFile: string, before: string): boolean {
  return SCRIPTS_WITH_STYLES.test(codeFile) && CSS_URL.test(before) && !before.includes("style=");
}

function isWhole({ line, index }: Mention, start: number): boolean {
  const before = line.slice(Math.max(0, start - NEAR), start);
  return LINK.test(before) || (NEXT_IN_LIST.test(before) && ROOTED.test(line.slice(start, index)));
}

export function pathStart({ line, index }: Pick<Mention, "line" | "index">): number {
  let start = index;
  let groups = 0;
  while (start > 0) {
    const char = line.charAt(start - 1);
    if (char === "(" && groups > 0) groups--;
    else if (char === ")") groups++;
    else if (BREAK.test(char)) break;
    start--;
  }
  return start;
}

function openQuote({ line, index }: Mention): number {
  for (let i = index - 1; i >= Math.max(0, index - NEAR); i--) {
    const isApostrophe = /\w'\w/.test(line.slice(Math.max(0, i - 1), i + 2));
    if (QUOTE.test(line.charAt(i)) && !isApostrophe) return i;
  }
  return -1;
}

function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
