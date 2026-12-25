import { Fragment } from "react";
import { cn } from "@/lib/cn";
import type { CodeLine } from "@/lib/db/schema";
import type { Item } from "@/lib/search/stock";
import { COUNTED, plural } from "@/lib/search/wording";
import { nameOf } from "@/lib/tidy/brief";
import { isLikely, isOpen } from "@/lib/tidy/round";
import {
  type CopySet,
  changesFor,
  isUnfinished,
  openLines,
  statusOf,
  toDelete,
} from "@/lib/tidy/status";
import type { Tidying } from "@/lib/tidy/useTidyUp";
import { either, goText, leftText, placeOf, upper, word } from "@/lib/tidy/wording";
import { ItemThumb } from "../search/Thumb";
import { ABOUT, Act, Acts, PanelTitle, PathText, QUESTION, STAGE, TextLink } from "./parts";

type Props = {
  tidying: Tidying;
  sets: CopySet[];
  faceOf: (set: CopySet) => Item | undefined;
  shown: number;
};

const ORDER = { left: 0, waiting: 1, done: 2, open: 3, separate: 3 };

function handTitle(left: number, nothingGone: boolean): string {
  if (nothingGone) return "No copies are gone yet";
  if (left === 0) return "Ready for your agent";
  return `${upper(word(left))} ${either(left, "set needs", "sets need")} a look`;
}

export function HandOver({ tidying, sets, faceOf, shown }: Props) {
  const { listed, checked, copied, reading, problem, settle, goTo, carryOn } = tidying;
  const { pickedForYou, takeBack } = tidying;
  const rows = listed
    .filter((set) => ORDER[statusOf(set)] < 3)
    .sort((a, b) => ORDER[statusOf(a)] - ORDER[statusOf(b)]);
  const left = rows.filter((set) => statusOf(set) === "left").length;
  const isWaiting = rows.every((set) => statusOf(set) === "waiting");
  const nothingGone = checked && !copied && isWaiting;
  return (
    <div data-stage className={STAGE}>
      <h1 tabIndex={-1} className={QUESTION}>
        {handTitle(left, nothingGone)}
      </h1>
      {pickedForYou > 0 && !problem ? (
        <p className={ABOUT}>
          In {plural(pickedForYou, "set")}, Pigmento picked the copy your code uses most, or the
          shortest path when they tie. <TextLink onClick={takeBack}>Take that back</TextLink>
        </p>
      ) : null}
      <p role={problem ? "alert" : undefined} className={ABOUT}>
        {problem || <About left={left} nothingGone={nothingGone} sets={sets} onGo={carryOn} />}
      </p>
      <ul className={cn("mt-8 border-b border-border", reading && "opacity-45")}>
        {rows.slice(0, shown).map((set) => (
          <Row key={set.hash} set={set} item={faceOf(set)} onSettle={settle} onChange={goTo} />
        ))}
      </ul>
    </div>
  );
}

type AboutProps = { left: number; nothingGone: boolean; sets: CopySet[]; onGo: () => void };

function About({ left, nothingGone, sets, onGo }: AboutProps) {
  if (nothingGone) {
    return "Pigmento read the code again and every copy is still there. Run your agent first, then check again.";
  }
  if (left > 0) return "Pigmento read the code again. This is what doesn’t match yet.";
  const open = sets.filter(isOpen);
  const likely = open.filter(isLikely).length;
  if (likely > 0) {
    return (
      <>
        {upper(word(likely))} {either(likely, "set is", "sets are")} still open.{" "}
        <TextLink onClick={onGo}>Carry on with {either(likely, "it", "them")}</TextLink>
      </>
    );
  }
  if (open.length > 0) {
    return (
      <>
        Those were the likely duplicates. {upper(word(open.length))} more{" "}
        {either(open.length, "set", "sets")} may be separate on purpose.{" "}
        <TextLink onClick={onGo}>Go through {either(open.length, "it", "them")} too</TextLink>
      </>
    );
  }
  return "You have been through every set.";
}

type RowProps = {
  set: CopySet;
  item: Item | undefined;
  onSettle: Tidying["settle"];
  onChange: (set: CopySet) => void;
};

function Row({ set, item, onSettle, onChange }: RowProps) {
  const status = statusOf(set);
  const keep = set.decision?.keep ?? "";
  const all = [keep, ...set.gone, ...set.copies.map(({ path }) => path)];
  const drops = toDelete(set).length;
  return (
    <li className="grid grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-x-4 border-t border-border py-2.5 phone:grid-cols-[2.25rem_minmax(0,1fr)_auto]">
      {item ? <ItemThumb item={item} className="size-9" /> : <span className="size-9" />}
      <p className="text-base text-text-3 wrap-anywhere">
        <strong className="text-md font-bold text-text">
          <PathText path={nameOf(keep)} />
        </strong>{" "}
        stays in <PathText path={placeOf(keep, all)} />
      </p>
      <p
        className={cn(
          "col-start-2 text-base phone:col-start-auto",
          status === "waiting" && "text-text-3",
          status === "done" && "font-semibold text-ok-text",
          status === "left" && "font-semibold text-warn-text",
        )}
      >
        {status === "waiting" ? (
          <>
            {plural(drops, "file goes", "files go")}
            <TextLink
              aria-label={`Change what happens to ${nameOf(keep)}`}
              onClick={() => onChange(set)}
              className="ml-4 text-sm"
            >
              Change
            </TextLink>
          </>
        ) : null}
        {status === "done" ? "✓ Done" : null}
        {status === "left" ? leftText(set) : null}
      </p>
      {status === "left" ? <Left set={set} onSettle={onSettle} /> : null}
      {status === "done" ? <Unclear lines={set.leftover.filter(({ sure }) => !sure)} /> : null}
    </li>
  );
}

const DETAIL = "col-span-full col-start-2 pt-1.5 pb-1";

function Left({ set, onSettle }: Pick<RowProps, "onSettle"> & { set: CopySet }) {
  const drops = toDelete(set);
  const onlyLines = !set.keepIsGone && drops.length === 0;
  return (
    <div className={DETAIL}>
      <div className="font-mono text-2xs leading-relaxed text-text-2 wrap-anywhere">
        {drops.map(({ path }) => (
          <p key={path}>
            <PathText path={path} />
          </p>
        ))}
        <CodeLines lines={set.leftover.filter(({ sure }) => sure)} />
      </div>
      <TextLink
        onClick={() => onSettle(set, onlyLines ? "done" : "separate")}
        className="mt-1.5 text-sm"
      >
        {onlyLines ? "That’s fine as it is" : "Leave this set"}
      </TextLink>
    </div>
  );
}

function Unclear({ lines }: { lines: CodeLine[] }) {
  if (lines.length === 0) return null;
  const count = lines.length >= COUNTED ? `${COUNTED}+` : lines.length;
  return (
    <details className={DETAIL}>
      <summary className="cursor-pointer text-sm text-text-3 hover:text-text">
        {count} more {either(lines.length, "line names", "lines name")} this file. Pigmento can’t
        tell which copy
      </summary>
      <div className="mt-1 font-mono text-2xs leading-relaxed text-text-2 wrap-anywhere">
        <CodeLines lines={lines} />
      </div>
    </details>
  );
}

function CodeLines({ lines }: { lines: CodeLine[] }) {
  return lines.map(({ file, line, text }) => (
    <p key={`${file}:${line}`}>
      <PathText path={file} />:{line}
      <br />
      {text.slice(0, 140)}
    </p>
  ));
}

const countLines = (lines: { file: string; line: number }[]) =>
  new Set(lines.map(({ file, line }) => `${file}:${line}`)).size;

export function HandPanel({ tidying }: { tidying: Tidying }) {
  const { listed, brief, copied, reading, copy, readAgain } = tidying;
  const waiting = listed.filter(isUnfinished);
  const left = waiting.filter((set) => statusOf(set) === "left").length;
  const files = waiting.reduce((n, set) => n + toDelete(set).length, 0);
  const lines = countLines(waiting.flatMap(changesFor));
  const open = countLines(
    waiting.map(openLines).flatMap(({ likely, unclear }) => [...likely, ...unclear]),
  );
  const done = listed.filter((set) => statusOf(set) === "done").length;
  const merges = waiting.length + done;
  let text = "Your coding agent gets the files, the lines and what to check first.";
  if (left > 0) text = "The text below covers only what is left.";
  if (copied) {
    text =
      "Paste it into your coding agent, in the project’s folder. When the agent is done, check the code.";
  }
  let copyLabel = left > 0 ? "Copy what’s left" : "Copy for your agent";
  if (copied) copyLabel = "Copied";
  return (
    <>
      <PanelTitle>
        {left > 0
          ? `${upper(word(done))} of ${word(merges)} ${either(merges, "set is", "sets are")} done`
          : goText(files, lines, open).map((part) => (
              <Fragment key={part}>
                <span className="whitespace-nowrap">{part}</span>{" "}
              </Fragment>
            ))}
      </PanelTitle>
      <p className="flex-none px-5 pt-3 text-md text-pretty phone:px-6">{text}</p>
      <section
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the text scrolls, so the keyboard must reach it
        tabIndex={0}
        aria-label="Text for your agent"
        className="mx-5 mt-4.5 max-h-[40dvh] min-h-20 flex-1 overflow-auto bg-surface p-3 font-mono text-2xs leading-normal whitespace-pre-wrap wrap-anywhere select-text [scrollbar-color:var(--color-border)_transparent] [scrollbar-width:thin] phone:mx-6 phone:max-h-none"
      >
        {brief}
      </section>
      <Acts>
        <Act main={!copied} keyName={copied ? undefined : "↵"} onClick={copy}>
          {copyLabel}
        </Act>
        <Act
          main={copied}
          keyName={copied && !reading ? "↵" : undefined}
          disabled={reading}
          onClick={readAgain}
        >
          {reading ? "Reading the code…" : "Check the code"}
        </Act>
      </Acts>
    </>
  );
}
