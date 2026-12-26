"use client";

import { type KeyboardEvent, useState } from "react";
import { ApiError } from "@/lib/queries/client";
import { useChooseFolder, useFoldersAt, useFoundProjects } from "@/lib/queries/projects";
import { useAddSource, useSources } from "@/lib/queries/sources";
import { insideOf, pathIn, type Row, rowsAt, rowsInside, rowsNamed } from "./rows";

type Doubt = { root: string; holds: number; message: string };

function doubtIn(error: Error, root: string): Doubt | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  return { root, holds: error.holds ?? 0, message: error.message };
}

export function useProjectPicker(onAdded: (id: number) => void) {
  const [text, setText] = useState("");
  const [pointed, setPointed] = useState<string | null>(null);
  const [doubt, setDoubt] = useState<Doubt | null>(null);
  const typedPath = pathIn(text);
  const sources = useSources().data ?? [];
  const nearby = useFoundProjects();
  const folders = useFoldersAt(typedPath);
  const choosing = useChooseFolder();
  const adding = useAddSource();

  const known = nearby.data ?? { home: "", found: [] };
  const held = doubt ? rowsInside(doubt.root, known.found) : [];
  const listed =
    typedPath === null
      ? rowsNamed(text, known, sources)
      : rowsAt(typedPath, folders.data ?? { exact: null, inside: [] }, sources);
  const rows = held.length > 0 ? held : listed.filter(({ key }) => key !== doubt?.root);
  const active = Math.max(
    0,
    rows.findIndex(({ key }) => key === pointed),
  );
  const isBehind = typedPath !== null && (folders.isLoading || folders.isPlaceholderData);

  const type = (next: string) => {
    setText(next);
    setPointed(null);
    setDoubt(null);
    if (adding.isError) adding.reset();
    if (choosing.isError) choosing.reset();
  };
  const add = (root: string, anyway = false) =>
    adding.mutate(
      { root, anyway },
      {
        onSuccess: ({ id }) => onAdded(id),
        onError: (error) => {
          const found = doubtIn(error, root);
          if (!found) return;
          type(insideOf(root));
          setDoubt(found);
          adding.reset();
        },
      },
    );
  const pick = ({ pick: choice }: Row) => {
    if (adding.isPending || isBehind) return;
    if (choice.do === "add") add(choice.path);
    else if (choice.do === "open") onAdded(choice.id);
    else type(choice.text);
  };
  const choose = () =>
    choosing.mutate(undefined, {
      onSuccess: ({ path }) => {
        if (path) add(path);
      },
    });

  const onKeyDown = (e: KeyboardEvent) => {
    const row = rows[active];
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = rows[active + (e.key === "ArrowDown" ? 1 : -1)];
      if (next) setPointed(next.key);
    } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (row) pick(row);
      else if (typedPath && !isBehind && !adding.isPending) add(typedPath);
    } else if (e.key === "Tab" && !e.shiftKey && row?.pick.do === "enter") {
      e.preventDefault();
      pick(row);
    }
  };

  return {
    text,
    typedPath,
    type,
    rows,
    active,
    point: setPointed,
    pick,
    choose,
    onKeyDown,
    isLooking: isBehind || (typedPath === null && nearby.isLoading),
    isChoosing: choosing.isPending,
    canChoose: nearby.data?.canChoose ?? false,
    addingPath: adding.isPending ? adding.variables.root : null,
    doubt,
    addAnyway: () => (doubt ? add(doubt.root, true) : undefined),
    error: adding.error ?? choosing.error,
    couldNotLook: nearby.isError,
  };
}
