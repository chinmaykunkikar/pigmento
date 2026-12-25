import { posix } from "node:path";
import type { Asset } from "../db/schema";
import { type Mention, type WrittenPath, writtenPaths } from "./written-path";

const SASS_PARTIAL = /\/_[^/]+\.(?:s[ac]ss|less)$/i;
const STYLESHEET = /\.(?:css|s[ac]ss|less|styl)$/i;
const START_FOLDERS = {
  site: ["public", "static"],
  alias: ["", "src", "app"],
  text: ["", "src", "app", "assets", "public", "static"],
};
const MARKS = /^(?:[@~#$]+|(?:\.\.?\/)+)/;

export type ImageFile = Pick<Asset, "id" | "name" | "absPath">;

type Named = { asset: ImageFile; folder: string };

export type Pin = { assets: ImageFile[]; sure: boolean };
export type Pinner = (mention: Mention, name: string) => Pin;

export function createPinner(assets: ImageFile[], packageFolders: string[]): Pinner {
  const byPath = new Map(assets.map((asset) => [pathKey(asset.absPath), asset]));
  const packages = new Set(packageFolders);
  const byName = new Map<string, Named[]>();
  for (const asset of assets) {
    const same = byName.get(asset.name) ?? [];
    same.push({ asset, folder: `${posix.dirname(pathKey(asset.absPath))}/` });
    byName.set(asset.name, same);
  }

  const at = (name: string, ...folders: string[]) =>
    byPath.get(pathKey(posix.join(...folders, name)));

  const above = (
    codeFile: string,
    from: keyof typeof START_FOLDERS,
    folder: string,
    name: string,
  ): ImageFile | null => {
    const found = new Set<ImageFile | undefined>();
    for (const parent of foldersAbove(codeFile)) {
      const isPackage = packages.has(parent);
      for (const start of START_FOLDERS[from]) found.add(at(name, parent, start, folder));
      if (!isPackage) continue;
      if (from === "site") found.add(at(name, parent, folder));
      break;
    }
    return onlyOne([...found].filter((asset) => asset !== undefined));
  };

  const exact = (codeFile: string, path: WrittenPath, name: string, named: Named[]) => {
    const { from, folder } = path;
    if (from === "site" || from === "alias" || (from === "text" && folder)) {
      return above(codeFile, from, folder, name);
    }
    if (from === "here" || from === "page") {
      if (named.length > 1 && SASS_PARTIAL.test(codeFile)) return null;
      return at(name, posix.dirname(codeFile), folder) ?? null;
    }
    if (from === "package" && folder) return onlyOne(endingIn(folder, named));
    return null;
  };

  return (mention, name) => {
    const { codeFile } = mention;
    const named = byName.get(name) ?? [];
    const paths = writtenPaths(mention);
    for (const path of paths) {
      const asset = exact(codeFile, path, name, named);
      if (asset) return { assets: [asset], sure: true };
    }
    const written = paths.at(-1);
    const sure = named.length === 1 && written !== undefined && allows(codeFile, written, named);
    return { assets: named.map(({ asset }) => asset), sure };
  };
}

function allows(codeFile: string, { from, folder }: WrittenPath, named: Named[]): boolean {
  const plain = folder.replace(MARKS, "");
  const fits = plain !== "" && endingIn(plain, named).length > 0;
  if (from === "web") return false;
  if (from === "package") return fits;
  if (from === "string") return fits || plain === "";
  if (from === "here" && folder) return fits && STYLESHEET.test(codeFile);
  return true;
}

function endingIn(folder: string, named: Named[]): ImageFile[] {
  const tail = `/${pathKey(posix.normalize(folder))}`;
  return named.filter((image) => image.folder.endsWith(tail)).map(({ asset }) => asset);
}

function foldersAbove(file: string): string[] {
  const parent = posix.dirname(file);
  return parent === file ? [] : [parent, ...foldersAbove(parent)];
}

function onlyOne(assets: ImageFile[]): ImageFile | null {
  return assets.length === 1 ? (assets[0] ?? null) : null;
}

function pathKey(path: string): string {
  return path.normalize("NFC");
}
