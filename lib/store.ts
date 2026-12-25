import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { type Plan, type PlanAction, planAction } from "./plan/schema";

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

type SavedState = Pick<ExplorerState, "selectedSourceId" | "draftPlan">;

export function migrateUiState(saved: unknown): SavedState {
  const { selectedSourceId, draftPlan } = (saved ?? {}) as Partial<SavedState>;
  const actions = Array.isArray(draftPlan?.actions) ? draftPlan.actions : null;
  return {
    selectedSourceId: selectedSourceId ?? null,
    draftPlan:
      draftPlan && actions
        ? { ...draftPlan, actions: actions.flatMap((a) => planAction.safeParse(a).data ?? []) }
        : null,
  };
}

export type ExplorerState = {
  selectedSourceId: number | null;
  setSelectedSource: (id: number | null) => void;

  draftPlan: Plan | null;
  addPlanAction: (action: PlanAction, sourceId: number, sourceLabel: string) => void;
  removePlanAction: (actionId: string) => void;
  renamePlan: (name: string) => void;
  clearPlan: () => void;
  clearPlanFor: (sourceId: number) => void;

  planDrawerOpen: boolean;
  setPlanDrawerOpen: (open: boolean) => void;
};

export const useExplorerStore = create<ExplorerState>()(
  persist(
    (set, get) => ({
      selectedSourceId: null,
      setSelectedSource: (id) => set({ selectedSourceId: id }),

      draftPlan: null,
      addPlanAction: (action: PlanAction, sourceId: number, sourceLabel: string) => {
        const now = Date.now();
        const cur = get().draftPlan;
        const base: Plan =
          cur && cur.sourceId === sourceId
            ? cur
            : {
                version: "pika/plan v1",
                id: `plan-${now.toString(36)}`,
                name: `Cleanup for ${sourceLabel}`,
                sourceId,
                sourceLabel,
                createdAt: now,
                updatedAt: now,
                actions: [],
              };
        const exists = base.actions.some((a) => a.id === action.id);
        set({
          draftPlan: {
            ...base,
            updatedAt: now,
            actions: exists ? base.actions : [...base.actions, action],
          },
        });
      },
      removePlanAction: (actionId: string) =>
        set((s) => {
          if (!s.draftPlan) return s;
          return {
            draftPlan: {
              ...s.draftPlan,
              updatedAt: Date.now(),
              actions: s.draftPlan.actions.filter((a) => a.id !== actionId),
            },
          };
        }),
      renamePlan: (name: string) =>
        set((s) => {
          if (!s.draftPlan) return s;
          return { draftPlan: { ...s.draftPlan, name, updatedAt: Date.now() } };
        }),
      clearPlan: () => set({ draftPlan: null }),
      clearPlanFor: (sourceId) =>
        set((s) => (s.draftPlan?.sourceId === sourceId ? { draftPlan: null } : s)),

      planDrawerOpen: false,
      setPlanDrawerOpen: (planDrawerOpen) => set({ planDrawerOpen }),
    }),
    {
      name: "pigmento:ui",
      storage: uiStorage,
      version: 5,
      migrate: migrateUiState,
      partialize: ({ selectedSourceId, draftPlan }) => ({ selectedSourceId, draftPlan }),
    },
  ),
);
