import { useEffect, useRef, useState } from "react";
import type { Stocks } from "@/lib/search/stock";
import { plural } from "@/lib/search/wording";
import { isMerged, isOpen } from "@/lib/tidy/round";
import { type CopySet, statusOf } from "@/lib/tidy/status";
import { either } from "@/lib/tidy/wording";
import { type ClosingTile, createClosingWall, drawResult } from "@/lib/wall/closing";
import type { Thumbs } from "@/lib/wall/thumbs";
import { Act, Acts } from "./parts";

function tilesFrom({ icon, picture }: Stocks, sets: CopySet[]): ClosingTile[] {
  const items = [...icon.items, ...picture.items];
  const at = new Map(items.map((item) => [item.path, item]));
  const gone = sets.flatMap(({ decision, gone: paths }): ClosingTile[] => {
    const keep = at.get(decision?.keep ?? "");
    if (!keep) return [];
    return paths.map((path) => ({ path, thumb: keep.id, pale: keep.pale, goesTo: keep.path }));
  });
  const paths = new Set(gone.map(({ path }) => path));
  const left = items
    .filter(({ path }) => !paths.has(path))
    .map(({ path, id, pale }): ClosingTile => ({ path, thumb: id, pale, goesTo: null }));
  return [...left, ...gone].sort((a, b) => (a.path < b.path ? -1 : 1));
}

type Props = {
  project: string;
  stocks: Stocks;
  sets: CopySet[];
  thumbs: Thumbs;
  say: (text: string) => void;
  onCarryOn: () => void;
};

export function Ending({ project, stocks, sets, thumbs, say, onCarryOn }: Props) {
  const [tiles] = useState(() => tilesFrom(stocks, sets));
  const [pictures] = useState(thumbs);
  const [count, setCount] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const fewer = tiles.filter(({ goesTo }) => goesTo !== null).length;
  const now = tiles.length - fewer;

  const save = async () => {
    const blob = await drawResult(pictures, tiles, project);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const download = `${project}-${fewer}-fewer-images.png`;
    Object.assign(document.createElement("a"), { href: url, download }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    say("Picture saved");
  };

  useEffect(() => {
    if (!canvas.current) return;
    const wall = createClosingWall(canvas.current, pictures, tiles);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm || fewer === 0) {
      wall.still();
      setCount(fewer);
    } else {
      wall.close(setCount);
    }
    let first = true;
    const watch = new ResizeObserver(() => {
      if (!first) {
        wall.still();
        setCount(fewer);
      }
      first = false;
    });
    watch.observe(canvas.current);
    return () => {
      watch.disconnect();
      wall.stop();
    };
  }, [pictures, tiles, fewer]);

  useEffect(() => {
    if (fewer > 0) say(`${plural(fewer, "fewer image")}. ${now} are left.`);
  }, [fewer, now, say]);

  const open = sets.filter(isOpen).length;
  return (
    <>
      <main className="relative h-[60dvh] bg-surface phone:h-auto phone:min-h-0">
        <canvas
          ref={canvas}
          role="img"
          aria-label={`The ${plural(now, "image")} in ${project}`}
          className="absolute inset-0 size-full"
        />
      </main>
      <aside className="flex min-h-0 flex-col overflow-auto border-t border-border bg-sunken phone:border-t-0 phone:border-l">
        <Result fewer={fewer} now={now} count={count} sets={sets} />
        <Acts>
          {fewer > 0 ? (
            <Act main keyName="↵" onClick={save}>
              Save as a picture
            </Act>
          ) : null}
          {open > 0 ? (
            <Act main={fewer === 0} onClick={onCarryOn}>
              Go through the other {open.toLocaleString("en")}
            </Act>
          ) : null}
        </Acts>
      </aside>
    </>
  );
}

type ResultProps = { fewer: number; now: number; count: number; sets: CopySet[] };

function headline(fewer: number, count: number, open: number) {
  if (fewer > 0) {
    return {
      number: count,
      label: either(fewer, "fewer image", "fewer images"),
      text: "Pigmento read the code again. The copies are gone.",
    };
  }
  return {
    number: open,
    label: open > 0 ? either(open, "set still open", "sets still open") : "sets of copies left",
    text:
      open > 0
        ? "Nothing was merged. The sets you left separate stay as they are."
        : "You have settled every set of copies in this project.",
  };
}

function Result({ fewer, now, count, sets }: ResultProps) {
  const { number, label, text } = headline(fewer, count, sets.filter(isOpen).length);
  const separate = sets.filter((set) => statusOf(set) === "separate").length;
  const unclear = new Set(
    sets
      .filter((set) => statusOf(set) === "done")
      .flatMap(({ leftover }) => leftover.filter(({ sure }) => !sure))
      .map(({ file, line }) => `${file}:${line}`),
  ).size;
  const rows: [string, number][] = [
    ["Images before", now + fewer],
    ["Images now", now],
    ["Sets merged", sets.filter(isMerged).length],
    ["Separate on purpose", separate],
  ];
  return (
    <>
      <h1 tabIndex={-1} className="px-5 pt-8 font-bold outline-none phone:px-6">
        <span className="-ml-1.25 block text-count tabular-nums">
          {number.toLocaleString("en")}
        </span>
        <span className="mt-3.5 block text-hero-xs">{label}</span>
      </h1>
      <p className="px-5 pt-5.5 text-md text-pretty phone:px-6">{text}</p>
      <dl className="mx-5 mt-6.5 border-t border-border tabular-nums phone:mx-6">
        {(fewer > 0 ? rows : rows.slice(3)).map(([name, value]) => (
          <div key={name} className="flex justify-between gap-4 border-b border-border pt-2.5 pb-3">
            <dt>{name}</dt>
            <dd className="font-bold">{value.toLocaleString("en")}</dd>
          </div>
        ))}
      </dl>
      {unclear > 0 ? (
        <p className="px-5 pt-4 text-sm text-pretty text-text-3 phone:px-6">
          Pigmento couldn’t tell which copy{" "}
          {plural(unclear, "other line means", "other lines mean")}. Your agent was asked to check{" "}
          {either(unclear, "it", "them")}.
        </p>
      ) : null}
    </>
  );
}
