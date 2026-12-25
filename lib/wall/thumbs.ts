const ACROSS = 40;
const DOWN = 40;
const FULL_SIDE = 96;
const SMALL_SIDE = 64;
const MANY_IMAGES = 4000;

export type Pen = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export type Thumbs = {
  blobs: Map<number, Blob>;
  stamp: (pen: Pen, id: number, x: number, y: number, size: number) => void;
};

function unpack(pack: ArrayBuffer): Map<number, Blob> {
  const view = new DataView(pack);
  const out = new Map<number, Blob>();
  let at = 0;
  while (at < pack.byteLength) {
    const id = view.getUint32(at, true);
    const length = view.getUint32(at + 4, true);
    out.set(id, new Blob([new Uint8Array(pack, at + 8, length)], { type: "image/webp" }));
    at += 8 + length;
  }
  return out;
}

export async function readThumbs(pack: ArrayBuffer): Promise<Thumbs> {
  const blobs = unpack(pack);
  const side = blobs.size > MANY_IMAGES ? SMALL_SIDE : FULL_SIDE;
  const perSheet = ACROSS * DOWN;
  const sheets = Array.from({ length: Math.ceil(blobs.size / perSheet) }, (_, n) => {
    const rows = Math.min(DOWN, Math.ceil((blobs.size - n * perSheet) / ACROSS));
    return new OffscreenCanvas(ACROSS * side, rows * side);
  });
  const spots = new Map<number, { sheet: OffscreenCanvas; x: number; y: number }>();

  await Promise.all(
    [...blobs].map(async ([id, blob], n) => {
      const sheet = sheets[Math.floor(n / perSheet)];
      const pen = sheet?.getContext("2d");
      const bitmap = await createImageBitmap(blob, {
        resizeWidth: side,
        resizeHeight: side,
        resizeQuality: "high",
      }).catch(() => null);
      if (!sheet || !pen || !bitmap) return;
      const spot = n % perSheet;
      const x = (spot % ACROSS) * side;
      const y = Math.floor(spot / ACROSS) * side;
      pen.drawImage(bitmap, x, y);
      bitmap.close();
      spots.set(id, { sheet, x, y });
    }),
  );

  return {
    blobs,
    stamp(pen, id, x, y, size) {
      const spot = spots.get(id);
      if (!spot) return;
      const from = [spot.x + 0.5, spot.y + 0.5, side - 1, side - 1] as const;
      pen.drawImage(spot.sheet, ...from, x - size / 2, y - size / 2, size, size);
    },
  };
}
