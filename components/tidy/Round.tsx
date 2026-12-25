import { type RefObject, useEffect, useLayoutEffect } from "react";
import { cn } from "@/lib/cn";
import { previewUrl } from "@/lib/search/preview";
import type { Item } from "@/lib/search/stock";
import { comeIn } from "@/lib/tidy/motion";
import type { CopySet } from "@/lib/tidy/status";
import { aboutText, cardTexts, copyUses } from "@/lib/tidy/wording";
import { Key } from "../search/Matches";
import { Thumb } from "../search/Thumb";
import { ABOUT, PathText, QUESTION, STAGE } from "./parts";

type Props = {
  set: CopySet;
  picked: string | null;
  cards: RefObject<HTMLDivElement | null>;
  faceOf: (set: CopySet) => Item | undefined;
  upcoming: CopySet[];
  canUndo: boolean;
  onPick: (path: string) => void;
  onUndo: () => void;
};

export function Round(props: Props) {
  const { set, picked, cards, faceOf, upcoming, canUndo, onPick, onUndo } = props;
  const face = faceOf(set);
  const texts = cardTexts(set);
  const many = set.copies.length > 4;

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new set starts at the top, with its cards arriving once
  useLayoutEffect(() => {
    const box = cards.current;
    if (!box) return;
    box.closest("[data-stage]")?.scrollTo(0, 0);
    const chosen = box.querySelector<HTMLElement>("[aria-checked=true]");
    (chosen ?? box).focus({ preventScroll: true });
    comeIn(box);
  }, [set.hash, cards]);

  useEffect(() => {
    for (const next of upcoming) {
      const item = faceOf(next);
      if (item) new Image().src = previewUrl(item);
    }
  }, [upcoming, faceOf]);

  return (
    <div data-stage className={STAGE}>
      <h1 id="which" className={QUESTION}>
        {set.maybeOnPurpose ? "Separate on purpose?" : "Which one stays?"}
      </h1>
      <p className={ABOUT}>{aboutText(set)}</p>
      <div
        key={set.hash}
        ref={cards}
        role="radiogroup"
        aria-labelledby="which"
        tabIndex={-1}
        className={cn(
          "mt-7 grid grid-cols-2 gap-2.5 outline-none phone:mt-10 phone:gap-4 low:phone:mt-6",
          columnsFor(set.copies.length),
        )}
      >
        {set.copies.map((copy, i) => (
          // biome-ignore lint/a11y/useSemanticElements: the cards hold a picture and three lines, and arrow keys follow the grid
          <button
            key={copy.id}
            type="button"
            role="radio"
            aria-checked={copy.path === picked}
            tabIndex={copy.path === (picked ?? set.copies[0]?.path) ? 0 : -1}
            title={copy.path}
            onClick={() => onPick(copy.path)}
            className={cn(
              "group flex cursor-pointer flex-col bg-sunken px-4 text-left will-change-transform aria-checked:bg-surface aria-checked:inset-ring-3 aria-checked:inset-ring-accent aria-checked:outline-none",
              many ? "pt-4 pb-3.5" : "pt-5 pb-4 phone:pt-7 low:phone:pt-4.5",
            )}
          >
            {face ? (
              <Thumb
                src={previewUrl(face)}
                pale={set.pale}
                className={cn(
                  "mx-auto opacity-55 group-hover:opacity-100 group-aria-checked:opacity-100",
                  many
                    ? "mb-3.5 size-18 low:size-12"
                    : "mb-5 size-18 phone:size-28 low:phone:size-20",
                )}
              />
            ) : null}
            <strong className="text-md leading-tight font-bold wrap-anywhere">
              <PathText path={texts[i]?.title ?? ""} />
            </strong>
            {texts[i]?.folder ? (
              <span className="mt-0.75 text-sm text-text-3 wrap-anywhere">
                <PathText path={texts[i]?.folder ?? ""} />
              </span>
            ) : null}
            <span className="mt-0.75 text-sm text-text-3">{copyUses(copy)}</span>
          </button>
        ))}
      </div>
      <p className="mt-7 flex flex-wrap items-center gap-x-7 gap-y-3 font-semibold text-text-2">
        <span className="hidden phone:inline">
          Move
          <Key>←</Key>
          <Key>→</Key>
        </span>
        {canUndo ? (
          <button type="button" onClick={onUndo} className="cursor-pointer hover:text-text">
            Undo the last one
            <Key>⌫</Key>
          </button>
        ) : null}
      </p>
    </div>
  );
}

function columnsFor(copies: number): string {
  if (copies === 2) return "phone:grid-cols-[repeat(2,minmax(0,14rem))]";
  if (copies === 3) return "phone:grid-cols-[repeat(3,minmax(0,14rem))]";
  return "phone:grid-cols-[repeat(4,minmax(0,14rem))]";
}
