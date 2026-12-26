import { type ReactNode, type UIEvent, useState } from "react";
import { cn } from "@/lib/cn";
import { fileName, isSolidInLight, written } from "@/lib/colour/book";
import type { CodePlace, PaletteColour } from "@/lib/colour/palette";
import type { Colours } from "@/lib/colour/useColours";
import { lookOf, readsBetterInBlack } from "@/lib/colour/value";
import { ROLES, usesText } from "@/lib/colour/wording";
import { plural } from "@/lib/search/wording";
import { Act, TextLink } from "../tidy/parts";

const isPale = (hex: string) => lookOf(hex).lightness > 0.9;

export function Badge({ sure, children }: { sure?: boolean; children: string }) {
  return (
    <p
      className={cn(
        "mt-5 -mb-2.5 inline-block px-2 pt-0.5 pb-1 text-sm font-bold",
        sure ? "bg-accent text-on-accent" : "bg-sunken-2",
      )}
    >
      {children}
    </p>
  );
}

type BodyProps = { onScroll?: (event: UIEvent) => void; children: ReactNode };

export function Body({ onScroll, children }: BodyProps) {
  return (
    <div
      data-body
      onScroll={onScroll}
      className="min-h-0 flex-1 overflow-auto px-5 pb-6 [scrollbar-color:var(--color-border)_transparent] [scrollbar-width:thin] phone:px-6"
    >
      {children}
    </div>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return (
    <h1
      tabIndex={-1}
      className="pt-5.5 text-3xl font-bold text-balance wrap-anywhere outline-none [&_code]:font-mono [&_code]:text-xl"
    >
      {children}
    </h1>
  );
}

export function Heading({ children }: { children: ReactNode }) {
  return <h2 className="pt-6 pb-1.5 text-base font-bold">{children}</h2>;
}

export function Marked({ text, part }: { text: string; part: string | null | undefined }) {
  const at = part ? text.indexOf(part) : -1;
  if (!part || at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark className="bg-transparent text-inherit underline decoration-border-2 decoration-2 underline-offset-3">
        {part}
      </mark>
      {text.slice(at + part.length)}
    </>
  );
}

export function About({ children, name }: { children: string; name?: string | null }) {
  const at = name ? children.indexOf(name) : -1;
  return (
    <p className="pt-3 text-base text-pretty wrap-anywhere">
      {name && at >= 0 ? (
        <>
          {children.slice(0, at)}
          <code className="inline-block max-w-full font-mono text-xs">{name}</code>
          {children.slice(at + name.length)}
        </>
      ) : (
        children
      )}
    </p>
  );
}

type Side = { hex: string; label: string };

export function Swatch({ sides }: { sides: Side[] }) {
  const share = 100 / sides.length;
  return (
    <div
      className={cn(
        "relative flex h-24 flex-none phone:h-42 low:phone:h-30",
        sides.some(({ hex }) => isPale(hex)) && "border-b border-border",
      )}
    >
      <svg aria-hidden="true" shapeRendering="crispEdges" className="absolute inset-0 size-full">
        {sides.map(({ hex, label }, i) => (
          <rect key={label} x={`${i * share}%`} width="100%" height="100%" fill={hex} />
        ))}
      </svg>
      {sides.map(({ hex, label }) => (
        <span
          key={label}
          className={cn(
            "relative flex-1 self-end px-3.5 pb-2.5 font-mono text-2xs first-of-type:pl-5 phone:first-of-type:pl-6",
            readsBetterInBlack(hex) ? "text-black" : "text-white",
          )}
        >
          {label}
        </span>
      ))}
    </div>
  );
}

type PairProps = { hexes: string[]; small?: boolean; faded?: boolean };

export function Pair({ hexes, small, faded }: PairProps) {
  const share = 100 / hexes.length;
  let size = hexes.length > 1 ? "h-11 w-20" : "size-11";
  if (small) size = "size-5";
  return (
    <svg
      aria-hidden="true"
      shapeRendering="crispEdges"
      className={cn(
        "flex-none",
        size,
        faded && "opacity-45",
        hexes.some(isPale) && "outline -outline-offset-1 outline-border",
      )}
    >
      {hexes.map((hex, i) => (
        <rect
          // biome-ignore lint/suspicious/noArrayIndexKey: the two sides never reorder
          key={i}
          x={`${i * share}%`}
          width="100%"
          height="100%"
          fill={hex}
        />
      ))}
    </svg>
  );
}

const isPlain = ({ family }: PaletteColour) => ["black", "grey", "white"].includes(family);

function inRainbowOrder(a: PaletteColour, b: PaletteColour): number {
  if (isPlain(a) !== isPlain(b)) return isPlain(a) ? -1 : 1;
  return isPlain(a) ? a.lightness - b.lightness : a.hue - b.hue;
}

export function Ribbon({ colours }: { colours: PaletteColour[] }) {
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${colours.length} 1`}
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      className="col-span-full mt-2 h-2 w-full low:mt-1"
    >
      {[...colours].sort(inRainbowOrder).map(({ hex }, i) => (
        <rect key={hex} x={i} width={2} height={1} fill={hex} />
      ))}
    </svg>
  );
}

type CopyActProps = {
  colours: Colours;
  text: string;
  called?: string;
  main?: boolean;
  children: string;
};

export function CopyAct({ colours, text, called, main = false, children }: CopyActProps) {
  const { copied, copy } = colours;
  const done = copied?.text === text ? copied.done : null;
  return (
    <Act main={main} keyName={main ? "↵" : undefined} onClick={() => copy(text, called)}>
      <span className="inline-grid *:[grid-area:1/1]">
        <span className={cn(done && "invisible")}>{children}</span>
        {done ? <span>{done}</span> : null}
      </span>
    </Act>
  );
}

const NAMES = "grid grid-cols-[auto_1fr_auto] gap-x-3.5 border-t border-border";
const NAME_ROW =
  "group col-span-full grid cursor-pointer grid-cols-subgrid items-center border-b border-border pt-1.5 pb-2 text-left text-sm";

type NameRowProps = { lead: ReactNode; name: string; note: string; onClick: () => void };

export function NameRow({ lead, name, note, onClick }: NameRowProps) {
  return (
    <button type="button" onClick={onClick} className={NAME_ROW}>
      <span className="text-text-3">{lead}</span>
      <code className="font-mono text-2xs wrap-anywhere group-hover:underline group-hover:underline-offset-3">
        {name}
      </code>
      <span className="text-right text-xs whitespace-nowrap text-text-3 tabular-nums">{note}</span>
    </button>
  );
}

export function NameRows({ children }: { children: ReactNode }) {
  return <div className={NAMES}>{children}</div>;
}

const MOST_NAMES = 4;

export function WhichName({ colours, colour }: { colours: Colours; colour: PaletteColour }) {
  const { copied, copy } = colours;
  const noteFor = (name: string, note: string) =>
    copied?.text === written(name) ? copied.done : note;
  const rowFor = (name: string, lead: string, note: string) => (
    <NameRow
      key={`${lead} ${name}`}
      lead={lead}
      name={name}
      note={noteFor(name, note)}
      onClick={() => copy(written(name))}
    />
  );
  if (colour.byRole.length > 0) {
    return (
      <>
        <Heading>
          Which name to use <span className="font-medium text-text-3">and how often it is</span>
        </Heading>
        <NameRows>
          {colour.byRole.map(({ role, name, uses }) =>
            rowFor(name, ROLES[role] ?? "", uses.toLocaleString("en")),
          )}
        </NameRows>
      </>
    );
  }
  const names = colour.names.filter(isSolidInLight).slice(0, MOST_NAMES);
  if (names.length === 0) return null;
  return (
    <>
      <Heading>{names.length === 1 ? "Its name" : "Its names"}</Heading>
      <NameRows>{names.map(({ name, uses }) => rowFor(name, "", usesText(uses)))}</NameRows>
    </>
  );
}

const FIRST_PLACES = 4;
const MORE_PLACES = 48;

type PlacesProps = { places: (CodePlace & { raw: string })[] };

export function Places({ places }: PlacesProps) {
  const [shown, setShown] = useState(FIRST_PLACES);
  const more = Math.min(MORE_PLACES, places.length - shown);
  return (
    <>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
        {places.slice(0, shown).map(({ file, line, code, raw }, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: one line can hold the same colour twice
          <li key={`${file}:${line} ${i}`}>
            <p title={`${file}:${line}`} className="flex gap-2 text-xs whitespace-nowrap">
              <strong className="font-semibold">
                {fileName(file)}:{line}
              </strong>
              <span className="min-w-0 truncate text-text-3">
                {file.slice(0, Math.max(0, file.lastIndexOf("/")))}
              </span>
            </p>
            <code className="mt-0.5 block bg-surface px-2.5 py-1.5 font-mono text-2xs leading-normal wrap-anywhere">
              <Marked text={code} part={raw} />
            </code>
          </li>
        ))}
      </ul>
      {more > 0 ? (
        <TextLink onClick={() => setShown(shown + MORE_PLACES)} className="mt-2.5 text-sm">
          Show {plural(more, "more place")}
        </TextLink>
      ) : null}
    </>
  );
}

type RowProps = {
  hexes: string[];
  title: ReactNode;
  note: string;
  onOpen?: () => void;
  tick?: { on: boolean; label: string; onChange: () => void };
};

export function Row({ hexes, title, note, onOpen, tick }: RowProps) {
  const isOff = tick?.on === false;
  const inside = (
    <>
      {hexes.length > 0 ? <Pair hexes={hexes} faded={isOff} /> : null}
      <span className="min-w-0">
        <code className="block font-mono text-xs leading-normal wrap-anywhere group-hover:underline group-hover:underline-offset-3">
          {title}
        </code>
        <small className="block truncate text-xs text-text-3">{note}</small>
      </span>
    </>
  );
  const layout = "flex min-w-0 flex-1 items-center gap-3 py-2 text-left";
  return (
    <li className="flex items-center gap-3 border-b border-border">
      {onOpen ? (
        <button type="button" onClick={onOpen} className={cn(layout, "group cursor-pointer")}>
          {inside}
        </button>
      ) : (
        <span className={layout}>{inside}</span>
      )}
      {tick ? (
        <label className="grid h-11 w-7 flex-none cursor-pointer place-items-center">
          <input
            type="checkbox"
            checked={tick.on}
            onChange={tick.onChange}
            aria-label={tick.label}
            className="size-4.5 cursor-pointer accent-accent"
          />
        </label>
      ) : null}
    </li>
  );
}

export function Rows({ children }: { children: ReactNode }) {
  return <ul className="mt-4.5 border-t border-border">{children}</ul>;
}
