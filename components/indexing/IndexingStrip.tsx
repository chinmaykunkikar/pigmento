"use client";

import { useEffect, useState } from "react";
import type { IndexerRun } from "@/lib/queries/indexer-status";
import { PikaMark } from "../brand/PikaMark";

type Props = { run: IndexerRun };

export function IndexingStrip({ run }: Props) {
  const elapsed = useElapsed(run.startedAt, run.endedAt);
  const doneCount = run.stages.filter((s) => s.status === "done").length;
  const isRunning = !run.endedAt;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="animate-[slide-down-in_220ms_var(--ease-out-quart)] flex h-9 flex-shrink-0 items-center gap-3 border-t border-border bg-surface px-4 font-mono text-xs text-text-3"
    >
      <span className="flex items-center gap-1.5">
        <PikaMark size={12} blink={isRunning} />
        <span className="text-text-2">{headline(run)}</span>
      </span>
      <span className="text-text-4">·</span>
      <Progress run={run} />
      <div className="flex-1" />
      <span className="tabular-nums">
        {doneCount} / {run.stages.length} stages
      </span>
      <span className="text-text-4">·</span>
      <span className="tabular-nums">{fmtElapsed(elapsed)}</span>
    </div>
  );
}

function headline({ error, endedAt, label }: IndexerRun): string {
  if (error) return `Couldn’t read ${label}`;
  return endedAt ? `Read ${label}` : `Checking ${label}`;
}

function Progress({ run }: Props) {
  if (run.error) {
    return (
      <span role="alert" className="min-w-0 truncate text-danger-text">
        {run.error}
      </span>
    );
  }
  if (run.endedAt) return <span className="text-ok">done</span>;
  const active = run.stages.find((s) => s.status === "active");
  return <span className="text-text">{active?.label ?? "Starting…"}</span>;
}

function useElapsed(start: number, end: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (end !== null) {
      setNow(end);
      return;
    }
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [end]);
  return Math.max(0, (end ?? now) - start);
}

function fmtElapsed(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}
