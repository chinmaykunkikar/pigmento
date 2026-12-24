import type { ExactCopies } from "@/lib/db/queries/asset-detail";
import type { AssetRef, MergeExactAction } from "@/lib/plan/schema";

export function mergeExactAction(copies: ExactCopies): MergeExactAction {
  const refs = copies.members.map(({ role: _role, ...ref }): AssetRef => ref);
  const keepIndex = Math.max(
    0,
    copies.members.findIndex((m) => m.role === "canonical"),
  );
  return {
    id: `merge-exact:${copies.key}`,
    kind: "merge-exact",
    createdAt: Date.now(),
    hashKey: copies.key,
    keep: refs[keepIndex] as AssetRef,
    drop: refs.filter((_, i) => i !== keepIndex),
  };
}
