"use client";

import { useQuery } from "@tanstack/react-query";
import type { Palette } from "@/lib/colour/palette";
import { apiGet } from "./client";
import { qk } from "./keys";

export function usePalette(sourceId: number) {
  return useQuery({
    queryKey: qk.colours(sourceId),
    queryFn: () => apiGet<Palette | null>(`/api/colours?sourceId=${sourceId}`),
    structuralSharing: false,
  });
}
