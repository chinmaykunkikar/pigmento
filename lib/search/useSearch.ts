"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { postPicture } from "@/lib/queries/match";
import { fetchSimilar } from "@/lib/queries/stock";
import { type Ink, inkOf } from "./ink";
import type { GivenPicture } from "./picture";
import { previewUrl } from "./preview";
import type { Item, Stock } from "./stock";
import { type Context, type FilterKey, type Laid, layOut, type View } from "./views";

export type Inks = { mine: Ink; theirs: Ink | null };

export type Scene = {
  trail: View[];
  view: View;
  laid: Laid;
  chosen: Item | null;
  inks: Inks | null;
};

const ALL: View = { type: "all" };

function inksFor(view: View, chosen: Item | null): (() => Promise<Inks>) | null {
  const inkOfItem = (item: Item) => inkOf(previewUrl(item), item.pale);
  if (view.type === "check") {
    const { picture, match } = view.check;
    return async () => {
      const mine = inkOf(picture.url, match.pale);
      return { mine: await mine, theirs: chosen ? await inkOfItem(chosen) : null };
    };
  }
  if (view.type === "pick" && chosen && chosen !== view.item) {
    return async () => ({ mine: await inkOfItem(view.item), theirs: await inkOfItem(chosen) });
  }
  return null;
}

function relink(trail: View[], { byId }: Stock): View[] {
  return trail.flatMap((view): View[] => {
    if (view.type !== "pick") return [view];
    const item = byId.get(view.item.id);
    return item ? [{ ...view, item }] : [];
  });
}

function settle(old: View[], context: Context, held?: number): Omit<Scene, "inks"> {
  const trail = relink(old, context.stock);
  const view = trail.at(-1) ?? ALL;
  const laid = layOut(view, context);
  const kept = held === undefined ? undefined : context.stock.byId.get(held);
  return { trail, view, laid, chosen: kept ?? laid.first };
}

function resettle(old: Scene, context: Context): Scene {
  const next = settle(old.trail, context, old.chosen?.id);
  const same = next.trail.length === old.trail.length && next.chosen?.id === old.chosen?.id;
  return { ...next, inks: same ? old.inks : null };
}

export function useSearch(context: Context, sourceId: number) {
  const queries = useQueryClient();
  const latest = useRef(context);
  latest.current = context;
  const turn = useRef(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [scene, setScene] = useState<Scene>(() => ({
    trail: [],
    view: ALL,
    laid: layOut(ALL, context),
    chosen: null,
    inks: null,
  }));
  const current = useRef(scene);
  current.current = scene;

  const present = useCallback(async (trail: View[], held?: Item) => {
    const mine = ++turn.current;
    const next = settle(trail, latest.current, held?.id);
    const load = inksFor(next.view, next.chosen);
    if (!load) {
      setScene({ ...next, inks: null });
      return;
    }
    const inks = await load().catch(() => null);
    if (mine !== turn.current) return;
    setScene({ ...settle(trail, latest.current, next.chosen?.id), inks });
  }, []);

  const open = useCallback(
    (view: View) => {
      setProblem(null);
      const { trail } = current.current;
      const top = trail.at(-1);
      const replaces = view.type === top?.type && (view.type === "search" || view.type === "check");
      const before = replaces ? trail.slice(0, -1) : trail;
      return present(view.type === "all" ? [] : [...before, view]);
    },
    [present],
  );

  const back = useCallback(() => {
    setProblem(null);
    void present(current.current.trail.slice(0, -1));
  }, [present]);

  const type = useCallback(
    (text: string) => {
      const { view } = current.current;
      let within: FilterKey | undefined;
      if (view.type === "filter") within = view.key;
      if (view.type === "search") within = view.within;
      if (text.trim()) void open({ type: "search", text, within });
      else if (within) back();
      else void open(ALL);
    },
    [open, back],
  );

  const toggleFilter = useCallback(
    (key: FilterKey) => {
      const { view } = current.current;
      setProblem(null);
      const on = view.type === "filter" && view.key === key;
      void present(on ? [] : [{ type: "filter", key }]);
    },
    [present],
  );

  const pick = useCallback(
    async (item: Item) => {
      const mine = ++turn.current;
      const near = await fetchSimilar(queries, item.id).catch(() => null);
      if (mine === turn.current) await open({ type: "pick", item, near });
    },
    [open, queries],
  );

  const choose = useCallback((item: Item) => present(current.current.trail, item), [present]);

  const check = useCallback(
    async ({ file, shown, name }: GivenPicture) => {
      const mine = ++turn.current;
      setChecking(true);
      setProblem(null);
      try {
        const match = await postPicture(file, sourceId);
        if (mine !== turn.current) return;
        const picture = { url: URL.createObjectURL(shown), name };
        await open({ type: "check", check: { picture, match } });
      } catch (err) {
        if (mine !== turn.current) return;
        await present([]);
        setProblem(err instanceof Error ? err.message : "unknown");
      } finally {
        setChecking(false);
      }
    },
    [open, present, sourceId],
  );

  useEffect(() => setScene((old) => resettle(old, context)), [context]);

  return { scene, problem, checking, open, back, type, toggleFilter, pick, choose, check };
}

export type Search = ReturnType<typeof useSearch>;
