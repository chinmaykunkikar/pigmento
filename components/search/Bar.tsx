"use client";

import type { RefObject } from "react";
import { cn } from "@/lib/cn";
import type { Source } from "@/lib/db/schema";
import type { Kind } from "@/lib/match/kind";
import type { Stock } from "@/lib/search/stock";
import type { Scene } from "@/lib/search/useSearch";
import { FILTER_LABELS, type FilterKey, filtered } from "@/lib/search/views";
import { plural } from "@/lib/search/wording";
import type { Stop } from "@/lib/tidy/round";
import { type CopySet, isUnfinished } from "@/lib/tidy/status";
import { ProjectMenu } from "./ProjectMenu";
import { SearchField } from "./SearchField";

type Props = {
  field: RefObject<HTMLInputElement | null>;
  source: Source;
  stock: Stock;
  images: number;
  scene: Scene;
  sets: CopySet[] | undefined;
  onTidy: (stop: Stop) => void;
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

export function Bar(props: Props) {
  const { field, source, stock, images, scene, sets, onTidy, onType, onFilter } = props;
  const { view, laid } = scene;
  const waiting = sets?.filter(isUnfinished).length ?? 0;
  let on: FilterKey | undefined;
  if (view.type === "filter") on = view.key;
  if (view.type === "search") on = view.within;

  return (
    <header className="flex flex-wrap border-b border-border bg-surface wide:flex-nowrap wide:items-stretch">
      <ProjectMenu source={source} summary={plural(images, "image")} sets={sets} onTidy={onTidy} />
      <SearchField
        field={field}
        value={view.type === "search" ? view.text : ""}
        onType={onType}
        placeholder={placeholderFor(scene.kind, on)}
        label="Type a file name, or paste an icon or SVG code"
        count={laid.count}
        total={stock.items.length}
      />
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
        {waiting > 0 ? (
          <button type="button" onClick={() => onTidy("hand")} className={CHIP}>
            <b className="block text-lg leading-tight font-bold tabular-nums">{waiting}</b>
            to merge
          </button>
        ) : null}
      </fieldset>
    </header>
  );
}
