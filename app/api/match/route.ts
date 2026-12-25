import { fail, ok } from "@/lib/api/response";
import { getDb } from "@/lib/db/client";
import { getSource } from "@/lib/db/queries/sources";
import { isAllowedExt } from "@/lib/match/ext";
import { MAX_MATCH_BYTES, matchPicture, PictureProblem } from "@/lib/match/find";

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const sourceId = Number(form?.get("sourceId"));
  if (!(file instanceof File) || !Number.isInteger(sourceId) || sourceId <= 0) {
    return fail("expected a sourceId and a file", 400);
  }
  if (file.size === 0) return fail("blank", 422);
  if (file.size > MAX_MATCH_BYTES) return fail("too-big", 413);
  if (!isAllowedExt(file.name)) return fail("unreadable", 415);

  const db = getDb();
  const source = getSource(db, sourceId);
  if (!source) return fail("source not found", 404);
  try {
    return ok(await matchPicture(db, source, Buffer.from(await file.arrayBuffer()), file.name));
  } catch (err) {
    if (err instanceof PictureProblem) return fail(err.problem, 422);
    throw err;
  }
}
