"use client";

import { useCallback, useMemo, useState } from "react";
import { useCopying } from "@/lib/hooks/useCopying";
import { type Book, type ListKey, skipKey } from "./book";
import { colourBrief } from "./brief";
import {
  back,
  chosenIn,
  go,
  type Left,
  litBy,
  mergesIn,
  pick,
  type Stop,
  stillThere,
  topOf,
  type,
  type View,
} from "./views";

type Options = {
  book: Book;
  project: string;
  asked: string;
  leftAt: () => Left;
  say: (text: string) => void;
};

export function useColours({ book, project, asked, leftAt, say }: Options) {
  const [kept, setTrail] = useState<Stop[]>(() => type([], asked, book));
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const { copied, copy } = useCopying(say);
  const trail = useMemo(() => kept.filter((stop) => stillThere(stop, book)), [kept, book]);
  const lit = useMemo(() => litBy(trail, book), [trail, book]);
  const merges = useMemo(() => mergesIn(trail, book, skipped), [trail, book, skipped]);

  const change = useCallback(
    (step: (trail: Stop[]) => Stop[]) =>
      setTrail((old) => step(old.filter((stop) => stillThere(stop, book)))),
    [book],
  );

  const open = useCallback(
    (view: View) => {
      const left = leftAt();
      change((old) => go(old, view, left));
    },
    [change, leftAt],
  );

  const briefFor = (list: ListKey) => colourBrief(list, project, book, skipped);

  const merge = () => {
    const brief = briefFor("drift");
    if (!brief) return;
    void copy(brief, "the plan");
    open({ type: "merged" });
  };

  return {
    book,
    project,
    trail,
    top: topOf(trail),
    lit,
    chosen: useMemo(() => chosenIn(trail, book), [trail, book]),
    merges,
    copied,
    copy,
    open,
    briefFor,
    merge,
    pick: useCallback(
      (hex: string) => {
        const left = leftAt();
        change((old) => pick(old, hex, left));
      },
      [change, leftAt],
    ),
    type: useCallback(
      (text: string) => {
        const left = leftAt();
        change((old) => type(old, text, book, left));
      },
      [book, change, leftAt],
    ),
    back: useCallback(() => change(back), [change]),
    skipped,
    skip: (list: ListKey, key: string) =>
      setSkipped((old) => {
        const next = new Set(old);
        if (!next.delete(skipKey(list, key))) next.add(skipKey(list, key));
        return next;
      }),
  };
}

export type Colours = ReturnType<typeof useColours>;
