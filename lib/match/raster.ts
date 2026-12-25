const TRANSPARENT = 40;

export type Raster = { px: Uint8ClampedArray; width: number; height: number };
export type Box = { x: number; y: number; width: number; height: number };

export function strengthened(raster: Raster): Raster {
  let strongest = 0;
  for (let i = 3; i < raster.px.length; i += 4) strongest = Math.max(strongest, raster.px[i] ?? 0);
  if (strongest === 0 || strongest > 128) return raster;
  const px = raster.px.map((value, i) => (i % 4 === 3 ? (value * 255) / strongest : value));
  return { ...raster, px };
}

export function inkBox({ px, width, height }: Raster): Box | null {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((px[(y * width + x) * 4 + 3] ?? 0) <= TRANSPARENT) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return null;
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

function edgeOffsets({ width }: Raster, box: Box): number[] {
  const at = (x: number, y: number) => ((box.y + y) * width + box.x + x) * 4;
  const out: number[] = [];
  for (let x = 0; x < box.width; x++) out.push(at(x, 0), at(x, box.height - 1));
  for (let y = 0; y < box.height; y++) out.push(at(0, y), at(box.width - 1, y));
  return out;
}

export function withoutBackground(raster: Raster): Raster | null {
  const box = inkBox(raster);
  if (!box) return null;
  const { px, width, height } = raster;
  const edge = edgeOffsets(raster, box);
  const at = (i: number) => px[i] ?? 0;
  if (edge.filter((i) => at(i + 3) > 250).length < edge.length * 0.98) return null;

  const paper = [0, 1, 2].map(
    (c) => edge.map((i) => at(i + c)).sort((a, b) => a - b)[edge.length >> 1] ?? 0,
  );
  const fromPaper = (i: number) =>
    at(i + 3) === 0 ? 0 : Math.max(...paper.map((value, c) => Math.abs(at(i + c) - value)));
  if (edge.filter((i) => fromPaper(i) < 14).length < edge.length * 0.94) return null;

  let furthest = 40;
  for (let i = 0; i < width * height * 4; i += 4) furthest = Math.max(furthest, fromPaper(i));
  const out = new Uint8ClampedArray(px);
  for (let i = 0; i < width * height * 4; i += 4) {
    out[i + 3] = (Math.max(0, fromPaper(i) - 8) / (furthest * 0.55)) * 255;
  }
  return { px: out, width, height };
}
