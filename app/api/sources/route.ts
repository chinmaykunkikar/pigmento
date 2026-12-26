import { z } from "zod";
import { fail, ok } from "@/lib/api/response";
import { loadConfig } from "@/lib/config/load";
import { getDb } from "@/lib/db/client";
import { findSourceByRoot, listSources } from "@/lib/db/queries/sources";
import { requireProject } from "@/lib/find-projects";
import { startIndexerRun } from "@/lib/indexer/run";
import { RunActiveError } from "@/lib/indexer/run-registry";
import { NotAProject, openProject, ProjectError, projectRoot } from "@/lib/projects";

const AddBody = z.object({
  root: z.string().min(1),
  anyway: z.boolean().default(false),
});

export async function GET() {
  return ok(listSources(getDb()));
}

export async function POST(req: Request) {
  const parsed = AddBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "invalid body", 400);
  const db = getDb();
  try {
    const root = projectRoot(parsed.data.root);
    if (!parsed.data.anyway && !findSourceByRoot(db, root)) await requireProject(root);
    const source = openProject(db, root);
    const config = await loadConfig(source.root);
    const { promise } = startIndexerRun({ db, source, config, full: false });
    // detached: progress streams over /api/status; errors land in index_runs + run-error events
    promise.catch(() => {});
    return ok(source, undefined, 202);
  } catch (err) {
    if (err instanceof RunActiveError) return ok(openProject(db, parsed.data.root));
    if (err instanceof NotAProject) return fail(err.message, 409, { holds: err.holds });
    if (err instanceof ProjectError) return fail(err.message, 400);
    throw err;
  }
}
