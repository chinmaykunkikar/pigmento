import type { Pen, Thumbs } from "./thumbs";

export type ClosingTile = { path: string; thumb: number; pale: boolean; goesTo: string | null };

const PAD = 20;
const GATHER = 620;
const STAGGER = 520;
const CLOSE = 1000;
const HOLD = 350;
const FACE = 0.8;
const PALE_FACE = 0.84;
const GAP = 2;

const inOut = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);
const out = (t: number) => 1 - (1 - t) ** 4;
const part = (now: number, from: number, ms: number) => Math.min(1, Math.max(0, (now - from) / ms));

type Grid = { columns: number; size: number };

function gridFor(boxWidth: number, boxHeight: number, count: number): Grid {
  const width = Math.max(1, boxWidth);
  const height = Math.max(1, boxHeight);
  let columns = Math.max(8, Math.floor(Math.sqrt((width * count) / height)));
  while (Math.ceil(count / columns) * (width / columns) > height) columns++;
  return { columns, size: width / columns };
}

const token = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function stamp(
  pen: Pen,
  thumbs: Thumbs,
  ink: string,
  { thumb, pale }: ClosingTile,
  x: number,
  y: number,
  side: number,
): void {
  if (pale) {
    pen.fillStyle = ink;
    pen.fillRect(x - side / 2, y - side / 2, side, side);
  }
  thumbs.stamp(pen, thumb, x, y, pale ? side * PALE_FACE : side);
}

export function createClosingWall(canvas: HTMLCanvasElement, thumbs: Thumbs, tiles: ClosingTile[]) {
  const pen = canvas.getContext("2d") as CanvasRenderingContext2D;
  const ink = token("--color-text-2");
  const left = tiles.filter(({ goesTo }) => goesTo === null);
  const going = tiles.filter(({ goesTo }) => goesTo !== null);
  const place = new Map(tiles.map(({ path }, i) => [path, i]));
  let size = { width: 0, height: 0 };
  let grid: Grid = { columns: 1, size: 1 };
  let sheet = { canvas: new OffscreenCanvas(1, 1), side: 1 };
  let frame = 0;

  const fillSheet = (side: number) => {
    const cell = side + GAP;
    const rows = Math.ceil(tiles.length / grid.columns);
    sheet = { canvas: new OffscreenCanvas(grid.columns * cell, Math.max(1, rows * cell)), side };
    const sheetPen = sheet.canvas.getContext("2d");
    if (!sheetPen) return;
    sheetPen.imageSmoothingQuality = "high";
    tiles.forEach((tile, i) => {
      const x = (i % grid.columns) * cell + side / 2;
      const y = Math.floor(i / grid.columns) * cell + side / 2;
      stamp(sheetPen, thumbs, ink, tile, x, y, side);
    });
  };

  const measure = () => {
    const sharpness = Math.min(2, window.devicePixelRatio);
    size = { width: canvas.clientWidth, height: canvas.clientHeight };
    canvas.width = size.width * sharpness;
    canvas.height = size.height * sharpness;
    pen.setTransform(sharpness, 0, 0, sharpness, 0, 0);
    pen.imageSmoothingQuality = "high";
    grid = gridFor(size.width - PAD * 2, size.height - PAD * 2, tiles.length);
    fillSheet(Math.max(1, Math.ceil(grid.size * FACE * sharpness)));
  };

  const draw = (tile: ClosingTile, column: number, row: number, scale = 1) => {
    const x = PAD + (column + 0.5) * grid.size;
    const y = PAD + (row + 0.5) * grid.size;
    const at = place.get(tile.path) ?? 0;
    const cell = sheet.side + GAP;
    const from = [(at % grid.columns) * cell, Math.floor(at / grid.columns) * cell] as const;
    const side = grid.size * FACE * scale;
    pen.drawImage(
      sheet.canvas,
      ...from,
      sheet.side,
      sheet.side,
      x - side / 2,
      y - side / 2,
      side,
      side,
    );
  };

  const slide = (tile: ClosingTile, index: number, scale: number) => {
    const { columns } = grid;
    const row = Math.floor(index / columns);
    const column = index - row * columns;
    draw(tile, column, row, scale);
    if (column > columns - 1) draw(tile, column - columns, row + 1, scale);
  };

  const still = () => {
    cancelAnimationFrame(frame);
    measure();
    pen.clearRect(0, 0, size.width, size.height);
    left.forEach((tile, i) => {
      slide(tile, i, 1);
    });
  };

  const close = (onCount: (gone: number) => void) => {
    measure();
    const after = new Map(left.map(({ path }, i) => [path, i]));
    const leaves = going.map((_, i) => HOLD + (i / Math.max(1, going.length)) * STAGGER);
    const arrives = new Map<string, number>();
    going.forEach(({ goesTo }, i) => {
      if (goesTo) arrives.set(goesTo, (leaves[i] ?? 0) + GATHER * 0.7);
    });
    const shut = HOLD + STAGGER + GATHER * 0.75;
    let start = 0;

    const gather = (tile: ClosingTile, i: number, now: number) => {
      const t = part(now, leaves[i] ?? 0, GATHER);
      if (t === 1) return;
      const from = place.get(tile.path) ?? 0;
      const to = place.get(tile.goesTo ?? "") ?? from;
      const { columns } = grid;
      const eased = inOut(t);
      const across = (from % columns) + ((to % columns) - (from % columns)) * eased;
      const fromRow = Math.floor(from / columns);
      const down = fromRow + (Math.floor(to / columns) - fromRow) * eased;
      pen.globalAlpha = 1 - t ** 4;
      draw(tile, across, down, 1 + Math.sin(t * Math.PI) * 0.9 - t * 0.4);
      pen.globalAlpha = 1;
    };

    const tick = (time: number) => {
      start ||= time;
      const now = time - start;
      pen.clearRect(0, 0, size.width, size.height);
      const moved = inOut(part(now, shut, CLOSE));
      for (const tile of left) {
        const from = place.get(tile.path) ?? 0;
        const landed = arrives.get(tile.path);
        const bump = landed === undefined ? 0 : Math.sin(part(now, landed, 320) * Math.PI) * 0.45;
        slide(tile, from + ((after.get(tile.path) ?? from) - from) * moved, 1 + bump);
      }
      going.forEach((tile, i) => {
        gather(tile, i, now);
      });
      onCount(Math.round(out(part(now, HOLD, STAGGER + GATHER)) * going.length));
      if (now < shut + CLOSE) frame = requestAnimationFrame(tick);
      else still();
    };
    frame = requestAnimationFrame(tick);
  };

  return { still, close, stop: () => cancelAnimationFrame(frame) };
}

export async function drawResult(
  thumbs: Thumbs,
  tiles: ClosingTile[],
  project: string,
): Promise<Blob | null> {
  const family = getComputedStyle(document.body).fontFamily;
  await document.fonts.load(`700 200px ${family}`);
  const canvas = Object.assign(document.createElement("canvas"), { width: 2400, height: 1350 });
  const pen = canvas.getContext("2d");
  if (!pen) return null;
  const [paper, ink, dark, soft] = [
    token("--color-surface"),
    token("--color-text"),
    token("--color-text-2"),
    token("--color-text-3"),
  ];
  pen.fillStyle = paper;
  pen.fillRect(0, 0, 2400, 1350);
  pen.imageSmoothingQuality = "high";
  const left = tiles.filter(({ goesTo }) => goesTo === null);
  const { columns, size } = gridFor(1540, 1230, left.length);
  left.forEach((tile, i) => {
    const x = 60 + ((i % columns) + 0.5) * size;
    const y = 60 + (Math.floor(i / columns) + 0.5) * size;
    stamp(pen, thumbs, dark, tile, x, y, size * FACE);
  });
  const write = (text: string, y: number, font: string, colour: string, spacing: number) => {
    pen.font = `${font} ${family}`;
    pen.letterSpacing = `${spacing}px`;
    pen.fillStyle = colour;
    pen.fillText(text, 1690, y, 650);
  };
  const fewer = tiles.length - left.length;
  write("pigmento", 118, "700 64px", ink, -2);
  write(fewer.toLocaleString("en"), 900, "700 330px", ink, -18);
  write(fewer === 1 ? "fewer image" : "fewer images", 1010, "700 104px", ink, -4);
  write(`${project} had ${tiles.length.toLocaleString("en")}.`, 1130, "500 48px", soft, 0);
  write(`Now it has ${left.length.toLocaleString("en")}.`, 1196, "500 48px", soft, 0);
  return new Promise((done) => canvas.toBlob(done, "image/png"));
}
