import { cn } from "@/lib/cn";
import type { Kind } from "@/lib/match/kind";
import type { Stocks } from "@/lib/search/stock";

type Props = {
  stocks: Stocks;
  shown: Kind;
  found: Record<Kind, number> | undefined;
  onShow: (kind: Kind) => void;
};

const TABS: [Kind, string, string][] = [
  ["icon", "Icons", "Icons and small logos"],
  ["picture", "Pictures", "Illustrations, photos, screenshots and backgrounds"],
];

export function KindTabs({ stocks, shown, found, onShow }: Props) {
  return (
    <fieldset
      aria-label="Kind of image"
      className="flex h-11 min-w-0 flex-none gap-1 border-b border-border bg-surface px-2.5"
    >
      {TABS.map(([kind, label, title]) => (
        <button
          key={kind}
          type="button"
          title={title}
          aria-pressed={shown === kind}
          onClick={() => onShow(kind)}
          className={cn(
            "-mb-px cursor-pointer border-b-2 border-transparent px-2.5 text-base font-semibold text-text-3 hover:text-text focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-accent",
            shown === kind && "border-accent font-bold text-text",
          )}
        >
          {label}
          <span className="ml-1.5 font-medium text-text-3 tabular-nums">
            {(found?.[kind] ?? stocks[kind].items.length).toLocaleString("en")}
          </span>
        </button>
      ))}
    </fieldset>
  );
}
