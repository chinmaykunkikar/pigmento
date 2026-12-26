"use client";

import { type KeyboardEvent, useLayoutEffect, useRef, useState } from "react";
import type { PaletteColour } from "@/lib/colour/palette";
import type { Colours } from "@/lib/colour/useColours";
import { hoverText } from "@/lib/colour/wording";
import { ColourWall as Wall } from "@/lib/wall/colours";

const WAYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

type Props = { colours: Colours; say: (text: string) => void };

export function ColourWall({ colours: { book, project, lit, chosen, merges, pick }, say }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const wall = useRef<Wall | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const { colours, byHex } = book;

  useLayoutEffect(() => {
    if (!canvas.current) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const engine = new Wall(canvas.current, colours, calm);
    wall.current = engine;
    const watch = new ResizeObserver(() => engine.resize());
    watch.observe(canvas.current);
    return () => {
      watch.disconnect();
      engine.destroy();
      wall.current = null;
    };
  }, [colours]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new engine starts with everything lit
  useLayoutEffect(() => wall.current?.light(lit), [lit, colours]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new engine starts with nothing chosen
  useLayoutEffect(() => wall.current?.choose(chosen), [chosen, colours]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new engine starts with nothing merged
  useLayoutEffect(() => wall.current?.merge(merges), [merges, colours]);

  const point = (hex: string | null) => {
    wall.current?.point(hex);
    setHovered(hex);
  };
  const step = (event: KeyboardEvent) => {
    const way = WAYS[event.key];
    if (!way || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    const next = chosen ? wall.current?.beside(chosen, way) : wall.current?.at(4, 4);
    const colour = byHex.get(next ?? "");
    if (!colour) return;
    pick(colour.hex);
    say([colour.hex, colour.best, hoverText(colour)].filter(Boolean).join(", "));
  };

  return (
    <>
      {/* biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: arrow keys move between the drawn colours, so screen readers must pass them through */}
      <canvas
        ref={canvas}
        id="colour-wall"
        tabIndex={0}
        role="application"
        aria-label={`Every colour in ${project}. Arrow keys move from one to the next.`}
        onKeyDown={step}
        onPointerMove={({ pointerType, nativeEvent: { offsetX, offsetY } }) => {
          if (pointerType !== "touch") point(wall.current?.at(offsetX, offsetY) ?? null);
        }}
        onPointerLeave={() => point(null)}
        onClick={({ nativeEvent: { offsetX, offsetY } }) => {
          const hex = wall.current?.at(offsetX, offsetY);
          if (hex) pick(hex);
        }}
        className="absolute inset-x-0 top-0 h-full w-full cursor-pointer outline-0 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-accent phone:h-[calc(100%-2.25rem)]"
      />
      <HoverLine colour={byHex.get(hovered ?? "")} />
    </>
  );
}

function HoverLine({ colour }: { colour: PaletteColour | undefined }) {
  return (
    <p className="absolute inset-x-0 bottom-0 hidden h-9 items-center gap-3 border-t border-border bg-surface px-5 text-sm whitespace-nowrap text-text-3 phone:flex">
      {colour ? (
        <>
          <strong className="font-bold text-text">{colour.hex}</strong>
          {colour.best ? (
            <span className="min-w-0 truncate font-mono text-2xs text-text">{colour.best}</span>
          ) : null}
          <span className="ml-auto tabular-nums">{hoverText(colour)}</span>
        </>
      ) : (
        "Point at a colour for its name, click it to see where it’s used"
      )}
    </p>
  );
}
