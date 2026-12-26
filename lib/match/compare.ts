import type { Shape } from "./shape";

const BLOCKS = [
  ["core", 128],
  ["mask", 256],
  ["edge", 256],
  ["hog", 200],
  ["colour", 27],
] as const;
const SCALARS = ["aspect", "light", "chroma"] as const;
const BLOCK_BYTES = BLOCKS.reduce((sum, [, length]) => sum + length, 0);
const HEAD_BYTES = (BLOCKS.length + SCALARS.length) * 4;
const SHAPE_BYTES = HEAD_BYTES + BLOCK_BYTES;

function dot(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] as number) * (b[i] as number);
  return sum;
}

function squares(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += ((a[i] as number) - (b[i] as number)) ** 2;
  return sum;
}

export function colourGap(a: Shape, b: Shape): number {
  return Math.min(1, Math.sqrt(squares(a.colour, b.colour) / 9) * 2.2);
}

export function isPlain({ chroma }: Shape): boolean {
  return chroma < 0.03;
}

function shapeGap(a: Shape, b: Shape): number {
  const outline =
    0.4 * (1 - dot(a.hog, b.hog)) +
    0.3 * (1 - dot(a.edge, b.edge)) +
    0.3 * (1 - dot(a.mask, b.mask));
  const middle = squares(a.core, b.core) / (1.2 + dot(a.core, a.core) + dot(b.core, b.core));
  const stretch = Math.min(0.3, Math.abs(a.aspect - b.aspect) * 0.35);
  const plain = isPlain(a) || isPlain(b);
  return outline + stretch + middle * 0.2 + colourGap(a, b) * (plain ? 0.03 : 0.1);
}

export function gap(a: Shape[], b: Shape[]): number {
  let best = 2;
  a.forEach((x, i) => {
    b.forEach((y, j) => {
      const unlike = i !== j && a.length + b.length > 2 ? 0.004 : 0;
      best = Math.min(best, shapeGap(x, y) + unlike);
    });
  });
  return best;
}

export function packShapes(shapes: Shape[]): Buffer {
  return Buffer.concat(shapes.map(packShape));
}

function packShape(shape: Shape): Buffer {
  const out = Buffer.alloc(SHAPE_BYTES);
  SCALARS.forEach((key, i) => {
    out.writeFloatLE(shape[key], i * 4);
  });
  let at = HEAD_BYTES;
  BLOCKS.forEach(([key, length], block) => {
    const values = shape[key];
    const most = values.reduce((max, v) => Math.max(max, Math.abs(v)), 0) || 1;
    out.writeFloatLE(most / 127, (SCALARS.length + block) * 4);
    values.forEach((v, i) => {
      out.writeInt8(Math.round((v / most) * 127), at + i);
    });
    at += length;
  });
  return out;
}

export function unpackShapes(packed: Buffer): Shape[] {
  const count = Math.floor(packed.length / SHAPE_BYTES);
  return Array.from({ length: count }, (_, i) =>
    unpackShape(packed.subarray(i * SHAPE_BYTES, (i + 1) * SHAPE_BYTES)),
  );
}

function unpackShape(packed: Buffer): Shape {
  let at = HEAD_BYTES;
  const block = (length: number, index: number) => {
    const scale = packed.readFloatLE((SCALARS.length + index) * 4);
    const out = new Float32Array(length);
    for (let i = 0; i < length; i++) out[i] = packed.readInt8(at + i) * scale;
    at += length;
    return out;
  };
  return {
    core: block(128, 0),
    mask: block(256, 1),
    edge: block(256, 2),
    hog: block(200, 3),
    colour: block(27, 4),
    aspect: packed.readFloatLE(0),
    light: packed.readFloatLE(4),
    chroma: packed.readFloatLE(8),
  };
}
