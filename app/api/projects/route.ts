import { homedir } from "node:os";
import { ok } from "@/lib/api/response";
import { canChooseFolder } from "@/lib/choose-folder";
import { getDb } from "@/lib/db/client";
import { listSources } from "@/lib/db/queries/sources";
import { findProjects } from "@/lib/find-projects";

export async function GET() {
  const known = listSources(getDb()).map(({ root }) => root);
  return ok({ home: homedir(), found: await findProjects(known), canChoose: canChooseFolder() });
}
