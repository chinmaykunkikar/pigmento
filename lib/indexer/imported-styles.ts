import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { isStyle } from "../colour/read";

const IMPORT =
  /(?:@import|@use|@forward|\bimport(?:\s[^"';]*?\sfrom)?|\brequire\()\s*(?:url\(\s*)?["']([^"'\n]+)["']/g;
const LISTED = /["']((?:@[\w-][\w.-]*\/)?[\w-][\w.-]*\/[\w./-]+\.(?:css|scss|less))["']/g;
const PACKAGE = /^~?(?:node_modules\/)?((?:@[\w-][\w.-]*\/)?[\w-][\w.-]*)(?:\/(.+))?$/;
const COMMENT = /\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm;
const HAS_NO_COLOURS = /^~?tailwindcss($|\/)|fonts\.(googleapis|bunny)/;
const CONDITIONS = ["style", "sass", "import", "require", "default"];

type Found = { paths: string[]; unread: string[] };

const isFile = (path: string) => statSync(path, { throwIfNoEntry: false })?.isFile() === true;

function firstPath(target: unknown): string | null {
  if (typeof target === "string") return target;
  if (typeof target !== "object" || target === null) return null;
  const options = target as Record<string, unknown>;
  for (const condition of CONDITIONS) {
    const path = firstPath(options[condition]);
    if (path) return path;
  }
  return null;
}

function manifestOf(folder: string) {
  try {
    return JSON.parse(readFileSync(join(folder, "package.json"), "utf8")) ?? {};
  } catch {
    return {};
  }
}

function entriesOf(folder: string, inside: string | undefined): string[] {
  const manifest = manifestOf(folder);
  const exported = manifest.exports?.[inside ? `./${inside}` : "."];
  const main = inside ? [inside] : [manifest.style, manifest.main, "index.css"];
  return [firstPath(exported), ...main].filter((path) => typeof path === "string");
}

function inPackage(from: string, name: string, inside: string | undefined): string | null {
  for (let folder = from; ; folder = dirname(folder)) {
    const home = join(folder, "node_modules", name);
    if (existsSync(join(home, "package.json"))) {
      const paths = entriesOf(home, inside).map((path) => join(home, path));
      return paths.find((path) => isStyle(path) && isFile(path)) ?? null;
    }
    if (dirname(folder) === folder) return null;
  }
}

function resolveStyle(from: string, spec: string): string | null {
  if (/^\.\.?\//.test(spec)) return isFile(join(from, spec)) ? join(from, spec) : null;
  const [, name = "", inside] = PACKAGE.exec(spec) ?? [];
  return name && !inside?.includes("..") ? inPackage(from, name, inside) : null;
}

export function importedStyles(path: string, source: string): Found {
  const text = source.replace(COMMENT, "");
  const from = dirname(path);
  const isPlainStyle = /\.p?css$/.test(path);
  const imported = [...text.matchAll(IMPORT)]
    .flatMap(([, spec]) => spec ?? [])
    .filter(
      (spec) => !HAS_NO_COLOURS.test(spec) && (isPlainStyle || /[./]\w*(css|less)$/.test(spec)),
    );
  const found = imported.map((spec) => ({ spec, at: resolveStyle(from, spec) }));
  const listed = [...text.matchAll(LISTED)].flatMap(
    ([, spec]) => resolveStyle(from, spec ?? "") ?? [],
  );
  const isKnownToFail = (spec: string) =>
    /^~?[@~#$]?\/|^[$#]/.test(spec) || /\.(scss|less)$/.test(spec);
  return {
    paths: [...found.flatMap(({ at }) => at ?? []), ...listed],
    unread: found.filter(({ spec, at }) => !at && !isKnownToFail(spec)).map(({ spec }) => spec),
  };
}
