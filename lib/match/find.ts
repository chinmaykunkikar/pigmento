import { basename } from "node:path";
import type { Db } from "@/lib/db/client";
import { listPackedShapes, listStock } from "@/lib/db/queries/stock";
import type { Source } from "@/lib/db/schema";
import { hashBuffer } from "@/lib/indexer/hash";
import { unpackShapes } from "./compare";
import { draw } from "./draw";
import { extensionOf } from "./ext";
import type { Kind } from "./kind";
import { knownDrawings } from "./known";
import { unpackScene } from "./scene";
import {
  judge,
  judgePicture,
  nearest,
  nearestPictures,
  type Query,
  type StockShape,
  type Verdict,
  type VerdictKind,
} from "./verdict";
import { meaningfulWords } from "./words";

export const MAX_MATCH_BYTES = 10 * 1024 * 1024;
const LIMIT = 300;

export type Problem = "unreadable" | "blank" | "empty-project";

export class PictureProblem extends Error {
  readonly name = "PictureProblem";
  constructor(readonly problem: Problem) {
    super(problem);
  }
}

export type PictureMatch = Verdict & { pale: boolean; width: number; height: number };

export type Near = [id: number, gap: number][];

const loaded = new Map<number, { indexedAt: string | null; stock: StockShape[] }>();

function stockShapes(db: Db, source: Source): StockShape[] {
  const hit = loaded.get(source.id);
  if (hit && source.lastIndexedAt && hit.indexedAt === source.lastIndexedAt) return hit.stock;
  const stock = listPackedShapes(db, source.id).map(({ id, hash, kind, name, shapes, scene }) => ({
    id,
    kind: kind ?? "icon",
    hash,
    words: meaningfulWords(name),
    shapes: unpackShapes(shapes),
    scene: scene ? unpackScene(scene) : null,
  }));
  loaded.set(source.id, { indexedAt: source.lastIndexedAt, stock });
  return stock;
}

export async function matchPicture(
  db: Db,
  source: Source,
  buf: Buffer,
  name: string,
): Promise<PictureMatch> {
  const stock = stockShapes(db, source);
  if (stock.length === 0) throw new PictureProblem("empty-project");
  const { content: hash } = await hashBuffer(buf);
  const copy = stock.find((s) => s.hash === hash);
  const drawing = await draw(buf, extensionOf(name), true).catch(() => null);
  if (!drawing && !copy) throw new PictureProblem("unreadable");
  const shapes = drawing?.shapes.slice(-1) ?? [];
  if (shapes.length === 0 && !copy) throw new PictureProblem("blank");
  const query = {
    hash,
    words: meaningfulWords(name),
    shapes,
    scene: drawing?.scene ?? null,
    solid: drawing?.solid ?? false,
  };
  const kind = copy?.kind ?? drawing?.kind ?? "icon";
  const onPlainBackground = (drawing?.shapes.length ?? 0) > 1;
  const verdict = await judgeAs(kind, onPlainBackground, query, stock);
  const { pale = false, width = 0, height = 0 } = drawing ?? {};
  return { ...verdict, pale, width, height };
}

async function judgeAs(
  kind: Kind,
  onPlainBackground: boolean,
  query: Query,
  stock: StockShape[],
): Promise<Verdict> {
  const known = query.shapes.length > 0 ? await knownDrawings() : [];
  const icons = stock.filter((s) => s.kind === "icon");
  const pictures = stock.filter((s) => s.kind === "picture");
  const asIcon = () => judge(query, icons, known);
  const asPicture = () => judgePicture(query, pictures);
  const first = kind === "icon" ? asIcon() : asPicture();
  if (isSure(first) || (kind === "picture" && !onPlainBackground)) return first;
  const second = kind === "icon" ? asPicture() : asIcon();
  return isSure(second) ? second : first;
}

function isSure({ kind }: Verdict): boolean {
  return kind === "same" || kind === "near";
}

export function similarTo(db: Db, source: Source, assetId: number): Near | null {
  const stock = stockShapes(db, source);
  const own = stock.find((s) => s.id === assetId);
  if (!own) return null;
  const others = stock.filter((s) => s.id !== assetId && s.kind === own.kind);
  if (own.kind === "picture" && own.scene) return toNear(nearestPictures(own.scene, others));
  if (own.kind === "icon" && own.shapes.length > 0) return toNear(nearest(own.shapes, others));
  return null;
}

function toNear(ranked: [StockShape, number][]): Near {
  return ranked.slice(0, LIMIT).map(([s, away]) => [s.id, Number(away.toFixed(4))]);
}

export type RankedImage = {
  relPath: string;
  name: string;
  score: number;
  via: "exact" | "shape" | "picture" | "name";
  usageCount: number;
  maybeUsageCount: number;
};

export async function rankMatches(
  db: Db,
  source: Source,
  buf: Buffer,
  name: string,
  topN: number,
): Promise<{ verdict: VerdictKind; matches: RankedImage[] }> {
  const found = await matchPicture(db, source, buf, name);
  const { content } = await hashBuffer(buf);
  const images = new Map(listStock(db, source.id).map((image) => [image.id, image]));
  const gaps = new Map(found.near);
  const byName = found.kind === "named" || found.kind === "drawn" ? found.lead : null;
  const order = [found.lead, ...gaps.keys()].filter((id): id is number => id !== null);
  const matches = [...new Set(order)].flatMap((id): RankedImage[] => {
    const image = images.get(id);
    if (!image) return [];
    const exact = image.hash === content;
    const like = Math.max(0, Math.min(0.99, 1 - (gaps.get(id) ?? 1)));
    return [
      {
        relPath: image.path,
        name: basename(image.path),
        score: exact ? 1 : Number(like.toFixed(2)),
        via: viaOf(exact, id === byName, found.of),
        usageCount: image.uses,
        maybeUsageCount: image.maybe,
      },
    ];
  });
  return { verdict: found.kind, matches: matches.slice(0, topN) };
}

function viaOf(exact: boolean, byName: boolean, kind: Kind): RankedImage["via"] {
  if (exact) return "exact";
  if (byName) return "name";
  return kind === "icon" ? "shape" : "picture";
}
