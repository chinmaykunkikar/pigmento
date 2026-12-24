import { fail, ok } from "@/lib/api/response";
import { getDb } from "@/lib/db/client";
import type { MatchBuckets } from "@/lib/db/queries/matches";
import { getSource } from "@/lib/db/queries/sources";
import { isAllowedExt, type QuerySignature } from "@/lib/match/ext";
import { MAX_MATCH_BYTES, matchFile } from "@/lib/match/find";

export type MatchResponse = {
  signature: QuerySignature;
  buckets: MatchBuckets;
};

export async function POST(req: Request) {
  const ct = req.headers.get("content-type") ?? "";
  if (!ct.includes("multipart/form-data")) {
    return fail("expected multipart/form-data", 400);
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail("invalid form data", 400);
  }

  const sourceIdRaw = form.get("sourceId");
  const file = form.get("file");
  if (typeof sourceIdRaw !== "string" || !(file instanceof File)) {
    return fail("missing sourceId or file", 400);
  }
  const sourceId = Number(sourceIdRaw);
  if (!Number.isInteger(sourceId) || sourceId <= 0) {
    return fail("invalid sourceId", 400);
  }
  if (file.size === 0) return fail("file is empty", 400);
  if (file.size > MAX_MATCH_BYTES) {
    return fail(`file exceeds ${MAX_MATCH_BYTES / 1024 / 1024} MB`, 413);
  }
  if (!isAllowedExt(file.name)) {
    return fail("unsupported file type (svg, png, jpg, webp, gif only)", 415);
  }

  const db = getDb();
  const source = getSource(db, sourceId);
  if (!source) return fail("source not found", 404);

  const buf = Buffer.from(await file.arrayBuffer());
  return ok<MatchResponse>(await matchFile(db, sourceId, buf, file.name));
}
