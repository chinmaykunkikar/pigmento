import { mergeCopies, reviewUnused } from "@/lib/plan/build";
import type { Item } from "@/lib/search/stock";
import { useExplorerStore } from "@/lib/store";

type Props = { copies: Item[]; item: Item; sourceId: number; sourceLabel: string };

export function PlanButton({ copies, item, sourceId, sourceLabel }: Props) {
  const plan = useExplorerStore((s) => s.draftPlan);
  const add = useExplorerStore((s) => s.addPlanAction);
  const remove = useExplorerStore((s) => s.removePlanAction);
  if (copies.length < 2 && item.uses + item.maybe > 0) return null;
  const action = copies.length > 1 ? mergeCopies(copies) : reviewUnused(item);
  const planned =
    plan?.sourceId === sourceId && plan.actions.some((other) => other.id === action.id);
  const label = copies.length > 1 ? "Plan to merge copies" : "Plan to review it";

  return (
    <button
      type="button"
      aria-pressed={planned}
      onClick={() => (planned ? remove(action.id) : add(action, sourceId, sourceLabel))}
      className="cursor-pointer text-left text-sm font-semibold underline decoration-border-2 decoration-2 underline-offset-4 hover:decoration-accent"
    >
      {planned ? "In the cleanup plan. Take it out" : label}
    </button>
  );
}
