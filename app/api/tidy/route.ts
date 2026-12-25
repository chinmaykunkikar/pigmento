import { z } from "zod";
import { fail, ok } from "@/lib/api/response";
import { getDb } from "@/lib/db/client";
import { saveChoice } from "@/lib/db/queries/decisions";
import { getSource } from "@/lib/db/queries/sources";
import { listSets } from "@/lib/tidy/sets";

const Query = z.object({ sourceId: z.coerce.number().int().positive() });

const Body = z.object({
  sourceId: z.number().int().positive(),
  hash: z.string().min(1),
  choice: z.union([z.enum(["separate", "open", "done"]), z.object({ keep: z.string().min(1) })]),
});

export function GET(req: Request) {
  const parsed = Query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return fail("sourceId required", 400);
  const db = getDb();
  const source = getSource(db, parsed.data.sourceId);
  if (!source) return fail("source not found", 404);
  return ok(listSets(db, source));
}

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "invalid body", 400);
  const { sourceId, hash, choice } = parsed.data;
  const db = getDb();
  if (!getSource(db, sourceId)) return fail("source not found", 404);
  if (!saveChoice(db, sourceId, hash, choice)) return fail("those files have changed", 409);
  return ok(null);
}
