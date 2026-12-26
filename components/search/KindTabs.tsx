import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Kind } from "@/lib/match/kind";
import type { Stocks } from "@/lib/search/stock";

export type Tab = Kind | "colour";
type Count = { tab: Tab; count: number };

const TABS: Record<Tab, [string, string]> = {
  icon: ["Icons", "Icons and small logos"],
  picture: ["Pictures", "Illustrations, photos, screenshots and backgrounds"],
  colour: ["Colours", "Every colour in the code, and the names they have"],
};

export function countTabs(
  { icon, picture }: Stocks,
  colours: number,
  found?: Record<Kind, number>,
): Count[] {
  const icons = icon.items.length;
  const pictures = picture.items.length;
  const tabs: Count[] = [];
  if (icons > 0 || pictures === 0) tabs.push({ tab: "icon", count: found?.icon ?? icons });
  if (pictures > 0) tabs.push({ tab: "picture", count: found?.picture ?? pictures });
  if (colours > 0) tabs.push({ tab: "colour", count: colours });
  return tabs;
}

type Props = {
  counts: Count[];
  shown: Tab;
  onShow: (tab: Tab) => void;
  children?: ReactNode;
};

export function KindTabs({ counts, shown, onShow, children }: Props) {
  if (counts.length < 2) return null;
  return (
    <fieldset
      aria-label="What to look at"
      className="flex h-11 min-w-0 flex-none gap-1 border-b border-border bg-surface px-2.5"
    >
      {counts.map(({ tab, count }) => (
        <button
          key={tab}
          type="button"
          title={TABS[tab][1]}
          aria-pressed={shown === tab}
          onClick={() => onShow(tab)}
          className={cn(
            "-mb-px cursor-pointer border-b-2 border-transparent px-2.5 text-base font-semibold text-text-3 hover:text-text focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-accent",
            shown === tab && "border-accent font-bold text-text",
          )}
        >
          {TABS[tab][0]}
          <span className="ml-1.5 font-medium text-text-3 tabular-nums">
            {count.toLocaleString("en")}
          </span>
        </button>
      ))}
      {children}
    </fieldset>
  );
}
