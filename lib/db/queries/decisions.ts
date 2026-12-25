import { and, asc, eq } from "drizzle-orm";
import type { Choice } from "@/lib/tidy/status";
import type { Db } from "../client";
import { assets, type Decision, decisions } from "../schema";

export function listDecisions(db: Db, sourceId: number): Decision[] {
  return db.select().from(decisions).where(eq(decisions.sourceId, sourceId)).all();
}

export type Merge = Decision & { keep: string };

export function listMerges(db: Db, sourceId: number): Merge[] {
  return listDecisions(db, sourceId).filter((d): d is Merge => d.keep !== null);
}

export function saveChoice(db: Db, sourceId: number, hash: string, choice: Choice): boolean {
  const which = and(eq(decisions.sourceId, sourceId), eq(decisions.hash, hash));
  return db.transaction((tx) => {
    if (choice === "open") {
      tx.delete(decisions).where(which).run();
      return true;
    }
    if (choice === "done") {
      return tx.update(decisions).set({ done: true }).where(which).run().changes > 0;
    }
    const now = tx
      .select({ path: assets.relPath })
      .from(assets)
      .where(and(eq(assets.sourceId, sourceId), eq(assets.contentHash, hash)))
      .orderBy(asc(assets.relPath))
      .all()
      .map(({ path }) => path);
    if (now.length === 0) return tx.delete(decisions).where(which).run().changes > 0;
    const keep = choice === "separate" ? null : choice.keep;
    if (keep !== null && !now.includes(keep)) return false;
    const before = tx.select().from(decisions).where(which).get();
    const merging = keep !== null && before?.keep ? before : null;
    const values = {
      keep,
      copies: [...new Set([...(merging?.copies ?? []), ...now])],
      leftover: merging?.leftover ?? [],
      done: false,
      decidedAt: new Date().toISOString(),
    };
    tx.insert(decisions)
      .values({ sourceId, hash, ...values })
      .onConflictDoUpdate({ target: [decisions.sourceId, decisions.hash], set: values })
      .run();
    return true;
  });
}

type Progress = Pick<Decision, "leftover" | "done"> & { was: Decision };

export function saveProgress(db: Db, progress: Progress[]): void {
  db.transaction((tx) => {
    for (const { was, leftover, done } of progress) {
      const unchanged = and(
        eq(decisions.id, was.id),
        eq(decisions.decidedAt, was.decidedAt),
        eq(decisions.done, was.done),
      );
      tx.update(decisions).set({ leftover, done }).where(unchanged).run();
    }
  });
}
