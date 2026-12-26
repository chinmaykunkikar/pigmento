import { PAD, type WallLayout } from "./layout";

const GROWN = 43;
const FRAME = 1.16;
const REACH = 5;
const SHARPNESS = 2;
const PULL = 0.05;
const SETTLE = 55;
const STRETCH = 0.2;
const MOST_STRETCH = 0.16;

export type Lens = {
  on: boolean;
  index: number;
  x: number;
  y: number;
  speedX: number;
  speedY: number;
  toX: number;
  toY: number;
  grow: number;
  swell: Map<number, number>;
};

export type Placed = { x: number; y: number; size: number };

export function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

function smooth(value: number): number {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}

export function restingLens(): Lens {
  return {
    on: false,
    index: -1,
    x: 0,
    y: 0,
    speedX: 0,
    speedY: 0,
    toX: 0,
    toY: 0,
    grow: 0,
    swell: new Map(),
  };
}

function ease(from: number, to: number, passed: number): number {
  const next = to + (from - to) * Math.exp(-passed / SETTLE);
  return Math.abs(next - to) < 0.005 ? to : next;
}

function glide(from: number, speed: number, to: number, passed: number): [number, number] {
  const off = from - to;
  const drive = speed + PULL * off;
  const left = Math.exp(-PULL * passed);
  const next = to + (off + drive * passed) * left;
  const slowed = (speed - PULL * drive * passed) * left;
  return Math.abs(next - to) < 0.05 && Math.abs(slowed) < 0.005 ? [to, 0] : [next, slowed];
}

function easeSwell({ swell, index }: Lens, passed: number): Map<number, number> {
  const touched = index < 0 ? [...swell.keys()] : [...new Set([...swell.keys(), index])];
  return new Map(
    touched
      .map((i): [number, number] => [i, ease(swell.get(i) ?? 0, i === index ? 1 : 0, passed)])
      .filter(([, grown]) => grown > 0),
  );
}

function settled(lens: Lens): Lens {
  const swell = new Map(lens.on ? [[lens.index, 1]] : []);
  return {
    ...lens,
    x: lens.toX,
    y: lens.toY,
    speedX: 0,
    speedY: 0,
    grow: lens.on ? 1 : 0,
    swell,
  };
}

function isStill(lens: Lens): boolean {
  return (
    lens.x === lens.toX &&
    lens.y === lens.toY &&
    lens.grow === (lens.on ? 1 : 0) &&
    [...lens.swell].every(([index, grown]) => index === lens.index && grown === 1)
  );
}

export function easeLens(
  lens: Lens,
  passed: number,
  calm: boolean,
): { lens: Lens; still: boolean } {
  if (calm) return { lens: settled(lens), still: true };
  const [x, speedX] = glide(lens.x, lens.speedX, lens.toX, passed);
  const [y, speedY] = glide(lens.y, lens.speedY, lens.toY, passed);
  const grow = ease(lens.grow, lens.on ? 1 : 0, passed);
  const next = { ...lens, x, y, speedX, speedY, grow, swell: easeSwell(lens, passed) };
  return { lens: next, still: isStill(next) };
}

export function aimLens(layout: WallLayout, lens: Lens, index: number): Lens {
  const edge = (layout.size * (1 + extraOf(layout)) * FRAME) / 2 + 2;
  const toX = clamp(layout.x[index] ?? 0, edge, layout.width - edge);
  const toY = clamp(layout.y[index] ?? 0, edge, layout.height - edge);
  const from = lens.grow > 0 ? lens : { ...lens, x: toX, y: toY, speedX: 0, speedY: 0 };
  return { ...from, on: true, index, toX, toY };
}

function extraOf(layout: WallLayout): number {
  return clamp(GROWN / layout.size - 1, 0.7, 1.8);
}

export function lensReach({ stepX, stepY }: WallLayout): number {
  return Math.min(stepX, stepY) * REACH;
}

export function placeAround(layout: WallLayout, lens: Lens, index: number): Placed {
  const x = layout.x[index] ?? 0;
  const y = layout.y[index] ?? 0;
  const step = Math.min(layout.stepX, layout.stepY);
  const [dx, dy] = [x - lens.x, y - lens.y];
  const away = Math.max(Math.abs(dx), Math.abs(dy)) / step;
  if (away >= REACH) return { x, y, size: layout.size };
  const extra = extraOf(layout);
  const room = (layout.size * (1 + extra) * FRAME) / 2 + layout.size / 2 - step;
  const aside = clamp(room, 0, step * 0.48);
  const push = away < 1 ? smooth(away * 2 - 1) : clamp(1 - (away - 1) / 4, 0, 1) ** 2;
  const swell = (lens.swell.get(index) ?? 0) * (1 - away / REACH);
  const size = layout.size * (1 + extra * swell);
  const out = away > 0 ? (aside * push * lens.grow) / Math.hypot(dx, dy) : 0;
  const edge = (size * (1 + (FRAME - 1) * swell)) / 2 + 2;
  return {
    x: clamp(x + dx * out, edge, layout.width - edge),
    y: clamp(y + dy * out, edge, layout.height - edge),
    size,
  };
}

function nearby(layout: WallLayout, lens: Lens): number[] {
  const reach = lensReach(layout);
  const first = Math.max(0, Math.floor((lens.x - reach - PAD) / layout.stepX));
  const last = Math.min(layout.columns - 1, Math.floor((lens.x + reach - PAD) / layout.stepX));
  const top = Math.max(0, Math.floor((lens.y - reach - PAD) / layout.stepY));
  const bottom = Math.floor((lens.y + reach - PAD) / layout.stepY);
  const out: number[] = [];
  for (let row = top; row <= bottom; row++) {
    for (let column = first; column <= last; column++) {
      const index = layout.at[row * layout.columns + column] ?? -1;
      if (index >= 0) out.push(index);
    }
  }
  return out;
}

export type LensPaint = {
  canvas: HTMLCanvasElement;
  scrolled: number;
  ink: string;
  paper: string;
  marked: number | null;
  faded: (index: number) => boolean;
  stamp: (pen: CanvasRenderingContext2D, index: number, at: Placed) => void;
};

export function sizeLens(canvas: HTMLCanvasElement, layout: WallLayout): void {
  const half = Math.ceil(lensReach(layout) + Math.min(layout.stepX, layout.stepY));
  canvas.width = half * 2 * SHARPNESS;
  canvas.height = half * 2 * SHARPNESS;
  canvas.style.width = `${half * 2}px`;
  canvas.style.height = `${half * 2}px`;
}

export function paintLens(layout: WallLayout, lens: Lens, paint: LensPaint): void {
  const { canvas, ink, paper } = paint;
  const pen = canvas.getContext("2d");
  if (!pen) return;
  const half = canvas.width / 2 / SHARPNESS;
  const left = Math.round(lens.x) - half;
  const top = Math.round(lens.y) - half;
  canvas.style.transform = `translate(${left}px,${top - paint.scrolled}px)`;
  pen.setTransform(SHARPNESS, 0, 0, SHARPNESS, -left * SHARPNESS, -top * SHARPNESS);
  pen.imageSmoothingQuality = "high";
  pen.clearRect(left, top, half * 2, half * 2);

  const near = nearby(layout, lens);
  pen.fillStyle = paper;
  for (const i of near) {
    const x = (layout.x[i] ?? 0) - layout.stepX / 2 - 2;
    const y = (layout.y[i] ?? 0) - layout.stepY / 2 - 2;
    pen.fillRect(x, y, layout.stepX + 4, layout.stepY + 4);
  }
  const swellOf = (i: number) => lens.swell.get(i) ?? 0;
  for (const i of near.sort((a, b) => swellOf(a) - swellOf(b))) {
    const at = placeAround(layout, lens, i);
    const marked = i === paint.marked;
    if (marked) frame(pen, ink, at, [at.size * FRAME, at.size * FRAME]);
    paint.stamp(pen, i, at);
    if (paint.faded(i) && !marked) veil(pen, paper, at, 0.87 * (1 - swellOf(i)));
  }
  pen.globalAlpha = lens.grow;
  frame(pen, ink, lens, frameSides(layout, lens));
  pen.globalAlpha = 1;
}

function veil(
  pen: CanvasRenderingContext2D,
  paper: string,
  { x, y, size }: Placed,
  strength: number,
): void {
  const side = size + 2;
  pen.globalAlpha = strength;
  pen.fillStyle = paper;
  pen.fillRect(x - side / 2, y - side / 2, side, side);
  pen.globalAlpha = 1;
}

function frameSides(layout: WallLayout, lens: Lens): [number, number] {
  const side = layout.size * (1 + extraOf(layout) * lens.grow) * FRAME;
  const across = Math.min(MOST_STRETCH, Math.abs(lens.speedX) * STRETCH);
  const down = Math.min(MOST_STRETCH, Math.abs(lens.speedY) * STRETCH);
  return [side * (1 + across - down / 2), side * (1 + down - across / 2)];
}

function frame(
  pen: CanvasRenderingContext2D,
  ink: string,
  { x, y }: { x: number; y: number },
  [width, height]: [number, number],
): void {
  pen.strokeStyle = ink;
  pen.lineWidth = 2;
  pen.strokeRect(x - width / 2, y - height / 2, width, height);
}
