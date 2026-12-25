import type { Shape } from "../match/shape";

const COLOURFUL = 0.035;
const ROUNDS = 12;

export type Spot = { across: number; down: number };

function features({ mask, hog }: Shape): Float32Array {
  const out = new Float32Array(mask.length + hog.length);
  out.set(mask);
  out.set(hog, mask.length);
  return out;
}

function mainDirection(rows: Float32Array[], size: number): Float32Array {
  let direction = Float32Array.from({ length: size }, (_, i) => Math.sin(i + 1));
  for (let round = 0; round < ROUNDS; round++) {
    const next = new Float32Array(size);
    for (const row of rows) {
      const along = project(row, direction);
      for (let i = 0; i < size; i++) next[i] = (next[i] ?? 0) + (row[i] ?? 0) * along;
    }
    const length = Math.sqrt(project(next, next)) || 1;
    direction = next.map((v) => v / length);
  }
  return direction;
}

function project(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] as number) * (b[i] as number);
  return sum;
}

function shapeSpots(shapes: Shape[]): Spot[] {
  const rows = shapes.map(features);
  const size = rows[0]?.length ?? 0;
  const middle = new Float32Array(size);
  for (const row of rows)
    row.forEach((v, i) => {
      middle[i] = (middle[i] ?? 0) + v / rows.length;
    });
  const centred = rows.map((row) => row.map((v, i) => v - (middle[i] ?? 0)));
  const first = mainDirection(centred, size);
  const across = centred.map((row) => project(row, first));
  const rest = centred.map((row, n) => row.map((v, i) => v - (across[n] ?? 0) * (first[i] ?? 0)));
  const second = mainDirection(rest, size);
  return rest.map((row, n) => ({ across: 2 + (across[n] ?? 0), down: project(row, second) }));
}

function colourSpot({ colour, light }: Shape): Spot {
  let [a, b] = [0, 0];
  for (let zone = 0; zone < 9; zone++) {
    a += colour[zone * 3 + 1] ?? 0;
    b += colour[zone * 3 + 2] ?? 0;
  }
  const fromViolet = (2.5 * Math.PI - Math.PI / 6 - Math.atan2(b, a)) % (2 * Math.PI);
  return { across: fromViolet / (2 * Math.PI) - 1, down: light };
}

export function arrange(shapes: (Shape | null)[]): Spot[] {
  const plain = shapes.filter((s): s is Shape => s !== null && s.chroma < COLOURFUL);
  const spots = new Map(shapeSpots(plain).map((spot, i) => [plain[i] as Shape, spot]));
  return shapes.map((shape) => {
    if (!shape) return { across: 9, down: 9 };
    return spots.get(shape) ?? colourSpot(shape);
  });
}
