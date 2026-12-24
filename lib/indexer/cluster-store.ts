import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { clusterMembers, clusters } from "../db/schema";
import type { HashCluster } from "./cluster-hash";

export function rebuildClusters(db: Db, sourceId: number, hash: HashCluster[]): void {
  db.transaction((tx) => {
    tx.delete(clusters).where(eq(clusters.sourceId, sourceId)).run();

    for (const c of hash) {
      const [row] = tx
        .insert(clusters)
        .values({ sourceId, kind: "hash", key: c.key, size: c.memberIds.length })
        .returning()
        .all();
      if (!row) continue;
      for (const aid of c.memberIds) {
        tx.insert(clusterMembers)
          .values({
            clusterId: row.id,
            assetId: aid,
            role: aid === c.canonicalId ? "canonical" : "member",
          })
          .run();
      }
    }
  });
}
