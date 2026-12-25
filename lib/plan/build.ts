import type { Item } from "@/lib/search/stock";
import type { AssetRef, MergeExactAction, ReviewGroupAction } from "./schema";

function toRef({ id, path, name, size, uses }: Item): AssetRef {
  return { assetId: id, relPath: path, name, size, usageCount: uses };
}

export function mergeCopies(copies: Item[]): MergeExactAction {
  const files = new Map(copies.map((copy) => [copy.path, copy]));
  const [keep, ...drop] = [...files.values()].sort(
    (a, b) => b.uses - a.uses || a.path.localeCompare(b.path),
  );
  if (!keep || drop.length === 0) throw new Error("a merge needs at least two copies");
  return {
    id: `merge-exact:${keep.hash}`,
    kind: "merge-exact",
    createdAt: Date.now(),
    hashKey: keep.hash,
    keep: toRef(keep),
    drop: drop.map(toRef),
  };
}

export function reviewUnused(item: Item): ReviewGroupAction {
  return {
    id: `review:${item.path}`,
    kind: "review-group",
    createdAt: Date.now(),
    note: "Nothing in the code mentions this file name. Check that it is unused before removing it.",
    assetRefs: [toRef(item)],
  };
}
