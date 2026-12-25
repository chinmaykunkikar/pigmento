import { Fragment, memo } from "react";
import { cn } from "@/lib/cn";
import type { Item } from "@/lib/search/stock";
import { ItemThumb } from "./Thumb";

type Props = {
  item: Item;
  mark?: string;
  lead?: boolean;
  chosen: boolean;
  onChoose: (item: Item) => void;
  onOpen: (item: Item) => void;
};

function Breakable({ text }: { text: string }) {
  const parts = text
    .replace(/-(?=-)/g, "-\u2060")
    .split(/(?<=[-_.])(?![-_.\u2060])|(?<=[a-z0-9])(?=[A-Z])/);
  return parts.map((part, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one name never reorder
    <Fragment key={i}>
      {i > 0 ? <wbr /> : null}
      {part}
    </Fragment>
  ));
}

function Label({ text, mark }: { text: string; mark?: string }) {
  const at = mark ? text.toLowerCase().indexOf(mark) : -1;
  if (!mark || at < 0) return <Breakable text={text} />;
  return (
    <>
      <Breakable text={text.slice(0, at)} />
      <mark className="bg-transparent text-inherit underline decoration-2 decoration-text-4 underline-offset-3">
        {text.slice(at, at + mark.length)}
      </mark>
      <Breakable text={text.slice(at + mark.length)} />
    </>
  );
}

function faceSize({ kind }: Item, lead: boolean | undefined): string {
  if (lead) return "size-11 phone:size-20";
  return kind === "icon" ? "size-12" : "size-16 phone:size-20";
}

export const Tile = memo(function Tile({ item, mark, lead, chosen, onChoose, onOpen }: Props) {
  const name = /\.svg$/i.test(item.name) ? item.title : item.name;
  return (
    <button
      type="button"
      data-tile={item.id}
      title={item.path}
      aria-pressed={chosen}
      onClick={() => onChoose(item)}
      onDoubleClick={() => onOpen(item)}
      className={cn(
        "flex min-h-25 cursor-pointer flex-col items-center gap-2 px-1.5 pt-3 pb-2 transition-colors duration-100 hover:bg-sunken",
        lead && "phone:px-2 phone:pt-4.5 phone:pb-3",
        chosen && "bg-sunken inset-ring-2 inset-ring-accent",
      )}
    >
      <ItemThumb item={item} className={faceSize(item, lead)} />
      <span
        className={cn(
          "line-clamp-3 text-center text-xs leading-tight text-balance wrap-anywhere",
          lead && "phone:text-base phone:leading-tight",
        )}
      >
        <Label text={name} mark={mark} />
      </span>
      {item.place ? (
        <em className="-mt-1 max-w-full truncate text-2xs leading-tight text-text-3 not-italic">
          {item.place}
        </em>
      ) : null}
    </button>
  );
});
