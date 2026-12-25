"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useExplorerStore } from "@/lib/store";
import type { Source } from "../db/schema";
import { apiDelete, apiGet, apiPost } from "./client";
import { qk } from "./keys";

const WAITING_MS = 3000;

export function useSources() {
  return useQuery({
    queryKey: qk.sources,
    queryFn: () => apiGet<Source[]>("/api/sources"),
    refetchOnWindowFocus: "always",
    refetchInterval: ({ state }) => {
      const waiting = !state.data?.length || state.data.some((s) => !s.lastIndexedAt);
      return waiting ? WAITING_MS : false;
    },
  });
}

export function useRefreshAfterIndex(source: Source | null): void {
  const client = useQueryClient();
  const seen = useRef({ id: source?.id, at: source?.lastIndexedAt });
  useEffect(() => {
    const { id, at } = seen.current;
    seen.current = { id: source?.id, at: source?.lastIndexedAt };
    if (id !== source?.id || at === source?.lastIndexedAt) return;
    void client.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] !== qk.sources[0] });
  }, [client, source]);
}

export function useAddSource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { root: string; label?: string }) =>
      apiPost<Source, { root: string; label?: string }>("/api/sources", input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.sources });
    },
  });
}

export function useRemoveSource(sourceId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiDelete<Source>(`/api/sources/${sourceId}`),
    onSuccess: () => {
      useExplorerStore.getState().clearPlanFor(sourceId);
      return qc.invalidateQueries({ queryKey: qk.sources });
    },
  });
}
