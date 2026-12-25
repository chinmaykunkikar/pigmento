import type { Raster } from "./raster";

const SIDE = 48;
const COARSE = 20;
const SCALES = [1, 0.92, 0.84, 0.76, 0.68, 0.6, 0.52];
const FLAT = 1;
const FINER = [-0.04, -0.02, 0, 0.02, 0.04];
const LEAST_SHARE = 0.35;
const WORTH_A_LOOK = 0.6;
const CLOSER_LOOKS = 60;

export type Scene = { width: number; height: number; grey: Float32Array };

function resample({ width, height, grey }: Scene, toWidth: number, toHeight: number): Scene {
  const out = new Float32Array(toWidth * toHeight);
  for (let y = 0; y < toHeight; y++) {
    const top = (y * height) / toHeight;
    const bottom = ((y + 1) * height) / toHeight;
    for (let x = 0; x < toWidth; x++) {
      const left = (x * width) / toWidth;
      const right = ((x + 1) * width) / toWidth;
      let sum = 0;
      let weight = 0;
      for (let v = Math.floor(top); v < bottom && v < height; v++) {
        const tall = Math.min(bottom, v + 1) - Math.max(top, v);
        for (let u = Math.floor(left); u < right && u < width; u++) {
          const share = tall * (Math.min(right, u + 1) - Math.max(left, u));
          sum += (grey[v * width + u] as number) * share;
          weight += share;
        }
      }
      out[y * toWidth + x] = weight > 0 ? sum / weight : 0;
    }
  }
  return { width: toWidth, height: toHeight, grey: out };
}

function fitted(scene: Scene, longest: number): Scene {
  const scale = longest / Math.max(scene.width, scene.height);
  return resample(
    scene,
    Math.max(3, Math.round(scene.width * scale)),
    Math.max(3, Math.round(scene.height * scale)),
  );
}

function softened({ width, height, grey }: Scene): Scene {
  const at = (x: number, y: number) =>
    grey[Math.max(0, Math.min(height - 1, y)) * width + Math.max(0, Math.min(width - 1, x))] ?? 0;
  const out = grey.map((v, i) => {
    const x = i % width;
    const y = Math.floor(i / width);
    const sides = at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1);
    const corners = at(x - 1, y - 1) + at(x + 1, y - 1) + at(x - 1, y + 1) + at(x + 1, y + 1);
    return (v * 4 + sides * 2 + corners) / 16;
  });
  return { width, height, grey: out };
}

function spread(values: Float32Array): number {
  let sum = 0;
  let squares = 0;
  for (const v of values) {
    sum += v;
    squares += v * v;
  }
  return Math.sqrt(Math.max(0, squares / values.length - (sum / values.length) ** 2));
}

function withoutUnevenEdge(room: number, share: number): number {
  return share === 1 ? room : Math.max(1, Math.round(room * share) - 2);
}

export function sceneOf(
  raster: Raster,
  width: number,
  height: number,
  paper: number,
): Scene | null {
  const longest = Math.max(width, height);
  const w = withoutUnevenEdge(raster.width, width / longest);
  const h = withoutUnevenEdge(raster.height, height / longest);
  const left = Math.floor((raster.width - w) / 2);
  const top = Math.floor((raster.height - h) / 2);
  const grey = new Float32Array(w * h);
  for (let i = 0; i < grey.length; i++) {
    const at = ((top + Math.floor(i / w)) * raster.width + left + (i % w)) * 4;
    const cover = (raster.px[at + 3] ?? 0) / 255;
    const light =
      (raster.px[at] ?? 0) * 0.3 +
      (raster.px[at + 1] ?? 0) * 0.59 +
      (raster.px[at + 2] ?? 0) * 0.11;
    grey[i] = light * cover + paper * (1 - cover);
  }
  const small = fitted({ width: w, height: h, grey }, SIDE);
  return spread(small.grey) < FLAT ? null : small;
}

function bestOverlap(big: Scene, small: Scene): number {
  const count = small.grey.length;
  let mean = 0;
  for (const v of small.grey) mean += v / count;
  let own = 0;
  const centred = small.grey.map((v) => v - mean);
  for (const v of centred) own += v * v;
  if (own === 0) return 0;
  let best = 0;
  for (let top = 0; top <= big.height - small.height; top++) {
    for (let left = 0; left <= big.width - small.width; left++) {
      let sum = 0;
      let squares = 0;
      let cross = 0;
      for (let y = 0; y < small.height; y++) {
        const from = (top + y) * big.width + left;
        for (let x = 0; x < small.width; x++) {
          const v = big.grey[from + x] as number;
          sum += v;
          squares += v * v;
          cross += v * (centred[y * small.width + x] as number);
        }
      }
      const theirs = squares - (sum * sum) / count;
      if (theirs > 0) best = Math.max(best, cross / Math.sqrt(theirs * own));
    }
  }
  return best;
}

function edges({ width, height, grey }: Scene): Scene {
  const out = new Float32Array((width - 2) * (height - 2));
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const at = y * width + x;
      const around =
        (grey[at - 1] as number) +
        (grey[at + 1] as number) +
        (grey[at - width] as number) +
        (grey[at + width] as number);
      out[(y - 1) * (width - 2) + x - 1] = (grey[at] as number) - around / 4;
    }
  }
  return { width: width - 2, height: height - 2, grey: out };
}

type Sized = { whole: Scene; parts: { scale: number; part: Scene }[] };
type Fit = { score: number; whole: Scene; part: Scene; scale: number };

const roughSizes = new WeakMap<Scene, Sized>();

function partsAt(scene: Scene, side: number, scales: number[]): Sized["parts"] {
  return scales.map((scale) => ({ scale, part: softened(fitted(scene, side * scale)) }));
}

function roughly(scene: Scene): Sized {
  const known = roughSizes.get(scene);
  if (known) return known;
  const sized = {
    whole: softened(fitted(scene, COARSE)),
    parts: partsAt(scene, COARSE, SCALES),
  };
  roughSizes.set(scene, sized);
  return sized;
}

function fitsInside(whole: Scene, parts: Sized["parts"]): Fit[] {
  return parts
    .filter(({ part }) => {
      const share = part.grey.length / whole.grey.length;
      return part.width <= whole.width && part.height <= whole.height && share >= LEAST_SHARE;
    })
    .map(({ scale, part }) => ({ score: bestOverlap(whole, part), whole, part, scale }))
    .sort((a, b) => b.score - a.score);
}

function roughFits(big: Scene, small: Scene): Fit[] {
  return fitsInside(roughly(big).whole, roughly(small).parts).slice(0, 2);
}

function roughLikeness(a: Scene, b: Scene): number {
  return Math.max(roughFits(a, b)[0]?.score ?? 0, roughFits(b, a)[0]?.score ?? 0);
}

export function likeness(a: Scene, b: Scene): number {
  let best = 0;
  for (const [big, small] of [
    [a, b],
    [b, a],
  ] as const) {
    const rough = roughFits(big, small).filter(({ score }) => score >= WORTH_A_LOOK);
    const around = new Set(
      rough.flatMap(({ scale }) => FINER.map((step) => Number((scale + step).toFixed(2)))),
    );
    const scales = [...around].filter((scale) => scale <= 1);
    const [fine] = fitsInside(softened(fitted(big, SIDE)), partsAt(small, SIDE, scales));
    if (!fine) continue;
    const detail = bestOverlap(edges(fine.whole), edges(fine.part));
    best = Math.max(best, Math.min(fine.score, 0.35 + 0.65 * detail));
  }
  return best;
}

export function rankScenes<T extends { scene: Scene }>(scene: Scene, others: T[]): [T, number][] {
  return others
    .map((other): [T, number] => [other, roughLikeness(scene, other.scene)])
    .filter(([, score]) => score >= WORTH_A_LOOK)
    .sort((a, b) => b[1] - a[1])
    .slice(0, CLOSER_LOOKS)
    .map(([other]): [T, number] => [other, likeness(scene, other.scene)])
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1]);
}

export function packScene({ width, height, grey }: Scene): Buffer {
  const low = grey.reduce((a, b) => Math.min(a, b));
  const range = grey.reduce((a, b) => Math.max(a, b)) - low || 1;
  return Buffer.from([width, height, ...grey.map((v) => Math.round(((v - low) / range) * 255))]);
}

export function unpackScene(packed: Buffer): Scene {
  const [width = 0, height = 0] = packed;
  return { width, height, grey: Float32Array.from(packed.subarray(2)) };
}
