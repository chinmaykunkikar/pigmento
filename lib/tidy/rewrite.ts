import { posix } from "node:path";
import { createPinner, type ImageFile } from "@/lib/indexer/pin";
import { type AssetReference, createReferenceMatcher } from "@/lib/indexer/reference-match";
import { pathStart } from "@/lib/indexer/written-path";

const MARK = /^(?:[@~#$]+\/?|\/)/;

export type Spot = { codeFile: string; previous: string; line: string };
export type Mention = Spot & { reference: AssetReference };
export type Rewrite = { old: string; next: string | null };

export function createRewriter(images: ImageFile[], packageFolders: string[]) {
  const find = createReferenceMatcher([...new Set(images.map(({ name }) => name))]);
  const pin = createPinner(images, packageFolders);
  const sameName = new Map<string, ImageFile[]>();
  for (const image of images) {
    sameName.set(image.name, [...(sameName.get(image.name) ?? []), image]);
  }

  const mentionsOf = (image: ImageFile, spot: Spot): Mention[] =>
    find(spot.line)
      .filter((reference) => {
        const { assets, sure } = pin({ ...spot, index: reference.index }, reference.name);
        return sure && assets[0]?.id === image.id;
      })
      .map((reference) => ({ ...spot, reference }));

  const rewriterFor = (keep: ImageFile, gone: Set<number>) => {
    const left = (sameName.get(keep.name) ?? []).filter(({ id }) => !gone.has(id));
    const pinLeft = createPinner(left, packageFolders);
    return ({ reference, ...spot }: Mention, drop: ImageFile): Rewrite => {
      const { line } = spot;
      const end = reference.index + reference.length;
      const start = pathStart({ line, index: reference.index });
      const old = line.slice(start, end);
      const next = spelling(old, spot.codeFile, drop, keep, reference.length);
      if (next === null) return { old, next };
      const changed = line.slice(0, start) + next + line.slice(end);
      const index = start + next.length - keep.name.length;
      const again = find(changed).find((r) => r.name === keep.name && r.index === index);
      if (!again) return { old, next: null };
      const { assets, sure } = pinLeft({ ...spot, line: changed, index }, keep.name);
      return { old, next: sure && assets[0]?.id === keep.id ? next : null };
    };
  };

  return { mentionsOf, rewriterFor };
}

function spelling(
  old: string,
  codeFile: string,
  drop: ImageFile,
  keep: ImageFile,
  nameLength: number,
): string | null {
  const scheme = old.match(/^file:/)?.[0] ?? "";
  const folder = old.slice(scheme.length, old.length - nameLength);
  if (/[%\\]/.test(folder) || encodeURI(keep.name) !== keep.name) return null;
  const here = posix.dirname(codeFile);
  const dropFolder = `${posix.dirname(drop.absPath)}/`;
  const keepFolder = `${posix.dirname(keep.absPath)}/`;
  if (!folder.startsWith("/") && posix.join(here, folder, "/") === dropFolder) {
    const way = posix.relative(here, keepFolder);
    const start = folder.startsWith(".") && !way.startsWith("..") ? "./" : "";
    return `${scheme}${start}${way ? `${way}/` : ""}${keep.name}`;
  }
  const mark = folder.match(MARK)?.[0] ?? "";
  const tail = folder.slice(mark.length);
  if (!dropFolder.endsWith(`/${tail}`)) return null;
  const base = dropFolder.slice(0, dropFolder.length - tail.length);
  if (!keepFolder.startsWith(base)) return null;
  return `${scheme}${mark}${keepFolder.slice(base.length)}${keep.name}`;
}
