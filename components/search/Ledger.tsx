"use client";

import { useState } from "react";
import type { Kind } from "@/lib/match/kind";
import type { Item, Stock } from "@/lib/search/stock";
import type { FilterKey } from "@/lib/search/views";
import { plural } from "@/lib/search/wording";
import { Band } from "./Band";
import { ItemThumb } from "./Thumb";

const BATCH = 24;

type Row = { item: Item; note: string };

function rowsFor(key: FilterKey, { copies, unused }: Stock): Row[] {
  const byName = (a: Item, b: Item) => a.name.localeCompare(b.name);
  if (key === "unused") {
    return [...unused]
      .sort(byName)
      .map((item) => ({ item, note: item.place ?? item.folders.at(-1) ?? "" }));
  }
  return [...copies.values()]
    .flatMap((set) => {
      const [item] = set;
      return item && set.length > 1
        ? [{ item, note: `${set.length} files`, many: set.length }]
        : [];
    })
    .sort((a, b) => b.many - a.many || byName(a.item, b.item));
}

function headlineFor(key: FilterKey, kind: Kind, rows: number, stock: Stock) {
  if (key === "copies") {
    return {
      tone: "plain" as const,
      title: `${plural(rows, kind)} saved more than once`,
      note: `${plural(stock.repeated.length, "file")} in all. Pick one to see every copy.`,
    };
  }
  return {
    tone: "plain" as const,
    title: `${plural(rows, kind)} with no reference`,
    note: "Pigmento found no line in the code that leads to these images. Check before you delete any.",
  };
}

type Props = { filter: FilterKey; kind: Kind; stock: Stock; onOpen: (item: Item) => void };

export function Ledger({ filter, kind, stock, onOpen }: Props) {
  const [shown, setShown] = useState(BATCH);
  const rows = rowsFor(filter, stock);
  return (
    <div
      onScroll={({ currentTarget: box }) => {
        if (shown >= rows.length) return;
        if (box.scrollTop + box.clientHeight * 2 > box.scrollHeight) setShown(shown + BATCH);
      }}
      className="h-full max-h-[52dvh] overflow-auto [scrollbar-color:var(--color-border)_transparent] [scrollbar-width:thin] phone:max-h-none"
    >
      <Band headline={headlineFor(filter, kind, rows.length, stock)} />
      <div className="px-3 pt-2 pb-5">
        {rows.slice(0, shown).map(({ item, note }) => (
          <button
            key={item.id}
            type="button"
            title={item.path}
            onClick={() => onOpen(item)}
            className="grid w-full cursor-pointer grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 px-3 py-1.5 text-left hover:bg-sunken-2"
          >
            <ItemThumb item={item} className="size-8" />
            <strong className="truncate font-semibold">{item.name}</strong>
            <span className="max-w-32 truncate text-xs text-text-3 tabular-nums">{note}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
