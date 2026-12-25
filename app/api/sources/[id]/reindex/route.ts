import { z } from "zod";
import { fail, ok } from "@/lib/api/response";
import { loadConfig } from "@/lib/config/load";
import { getDb } from "@/lib/db/client";
import { getSource } from "@/lib/db/queries/sources";
import { startIndexerRun } from "@/lib/indexer/run";
import { RunActiveError } from "@/lib/indexer/run-registry";

const Params = z.object({ id: z.coerce.number().int().positive() });

const Body = z.object({ full: z.boolean().optional(), wait: z.boolean().optional() }).default({});

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const parsedParams = Params.safeParse(await ctx.params);
  if (!parsedParams.success) return fail("bad id", 400);

  const body = Body.safeParse(await req.json().catch(() => ({})));
  if (!body.success) return fail("invalid body", 400);

  const db = getDb();
  const source = getSource(db, parsedParams.data.id);
  if (!source) return fail("source not found", 404);

  const config = await loadConfig(source.root);
  try {
    const { promise } = startIndexerRun({ db, source, config, full: body.data.full ?? false });
    if (body.data.wait) await promise;
    else promise.catch(() => {});
  } catch (err) {
    if (err instanceof RunActiveError) return fail(err.message, 409);
    if (body.data.wait) return fail(err instanceof Error ? err.message : String(err), 500);
    throw err;
  }
  return ok(source, undefined, 202);
}
