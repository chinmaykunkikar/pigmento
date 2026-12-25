"use client";

import type { RefObject } from "react";
import { cn } from "@/lib/cn";
import type { Source } from "@/lib/db/schema";
import type { Kind } from "@/lib/match/kind";
import type { Stock } from "@/lib/search/stock";
import type { Scene } from "@/lib/search/useSearch";
import { FILTER_LABELS, type FilterKey, filtered } from "@/lib/search/views";
import { plural } from "@/lib/search/wording";
import { useExplorerStore } from "@/lib/store";
import { Search } from "../icons";
import { ProjectMenu } from "./ProjectMenu";

type Props = {
  field: RefObject<HTMLInputElement | null>;
  source: Source;
  stock: Stock;
  images: number;
  scene: Scene;
  onType: (text: string) => void;
  onFilter: (key: FilterKey) => void;
};

const FILTERS: [FilterKey, string][] = [
  ["copies", "duplicates"],
  ["unused", "unreferenced"],
];
const CHIP =
  "cursor-pointer px-2.5 text-left text-xs leading-tight whitespace-nowrap inset-ring inset-ring-border transition-colors duration-120 hover:bg-sunken focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-accent full:px-3.5";

function placeholderFor(kind: Kind, on: FilterKey | undefined): string {
  if (on) return `Search the ${FILTER_LABELS[on]}`;
  return kind === "icon" ? "Type a name or paste an icon" : "Type a name or paste a picture";
}

export function Bar({ field, source, stock, images, scene, onType, onFilter }: Props) {
  const { view, laid } = scene;
  const total = stock.items.length;
  const plan = useExplorerStore((s) => s.draftPlan);
  const openPlan = useExplorerStore((s) => s.setPlanDrawerOpen);
  const planned = plan?.sourceId === source.id ? plan.actions.length : 0;
  let on: FilterKey | undefined;
  if (view.type === "filter") on = view.key;
  if (view.type === "search") on = view.within;

  return (
    <header className="flex flex-wrap border-b border-border bg-surface wide:flex-nowrap wide:items-stretch">
      <ProjectMenu source={source} summary={plural(images, "image")} planned={planned} />
      <search className="contents">
        <form
          onSubmit={(e) => e.preventDefault()}
          className="order-3 mx-2 mb-2 flex h-12 min-w-0 flex-[0_0_calc(100%-1rem)] items-center gap-3 bg-sunken px-4 inset-ring inset-ring-border transition-[background-color,box-shadow] duration-150 focus-within:bg-surface focus-within:inset-ring-2 focus-within:inset-ring-accent wide:order-2 wide:mx-0 wide:my-2 wide:h-auto wide:flex-1"
        >
          <Search size={20} strokeWidth={2} aria-hidden className="flex-none" />
          <input
            ref={field}
            value={view.type === "search" ? view.text : ""}
            onChange={(e) => onType(e.target.value)}
            // biome-ignore lint/a11y/noAutofocus: the page is one search field, and typing is the first thing to do
            autoFocus
            autoComplete="off"
            spellCheck={false}
            placeholder={placeholderFor(scene.kind, on)}
            aria-label="Type a file name, or paste an icon or SVG code"
            className="h-full min-w-0 flex-1 text-ellipsis bg-transparent text-lg outline-0 placeholder:text-text-3 placeholder:opacity-100"
          />
          {laid.count === undefined ? null : (
            <output className="text-base whitespace-nowrap text-text-3 tabular-nums">
              {laid.count.toLocaleString("en")} of {total.toLocaleString("en")}
            </output>
          )}
        </form>
      </search>
      <fieldset
        aria-label="Highlight"
        className="order-2 flex h-14 min-w-0 gap-1 py-2 pr-2 wide:order-3 wide:h-auto wide:pl-2"
      >
        {FILTERS.map(([key, label]) => {
          const count = filtered(stock, key).length;
          return (
            <button
              key={key}
              type="button"
              disabled={count === 0}
              aria-pressed={on === key}
              onClick={() => onFilter(key)}
              className={cn(
                CHIP,
                "disabled:cursor-default disabled:bg-transparent disabled:text-text-3 disabled:inset-ring-0",
                on === key &&
                  "bg-accent text-on-accent inset-ring-0 hover:bg-accent focus-visible:outline-surface",
              )}
            >
              <b className="block text-lg leading-tight font-bold tabular-nums">
                {count.toLocaleString("en")}
              </b>
              {label}
            </button>
          );
        })}
        {planned > 0 ? (
          <button
            type="button"
            data-plan-trigger
            onClick={() => openPlan(true)}
            className={cn(CHIP, "hidden phone:block")}
          >
            <b className="block text-lg leading-tight font-bold tabular-nums">{planned}</b>
            planned
          </button>
        ) : null}
      </fieldset>
    </header>
  );
}
