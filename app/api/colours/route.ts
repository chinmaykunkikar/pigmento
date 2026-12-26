import { z } from "zod";
import { fail, ok } from "@/lib/api/response";
import { getDb } from "@/lib/db/client";
import { findPalette } from "@/lib/db/queries/palettes";

const Query = z.object({ sourceId: z.coerce.number().int().positive() });

export function GET(req: Request) {
  const parsed = Query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return fail("sourceId required", 400);
  return ok(findPalette(getDb(), parsed.data.sourceId));
}
