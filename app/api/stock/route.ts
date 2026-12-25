import { z } from "zod";
import { fail, ok } from "@/lib/api/response";
import { getDb } from "@/lib/db/client";
import { listStock } from "@/lib/db/queries/stock";

const Query = z.object({ sourceId: z.coerce.number().int().positive() });

export function GET(req: Request) {
  const parsed = Query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return fail("sourceId required", 400);
  return ok(listStock(getDb(), parsed.data.sourceId));
}
