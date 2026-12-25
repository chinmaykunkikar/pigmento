"use client";

import { useMutation } from "@tanstack/react-query";
import type { Source } from "../db/schema";
import { apiPost } from "./client";

export function useReindex(sourceId: number) {
  return useMutation({
    mutationFn: () => apiPost<Source, object>(`/api/sources/${sourceId}/reindex`, {}),
  });
}
