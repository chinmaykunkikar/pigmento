import type { Item } from "@/lib/search/stock";

export const PAD = 14;
const LARGEST = 72;
const SMALLEST = 22;
const TILE = 104;

export type WallLayout = {
  columns: number;
  stepX: number;
  stepY: number;
  size: number;
  width: number;
  height: number;
  at: Int32Array;
  x: Float32Array;
  y: Float32Array;
};

function cellFor(width: number, height: number, count: number): number {
  let cell = LARGEST;
  while (cell > SMALLEST && Math.floor(width / cell) * Math.floor(height / cell) < count) {
    cell -= 0.25;
  }
  return cell;
}

export function layOutWall(items: Item[], boxWidth: number, boxHeight: number): WallLayout {
  const width = Math.max(100, boxWidth - PAD * 2);
  const height = Math.max(100, boxHeight - PAD * 2);
  const cell = cellFor(width, height, items.length);
  const columns = Math.floor(width / cell);
  const rows = Math.max(1, Math.ceil(items.length / columns));
  const full = items.length - columns * (rows - 1);
  const stepX = width / columns;
  const stepY = Math.max(cell, Math.min(cell * 1.12, height / rows));
  const at = new Int32Array(columns * rows).fill(-1);
  const x = new Float32Array(items.length);
  const y = new Float32Array(items.length);

  const across = [...items].sort((a, b) => a.across - b.across || a.down - b.down);
  let from = 0;
  for (let column = 0; column < columns; column++) {
    const many = column < full ? rows : rows - 1;
    const stack = across.slice(from, from + many).sort((a, b) => a.down - b.down);
    from += many;
    stack.forEach(({ index }, row) => {
      at[row * columns + column] = index;
      x[index] = PAD + (column + 0.5) * stepX;
      y[index] = PAD + (row + 0.5) * stepY;
    });
  }
  return {
    columns,
    stepX,
    stepY,
    size: Math.min(stepX, stepY) * 0.76,
    width: width + PAD * 2,
    height: Math.max(height + PAD * 2, rows * stepY + PAD * 2),
    at,
    x,
    y,
  };
}

export function indexUnder(layout: WallLayout, x: number, y: number): number {
  const { columns, stepX, stepY, at } = layout;
  const column = Math.max(0, Math.min(columns - 1, Math.floor((x - PAD) / stepX)));
  const row = Math.max(0, Math.floor((y - PAD) / stepY));
  return at[row * columns + column] ?? -1;
}

export function tileColumns(boxWidth: number): number {
  return Math.max(3, Math.floor((boxWidth - 24) / TILE));
}
