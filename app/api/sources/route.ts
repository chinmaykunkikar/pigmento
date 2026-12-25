import { z } from "zod";
import { fail, ok } from "@/lib/api/response";
import { loadConfig } from "@/lib/config/load";
import { getDb } from "@/lib/db/client";
import { listSources } from "@/lib/db/queries/sources";
import { startIndexerRun } from "@/lib/indexer/run";
import { RunActiveError } from "@/lib/indexer/run-registry";
import { openProject, ProjectError } from "@/lib/projects";

const AddBody = z.object({
  root: z.string().min(1),
  label: z.string().min(1).optional(),
});

export async function GET() {
  return ok(listSources(getDb()));
}

export async function POST(req: Request) {
  const parsed = AddBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "invalid body", 400);
  const db = getDb();
  try {
    const source = openProject(db, parsed.data.root, parsed.data.label);
    const config = await loadConfig(source.root);
    const { promise } = startIndexerRun({ db, source, config, full: false });
    // detached: progress streams over /api/status; errors land in index_runs + run-error events
    promise.catch(() => {});
    return ok(source, undefined, 202);
  } catch (err) {
    if (err instanceof RunActiveError) return ok(openProject(db, parsed.data.root));
    if (err instanceof ProjectError) return fail(err.message, 400);
    throw err;
  }
}
