import { describe, expect, it } from "vitest";
import { migrateUiState } from "@/lib/store";

const ref = { assetId: 1, relPath: "icons/a.svg", name: "a.svg", size: 10, usageCount: 0 };
const review = { id: "r", kind: "review-group", createdAt: 1, assetRefs: [ref] };
const removed = { id: "n", kind: "rename-asset", createdAt: 1, asset: ref, newName: "b.svg" };

describe("saved UI state from older versions", () => {
  it("keeps the project and the plan, and nothing from the removed screens", () => {
    const draftPlan = { id: "p", name: "Plan", actions: [removed, review] };
    const saved = { selectedSourceId: 4, imagesView: "match", cartIds: [4], draftPlan };
    expect(migrateUiState(saved)).toEqual({
      selectedSourceId: 4,
      draftPlan: { ...draftPlan, actions: [{ ...review, assetRefs: [{ ...ref, maybeCount: 0 }] }] },
    });
  });

  it("drops a malformed plan without losing the project", () => {
    expect(migrateUiState({ selectedSourceId: 4, draftPlan: { id: "p" } })).toEqual({
      selectedSourceId: 4,
      draftPlan: null,
    });
  });

  it("starts empty when nothing was saved", () => {
    expect(migrateUiState(undefined)).toEqual({ selectedSourceId: null, draftPlan: null });
  });
});
