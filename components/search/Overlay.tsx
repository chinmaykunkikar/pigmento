"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { INK_SIDE, type Ink, printInk } from "@/lib/search/ink";
import type { Inks } from "@/lib/search/useSearch";

export const STAGE =
  "relative isolate grid h-37.5 flex-none touch-none place-items-center overflow-hidden bg-surface phone:h-65 low:phone:h-56 short:phone:h-37.5";
const PRINT =
  "absolute top-2 left-[calc(50%-3.6875rem)] size-29.5 mix-blend-multiply phone:top-6.5 phone:left-[calc(50%-6.125rem)] phone:size-49 low:phone:top-4.5 low:phone:left-[calc(50%-5.375rem)] low:phone:size-43 short:phone:top-2 short:phone:left-[calc(50%-3.6875rem)] short:phone:size-29.5";
const STEPS: Record<string, number> = {
  ArrowRight: 20,
  ArrowUp: 20,
  ArrowLeft: -20,
  ArrowDown: -20,
};

type Pull = { x: number; y: number; vx: number; vy: number };
const REST: Pull = { x: 0, y: 0, vx: 0, vy: 0 };

function spring(pull: Pull, seconds: number): Pull {
  let { x, y, vx, vy } = pull;
  for (let half = 0; half < 2; half++) {
    vx += ((-x * 420 - vx * 27) * seconds) / 2;
    vy += ((-y * 420 - vy * 27) * seconds) / 2;
    x += (vx * seconds) / 2;
    y += (vy * seconds) / 2;
  }
  const still = Math.hypot(x, y) < 0.2 && Math.hypot(vx, vy) < 4;
  return still ? REST : { x, y, vx, vy };
}

function usePull(move: (pull: Pull) => void) {
  const pull = useRef(REST);
  const frame = useRef(0);
  const set = (next: Pull) => {
    pull.current = next;
    move(next);
  };
  const hold = (x: number, y: number) => {
    cancelAnimationFrame(frame.current);
    set({ ...REST, x, y });
  };
  const release = () => {
    cancelAnimationFrame(frame.current);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      set(REST);
      return;
    }
    let last = performance.now();
    const step = (now: number) => {
      const seconds = Math.min(0.02, Math.max(0.001, (now - last) / 1000));
      last = now;
      set(spring(pull.current, seconds));
      if (pull.current !== REST) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return { pull, hold, release };
}

function Print({
  ink,
  colour,
  ref,
}: {
  ink: Ink;
  colour: string;
  ref?: React.Ref<HTMLCanvasElement>;
}) {
  const own = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const style = getComputedStyle(document.documentElement);
    if (own.current) printInk(own.current, ink, style.getPropertyValue(colour).trim());
  }, [ink, colour]);
  return (
    <canvas
      ref={(node) => {
        own.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      }}
      width={INK_SIDE}
      height={INK_SIDE}
      aria-hidden
      className={PRINT}
    />
  );
}

export function Overlay({ inks, arrival }: { inks: Inks; arrival: "far" | "near" | null }) {
  const { mine, theirs } = inks;
  if (!theirs) {
    return (
      <div className={STAGE}>
        <Print ink={mine} colour="--color-yours" />
      </div>
    );
  }
  return <Pair mine={mine} theirs={theirs} arrival={arrival} />;
}

function Pair({
  mine,
  theirs,
  arrival,
}: {
  mine: Ink;
  theirs: Ink;
  arrival: "far" | "near" | null;
}) {
  const top = useRef<HTMLCanvasElement>(null);
  const under = useRef<HTMLCanvasElement>(null);
  const grip = useRef<{ x: number; y: number } | null>(null);
  const [apart, setApart] = useState(0);
  const [held, setHeld] = useState(false);
  const { pull, hold, release } = usePull(({ x, y }) => {
    if (top.current) top.current.style.transform = `translate3d(${x}px,${y}px,0)`;
  });

  useLayoutEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!arrival || calm || !theirs) return;
    const from = arrival === "far" ? -150 : -46;
    under.current?.animate(
      [
        { transform: `translate3d(${from}px,0,0)`, opacity: 0 },
        { opacity: 1, offset: 0.25 },
        { transform: "translate3d(5px,0,0)", offset: 0.62, easing: "ease-in-out" },
        { transform: "none", opacity: 1 },
      ],
      {
        duration: 420,
        delay: arrival === "far" ? 60 : 0,
        easing: "cubic-bezier(.3,.7,.2,1)",
        fill: "backwards",
      },
    );
  }, [arrival, theirs]);

  const letGo = () => {
    grip.current = null;
    setHeld(false);
    release();
  };

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Pull the two pictures apart"
      aria-valuemin={0}
      aria-valuemax={200}
      aria-valuenow={apart}
      aria-valuetext={apart > 0 ? `${apart} pixels apart` : "Lined up"}
      onPointerDown={(e) => {
        const { x, y } = pull.current;
        grip.current = { x: e.clientX - x, y: e.clientY - y };
        hold(x, y);
        setHeld(true);
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (grip.current) hold(e.clientX - grip.current.x, e.clientY - grip.current.y);
      }}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      onKeyDown={(e) => {
        const by = STEPS[e.key];
        if (!by) return;
        e.preventDefault();
        const next = Math.max(0, Math.min(200, apart + by));
        hold(next, 0);
        setApart(next);
      }}
      onBlur={() => {
        if (apart === 0) return;
        setApart(0);
        release();
      }}
      className={cn(
        STAGE,
        "cursor-grab focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-accent",
        held && "cursor-grabbing",
      )}
    >
      <Print ref={under} ink={theirs} colour="--color-theirs" />
      <Print ref={top} ink={mine} colour="--color-yours" />
      <small className="pointer-events-none absolute inset-x-0 bottom-1.5 text-center text-xs text-text-3 phone:bottom-2">
        Drag to pull them apart
      </small>
    </div>
  );
}
