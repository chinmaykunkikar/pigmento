import { describe, expect, it } from "vitest";
import { migrateUiState } from "@/lib/store";

const ref = { assetId: 1, relPath: "icons/a.svg", name: "a.svg", size: 10, usageCount: 0 };
const merge = { id: "m", kind: "merge-exact", createdAt: 1, hashKey: "h", keep: ref, drop: [ref] };
const review = { id: "r", kind: "review-group", createdAt: 1, assetRefs: [ref] };

describe("saved UI state from older versions", () => {
  it("keeps the project and the merges from the old cleanup plan", () => {
    const draftPlan = { id: "p", name: "Plan", sourceId: 4, actions: [review, merge] };
    const saved = { selectedSourceId: 4, imagesView: "match", cartIds: [4], draftPlan };
    expect(migrateUiState(saved)).toEqual({
      selectedSourceId: 4,
      carried: { sourceId: 4, merges: [{ hash: "h", keep: "icons/a.svg" }] },
    });
  });

  it("drops a malformed plan without losing the project", () => {
    expect(migrateUiState({ selectedSourceId: 4, draftPlan: { id: "p" } })).toEqual({
      selectedSourceId: 4,
      carried: null,
    });
  });

  it("starts empty when nothing was saved", () => {
    expect(migrateUiState(undefined)).toEqual({ selectedSourceId: null, carried: null });
  });
});
