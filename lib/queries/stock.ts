"use client";

import { type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import type { StockImage, UsageRow } from "@/lib/db/queries/stock";
import type { Near } from "@/lib/match/find";
import type { Meaning } from "@/lib/search/stock";
import { buildStocks } from "@/lib/search/stock";
import { readThumbs } from "@/lib/wall/thumbs";
import { ApiError, apiGet } from "./client";
import { qk } from "./keys";

export function useStock(sourceId: number) {
  return useQuery({
    queryKey: qk.stock(sourceId),
    queryFn: async () => buildStocks(await apiGet<StockImage[]>(`/api/stock?sourceId=${sourceId}`)),
    structuralSharing: false,
  });
}

export function useRefreshStock(sourceId: number) {
  const client = useQueryClient();
  return () => void client.invalidateQueries({ queryKey: qk.stock(sourceId), exact: true });
}

export function useThumbs(sourceId: number) {
  return useQuery({
    queryKey: qk.thumbs(sourceId),
    queryFn: async () => {
      const path = `/api/stock/thumbs?sourceId=${sourceId}`;
      const res = await fetch(path);
      if (!res.ok) throw new ApiError(res.status, res.statusText, path, "Couldn’t load the images");
      return readThumbs(await res.arrayBuffer());
    },
    structuralSharing: false,
  });
}

export function useMeanings() {
  return useQuery({ queryKey: qk.known, queryFn: () => apiGet<Meaning[]>("/api/known") });
}

export function useUsages(assetId: number) {
  return useQuery({
    queryKey: qk.usages(assetId),
    queryFn: () => apiGet<UsageRow[]>(`/api/assets/${assetId}/usages`),
  });
}

export function fetchSimilar(client: QueryClient, assetId: number): Promise<Near> {
  return client.fetchQuery({
    queryKey: qk.similar(assetId),
    queryFn: () => apiGet<Near>(`/api/assets/${assetId}/similar`),
  });
}
