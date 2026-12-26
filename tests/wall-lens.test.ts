import { describe, expect, it } from "vitest";
import type { Item } from "@/lib/search/stock";
import { layOutWall } from "@/lib/wall/layout";
import { aimLens, easeLens, type Lens, paintLens, placeAround, restingLens } from "@/lib/wall/lens";

const FRAME_MS = 1000 / 60;
const items = Array.from({ length: 400 }, (_, index) => ({
  index,
  across: index % 20,
  down: Math.floor(index / 20),
})) as Item[];
const layout = layOutWall(items, 700, 700);
const middle = layout.at[layout.columns * 9 + 9] as number;
const beside = layout.at[layout.columns * 9 + 10] as number;

function run(lens: Lens, calm = false): Lens[] {
  const seen: Lens[] = [];
  let now = { lens, still: false };
  while (!now.still && seen.length < 200) {
    now = easeLens(now.lens, FRAME_MS, calm);
    seen.push(now.lens);
  }
  return seen;
}

function restOn(index: number): Lens {
  return run(aimLens(layout, restingLens(), index)).at(-1) as Lens;
}

describe("the frame on the wall", () => {
  it("keeps its size and glides when the pointer crosses to the next icon", () => {
    const from = restOn(middle);
    const seen = run(aimLens(layout, from, beside));
    const steps = seen.map((lens, n) => lens.x - (seen[n - 1] ?? from).x);
    expect(seen.every((lens) => lens.grow === 1)).toBe(true);
    expect(steps.every((step) => step >= 0)).toBe(true);
    expect(Math.max(...steps)).toBeLessThan(layout.stepX * 0.4);
    expect(seen.length * FRAME_MS).toBeLessThan(420);
  });

  it("never swells two icons by more than one icon's worth", () => {
    for (const { swell } of run(aimLens(layout, restOn(middle), beside))) {
      expect([...swell.values()].reduce((sum, grown) => sum + grown, 0)).toBeLessThanOrEqual(1.01);
    }
  });

  it("lands on the new icon and puts the old one back to size", () => {
    const last = run(aimLens(layout, restOn(middle), beside)).at(-1) as Lens;
    expect([last.x, last.y]).toEqual([last.toX, last.toY]);
    expect([...last.swell]).toEqual([[beside, 1]]);
    expect(placeAround(layout, last, middle).size).toBe(layout.size);
    expect(placeAround(layout, last, beside).size).toBeGreaterThan(layout.size * 1.6);
  });

  it("appears where the pointer is instead of flying in, and leaves nothing behind", () => {
    const first = easeLens(aimLens(layout, restingLens(), beside), FRAME_MS, false).lens;
    expect(first.x).toBe(first.toX);
    const gone = run({ ...restOn(middle), on: false, index: -1 }).at(-1) as Lens;
    expect([gone.grow, gone.swell.size]).toEqual([0, 0]);
  });

  it("changes in one step with reduced motion", () => {
    const seen = run(aimLens(layout, restOn(middle), beside), true);
    expect(seen).toHaveLength(1);
    expect(seen[0]?.x).toBe(seen[0]?.toX);
  });

  it("draws dimmed icons solid before fading them, so two-layer icons keep both layers", () => {
    const pen = new Proxy({ globalAlpha: 1 } as Record<string, unknown>, {
      get: (state, name) => state[name as string] ?? (() => undefined),
    });
    const canvas = { width: 800, height: 800, style: {}, getContext: () => pen };
    const seen: unknown[] = [];
    paintLens(layout, restOn(middle), {
      canvas: canvas as unknown as HTMLCanvasElement,
      scrolled: 0,
      ink: "black",
      paper: "white",
      marked: null,
      faded: () => true,
      stamp: () => seen.push(pen.globalAlpha),
    });
    expect(seen.length).toBeGreaterThan(50);
    expect(new Set(seen)).toEqual(new Set([1]));
  });
});
