import type { Db } from "@/lib/db/client";
import { findMatches, type MatchBuckets } from "@/lib/db/queries/matches";
import type { QuerySignature } from "./ext";
import { computeSignature } from "./signature";

export const MAX_MATCH_BYTES = 2 * 1024 * 1024;

export async function matchFile(
  db: Db,
  sourceId: number,
  buf: Buffer,
  name: string,
): Promise<{ signature: QuerySignature; buckets: MatchBuckets }> {
  const signature = await computeSignature(buf, name);
  return { signature, buckets: findMatches(db, sourceId, signature) };
}
