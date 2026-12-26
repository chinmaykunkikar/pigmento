import type { PaletteColour } from "@/lib/colour/palette";
import { type Box, layOutColours } from "./treemap";

const MOVE_MS = 900;
const FADE_MS = 260;
const GROW_MS = 120;
const DIM = 0.045;
const PALE = 0.94;
const LIGHT = 0.8;
const GROWTH = 7;
const SEAM = 0.5;

const inOut = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);
const out = (t: number) => 1 - (1 - t) ** 3;
const part = (now: number, from: number, ms: number) => Math.min(1, Math.max(0, (now - from) / ms));
const token = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

const between = (a: Box, b: Box, t: number): Box => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  w: a.w + (b.w - a.w) * t,
  h: a.h + (b.h - a.h) * t,
});

type Tile = PaletteColour & { from: Box; to: Box; shade: number; shadeFrom: number; lit: boolean };
type Merges = Map<string, string>;

const NOWHERE: Box = { x: 0, y: 0, w: 0, h: 0 };
const LONG_AGO = Number.NEGATIVE_INFINITY;

export class ColourWall {
  private readonly pen: CanvasRenderingContext2D;
  private readonly ink = token("--color-text");
  private readonly paper = token("--color-surface");
  private readonly edge = token("--color-border");
  private readonly tiles: Map<string, Tile>;
  private size = { width: 0, height: 0 };
  private merges: Merges = new Map();
  private isDimmed = false;
  private movedAt = LONG_AGO;
  private fadedAt = LONG_AGO;
  private hovered: { hex: string; at: number } | null = null;
  private chosen: string | null = null;
  private frame = 0;

  constructor(
    readonly canvas: HTMLCanvasElement,
    colours: PaletteColour[],
    private readonly calm: boolean,
  ) {
    this.pen = canvas.getContext("2d") as CanvasRenderingContext2D;
    this.tiles = new Map(
      colours.map((colour) => [
        colour.hex,
        { ...colour, from: NOWHERE, to: NOWHERE, shade: 1, shadeFrom: 1, lit: false },
      ]),
    );
    this.resize();
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
  }

  resize(): void {
    const { canvas } = this;
    const sharpness = Math.min(2, window.devicePixelRatio);
    this.size = { width: canvas.clientWidth, height: canvas.clientHeight };
    canvas.width = Math.round(this.size.width * sharpness);
    canvas.height = Math.round(this.size.height * sharpness);
    this.pen.setTransform(sharpness, 0, 0, sharpness, 0, 0);
    this.arrange(false);
  }

  light(lit: Set<string> | null): void {
    this.isDimmed = lit !== null;
    for (const tile of this.tiles.values()) {
      tile.shadeFrom = tile.shade;
      tile.lit = lit?.has(tile.hex) ?? false;
    }
    this.fadedAt = this.calm ? LONG_AGO : performance.now();
    this.stir();
  }

  choose(hex: string | null): void {
    this.chosen = hex;
    this.stir();
  }

  point(hex: string | null): void {
    if (hex === (this.hovered?.hex ?? null)) return;
    this.hovered = hex ? { hex, at: this.calm ? LONG_AGO : performance.now() } : null;
    this.stir();
  }

  merge(merges: Merges): void {
    if (merges.size === 0 && this.merges.size === 0) return;
    this.merges = merges;
    this.arrange(true);
  }

  at(x: number, y: number): string | null {
    for (const { hex, to } of this.standing()) {
      if (x >= to.x && x < to.x + to.w && y >= to.y && y < to.y + to.h) return hex;
    }
    return null;
  }

  beside(hex: string, [across, down]: [number, number]): string | null {
    const box = this.tiles.get(hex)?.to;
    if (!box) return null;
    const x = box.x + box.w / 2 + across * (box.w / 2 + 2);
    const y = box.y + box.h / 2 + down * (box.h / 2 + 2);
    return this.at(x, y);
  }

  private standing(): Tile[] {
    return [...this.tiles.values()].filter(({ hex }) => !this.merges.has(hex));
  }

  private arrange(glides: boolean): void {
    const now = performance.now();
    const { width: w, height: h } = this.size;
    const spots = layOutColours(this.standing(), { x: 0, y: 0, w, h });
    for (const tile of this.tiles.values()) {
      const target = this.merges.get(tile.hex);
      const spot = spots.get(target ?? tile.hex) ?? NOWHERE;
      const middle = { x: spot.x + spot.w / 2, y: spot.y + spot.h / 2, w: 0, h: 0 };
      const to = target ? middle : spot;
      tile.from = glides ? this.placeOf(tile, now) : to;
      tile.to = to;
    }
    this.movedAt = glides && !this.calm ? now : LONG_AGO;
    this.stir();
  }

  private placeOf({ from, to }: Tile, now: number): Box {
    return between(from, to, inOut(part(now, this.movedAt, MOVE_MS)));
  }

  private stir(): void {
    this.frame ||= requestAnimationFrame(this.draw);
  }

  private readonly draw = (): void => {
    this.frame = 0;
    const { pen } = this;
    const now = performance.now();
    const faded = part(now, this.fadedAt, FADE_MS);
    const moved = part(now, this.movedAt, MOVE_MS);
    pen.clearRect(0, 0, this.size.width, this.size.height);
    for (const tile of this.tiles.values()) {
      const shade = !this.isDimmed || tile.lit ? 1 : DIM;
      tile.shade = tile.shadeFrom + (shade - tile.shadeFrom) * faded;
      if (!this.merges.has(tile.hex)) this.paint(tile, this.placeOf(tile, now), tile.shade);
    }
    if (moved < 1) {
      for (const hex of this.merges.keys()) {
        const tile = this.tiles.get(hex);
        if (tile) this.paint(tile, this.placeOf(tile, now), 1);
      }
    }
    this.frameChosen(now);
    const grown = this.growHovered(now);
    if (moved < 1 || faded < 1 || grown < 1) this.stir();
  };

  private paint({ hex, lightness, lit }: Tile, { x, y, w, h }: Box, shade: number): void {
    const { pen } = this;
    pen.globalAlpha = shade;
    pen.fillStyle = hex;
    pen.fillRect(x, y, w + SEAM, h + SEAM);
    pen.lineWidth = 1;
    if (lightness > PALE && w > 6) {
      pen.globalAlpha = Math.max(shade, 0.35);
      pen.strokeStyle = this.edge;
      pen.strokeRect(x + 0.5, y + 0.5, w, h);
    }
    if (lit && lightness > LIGHT && w > 6) {
      pen.globalAlpha = 0.55;
      pen.strokeStyle = this.ink;
      pen.strokeRect(x + 1, y + 1, w - 1.5, h - 1.5);
    }
    pen.globalAlpha = 1;
  }

  private grown({ x, y, w, h }: Box, by: number): Box {
    const left = Math.max(0, x - by);
    const top = Math.max(0, y - by);
    const right = Math.min(this.size.width, x + w + by);
    const bottom = Math.min(this.size.height, y + h + by);
    return { x: left, y: top, w: right - left, h: bottom - top };
  }

  private frameChosen(now: number): void {
    const tile = this.tiles.get(this.chosen ?? "");
    if (!tile || this.merges.has(tile.hex)) return;
    const { pen } = this;
    const { x, y, w, h } = this.grown(this.placeOf(tile, now), GROWTH);
    pen.fillStyle = this.paper;
    pen.fillRect(x, y, w, h);
    pen.fillStyle = tile.hex;
    pen.fillRect(x + 5, y + 5, w - 10, h - 10);
    pen.strokeStyle = this.ink;
    pen.lineWidth = 3;
    pen.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
  }

  private growHovered(now: number): number {
    const tile = this.tiles.get(this.hovered?.hex ?? "");
    if (!tile || !this.hovered || tile.hex === this.chosen || this.merges.has(tile.hex)) return 1;
    const t = part(now, this.hovered.at, GROW_MS);
    const { x, y, w, h } = this.grown(this.placeOf(tile, now), GROWTH * out(t));
    this.pen.fillStyle = this.paper;
    this.pen.fillRect(x, y, w, h);
    this.paint(tile, { x: x + 3, y: y + 3, w: w - 6.5, h: h - 6.5 }, 1);
    return t;
  }
}

export async function drawColours(colours: PaletteColour[], project: string): Promise<Blob | null> {
  const family = getComputedStyle(document.body).fontFamily;
  await document.fonts.load(`700 200px ${family}`);
  const canvas = Object.assign(document.createElement("canvas"), { width: 2400, height: 1350 });
  const pen = canvas.getContext("2d");
  if (!pen) return null;
  const [paper, ink, soft] = ["--color-surface", "--color-text", "--color-text-3"].map(token);
  pen.fillStyle = paper ?? "";
  pen.fillRect(0, 0, 2400, 1350);
  for (const [hex, box] of layOutColours(colours, { x: 0, y: 0, w: 1640, h: 1350 })) {
    pen.fillStyle = hex;
    pen.fillRect(box.x, box.y, box.w + SEAM, box.h + SEAM);
  }
  const write = (text: string, y: number, font: string, colour = "", spacing = 0) => {
    pen.font = `${font} ${family}`;
    pen.letterSpacing = `${spacing}px`;
    pen.fillStyle = colour;
    pen.fillText(text, 1712, y, 628);
  };
  const whites = colours.filter((c) => c.family === "white").length;
  write("pigmento", 118, "700 64px", ink, -2);
  write(colours.length.toLocaleString("en"), 940, "700 300px", ink, -16);
  write(`${colours.length === 1 ? "colour" : "colours"} in ${project}`, 1044, "700 80px", ink, -3);
  if (whites > 1) write(`${whites} of them are white.`, 1150, "500 48px", soft);
  return new Promise((done) => canvas.toBlob(done, "image/png"));
}
