"use client";

import { Fragment } from "react";
import { cn } from "@/lib/cn";
import type { UsageRow } from "@/lib/db/queries/stock";
import { useUsages } from "@/lib/queries/stock";
import type { Item } from "@/lib/search/stock";
import { copiesOf } from "@/lib/search/views";
import { maybeText, plural } from "@/lib/search/wording";
import { type Status, statusOf } from "@/lib/tidy/status";
import { formatBytes } from "@/lib/time";
import { TextLink } from "../tidy/parts";
import { Key } from "./Matches";
import type { PanelProps } from "./Panel";

const SHOWN = 8;
const WAITING = { note: "Waiting for your agent. ", link: "Change it" };
const OPEN = { note: "", link: "Choose which copy stays" };
const TIDY_TEXT: Record<Status, { note: string; link: string }> = {
  open: OPEN,
  done: OPEN,
  waiting: WAITING,
  left: WAITING,
  separate: { note: "Separate on purpose. ", link: "Change it" },
};

type Props = Pick<PanelProps, "stock" | "sets" | "copied" | "onCopy" | "onOpen" | "onTidy"> & {
  item: Item;
  opened: boolean;
};

export function FileCard({ item, opened, stock, sets, copied, onCopy, onOpen, onTidy }: Props) {
  const set = copiesOf(item, stock).length > 0 && sets?.find(({ hash }) => hash === item.hash);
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
        <Uses item={item} />
        {set ? (
          <p className="text-sm text-text-3">
            {TIDY_TEXT[statusOf(set)].note}
            <TextLink onClick={() => onTidy({ hash: set.hash })}>
              {TIDY_TEXT[statusOf(set)].link}
            </TextLink>
          </p>
        ) : null}
      </div>
    </>
  );
}

function Uses({ item }: { item: Item }) {
  const usages = useUsages(item.id);
  if (item.uses + item.maybe === 0) {
    return (
      <div>
        <h3 className="text-base font-bold">No reference found</h3>
        <p className="mt-1 text-sm text-pretty text-text-3">
          No line in the code leads to this image. It could still be loaded some other way.
        </p>
      </div>
    );
  }
  return (
    <>
      {item.uses > 0 ? (
        <Places
          title={`Used in ${plural(item.uses, "place")}`}
          rows={usages.data?.filter(({ sure }) => sure)}
        />
      ) : null}
      {item.maybe > 0 ? (
        <Places
          title={maybeText(item)}
          note="The code names this file there, but the path doesn’t lead to one exact image."
          rows={usages.data?.filter(({ sure }) => !sure)}
        />
      ) : null}
    </>
  );
}

type PlacesProps = { title: string; note?: string; rows: UsageRow[] | undefined };

function Places({ title, note, rows = [] }: PlacesProps) {
  const more = rows.length - SHOWN;
  return (
    <div className="w-full min-w-0">
      <h3 className="text-base font-bold">{title}</h3>
      {note ? <p className="mt-1 text-sm text-pretty text-text-3">{note}</p> : null}
      <ul className="mt-1 font-mono text-2xs leading-relaxed">
        {rows.slice(0, SHOWN).map(({ path, line }) => (
          <li key={`${path}:${line}`} title={`${path}:${line}`} className="truncate">
            {path.split("/").slice(-2).join("/")}:{line}
          </li>
        ))}
        {more > 0 ? (
          <li className="font-sans text-sm">and {more.toLocaleString("en")} more</li>
        ) : null}
      </ul>
    </div>
  );
}
