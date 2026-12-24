import { z } from "zod";
import { fail, ok } from "@/lib/api/response";
import { getDb } from "@/lib/db/client";
import { listExts } from "@/lib/db/queries/assets";

const Query = z.object({
  sourceId: z.coerce.number().int().positive(),
});

export async function GET(req: Request) {
  const url = new URL(req.url);
  const parsed = Query.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "invalid query", 400);
  return ok(listExts(getDb(), parsed.data.sourceId));
}
