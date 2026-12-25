import { cn } from "@/lib/cn";
import { actionTitle, type PlanAction } from "@/lib/plan/schema";
import { formatBytes } from "@/lib/time";
import { X } from "../icons";

type Props = {
  action: PlanAction;
  onRemove: () => void;
};

export function PlanItemCard({ action, onRemove }: Props) {
  return (
    <div className="overflow-hidden rounded-sm border border-border bg-surface">
      <div className="flex items-center gap-2 border-b border-divider px-3 py-2">
        <KindChip kind={action.kind} />
        <span className="flex-1 truncate font-sans text-sm font-medium text-text">
          {actionTitle(action)}
        </span>
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove action"
          className="flex-shrink-0 rounded-xs p-0.5 text-text-3 transition-colors hover:bg-hover hover:text-text-2"
        >
          <X size={12} strokeWidth={1.75} />
        </button>
      </div>

      <div className="flex flex-col">
        {action.kind === "merge-exact" ? (
          <Row
            kind="keep"
            relPath={action.keep.relPath}
            size={action.keep.size}
            refs={action.keep.usageCount}
            maybe={action.keep.maybeCount}
          />
        ) : null}
        {action.kind === "review-group" ? (
          <>
            {action.note ? (
              <div className="border-b border-divider px-3 py-1.5 font-mono text-xs text-text-3 italic">
                {action.note}
              </div>
            ) : null}
            {action.assetRefs.map((r) => (
              <Row
                key={r.assetId}
                kind="review"
                relPath={r.relPath}
                size={r.size}
                refs={r.usageCount}
                maybe={r.maybeCount}
              />
            ))}
          </>
        ) : (
          action.drop.map((d) => (
            <Row
              key={d.assetId}
              kind={action.kind === "delete-unused" ? "delete" : "drop"}
              relPath={d.relPath}
              size={d.size}
              refs={d.usageCount}
              maybe={d.maybeCount}
            />
          ))
        )}
      </div>
    </div>
  );
}

const KIND_CHIPS: Record<PlanAction["kind"], { label: string; tone: string }> = {
  "merge-exact": { label: "MERGE EXACT", tone: "bg-accent-bg text-accent-text" },
  "review-group": { label: "REVIEW", tone: "bg-warn-bg text-warn" },
  "delete-unused": { label: "DELETE", tone: "bg-danger-bg text-danger" },
};

function KindChip({ kind }: { kind: PlanAction["kind"] }) {
  const { label, tone } = KIND_CHIPS[kind];
  return (
    <span
      className={cn(
        "rounded-xs px-1.5 py-0.5 font-mono text-2xs font-semibold uppercase tracking-wider",
        tone,
      )}
    >
      {label}
    </span>
  );
}

const ROW_TONES = {
  keep: "text-ok",
  drop: "text-warn",
  delete: "text-danger",
  review: "text-warn",
};

function Row({
  kind,
  relPath,
  size,
  refs,
  maybe,
}: {
  kind: keyof typeof ROW_TONES;
  relPath: string;
  size: number;
  refs: number;
  maybe: number;
}) {
  return (
    <div className="flex items-center gap-2 border-divider border-b px-3 py-1.5 last:border-b-0">
      <span
        className={cn(
          "w-14 flex-shrink-0 font-mono text-2xs font-semibold uppercase tracking-wider",
          ROW_TONES[kind],
        )}
      >
        {kind}
      </span>
      <span className="min-w-0 flex-1 truncate font-mono text-xs text-text-2" title={relPath}>
        {relPath}
      </span>
      <span className="flex-shrink-0 font-mono text-xs text-text-3 tabular-nums">
        {formatBytes(size)}
      </span>
      <span className="min-w-14 flex-shrink-0 text-right font-mono text-xs text-text-3 tabular-nums">
        {refs} ref{refs === 1 ? "" : "s"}
        {maybe > 0 ? `, ${maybe} maybe` : ""}
      </span>
    </div>
  );
}
