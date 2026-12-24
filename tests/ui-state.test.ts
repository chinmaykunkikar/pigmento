import { describe, expect, it } from "vitest";
import { migrateUiState } from "@/lib/store";

const ref = { assetId: 1, relPath: "icons/a.svg", name: "a.svg", size: 10, usageCount: 0 };
const review = { id: "r", kind: "review-group", createdAt: 1, assetRefs: [ref] };
const rename = {
  id: "n",
  kind: "rename-asset",
  createdAt: 1,
  asset: ref,
  newName: "b.svg",
  newRelPath: "icons/b.svg",
};
const mergeCluster = {
  id: "c",
  kind: "merge-cluster",
  createdAt: 1,
  clusterId: 1,
  clusterKey: "a",
  clusterKind: "name",
  keep: ref,
  drop: [ref],
};

describe("saved UI state from older versions", () => {
  it("sends the removed clusters view to the grid", () => {
    const s = migrateUiState({ imagesView: "clusters", clustersMode: "near" }, 2);
    expect(s.imagesView).toBe("grid");
    expect(s).not.toHaveProperty("clustersMode");
  });

  it("keeps the match view across every version", () => {
    expect(migrateUiState({ view: "match" }, 0).imagesView).toBe("match");
    expect(migrateUiState({ view: "match" }, 1).imagesView).toBe("match");
    expect(migrateUiState({ imagesView: "match" }, 2).imagesView).toBe("match");
  });

  it("lands on the grid from a version that opened on the overview", () => {
    expect(migrateUiState({ view: "overview" }, 1).imagesView).toBe("grid");
  });

  it("drops only the queued actions that no longer exist", () => {
    const draftPlan = { id: "p", name: "Plan", actions: [rename, review, mergeCluster] };
    const s = migrateUiState({ imagesView: "grid", draftPlan, cartIds: [4] }, 2);
    expect(s.draftPlan).toEqual({ ...draftPlan, actions: [review] });
    expect(s.cartIds).toEqual([4]);
  });

  it("drops a malformed plan without losing the other settings", () => {
    const s = migrateUiState({ imagesView: "match", draftPlan: { id: "p" }, cartIds: [4] }, 2);
    expect(s).toMatchObject({ imagesView: "match", draftPlan: null, cartIds: [4] });
  });
});
