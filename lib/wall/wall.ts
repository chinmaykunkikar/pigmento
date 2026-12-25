import type { Item } from "@/lib/search/stock";
import { indexUnder, layOutWall, type WallLayout } from "./layout";
import {
  clingTo,
  easeLens,
  type Lens,
  type Placed,
  paintLens,
  restingLens,
  sizeLens,
} from "./lens";
import type { Thumbs } from "./thumbs";

const MOST_PIXELS = 16_000_000;

export type WallParts = {
  scroll: HTMLElement;
  grid: HTMLCanvasElement;
  lit: [HTMLCanvasElement, HTMLCanvasElement];
  ring: HTMLElement;
  lens: HTMLElement;
  glass: HTMLCanvasElement;
};

type Options = {
  parts: WallParts;
  items: Item[];
  calm: boolean;
  onHover: (item: Item | null) => void;
};

export class Wall {
  layout: WallLayout;
  private readonly parts: WallParts;
  private readonly items: Item[];
  private readonly calm: boolean;
  private readonly onHover: Options["onHover"];
  private readonly ink: string;
  private readonly paper: string;
  private thumbs: Thumbs | null = null;
  private keep: Set<Item> | null = null;
  private marked: Item | null = null;
  private lens: Lens = restingLens();
  private pointer: { x: number; y: number } | null = null;
  private frame = 0;
  private last = 0;

  constructor({ parts, items, calm, onHover }: Options) {
    this.parts = parts;
    this.items = items;
    this.calm = calm;
    this.onHover = onHover;
    const style = getComputedStyle(document.documentElement);
    this.ink = style.getPropertyValue("--color-text").trim();
    this.paper = style.getPropertyValue("--color-surface").trim();
    this.layout = this.resize();
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
  }

  resize(): WallLayout {
    const { scroll, grid, lit, glass } = this.parts;
    this.layout = layOutWall(this.items, scroll.clientWidth, scroll.clientHeight);
    const area = this.layout.width * this.layout.height;
    const sharpness = Math.min(2, window.devicePixelRatio, Math.sqrt(MOST_PIXELS / area));
    for (const canvas of [grid, ...lit]) {
      canvas.width = Math.round(this.layout.width * sharpness);
      canvas.height = Math.round(this.layout.height * sharpness);
      canvas.style.width = `${this.layout.width}px`;
      canvas.style.height = `${this.layout.height}px`;
    }
    sizeLens(glass, this.layout);
    this.paint();
    this.light(this.keep);
    this.mark(this.marked);
    return this.layout;
  }

  show(thumbs: Thumbs): void {
    this.thumbs = thumbs;
    this.paint();
    this.light(this.keep);
  }

  private stamp(pen: CanvasRenderingContext2D, index: number, { x, y, size }: Placed): void {
    const item = this.items[index];
    if (!item || !this.thumbs) return;
    if (item.pale) {
      pen.fillStyle = this.ink;
      pen.fillRect(x - size / 2, y - size / 2, size, size);
    }
    this.thumbs.stamp(pen, item.id, x, y, item.pale ? size * 0.78 : size);
  }

  private paint(): void {
    const { grid } = this.parts;
    const pen = grid.getContext("2d");
    if (!pen) return;
    const { layout } = this;
    const sharpness = grid.width / layout.width;
    pen.setTransform(sharpness, 0, 0, sharpness, 0, 0);
    pen.imageSmoothingQuality = "high";
    pen.clearRect(0, 0, layout.width, layout.height);
    for (let i = 0; i < this.items.length; i++) this.stamp(pen, i, this.restOf(i));
  }

  private restOf(index: number): Placed {
    const { x, y, size } = this.layout;
    return { x: x[index] ?? 0, y: y[index] ?? 0, size };
  }

  light(keep: Set<Item> | null): void {
    this.keep = keep;
    const { grid, lit } = this.parts;
    const [current, spare] = lit;
    spare.dataset.state = "";
    current.dataset.state = "leaving";
    grid.dataset.dim = String(keep !== null);
    const pen = spare.getContext("2d");
    if (!keep || !pen || grid.width === 0 || grid.height === 0) return;
    const { layout } = this;
    const sharpness = grid.width / layout.width;
    const [width, height] = [layout.stepX * sharpness, layout.stepY * sharpness];
    pen.clearRect(0, 0, spare.width, spare.height);
    pen.save();
    pen.beginPath();
    for (const { index } of keep) {
      const x = Math.round((layout.x[index] ?? 0) * sharpness - width / 2);
      const y = Math.round((layout.y[index] ?? 0) * sharpness - height / 2);
      pen.rect(x, y, Math.ceil(width), Math.ceil(height));
    }
    pen.clip();
    pen.drawImage(grid, 0, 0);
    pen.restore();
    spare.dataset.state = "on";
    this.parts.lit = [spare, current];
  }

  mark(item: Item | null): void {
    this.marked = item;
    const { ring } = this.parts;
    ring.hidden = item === null;
    if (!item) return;
    const { x, y } = this.restOf(item.index);
    const side = Math.min(this.layout.stepX, this.layout.stepY) + 4;
    ring.style.width = `${side}px`;
    ring.style.height = `${side}px`;
    ring.style.transform = `translate(${x - side / 2}px,${y - side / 2}px)`;
  }

  get hovered(): Item | null {
    return this.items[this.lens.index] ?? null;
  }

  itemAt(clientX: number, clientY: number): Item | null {
    const box = this.parts.grid.getBoundingClientRect();
    return this.items[indexUnder(this.layout, clientX - box.left, clientY - box.top)] ?? null;
  }

  point(clientX: number, clientY: number): void {
    this.pointer = { x: clientX, y: clientY };
    const item = this.itemAt(clientX, clientY);
    if (!item) {
      this.lookAway();
      return;
    }
    const box = this.parts.grid.getBoundingClientRect();
    const { x, y } = this.restOf(item.index);
    const { stepX, stepY } = this.layout;
    const toX = this.calm ? x : clingTo(clientX - box.left, x, stepX);
    const toY = this.calm ? y : clingTo(clientY - box.top, y, stepY);
    this.look(item, toX, toY, false);
  }

  scrolled(): void {
    if (this.pointer) this.point(this.pointer.x, this.pointer.y);
    else this.lookAway();
  }

  goTo(item: Item): void {
    const { scroll } = this.parts;
    const { x, y } = this.restOf(item.index);
    this.pointer = null;
    const above = y < scroll.scrollTop + 30;
    const below = y > scroll.scrollTop + scroll.clientHeight - 30;
    if (above || below) scroll.scrollTop = y - scroll.clientHeight / 2;
    requestAnimationFrame(() => this.look(item, x, y, this.lens.on));
  }

  lookAway(): void {
    this.pointer = null;
    if (!this.lens.on) return;
    this.lens = { ...this.lens, on: false, index: -1 };
    this.onHover(null);
    this.stir();
  }

  private look(item: Item, toX: number, toY: number, glide: boolean): void {
    if (this.lens.index !== item.index) this.onHover(item);
    this.lens = { ...this.lens, on: true, index: item.index, toX, toY, glide };
    this.stir();
  }

  private stir(): void {
    if (this.frame) return;
    this.last = 0;
    this.frame = requestAnimationFrame(this.swell);
  }

  private readonly swell = (time: number): void => {
    const passed = this.last ? Math.min(50, time - this.last) : 16;
    this.last = time;
    const { lens, still } = easeLens(this.lens, passed, this.calm);
    this.lens = lens;
    this.parts.lens.dataset.on = String(lens.grow > 0);
    if (lens.grow > 0) {
      paintLens(this.layout, lens, {
        canvas: this.parts.glass,
        scrolled: this.parts.scroll.scrollTop,
        ink: this.ink,
        paper: this.paper,
        marked: this.marked?.index ?? null,
        faded: (i) => this.keep !== null && !this.keep.has(this.items[i] as Item),
        stamp: (pen, i, at) => this.stamp(pen, i, at),
      });
    }
    this.frame = still ? 0 : requestAnimationFrame(this.swell);
  };
}
