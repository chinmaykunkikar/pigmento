"use client";

import { type RefObject, useEffect, useRef } from "react";
import type { Tidying } from "./useTidyUp";

type Options = {
  root: RefObject<HTMLDivElement | null>;
  cards: RefObject<HTMLDivElement | null>;
  tidying: Tidying;
  onLeave: () => void;
};

export function useTidyKeys(options: Options): void {
  const latest = useRef(options);
  latest.current = options;

  useEffect(() => {
    const pressMain = () => {
      const { root } = latest.current;
      root.current?.querySelector<HTMLButtonElement>("[data-main=true]:not(:disabled)")?.click();
    };
    const step = (key: string) => {
      const { cards, tidying } = latest.current;
      const { set, place, pick } = tidying;
      if (!cards.current || !set) return;
      const across = getComputedStyle(cards.current).gridTemplateColumns.split(" ").length;
      const steps: Record<string, number> = {
        ArrowLeft: -1,
        ArrowRight: 1,
        ArrowUp: -across,
        ArrowDown: across,
      };
      const from = set.copies.findIndex(({ path }) => path === place.picked);
      const to = from < 0 ? 0 : from + (steps[key] ?? 0);
      const path = set.copies[to]?.path;
      if (!path) return;
      pick(path);
      (cards.current.children[to] as HTMLElement).focus();
    };
    const jobFor = (key: string): (() => void) | undefined => {
      const { tidying, onLeave } = latest.current;
      const { view } = tidying.place;
      if (view !== "round") {
        if (key === "Enter") return pressMain;
        return key === "Escape" ? onLeave : undefined;
      }
      if (key.startsWith("Arrow")) return () => step(key);
      if (key.toLowerCase() === "s") return () => tidying.decide(true);
      const jobs: Record<string, () => void> = {
        Enter: pressMain,
        Backspace: tidying.undo,
        Escape: tidying.stop,
      };
      return jobs[key];
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || !jobFor(e.key)) return;
      const on = e.target instanceof Element ? e.target : document.body;
      if (e.key === "Enter" && on.closest("button:not([role=radio]),summary")) return;
      e.preventDefault();
      if (e.repeat && !e.key.startsWith("Arrow")) return;
      const { finish, place } = latest.current.tidying;
      if (finish.current) {
        const { view } = place;
        finish.current();
        if (latest.current.tidying.place.view !== view) return;
      }
      jobFor(e.key)?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
