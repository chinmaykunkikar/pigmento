"use client";

import { useBatches } from "@/lib/hooks/useBatches";
import { useCopying } from "@/lib/hooks/useCopying";
import type { Kind } from "@/lib/match/kind";
import type { Item, Stock } from "@/lib/search/stock";
import type { FilterKey } from "@/lib/search/views";
import { plural } from "@/lib/search/wording";
import { unusedBrief } from "@/lib/tidy/brief";
import { isLikely, isOpen, type Stop } from "@/lib/tidy/round";
import { type CopySet, isUnfinished } from "@/lib/tidy/status";
import { bestText, either } from "@/lib/tidy/wording";
import { Act } from "../tidy/parts";
import { Band } from "./Band";
import { ItemThumb } from "./Thumb";

type Row = { item: Item; note: string };

function rowsFor(key: FilterKey, { unsettled, unused }: Stock): Row[] {
  const byName = (a: Item, b: Item) => a.name.localeCompare(b.name);
  if (key === "unused") {
    return [...unused]
      .sort(byName)
      .map((item) => ({ item, note: item.place ?? item.folders.at(-1) ?? "" }));
  }
  return unsettled
    .flatMap((set) => {
      const [item] = set;
      return item ? [{ item, note: `${set.length} files`, many: set.length }] : [];
    })
    .sort((a, b) => b.many - a.many || byName(a.item, b.item));
}

function headlineFor(key: FilterKey, kind: Kind, rows: number, stock: Stock) {
  if (key === "copies") {
    return {
      tone: "plain" as const,
      title: `${plural(rows, kind)} saved more than once`,
      note:
        rows > 0
          ? `${plural(stock.repeated.length, "file")} in all. You choose which copy stays, and your agent does the rest.`
          : "There is nothing left to choose here.",
    };
  }
  return {
    tone: "plain" as const,
    title: `${plural(rows, kind)} with no reference`,
    note: "Pigmento found no line in the code that leads to these images. A file can still be loaded some other way, so have your agent check them before you delete any.",
  };
}

type Props = {
  filter: FilterKey;
  kind: Kind;
  stock: Stock;
  sets: CopySet[] | undefined;
  label: string;
  onOpen: (item: Item) => void;
  onTidy: (stop: Stop) => void;
  say: (text: string) => void;
};

export function Ledger({ filter, kind, stock, sets, label, onOpen, onTidy, say }: Props) {
  const rows = rowsFor(filter, stock);
  const { shown, onScroll } = useBatches(rows.length);
  return (
    <div
      onScroll={onScroll}
      className="h-full max-h-[52dvh] overflow-auto [scrollbar-color:var(--color-border)_transparent] [scrollbar-width:thin] phone:max-h-none"
    >
      <Band headline={headlineFor(filter, kind, rows.length, stock)}>
        {filter === "copies" ? (
          <TidyButton sets={sets} onTidy={onTidy} />
        ) : (
          <AskButton label={label} rows={rows} say={say} />
        )}
      </Band>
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

type TidyProps = { sets: CopySet[] | undefined; onTidy: (stop: Stop) => void };

function TidyButton({ sets = [], onTidy }: TidyProps) {
  const open = sets.filter(isOpen);
  const waiting = sets.filter(isUnfinished).length;
  const likely = open.filter(isLikely).length;
  const mixed = open.some(({ kind }) => kind === "icon") && open.some((s) => s.kind === "picture");
  let label = "Choose which ones stay";
  if (sets.length > open.length) label = "Carry on";
  if (open.length === 0) label = `Hand over ${plural(waiting, "set")}`;
  if (sets.length > 0 && open.length + waiting === 0) return null;
  return (
    <>
      <div className="mt-4 flex flex-wrap gap-2">
        <Act main disabled={sets.length === 0} onClick={() => onTidy("next")}>
          {label}
        </Act>
        {likely > 1 ? <Act onClick={() => onTidy("best")}>{bestText(sets)}</Act> : null}
      </div>
      {open.length > 0 ? (
        <p className="mt-2 text-sm text-pretty text-text-3">
          {plural(open.length, "set")} to go{mixed ? ", pictures included" : ""}.
          {likely > 0 && likely < open.length
            ? ` The ${likely} likely ${either(likely, "one comes", "ones come")} first.`
            : ""}
        </p>
      ) : null}
    </>
  );
}

type AskProps = { label: string; rows: Row[]; say: (text: string) => void };

function AskButton({ label, rows, say }: AskProps) {
  const { copied, copy } = useCopying(say);
  const paths = rows.map(({ item }) => item.path);
  return (
    <Act
      main
      onClick={() => copy(unusedBrief(label, paths), "the list for your agent")}
      className="mt-4"
    >
      {copied?.done ?? "Copy the list for your agent"}
    </Act>
  );
}
