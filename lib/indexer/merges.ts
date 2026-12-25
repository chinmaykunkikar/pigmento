import { posix } from "node:path";
import type { Db } from "../db/client";
import { listMerges, saveProgress } from "../db/queries/decisions";
import type { Asset, Decision } from "../db/schema";
import { forwardSlashes, isDeleted } from "./paths";
import type { ImageFile } from "./pin";
import { scanUsages } from "./usage";

type Reading = {
  db: Db;
  sourceId: number;
  root: string;
  codeRoots: string[];
  ignore: string[];
  assets: Asset[];
};

export async function followMerges(reading: Reading): Promise<void> {
  const { db, sourceId, assets, ...where } = reading;
  const root = forwardSlashes(reading.root);
  const hashAt = new Map(assets.map(({ relPath, contentHash }) => [relPath, contentHash]));
  const presentIn = ({ copies, hash }: Decision) =>
    copies.filter((path) => hashAt.get(path) === hash);
  const merges = listMerges(db, sourceId).filter(
    (merge) => !merge.done || presentIn(merge).length > 1,
  );
  if (merges.length === 0) return;

  const deleted = [
    ...new Set(merges.flatMap(({ keep, copies }) => copies.filter((path) => path !== keep))),
  ]
    .filter((path) => isDeleted(root, path, hashAt))
    .map((path, i): ImageFile & { path: string } => ({
      id: -1 - i,
      path,
      name: posix.basename(path),
      absPath: `${root}/${path}`,
    }));
  const names = new Set(deleted.map(({ name }) => name));
  const sameNames = assets.filter(({ name }) => names.has(name));
  const hits =
    deleted.length > 0
      ? await scanUsages({ sourceId, ...where, assets: [...deleted, ...sameNames] })
      : [];
  const pathOf = new Map(deleted.map(({ id, path }) => [id, path]));

  const progress = merges.map((was) => {
    const { hash, keep, copies } = was;
    const mine = hits.filter(({ assetId, commented }) => {
      const path = pathOf.get(assetId);
      return !commented && path !== undefined && path !== keep && copies.includes(path);
    });
    const leftover = [
      ...new Map(
        mine.map(({ absPath, line, snippet, sure }) => {
          const file = posix.relative(root, absPath);
          return [`${file}:${line} ${sure}`, { file, line, text: snippet, sure }];
        }),
      ).values(),
    ];
    const isRedrawn = hashAt.has(keep) && hashAt.get(keep) !== hash;
    const isWaiting = !isRedrawn && presentIn(was).some((path) => path !== keep);
    const done =
      deleted.some(({ path }) => path !== keep && copies.includes(path)) &&
      !isDeleted(root, keep, hashAt) &&
      !isWaiting &&
      !leftover.some(({ sure }) => sure);
    return { was, leftover, done };
  });
  saveProgress(db, progress);
}
