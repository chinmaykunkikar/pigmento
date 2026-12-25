"use client";

import { type ReactNode, useEffect } from "react";
import { useSelectedSource } from "@/lib/hooks/useSelectedSource";
import { type IndexerRun, useIndexerStatus } from "@/lib/queries/indexer-status";
import { useSources } from "@/lib/queries/sources";
import { useExplorerStore } from "@/lib/store";
import { PikaMark } from "./brand/PikaMark";
import { EmptyState } from "./empty/EmptyState";
import { FirstIndex } from "./empty/FirstIndex";
import { IndexingCenter } from "./indexing/IndexingCenter";
import { IndexingStrip } from "./indexing/IndexingStrip";
import { PlanDrawer } from "./plan/PlanDrawer";
import { ErrorState } from "./primitives/ErrorState";

function useProjectInAddress(): void {
  const select = useExplorerStore((s) => s.setSelectedSource);
  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get("project"));
    if (!Number.isInteger(id) || id <= 0) return;
    select(id);
    window.history.replaceState(null, "", window.location.pathname);
  }, [select]);
}

export function Shell({ children }: { children: ReactNode }) {
  const run = useIndexerStatus();
  useProjectInAddress();
  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-bg">
      <Content run={run}>{children}</Content>
    </div>
  );
}

function Content({ run, children }: { run: IndexerRun | null; children: ReactNode }) {
  const sources = useSources();
  const source = useSelectedSource();
  const select = useExplorerStore((s) => s.setSelectedSource);

  if (sources.isLoading) {
    return (
      <div role="status" className="m-auto flex items-center gap-3 text-lg">
        <PikaMark size={20} blink />
        Loading…
      </div>
    );
  }
  if (sources.isError) {
    return (
      <div className="m-auto w-full max-w-140 p-8">
        <ErrorState
          error={sources.error}
          title="Couldn’t load your projects"
          onRetry={() => sources.refetch()}
        />
      </div>
    );
  }
  if (!source) {
    return run ? <IndexingCenter run={run} /> : <EmptyState onAdded={select} />;
  }

  const running = run?.sourceId === source.id ? run : null;
  if (!source.lastIndexedAt) {
    return running ? <IndexingCenter run={running} /> : <FirstIndex source={source} />;
  }
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      {running ? <IndexingStrip run={running} /> : null}
      <PlanDrawer sourceLabel={source.label} />
    </>
  );
}
