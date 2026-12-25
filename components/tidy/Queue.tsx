import { useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import type { Item } from "@/lib/search/stock";
import { nameOf } from "@/lib/tidy/brief";
import { isLikely, isOpen } from "@/lib/tidy/round";
import type { CopySet } from "@/lib/tidy/status";
import { bestText, either, upper, word } from "@/lib/tidy/wording";
import { ItemThumb } from "../search/Thumb";
import { TextLink } from "./parts";

const SLOT = 48;
const AROUND = 40;

type Props = {
  sets: CopySet[];
  current: CopySet;
  going: number;
  faceOf: (set: CopySet) => Item | undefined;
  onJump: (set: CopySet) => void;
  onPickBest: () => void;
};

export function Queue({ sets, current, going, faceOf, onJump, onPickBest }: Props) {
  const strip = useRef<HTMLDivElement>(null);
  const at = sets.findIndex(({ hash }) => hash === current.hash);
  const from = Math.max(0, at - AROUND);
  const open = sets.filter(isOpen).length;
  const total = sets.length;
  const likely = sets.filter(isLikely).length;

  useLayoutEffect(() => {
    const row = strip.current;
    const box = row?.parentElement;
    if (!row || !box) return;
    const slide = () => {
      const middle = box.clientWidth / 2 - (at + 0.5) * SLOT;
      const shift = Math.min(0, Math.max(box.clientWidth - total * SLOT, middle));
      row.style.transform = `translateX(${shift}px)`;
      row.style.paddingLeft = `${from * SLOT}px`;
    };
    slide();
    const watch = new ResizeObserver(slide);
    watch.observe(box);
    return () => watch.disconnect();
  }, [at, from, total]);

  return (
    <footer className="flex-none overflow-hidden border-t border-border px-5 pt-4 pb-4.5">
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1.5 text-sm">
        <p className="text-text-3 tabular-nums">
          <b className="font-bold text-text">{total - open} settled</b>, {open} to go
          {going > 0
            ? `. ${upper(word(going))} ${either(going, "file goes", "files go")} so far`
            : ""}
        </p>
        {likely > 1 ? <TextLink onClick={onPickBest}>{bestText(sets)}</TextLink> : null}
      </div>
      <div>
        <div
          ref={strip}
          className="flex transition-transform duration-260 ease-out-quart will-change-transform"
        >
          {sets.slice(from, at + AROUND).map((set) => {
            const item = faceOf(set);
            const name = nameOf(set.copies[0]?.path ?? "");
            return (
              <button
                key={set.hash}
                type="button"
                tabIndex={-1}
                title={name}
                aria-label={`Go to ${name}`}
                onClick={() => onJump(set)}
                className={cn(
                  "grid size-12 flex-none cursor-pointer place-items-center opacity-32 transition-opacity duration-160 hover:opacity-100",
                  !isOpen(set) && "opacity-100",
                  set.hash === current.hash && "opacity-100 inset-ring-2 inset-ring-accent",
                )}
              >
                {item ? <ItemThumb item={item} className="size-8" /> : null}
              </button>
            );
          })}
        </div>
      </div>
    </footer>
  );
}
