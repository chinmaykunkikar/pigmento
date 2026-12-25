import { z } from "zod";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

const LEGACY_UI_KEY = "pika:ui";

const uiStorage = createJSONStorage(() => {
  const storage = window.localStorage;
  return {
    getItem: (name: string) => {
      const current = storage.getItem(name);
      if (current !== null) return current;
      const legacy = storage.getItem(LEGACY_UI_KEY);
      if (legacy !== null) {
        storage.setItem(name, legacy);
        storage.removeItem(LEGACY_UI_KEY);
      }
      return legacy;
    },
    setItem: (name: string, value: string) => storage.setItem(name, value),
    removeItem: (name: string) => storage.removeItem(name),
  };
});

const PlannedMerge = z.object({
  kind: z.literal("merge-exact"),
  hashKey: z.string().min(1),
  keep: z.object({ relPath: z.string().min(1) }),
});

const OldPlan = z.object({ sourceId: z.number(), actions: z.array(z.unknown()) });

export type Carried = { sourceId: number; merges: { hash: string; keep: string }[] };

type SavedState = Pick<ExplorerState, "selectedSourceId" | "carried">;

export function migrateUiState(saved: unknown): SavedState {
  const { selectedSourceId, draftPlan } = (saved ?? {}) as {
    selectedSourceId?: number;
    draftPlan?: unknown;
  };
  const plan = OldPlan.safeParse(draftPlan).data;
  const merges = (plan?.actions ?? []).flatMap((action) => {
    const merge = PlannedMerge.safeParse(action).data;
    return merge ? [{ hash: merge.hashKey, keep: merge.keep.relPath }] : [];
  });
  return {
    selectedSourceId: selectedSourceId ?? null,
    carried: plan && merges.length > 0 ? { sourceId: plan.sourceId, merges } : null,
  };
}

export type ExplorerState = {
  selectedSourceId: number | null;
  setSelectedSource: (id: number | null) => void;

  carried: Carried | null;
  forgetCarried: () => void;
};

export const useExplorerStore = create<ExplorerState>()(
  persist(
    (set) => ({
      selectedSourceId: null,
      setSelectedSource: (id) => set({ selectedSourceId: id }),

      carried: null,
      forgetCarried: () => set({ carried: null }),
    }),
    {
      name: "pigmento:ui",
      storage: uiStorage,
      version: 6,
      migrate: migrateUiState,
      partialize: ({ selectedSourceId, carried }) => ({ selectedSourceId, carried }),
    },
  ),
);
