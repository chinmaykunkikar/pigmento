"use client";

import { Fragment } from "react";
import { cn } from "@/lib/cn";
import { useUsages } from "@/lib/queries/stock";
import type { Item } from "@/lib/search/stock";
import { copiesOf } from "@/lib/search/views";
import { plural, usesText } from "@/lib/search/wording";
import { formatBytes } from "@/lib/time";
import { Key } from "./Matches";
import type { PanelProps } from "./Panel";
import { PlanButton } from "./PlanButton";

const SHOWN = 8;

type Props = Pick<PanelProps, "stock" | "source" | "copied" | "onCopy" | "onOpen"> & {
  item: Item;
  opened: boolean;
};

export function FileCard({ item, opened, stock, source, copied, onCopy, onOpen }: Props) {
  const copies = [item, ...copiesOf(item, stock)];
  return (
    <>
      <div className="px-5 pt-3.5 phone:px-6 phone:pt-4.5">
        <h3 className="text-xl font-bold wrap-anywhere">{item.name}</h3>
        <code className="mt-1.5 block font-mono text-2xs leading-snug text-text-3 wrap-anywhere">
          {item.path.split(/(?<=\/)/).map((part, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the folders of one path never reorder
            <Fragment key={i}>
              {part}
              <wbr />
            </Fragment>
          ))}
        </code>
        {item.kind === "picture" && item.width && item.height ? (
          <p className="mt-1.5 text-sm text-text-3 tabular-nums">
            {item.width} × {item.height}, {formatBytes(item.size)}
          </p>
        ) : null}
      </div>
      <div className="sticky bottom-0 z-1 flex gap-1.5 bg-sunken px-5 py-3 phone:px-6 phone:pt-3.5">
        <button
          type="button"
          onClick={onCopy}
          className={cn(
            "min-w-35 cursor-pointer bg-accent px-3.5 pt-2 pb-2.5 text-left text-base font-bold text-on-accent transition-colors duration-120 hover:bg-accent-hover",
            copied && "bg-accent-hover",
          )}
        >
          {copied ?? (
            <>
              Copy path
              <Key>↵</Key>
            </>
          )}
        </button>
        {opened ? null : (
          <button
            type="button"
            onClick={() => onOpen(item)}
            className="cursor-pointer bg-sunken-2 px-3.5 pt-2 pb-2.5 text-base font-bold transition-colors duration-120 hover:bg-border"
          >
            Show similar
          </button>
        )}
      </div>
      <div className="flex flex-col items-start gap-3 px-5 pt-1 pb-5 phone:px-6 phone:pb-6">
        <Uses item={item} stock={stock} />
        <PlanButton copies={copies} item={item} sourceId={source.id} sourceLabel={source.label} />
      </div>
    </>
  );
}

function Uses({ item, stock }: { item: Item; stock: Props["stock"] }) {
  const usages = useUsages(item.id);
  if (item.uses === 0) {
    return (
      <div>
        <h3 className="text-base font-bold">No reference found</h3>
        <p className="mt-1 text-sm text-pretty text-text-3">
          Pigmento searched the code for this file name. It could still be loaded some other way.
        </p>
      </div>
    );
  }
  const sameName = stock.items.filter((o) => o.id !== item.id && o.name === item.name).length;
  const shown = usages.data?.slice(0, SHOWN) ?? [];
  const more = item.uses - shown.length;
  return (
    <div className="w-full min-w-0">
      <h3 className="text-base font-bold">Used in {usesText(item.uses, "place")}</h3>
      {sameName > 0 ? (
        <p className="mt-1 text-sm text-pretty text-text-3">
          {plural(sameName, "other image has", "other images have")} this file name. Some of these
          may be for {sameName === 1 ? "that one" : "those"}.
        </p>
      ) : null}
      <ul className="mt-1 font-mono text-2xs leading-relaxed">
        {shown.map(({ path, line }) => (
          <li key={`${path}:${line}`} title={`${path}:${line}`} className="truncate">
            {path.split("/").slice(-2).join("/")}:{line}
          </li>
        ))}
        {usages.data && more > 0 ? (
          <li className="font-sans text-sm">and {more.toLocaleString("en")} more</li>
        ) : null}
      </ul>
    </div>
  );
}
