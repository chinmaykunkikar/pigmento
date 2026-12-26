import type { Family } from "@/lib/colour/value";

export type Box = { x: number; y: number; w: number; h: number };
export type Tile = {
  hex: string;
  uses: number;
  family: Family;
  lightness: number;
  hue: number;
};

const ORDER: Family[] = [
  "red",
  "orange",
  "yellow",
  "green",
  "teal",
  "blue",
  "purple",
  "pink",
  "black",
  "grey",
  "white",
];
const COLUMN = 215;

const weightOf = ({ uses }: Tile) => (uses + 1) ** 0.42;
const weigh = (tiles: Tile[]) => tiles.reduce((sum, tile) => sum + weightOf(tile), 0);

function fillStrips(tiles: Tile[], box: Box): [string, Box][] {
  const perWeight = (box.w * box.h) / weigh(tiles);
  const heightOf = (row: Tile[]) => (weigh(row) * perWeight) / box.w;
  const worstShape = (row: Tile[]) => {
    const h = heightOf(row);
    return Math.max(
      ...row.map((tile) => {
        const w = (weightOf(tile) * perWeight) / h;
        return Math.max(w / h, h / w);
      }),
    );
  };
  const rows: Tile[][] = [];
  for (const tile of tiles) {
    const row = rows.at(-1);
    if (row && worstShape([...row, tile]) <= worstShape(row)) row.push(tile);
    else rows.push([tile]);
  }
  let y = box.y;
  return rows.flatMap((row) => {
    const h = heightOf(row);
    let x = box.x;
    const placed = row.map((tile): [string, Box] => {
      const w = (weightOf(tile) * perWeight) / h;
      const at = { x, y, w, h };
      x += w;
      return [tile.hex, at];
    });
    y += h;
    return placed;
  });
}

function columnsOf(groups: Tile[][], wanted: number): Tile[][][] {
  const share = weigh(groups.flat()) / wanted;
  const columns: Tile[][][] = [[]];
  let filled = 0;
  for (const group of groups) {
    const size = weigh(group);
    const isFull = filled + size / 2 > share * columns.length;
    if (columns.at(-1)?.length && columns.length < wanted && isFull) columns.push([]);
    columns.at(-1)?.push(group);
    filled += size;
  }
  return columns;
}

export function layOutColours(tiles: Tile[], box: Box): Map<string, Box> {
  const groups = ORDER.map((family) =>
    tiles
      .filter((tile) => tile.family === family)
      .sort((a, b) => b.lightness - a.lightness || a.hue - b.hue),
  ).filter((group) => group.length > 0);
  const total = weigh(groups.flat());
  const columns = columnsOf(groups, Math.max(2, Math.round(box.w / COLUMN)));
  let x = box.x;
  return new Map(
    columns.flatMap((column) => {
      const size = weigh(column.flat());
      const w = (size / total) * box.w;
      let y = box.y;
      const placed = column.flatMap((group) => {
        const h = (weigh(group) / size) * box.h;
        const strips = fillStrips(group, { x, y, w, h });
        y += h;
        return strips;
      });
      x += w;
      return placed;
    }),
  );
}
