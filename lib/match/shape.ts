import { inkBox, type Raster, strengthened, withoutBackground } from "./raster";

const SIDE = 32;
const CELLS = SIDE * SIDE;
const HALF = SIDE / 2;
const FRAMED = SIDE + 2;
const TURNS = 8;
const ZONES = 5;

export type Shape = {
  core: Float32Array;
  mask: Float32Array;
  edge: Float32Array;
  hog: Float32Array;
  colour: Float32Array;
  aspect: number;
  light: number;
  chroma: number;
};

type Plane = { alpha: Float32Array; lab: [Float32Array, Float32Array, Float32Array] };

function linear(v: number): number {
  return v <= 10.31475 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4;
}

function toLab(r: number, g: number, b: number): [number, number, number] {
  const [R, G, B] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function sample({ px, width, height }: Raster, left: number, top: number, step: number): Plane {
  const alpha = new Float32Array(CELLS);
  const lab: Plane["lab"] = [
    new Float32Array(CELLS),
    new Float32Array(CELLS),
    new Float32Array(CELLS),
  ];
  const sub = Math.max(1, Math.min(4, Math.ceil(step)));
  for (let cell = 0; cell < CELLS; cell++) {
    const u = cell % SIDE;
    const v = Math.floor(cell / SIDE);
    let [a, r, g, b] = [0, 0, 0, 0];
    for (let part = 0; part < sub * sub; part++) {
      const x = Math.floor(left + (u + ((part % sub) + 0.5) / sub) * step);
      const y = Math.floor(top + (v + (Math.floor(part / sub) + 0.5) / sub) * step);
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const i = (y * width + x) * 4;
      const cover = (px[i + 3] ?? 0) / 255;
      a += cover;
      r += (px[i] ?? 0) * cover;
      g += (px[i + 1] ?? 0) * cover;
      b += (px[i + 2] ?? 0) * cover;
    }
    alpha[cell] = a / (sub * sub);
    if (a > 0) {
      const tone = toLab(r / a, g / a, b / a);
      for (const c of [0, 1, 2] as const) lab[c][cell] = tone[c];
    }
  }
  return { alpha, lab };
}

type Slope = { x: number; y: number; size: number; angle: number };

function channels({ alpha, lab }: Plane): Float32Array[] {
  const edgeless = (value: (i: number) => number) => {
    const out = new Float32Array(FRAMED * FRAMED);
    for (let i = 0; i < CELLS; i++) {
      out[(Math.floor(i / SIDE) + 1) * FRAMED + (i % SIDE) + 1] = value(i);
    }
    return out;
  };
  const cover = (i: number) => alpha[i] ?? 0;
  return [
    edgeless(cover),
    edgeless((i) => cover(i) * (lab[0][i] ?? 0) * 1.8),
    edgeless((i) => cover(i) * (lab[1][i] ?? 0) * 3.6),
    edgeless((i) => cover(i) * (lab[2][i] ?? 0) * 3.6),
  ];
}

function slopes(plane: Plane): Slope[] {
  const [cover, ...tones] = channels(plane) as [Float32Array, ...Float32Array[]];
  const out: Slope[] = [];
  for (let i = 0; i < CELLS; i++) {
    const x = i % SIDE;
    const y = Math.floor(i / SIDE);
    const at = (y + 1) * FRAMED + x + 1;
    const [left, right, up, down] = [at - 1, at + 1, at - FRAMED, at + FRAMED];
    let gx = (cover[right] ?? 0) - (cover[left] ?? 0);
    let gy = (cover[down] ?? 0) - (cover[up] ?? 0);
    const inside = Math.min(cover[left] ?? 0, cover[right] ?? 0, cover[up] ?? 0, cover[down] ?? 0);
    for (const tone of inside > 0.6 ? tones : []) {
      const ex = (tone[right] ?? 0) - (tone[left] ?? 0);
      const ey = (tone[down] ?? 0) - (tone[up] ?? 0);
      if (ex * ex + ey * ey > gx * gx + gy * gy) [gx, gy] = [ex, ey];
    }
    const size = Math.min(1, Math.hypot(gx, gy));
    if (size < 0.04) continue;
    const turn = (Math.atan2(gy, gx) + 2 * Math.PI) % Math.PI;
    out.push({ x, y, size, angle: turn / Math.PI });
  }
  return out;
}

function directions(list: Slope[]): Float32Array {
  const out = new Float32Array(ZONES * ZONES * TURNS);
  for (const slope of list) {
    const turn = slope.angle * TURNS;
    const low = Math.floor(turn) % TURNS;
    const part = turn - Math.floor(turn);
    const zx = ((slope.x + 0.5) / SIDE) * ZONES - 0.5;
    const zy = ((slope.y + 0.5) / SIDE) * ZONES - 0.5;
    for (let corner = 0; corner < 4; corner++) {
      const x = Math.floor(zx) + (corner % 2);
      const y = Math.floor(zy) + (corner >> 1);
      if (x < 0 || y < 0 || x >= ZONES || y >= ZONES) continue;
      const share = slope.size * (1 - Math.abs(zx - x)) * (1 - Math.abs(zy - y));
      const zone = (y * ZONES + x) * TURNS;
      out[zone + low] = (out[zone + low] ?? 0) + share * (1 - part);
      const next = zone + ((low + 1) % TURNS);
      out[next] = (out[next] ?? 0) + share * part;
    }
  }
  return unit(out.map(Math.sqrt));
}

function zoneColours({ alpha, lab }: Plane, light: number): Float32Array {
  const sums = new Float32Array(9 * 4);
  for (let i = 0; i < CELLS; i++) {
    const zone =
      Math.floor((Math.floor(i / SIDE) * 3) / SIDE) * 3 + Math.floor(((i % SIDE) * 3) / SIDE);
    const cover = alpha[i] ?? 0;
    sums[zone * 4] = (sums[zone * 4] ?? 0) + cover;
    for (const c of [0, 1, 2] as const) {
      sums[zone * 4 + 1 + c] = (sums[zone * 4 + 1 + c] ?? 0) + cover * (lab[c][i] ?? 0);
    }
  }
  const out = new Float32Array(27);
  for (let zone = 0; zone < 9; zone++) {
    const cover = sums[zone * 4] ?? 0;
    if (cover <= 0.5) {
      out[zone * 3] = light;
      continue;
    }
    for (const c of [0, 1, 2]) out[zone * 3 + c] = (sums[zone * 4 + 1 + c] ?? 0) / cover;
  }
  return out;
}

function blur(from: Float32Array): Float32Array {
  const out = new Float32Array(CELLS);
  for (let y = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) {
      let sum = 0;
      let weight = 0;
      for (let v = Math.max(0, y - 1); v <= Math.min(SIDE - 1, y + 1); v++) {
        for (let u = Math.max(0, x - 1); u <= Math.min(SIDE - 1, x + 1); u++) {
          const share = (2 - Math.abs(u - x)) * (2 - Math.abs(v - y));
          sum += (from[v * SIDE + u] ?? 0) * share;
          weight += share;
        }
      }
      out[y * SIDE + x] = sum / weight;
    }
  }
  return out;
}

function halve(from: Float32Array): Float32Array {
  return Float32Array.from({ length: HALF * HALF }, (_, i) => {
    const corner = Math.floor(i / HALF) * 2 * SIDE + (i % HALF) * 2;
    const at = (offset: number) => from[corner + offset] ?? 0;
    return (at(0) + at(1) + at(SIDE) + at(SIDE + 1)) / 4;
  });
}

function mean(values: Float32Array): number {
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

function unit(values: Float32Array): Float32Array {
  let squares = 0;
  for (const v of values) squares += v * v;
  const length = Math.sqrt(squares) || 1;
  return values.map((v) => v / length);
}

function centred(values: Float32Array): Float32Array {
  const middle = mean(values) * 0.6;
  return unit(values.map((v) => v - middle));
}

function middleOf(values: Float32Array): Float32Array {
  const out = Float32Array.from(
    { length: 64 },
    (_, i) => values[(Math.floor(i / 8) + 4) * HALF + (i % 8) + 4] ?? 0,
  );
  const level = mean(out);
  return out.map((v) => v - level);
}

export function shapeOf(raster: Raster): Shape | null {
  const box = inkBox(raster);
  if (!box) return null;
  const side = Math.max(box.width, box.height);
  const left = box.x - (side - box.width) / 2;
  const top = box.y - (side - box.height) / 2;
  const plane = sample(raster, left, top, side / SIDE);
  const { alpha, lab } = plane;

  let [ink, light, chroma] = [0, 0, 0];
  for (let i = 0; i < CELLS; i++) {
    const cover = alpha[i] ?? 0;
    ink += cover;
    light += cover * (lab[0][i] ?? 0);
    chroma += cover * Math.hypot(lab[1][i] ?? 0, lab[2][i] ?? 0);
  }
  if (ink > 0) [light, chroma] = [light / ink, chroma / ink];

  const list = slopes(plane);
  const mask = halve(blur(alpha));
  const steep = new Float32Array(CELLS);
  for (const { x, y, size } of list) steep[y * SIDE + x] = size;
  const edge = halve(blur(blur(steep)));
  return {
    core: Float32Array.from([...middleOf(mask), ...middleOf(edge)]),
    mask: centred(mask),
    edge: centred(edge),
    hog: directions(list),
    colour: zoneColours(plane, light),
    aspect: Math.log(box.width / box.height),
    light,
    chroma,
  };
}

export function readShapes(drawn: Raster): Shape[] {
  const raster = strengthened(drawn);
  const bare = withoutBackground(raster);
  return [shapeOf(raster), bare && shapeOf(bare)].filter((s): s is Shape => s !== null);
}
