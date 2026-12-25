"use client";

import {
  type Mutation,
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import { useExplorerStore } from "@/lib/store";
import { type Choice, type CopySet, statusOf, withChoice } from "@/lib/tidy/status";
import { apiGet, apiPost } from "./client";
import { qk } from "./keys";

type Chosen = { set: CopySet; choice: Choice };

const chooseKey = (sourceId: number) => ["choose", sourceId];

function choicesIn(client: QueryClient, sourceId: number) {
  return client
    .getMutationCache()
    .findAll({ mutationKey: chooseKey(sourceId) }) as unknown as Mutation<null, Error, Chosen>[];
}

function fetchSets(client: QueryClient, sourceId: number) {
  return async () => {
    const from = Date.now();
    const unsaved = choicesIn(client, sourceId).filter(({ state }) => state.status === "pending");
    const sets = await apiGet<CopySet[]>(`/api/tidy?sourceId=${sourceId}`);
    const mayBeMissing = choicesIn(client, sourceId).filter(
      (choice) =>
        choice.state.status !== "error" &&
        (unsaved.includes(choice) || choice.state.submittedAt >= from),
    );
    return mayBeMissing.reduce((now, { state: { variables } }) => {
      if (!variables) return now;
      const { set, choice } = variables;
      return now.map((other) => (other.hash === set.hash ? withChoice(other, choice) : other));
    }, sets);
  };
}

export function useSets(sourceId: number) {
  const client = useQueryClient();
  return useQuery({
    queryKey: qk.sets(sourceId),
    queryFn: fetchSets(client, sourceId),
    refetchOnWindowFocus: "always",
  });
}

export function useChoose(sourceId: number) {
  const client = useQueryClient();
  const put = useCallback(
    (set: CopySet) =>
      client.setQueryData<CopySet[]>(qk.sets(sourceId), (sets) =>
        sets?.map((other) => (other.hash === set.hash ? set : other)),
      ),
    [client, sourceId],
  );
  const { mutate, error } = useMutation({
    mutationKey: chooseKey(sourceId),
    scope: { id: `choose ${sourceId}` },
    mutationFn: ({ set, choice }: Chosen) =>
      apiPost<null, object>("/api/tidy", { sourceId, hash: set.hash, choice }),
    onError: (_error, { set }) => put(set),
  });
  const choose = useCallback(
    (set: CopySet, choice: Choice) => {
      put(withChoice(set, choice));
      mutate({ set, choice });
    },
    [put, mutate],
  );
  return { choose, error };
}

export function useCheck(sourceId: number) {
  const client = useQueryClient();
  return useMutation({
    scope: { id: `choose ${sourceId}` },
    mutationFn: async () => {
      await apiPost(`/api/sources/${sourceId}/reindex`, { wait: true });
      await client.invalidateQueries({ queryKey: qk.stock(sourceId), exact: true });
      return client.fetchQuery({
        queryKey: qk.sets(sourceId),
        queryFn: fetchSets(client, sourceId),
        staleTime: 0,
      });
    },
  });
}

export function useCarriedMerges(sourceId: number, sets: CopySet[] | undefined): void {
  const carried = useExplorerStore((s) => s.carried);
  const forget = useExplorerStore((s) => s.forgetCarried);
  const { choose } = useChoose(sourceId);
  useEffect(() => {
    if (!sets || carried?.sourceId !== sourceId) return;
    forget();
    for (const { hash, keep } of carried.merges) {
      const set = sets.find((other) => other.hash === hash);
      const isThere = set?.copies.some(({ path }) => path === keep);
      if (set && isThere && statusOf(set) === "open") choose(set, { keep });
    }
  }, [carried, choose, forget, sets, sourceId]);
}
