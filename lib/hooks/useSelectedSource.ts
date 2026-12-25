"use client";

import { useMemo } from "react";
import type { Source } from "@/lib/db/schema";
import { useSources } from "@/lib/queries/sources";
import { useExplorerStore } from "@/lib/store";

export function useSelectedSource(): Source | null {
  const list = useSources().data ?? [];
  const selectedSourceId = useExplorerStore((s) => s.selectedSourceId);
  return useMemo(
    () => list.find((s) => s.id === selectedSourceId) ?? list[0] ?? null,
    [list, selectedSourceId],
  );
}
