export const blank = (text: string) => text.replace(/[^\n]/g, " ");

export function lineCounter(text: string): (at: number) => number {
  const starts = [0];
  for (let at = text.indexOf("\n"); at >= 0; at = text.indexOf("\n", at + 1)) starts.push(at + 1);
  return (at) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if ((starts[middle] ?? 0) <= at) low = middle;
      else high = middle - 1;
    }
    return low + 1;
  };
}

export function cut(text: string, pattern: RegExp, read: (found: RegExpExecArray) => void): string {
  for (const found of text.matchAll(pattern)) read(found);
  return text.replace(pattern, blank);
}

type Syntax = { lines: boolean; markup: boolean };

function endOf(text: string, mark: string, from: number): number {
  const at = text.indexOf(mark, from);
  return at < 0 ? text.length : at + mark.length;
}

function commentEnd(text: string, at: number, { lines, markup }: Syntax): number | null {
  if (markup && text[at] === "/" && /[\w*."'`]/.test(text[at - 1] ?? "")) return null;
  if (text.startsWith("/*", at)) return endOf(text, "*/", at + 2);
  if (markup && text.startsWith("<!--", at)) return endOf(text, "-->", at + 4);
  if (!lines || !text.startsWith("//", at) || text[at - 1] === ":") return null;
  if (/\(\s*$/.test(text.slice(Math.max(0, at - 3), at))) return null;
  const end = text.indexOf("\n", at);
  return end < 0 ? text.length : end;
}

export function blankComments(text: string, syntax: Syntax): string {
  let out = "";
  let quote = "";
  let at = 0;
  while (at < text.length) {
    const char = text[at] ?? "";
    if (quote && char === "\\") {
      out += text.slice(at, at + 2);
      at += 2;
      continue;
    }
    const end = quote ? null : commentEnd(text, at, syntax);
    if (end !== null) {
      out += blank(text.slice(at, end));
      at = end;
      continue;
    }
    const closes = char === quote || (char === "\n" && quote !== "`");
    if (quote && closes) quote = "";
    else if (!quote && !syntax.markup && /["'`]/.test(char)) quote = char;
    out += char;
    at++;
  }
  return out;
}
