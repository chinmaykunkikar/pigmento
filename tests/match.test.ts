import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ConfigSchema } from "@/lib/config/schema";
import { getSource } from "@/lib/db/queries/sources";
import { listStock, listThumbs, listUsages } from "@/lib/db/queries/stock";
import type { Source } from "@/lib/db/schema";
import { deleteMissing } from "@/lib/indexer/delete";
import { runIndexer } from "@/lib/indexer/run";
import { gap, packShapes, unpackShapes } from "@/lib/match/compare";
import { draw } from "@/lib/match/draw";
import { matchPicture, similarTo } from "@/lib/match/find";
import { likeness } from "@/lib/match/scene";
import { createTestDb, seedAsset, seedSource, type TestDb } from "./helpers/test-db";

const fixture = (name: string) => resolve(import.meta.dirname, "fixtures/svg", name);
const house = readFileSync(fixture("house.svg"));

let t: TestDb;
let dir: string;
let source: Source;

beforeAll(async () => {
  t = createTestDb();
  dir = mkdtempSync(join(tmpdir(), "pika-match-"));
  for (const name of ["house.svg", "bolt.svg", "confetti.svg"]) {
    copyFileSync(fixture(name), join(dir, name));
  }
  writeFileSync(join(dir, "app.ts"), 'import "./house.svg";\n// import "./bolt.svg";\n');
  const { id } = seedSource(t.db, dir);
  const config = ConfigSchema.parse({ codeRoots: [] });
  const seeded = getSource(t.db, id) as Source;
  await runIndexer({ db: t.db, source: seeded, config, full: true, progressWrite: () => {} });
  source = getSource(t.db, id) as Source;
});

afterAll(() => {
  t.cleanup();
  rmSync(dir, { recursive: true, force: true });
});

const nameOf = (id: number | null) => listStock(t.db, source.id).find((i) => i.id === id)?.path;

describe("checking a picture against the project", () => {
  it("recognises the same file", async () => {
    const match = await matchPicture(t.db, source, house, "anything.svg");
    expect([match.kind, nameOf(match.lead)]).toEqual(["same", "house.svg"]);
  });

  it("recognises the drawing in a screenshot, on a white background at another size", async () => {
    const png = await sharp(house, { density: 300 })
      .resize(180, 180)
      .extend({ top: 20, bottom: 30, left: 40, right: 10, background: "#ffffff" })
      .flatten({ background: "#ffffff" })
      .png()
      .toBuffer();
    const match = await matchPicture(t.db, source, png, ".png");
    expect(["same", "near"]).toContain(match.kind);
    expect(nameOf(match.lead)).toBe("house.svg");
  });

  it("points at a file with the same name when the drawing differs", async () => {
    const other = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 11h20v2H2z"/></svg>',
    );
    const match = await matchPicture(t.db, source, other, "bolt.svg");
    expect([match.kind, nameOf(match.lead)]).toEqual(["named", "bolt.svg"]);
  });

  it("doesn't call a file on a solid background recoloured when it is the same picture", async () => {
    const png = await sharp(house, { density: 300 })
      .resize(96, 96)
      .flatten({ background: "#ffcc00" })
      .png()
      .toBuffer();
    writeFileSync(join(dir, "badge.png"), png);
    const config = ConfigSchema.parse({ codeRoots: [] });
    await runIndexer({ db: t.db, source, config, full: false, progressWrite: () => {} });
    const fresh = getSource(t.db, source.id) as Source;
    const match = await matchPicture(t.db, fresh, png, "badge.png");
    expect([match.kind, match.recoloured]).toEqual(["same", false]);
    rmSync(join(dir, "badge.png"));
    await runIndexer({ db: t.db, source, config, full: false, progressWrite: () => {} });
    source = getSource(t.db, source.id) as Source;
  });

  it("says when a picture is blank or can't be read", async () => {
    const blank = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"></svg>';
    await expect(matchPicture(t.db, source, Buffer.from(blank), ".svg")).rejects.toThrow("blank");
    await expect(matchPicture(t.db, source, Buffer.from("no"), ".png")).rejects.toThrow(
      "unreadable",
    );
  });
});

describe("icons and pictures", () => {
  const scene = (width: number, height: number) =>
    sharp(
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600" viewBox="0 0 900 600"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#7db3e8"/><stop offset="1" stop-color="#f3d9b0"/></linearGradient></defs><rect width="900" height="600" fill="url(#s)"/><circle cx="650" cy="150" r="70" fill="#fff3c4"/><path d="M0 460 220 210l160 190 140-120 380 260v60H0z" fill="#4c6a58"/><path d="M0 520 300 420l250 90 350-60v150H0z" fill="#2f4638"/></svg>`,
      ),
    ).resize(width, height, { fit: "cover", position: "left" });

  it("tells a symbol from a photo, whatever size the file is", async () => {
    const symbol =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path d="M64 96h384v320H64z"/></svg>';
    expect((await draw(Buffer.from(symbol), "svg")).kind).toBe("icon");
    expect((await draw(await scene(900, 600).png().toBuffer(), "png")).kind).toBe("picture");
    const pasted = sharp(house, { density: 600 }).resize(700, 700).flatten({ background: "#fff" });
    expect((await draw(await pasted.png().toBuffer(), "png", true)).kind).toBe("icon");
  });

  it("recognises an icon in a screenshot that isn't square", async () => {
    const shot = await sharp(house, { density: 300 })
      .resize(160, 160)
      .flatten({ background: "#ffffff" })
      .extend({ top: 60, bottom: 70, left: 90, right: 70, background: "#ffffff" })
      .png()
      .toBuffer();
    const match = await matchPicture(t.db, source, shot, ".png");
    expect([match.of, nameOf(match.lead)]).toEqual(["icon", "house.svg"]);
  });

  it("reads a sideways phone photo the right way up", async () => {
    const upright = await draw(await scene(900, 600).png().toBuffer(), "png");
    const photo = await scene(900, 600).jpeg().toBuffer();
    const turned = await sharp(photo).rotate(-90).jpeg().toBuffer();
    const sideways = await sharp(turned).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const read = await draw(sideways, "jpg");
    expect([read.width, read.height]).toEqual([900, 600]);
    if (!upright.scene || !read.scene) throw new Error("expected two fingerprints");
    expect(likeness(upright.scene, read.scene)).toBeGreaterThan(0.95);
  });

  it("doesn't call a recoloured picture the same picture", async () => {
    const config = ConfigSchema.parse({ codeRoots: [] });
    writeFileSync(join(dir, "hero.png"), await scene(900, 600).png().toBuffer());
    await runIndexer({ db: t.db, source, config, full: false, progressWrite: () => {} });
    const fresh = getSource(t.db, source.id) as Source;
    const recoloured = await scene(900, 600).modulate({ hue: 150 }).png().toBuffer();
    const match = await matchPicture(t.db, fresh, recoloured, ".png");
    expect([match.kind, match.recoloured]).toEqual(["near", true]);
    rmSync(join(dir, "hero.png"));
    await runIndexer({ db: t.db, source, config, full: false, progressWrite: () => {} });
    source = getSource(t.db, source.id) as Source;
  });

  it("finds a photo again after it is cropped, resized and compressed", async () => {
    const config = ConfigSchema.parse({ codeRoots: [] });
    writeFileSync(join(dir, "hero.png"), await scene(900, 600).png().toBuffer());
    await runIndexer({ db: t.db, source, config, full: false, progressWrite: () => {} });
    const fresh = getSource(t.db, source.id) as Source;
    const crop = await scene(420, 560).jpeg({ quality: 50 }).toBuffer();
    const match = await matchPicture(t.db, fresh, crop, ".jpg");
    expect([match.of, match.kind, nameOf(match.lead)]).toEqual(["picture", "near", "hero.png"]);
    expect(similarTo(t.db, fresh, match.lead ?? 0)).toEqual([]);

    const icon = await matchPicture(t.db, fresh, house, ".svg");
    expect(icon.of).toBe("icon");
    expect(icon.near.map(([id]) => nameOf(id))).not.toContain("hero.png");
    rmSync(join(dir, "hero.png"));
    await runIndexer({ db: t.db, source, config, full: false, progressWrite: () => {} });
    source = getSource(t.db, source.id) as Source;
  });
});

describe("reading an image", () => {
  it("draws an SVG that uses CSS variables and a broken namespace", async () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:x="ns_sfw;" viewBox="0 0 24 24"><path fill="var(--icon, red)" d="M4 4h16v8H4z"/></svg>';
    const drawing = await draw(Buffer.from(svg), "svg");
    expect(drawing.shapes).toHaveLength(1);
    expect(drawing.pale).toBe(false);
  });

  it("reads an icon that is drawn very faintly", async () => {
    const faint =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path opacity=".1" d="M4 4h16v8H4z"/></svg>';
    expect((await draw(Buffer.from(faint), "svg")).shapes).toHaveLength(1);
  });

  it("doesn't hang on a file made to slow it down", async () => {
    const start = Date.now();
    await draw(
      Buffer.from(`<svg><path fill="var(--a,${" ".repeat(200_000)}"/></svg>`),
      "svg",
    ).catch(() => null);
    expect(Date.now() - start).toBeLessThan(1000);
  });

  it("marks a white icon so the page can put it on a dark tile", async () => {
    const white =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="#fff"/></svg>';
    expect((await draw(Buffer.from(white), "svg")).pale).toBe(true);
  });

  it("compares the same after a round trip through the index", async () => {
    const [a, b] = await Promise.all([
      draw(house, "svg"),
      draw(readFileSync(fixture("bolt.svg")), "svg"),
    ]);
    const stored = unpackShapes(packShapes(b.shapes));
    expect(gap(a.shapes, stored)).toBeCloseTo(gap(a.shapes, b.shapes), 2);
  });
});

describe("the stock the page loads", () => {
  it("counts live references only, and has a picture for every image", () => {
    const stock = listStock(t.db, source.id);
    expect(stock.map((i) => [i.path, i.uses])).toEqual([
      ["bolt.svg", 0],
      ["confetti.svg", 0],
      ["house.svg", 1],
    ]);
    expect(listThumbs(t.db, source.id)).toHaveLength(3);
    expect(listUsages(t.db, stock[2]?.id ?? 0)).toEqual([{ path: "app.ts", line: 1, sure: true }]);
  });

  it("counts a reference once when a code folder is inside the project", async () => {
    const config = ConfigSchema.parse({ codeRoots: ["./", "."] });
    await runIndexer({ db: t.db, source, config, full: false, progressWrite: () => {} });
    expect(listStock(t.db, source.id).at(-1)?.uses).toBe(1);
  });

  it("forgets deleted files in a project too big for one query", () => {
    const { id } = seedSource(t.db, "/tmp/pika-huge");
    seedAsset(t.db, id, { name: "gone.svg", absPath: "/tmp/pika-huge/gone.svg" });
    const keep = Array.from({ length: 40_000 }, (_, i) => `/tmp/pika-huge/${i}.svg`);
    expect(deleteMissing(t.db, id, keep)).toBe(1);
  });
});
