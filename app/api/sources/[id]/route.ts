import { z } from "zod";
import { fail, ok } from "@/lib/api/response";
import { getDb } from "@/lib/db/client";
import { forgetProject, ProjectError } from "@/lib/projects";

const Params = z.object({ id: z.coerce.number().int().positive() });

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const parsed = Params.safeParse(await ctx.params);
  if (!parsed.success) return fail("bad id", 400);
  try {
    return ok(forgetProject(getDb(), parsed.data.id));
  } catch (err) {
    if (err instanceof ProjectError) return fail(err.message, 409);
    throw err;
  }
}
