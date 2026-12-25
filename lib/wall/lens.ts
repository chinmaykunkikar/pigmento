import { PAD, type WallLayout } from "./layout";

const GROWN = 43;
const FRAME = 1.16;
const REACH = 5;
const SHARPNESS = 2;

export type Lens = {
  on: boolean;
  index: number;
  x: number;
  y: number;
  toX: number;
  toY: number;
  grow: number;
  glide: boolean;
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
  return { on: false, index: -1, x: 0, y: 0, toX: 0, toY: 0, grow: 0, glide: false };
}

export function easeLens(
  lens: Lens,
  passed: number,
  calm: boolean,
): { lens: Lens; still: boolean } {
  const ease = (from: number, to: number, ms: number) =>
    calm || Math.abs(to - from) < 0.005 ? to : to + (from - to) * Math.exp(-passed / ms);
  const grown = lens.on ? 1 : 0;
  const next = {
    ...lens,
    grow: ease(lens.grow, grown, 45),
    x: lens.glide ? ease(lens.x, lens.toX, 40) : lens.toX,
    y: lens.glide ? ease(lens.y, lens.toY, 40) : lens.toY,
  };
  const still = next.grow === grown && next.x === next.toX && next.y === next.toY;
  return { lens: next, still };
}

export function clingTo(pointer: number, middle: number, step: number): number {
  const off = clamp((pointer - middle) / step, -0.5, 0.5);
  return middle + step * 4 * off ** 3;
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
  const extra = clamp(GROWN / layout.size - 1, 0.7, 1.8);
  const room = (layout.size * (1 + extra) * FRAME) / 2 + layout.size / 2 - step;
  const aside = clamp(room, 0, step * 0.48);
  const push = away < 1 ? smooth(away * 2 - 1) : clamp(1 - (away - 1) / 4, 0, 1) ** 2;
  const size = layout.size * (1 + extra * Math.exp(-((away / 0.55) ** 2)) * lens.grow);
  const out = away > 0 ? (aside * push * lens.grow) / Math.hypot(dx, dy) : 0;
  const edge = (size * (index === lens.index ? FRAME : 1)) / 2 + 2;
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
  for (const i of [...near.filter((n) => n !== lens.index), lens.index]) {
    if (i < 0) continue;
    const at = placeAround(layout, lens, i);
    const framed = i === lens.index || i === paint.marked;
    if (framed) {
      const box = at.size * FRAME;
      const corner = [at.x - box / 2, at.y - box / 2, box, box] as const;
      pen.globalAlpha = 1;
      pen.fillStyle = paper;
      pen.fillRect(...corner);
      pen.globalAlpha = i === lens.index ? lens.grow : 1;
      pen.strokeStyle = ink;
      pen.lineWidth = 2;
      pen.strokeRect(...corner);
    }
    pen.globalAlpha = paint.faded(i) && !framed ? 0.13 : 1;
    paint.stamp(pen, i, at);
  }
  pen.globalAlpha = 1;
}
