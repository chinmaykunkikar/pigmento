"use client";

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import type { Folder, Typed } from "../find-projects";
import { apiGet, apiPost } from "./client";
import { qk } from "./keys";

type FoundProjects = { home: string; found: Folder[]; canChoose: boolean };

export function useFoundProjects() {
  return useQuery({
    queryKey: qk.projects,
    queryFn: () => apiGet<FoundProjects>("/api/projects"),
    staleTime: 0,
    retry: false,
  });
}

export function useFoldersAt(path: string | null) {
  return useQuery({
    queryKey: qk.folders(path ?? ""),
    queryFn: () => apiGet<Typed>(`/api/folders?path=${encodeURIComponent(path ?? "")}`),
    enabled: path !== null,
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
}

export function useChooseFolder() {
  const leaving = useRef(new AbortController());
  useEffect(() => {
    leaving.current = new AbortController();
    return () => leaving.current.abort();
  }, []);
  return useMutation({
    mutationFn: () =>
      apiPost<{ path: string | null }, null>("/api/folders/choose", null, leaving.current.signal),
  });
}
