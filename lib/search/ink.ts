const PROBE = 256;
export const INK_SIDE = 512;

export type Ink = Uint8Array;

const measured = new Map<string, Promise<Ink>>();

export function inkOf(url: string, pale: boolean): Promise<Ink> {
  const hit = measured.get(url);
  if (hit) return hit;
  const ink = loadImage(url).then((image) => measure(image, pale));
  measured.set(url, ink);
  ink.catch(() => measured.delete(url));
  return ink;
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

function pen(side: number): OffscreenCanvasRenderingContext2D {
  const context = new OffscreenCanvas(side, side).getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("canvas is not available");
  return context;
}

function inkedBox(image: HTMLImageElement) {
  const probe = pen(PROBE);
  const scale = PROBE / Math.max(image.naturalWidth, image.naturalHeight);
  probe.drawImage(image, 0, 0, image.naturalWidth * scale, image.naturalHeight * scale);
  const { data } = probe.getImageData(0, 0, PROBE, PROBE);
  let [left, top, right, bottom] = [PROBE, PROBE, 0, 0];
  for (let i = 0; i < PROBE * PROBE; i++) {
    if ((data[i * 4 + 3] ?? 0) <= 40) continue;
    const [x, y] = [i % PROBE, Math.floor(i / PROBE)];
    left = Math.min(left, x);
    right = Math.max(right, x + 1);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y + 1);
  }
  if (right <= left) [left, top, right, bottom] = [0, 0, PROBE, PROBE];
  return {
    x: (left + right) / 2 / scale,
    y: (top + bottom) / 2 / scale,
    side: Math.max(right - left, bottom - top) / scale,
  };
}

function measure(image: HTMLImageElement, pale: boolean): Ink {
  const box = inkedBox(image);
  const sheet = pen(INK_SIDE);
  const scale = (INK_SIDE - 8) / box.side;
  const middle = INK_SIDE / 2;
  sheet.imageSmoothingQuality = "high";
  sheet.drawImage(
    image,
    middle - box.x * scale,
    middle - box.y * scale,
    image.naturalWidth * scale,
    image.naturalHeight * scale,
  );
  const { data } = sheet.getImageData(0, 0, INK_SIDE, INK_SIDE);
  const mask = new Uint8Array(INK_SIDE * INK_SIDE);
  for (let i = 0; i < mask.length; i++) {
    const at = i * 4;
    const light =
      ((data[at] ?? 0) * 0.3 + (data[at + 1] ?? 0) * 0.59 + (data[at + 2] ?? 0) * 0.11) / 255;
    mask[i] = (data[at + 3] ?? 0) * (pale ? light : 1 - light * 0.9);
  }
  return strengthened(mask);
}

function strengthened(mask: Uint8Array): Ink {
  const counts = new Uint32Array(256);
  let inked = 0;
  for (const value of mask) {
    if (value <= 12) continue;
    counts[value] = (counts[value] ?? 0) + 1;
    inked++;
  }
  let strong = 255;
  let seen = counts[strong] ?? 0;
  while (strong > 40 && seen < inked * 0.3) {
    strong--;
    seen += counts[strong] ?? 0;
  }
  return mask.map((value) => Math.min(255, (value * 255) / strong));
}

export function printInk(canvas: HTMLCanvasElement, ink: Ink, colour: string): void {
  const context = canvas.getContext("2d");
  if (!context) return;
  const [red, green, blue] = [1, 3, 5].map((at) => Number.parseInt(colour.slice(at, at + 2), 16));
  const image = context.createImageData(INK_SIDE, INK_SIDE);
  for (let i = 0; i < ink.length; i++) {
    image.data[i * 4] = red ?? 0;
    image.data[i * 4 + 1] = green ?? 0;
    image.data[i * 4 + 2] = blue ?? 0;
    image.data[i * 4 + 3] = ink[i] ?? 0;
  }
  context.putImageData(image, 0, 0);
}
