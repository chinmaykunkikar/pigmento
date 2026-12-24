"use client";

import { useQuery } from "@tanstack/react-query";
import type { AssetRef } from "@/lib/plan/schema";
import { apiGet } from "./client";
import { qk } from "./keys";

export function useIndexedExts(sourceId: number | null) {
  return useQuery({
    queryKey: sourceId !== null ? qk.exts(sourceId) : ["exts", "none"],
    queryFn: () => apiGet<string[]>(`/api/exts?sourceId=${sourceId}`),
    enabled: sourceId !== null,
  });
}

export async function fetchAssetRefs(ids: readonly number[]): Promise<AssetRef[]> {
  if (ids.length === 0) return [];
  const params = new URLSearchParams({ ids: ids.join(",") });
  return apiGet<AssetRef[]>(`/api/assets/refs?${params.toString()}`);
}
