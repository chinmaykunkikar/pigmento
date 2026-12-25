"use client";

import {
  type MouseEvent,
  type ReactNode,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Source } from "@/lib/db/schema";
import { useBatches } from "@/lib/hooks/useBatches";
import type { Stocks } from "@/lib/search/stock";
import { plural } from "@/lib/search/wording";
import { isOpen, partWith, type Stop } from "@/lib/tidy/round";
import { type CopySet, isUnfinished, toDelete } from "@/lib/tidy/status";
import { useTidyKeys } from "@/lib/tidy/useTidyKeys";
import { useTidyUp } from "@/lib/tidy/useTidyUp";
import type { Thumbs } from "@/lib/wall/thumbs";
import { Key } from "../search/Matches";
import { Ending } from "./Ending";
import { HandOver, HandPanel } from "./HandOver";
import { Queue } from "./Queue";
import { Round } from "./Round";
import { RoundPanel } from "./RoundPanel";

const UPCOMING = 4;

type Props = {
  source: Source;
  stocks: Stocks;
  thumbs: Thumbs;
  sets: CopySet[];
  stop: Stop;
  onLeave: () => void;
};

export function TidyUp({ source, stocks, thumbs, sets, stop, onLeave }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const cards = useRef<HTMLDivElement>(null);
  const [spoken, setSpoken] = useState("");
  const { id: sourceId, label } = source;
  const tidying = useTidyUp({ sourceId, label, sets, stop, cards, say: setSpoken, onLeave });
  const { place, set, problem, finish } = tidying;
  const { shown, onScroll } = useBatches(tidying.listed.length);
  useTidyKeys({ root, cards, tidying, onLeave });

  useLayoutEffect(() => {
    if (place.view === "round") return;
    root.current?.querySelector("h1")?.focus({ preventScroll: true });
  }, [place.view]);

  const faceOf = useCallback(
    ({ copies }: CopySet) => {
      const id = copies[0]?.id ?? 0;
      return stocks.icon.byId.get(id) ?? stocks.picture.byId.get(id);
    },
    [stocks],
  );
  const part = useMemo(() => (set ? partWith(set, sets) : []), [set, sets]);
  const upcoming = useMemo(() => {
    const at = part.findIndex(({ hash }) => hash === set?.hash);
    return part
      .slice(at + 1)
      .filter(isOpen)
      .slice(0, UPCOMING);
  }, [part, set]);
  const images = stocks.icon.items.length + stocks.picture.items.length;
  const unfinished = sets.filter(isUnfinished);
  const onlyFinish = (event: MouseEvent) => {
    if (!finish.current) return;
    event.stopPropagation();
    finish.current();
  };

  const bars = {
    round: { note: "Tidying up copies", leave: "Stop for now", onClick: tidying.stop },
    hand: {
      note: `${plural(unfinished.length, "set")} to merge`,
      leave: "Back to the images",
      onClick: onLeave,
    },
    end: { note: plural(images, "image"), leave: "Back to the images", onClick: onLeave },
  };
  const { note, leave, onClick } = bars[place.view];

  let body: ReactNode = null;
  if (place.view === "end") {
    body = (
      <Ending
        project={label}
        stocks={stocks}
        sets={sets}
        thumbs={thumbs}
        say={setSpoken}
        onCarryOn={tidying.carryOn}
      />
    );
  } else {
    body = (
      <>
        <main className="flex min-h-0 min-w-0 flex-col bg-surface">
          {place.view === "hand" ? (
            <HandOver tidying={tidying} sets={sets} faceOf={faceOf} shown={shown} />
          ) : null}
          {place.view === "round" && set ? (
            <>
              <Round
                set={set}
                picked={place.picked}
                cards={cards}
                faceOf={faceOf}
                upcoming={upcoming}
                canUndo={tidying.canUndo}
                onPick={tidying.pick}
                onUndo={tidying.undo}
              />
              <Queue
                sets={part}
                current={set}
                going={unfinished.reduce((n, other) => n + toDelete(other).length, 0)}
                faceOf={faceOf}
                onJump={tidying.goTo}
                onPickBest={tidying.pickBest}
              />
            </>
          ) : null}
        </main>
        <aside className="flex min-h-0 flex-col border-t border-border bg-sunken phone:border-t-0 phone:border-l">
          {place.view === "hand" ? <HandPanel tidying={tidying} /> : null}
          {place.view === "round" && set ? (
            <RoundPanel set={set} picked={place.picked} onDecide={tidying.decide} />
          ) : null}
        </aside>
      </>
    );
  }

  return (
    <div
      ref={root}
      data-tidy={place.view}
      onClickCapture={onlyFinish}
      onScrollCapture={onScroll}
      className="absolute inset-0 z-20 animate-appear overflow-auto bg-surface phone:grid phone:grid-cols-[minmax(0,1fr)_21.25rem] phone:grid-rows-[4rem_minmax(0,1fr)] phone:overflow-hidden wide:grid-cols-[minmax(0,1fr)_22.5rem] full:grid-cols-[minmax(0,1fr)_25rem]"
    >
      <header className="flex h-16 items-center justify-between gap-4 border-b border-border bg-surface px-5">
        <p className="min-w-0 leading-tight">
          <strong className="block truncate text-xl font-bold">{label}</strong>
          <span className="block truncate text-xs tabular-nums">{note}</span>
        </p>
        {problem && place.view === "round" ? (
          <p role="alert" className="min-w-0 text-sm text-pretty text-danger-text">
            {problem}
          </p>
        ) : null}
        <button
          type="button"
          onClick={onClick}
          className="flex-none cursor-pointer py-2.5 font-bold hover:text-text-2"
        >
          {leave}
          <Key>esc</Key>
        </button>
      </header>
      <p className="hidden items-center border-b border-l border-border bg-surface px-6 pb-1 text-2xl font-bold phone:flex">
        pigmento
      </p>
      {body}
      <p role="status" className="sr-only">
        {spoken}
      </p>
    </div>
  );
}
