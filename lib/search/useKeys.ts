"use client";

import { type RefObject, useEffect, useRef } from "react";
import type { Wall } from "@/lib/wall/wall";
import type { Item, Stock } from "./stock";
import type { Search } from "./useSearch";

const WAYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

type Spot = { item: Item; x: number; y: number };

type Options = {
  field: RefObject<HTMLInputElement | null>;
  wall: RefObject<Wall | null>;
  stock: Stock;
  search: Search;
  copy: (item: Item) => void;
  say: (item: Item) => void;
};

function tileSpots(stock: Stock): Spot[] {
  return [...document.querySelectorAll<HTMLElement>("#matches [data-tile]")].flatMap((tile) => {
    const item = stock.byId.get(Number(tile.dataset.tile));
    const { left, top, width, height } = tile.getBoundingClientRect();
    return item ? [{ item, x: left + width / 2, y: top + height / 2 }] : [];
  });
}

function wallSpots(stock: Stock, wall: Wall, keep: Set<Item> | null): Spot[] {
  const { x, y } = wall.layout;
  return stock.items
    .filter((item) => !keep || keep.has(item))
    .map((item) => ({ item, x: x[item.index] ?? 0, y: y[item.index] ?? 0 }));
}

function stepFrom(from: Item | null, spots: Spot[], [ax, ay]: [number, number]): Item | null {
  const here = spots.find((s) => s.item === from);
  if (!here) return null;
  let best: Item | null = null;
  let nearest = Number.POSITIVE_INFINITY;
  for (const { item, x, y } of spots) {
    const [dx, dy] = [x - here.x, y - here.y];
    const along = dx * ax + dy * ay;
    const cost = along + (Math.abs(dx * ay) + Math.abs(dy * ax)) * 3;
    if (along > 2 && cost < nearest) [best, nearest] = [item, cost];
  }
  return best ?? here.item;
}

export function useKeys(options: Options): void {
  const latest = useRef(options);
  latest.current = options;
  const roaming = useRef(false);

  useEffect(() => {
    const step = (way: [number, number]) => {
      const { stock, wall, search, say } = latest.current;
      const { laid, chosen, view } = search.scene;
      if (laid.groups) {
        const spots = tileSpots(stock);
        const to = stepFrom(chosen, spots, way) ?? spots[0]?.item;
        if (!to) return;
        void search.choose(to);
        document
          .querySelector(`#matches [data-tile="${to.id}"]`)
          ?.scrollIntoView({ block: "nearest" });
        say(to);
        return;
      }
      if (!wall.current) return;
      const spots = wallSpots(stock, wall.current, laid.keep);
      const topLeft = [...spots].sort((a, b) => a.x + a.y * 3 - b.x - b.y * 3)[0]?.item;
      const to = stepFrom(chosen ?? wall.current.hovered, spots, way) ?? topLeft;
      if (!to) return;
      if (view.type === "search") void search.choose(to);
      wall.current.goTo(to);
      say(to);
    };

    const leave = () => {
      const { field, wall, search } = latest.current;
      if (search.scene.view.type === "all" && wall.current?.hovered) wall.current.lookAway();
      else search.back();
      field.current?.focus();
    };

    const enter = (tile: HTMLElement | null) => {
      const { stock, wall, search, copy } = latest.current;
      const item = tile ? stock.byId.get(Number(tile.dataset.tile)) : search.scene.chosen;
      if (tile && item) void search.choose(item);
      if (item) copy(item);
      else if (wall.current?.hovered) void search.pick(wall.current.hovered);
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const { field } = latest.current;
      const on = document.activeElement as HTMLElement;
      if (on.closest("[role=dialog],[role=menu],[data-plan-drawer]")) return;
      if (document.querySelector("[role=dialog],[role=menu],[data-plan-drawer][data-open=true]")) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        field.current?.focus();
        field.current?.select();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") {
        e.preventDefault();
        roaming.current = false;
        leave();
        return;
      }
      const tile = on.matches("[data-tile]") ? on : null;
      const typing = on === field.current;
      const free = typing || tile !== null || on === document.body || on.id === "wall";
      if (!free) return;
      const way = WAYS[e.key];
      const sideways = e.key === "ArrowLeft" || e.key === "ArrowRight";
      const caret = typing && field.current?.value && !roaming.current && sideways;
      if (way && !e.shiftKey && !caret) {
        e.preventDefault();
        roaming.current = true;
        step(way);
      } else if (e.key === "Enter") {
        e.preventDefault();
        enter(tile);
      } else if (e.key.length === 1 && e.key !== " ") {
        roaming.current = false;
        if (!typing) field.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
