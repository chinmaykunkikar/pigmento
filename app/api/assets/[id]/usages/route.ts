import { z } from "zod";
import { fail, ok } from "@/lib/api/response";
import { getDb } from "@/lib/db/client";
import { listUsages } from "@/lib/db/queries/stock";

const Params = z.object({ id: z.coerce.number().int().positive() });

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const parsed = Params.safeParse(await ctx.params);
  if (!parsed.success) return fail("bad id", 400);
  return ok(listUsages(getDb(), parsed.data.id));
}
