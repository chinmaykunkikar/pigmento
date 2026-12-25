import { z } from "zod";
import { fail, ok } from "@/lib/api/response";
import { getDb } from "@/lib/db/client";
import { getSource } from "@/lib/db/queries/sources";
import { findAsset } from "@/lib/db/queries/stock";
import { similarTo } from "@/lib/match/find";

const Params = z.object({ id: z.coerce.number().int().positive() });

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const parsed = Params.safeParse(await ctx.params);
  if (!parsed.success) return fail("bad id", 400);
  const db = getDb();
  const asset = findAsset(db, parsed.data.id);
  const source = asset && getSource(db, asset.sourceId);
  if (!asset || !source) return fail("not found", 404);
  const near = similarTo(db, source, asset.id);
  return near ? ok(near) : fail("this image couldn't be drawn", 422);
}
