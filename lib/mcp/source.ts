import { loadConfig } from "@/lib/config/load";
import type { Config } from "@/lib/config/schema";
import { type Db, getDb } from "@/lib/db/client";
import { findSourceByRoot } from "@/lib/db/queries/sources";
import type { Source } from "@/lib/db/schema";
import { indexerEvents, type StageEvent } from "@/lib/indexer/events";
import { runIndexer } from "@/lib/indexer/run";
import { RunActiveError } from "@/lib/indexer/run-registry";
import { openProject, projectRoot } from "@/lib/projects";
import { repoRootOf } from "./repo";

const inflight = new Map<string, Promise<void>>();

export class NotIndexedError extends Error {
  readonly code = "not_indexed";
  constructor(
    message: string,
    readonly remedy: string,
  ) {
    super(message);
    this.name = "NotIndexedError";
  }
}

export class IndexFailedError extends Error {
  readonly code = "index_failed";
  readonly remedy = "run `pigmento index` to see stage output, then retry";
  constructor(
    message: string,
    readonly stage?: string,
  ) {
    super(message);
    this.name = "IndexFailedError";
  }
}

export type ResolvedRepo = {
  db: Db;
  source: Source;
  config: Config;
  coldStarted: boolean;
};

// Resolves the mounted repo (git top-level of cwd) to its one source row, cold-
// starting a synchronous index (D4.3) when the repo has never been indexed.
export async function resolveRepoSource(
  opts: { cwd?: string; onProgress?: (ev: StageEvent) => void } = {},
): Promise<ResolvedRepo> {
  const root = projectRoot(repoRootOf(opts.cwd ?? process.cwd()));
  const db = getDb();
  const config = await loadConfig(root);

  const existing = findSourceByRoot(db, root);
  if (existing?.lastIndexedAt) return { db, source: existing, config, coldStarted: false };

  await coldStart(db, root, config, opts.onProgress);
  const source = findSourceByRoot(db, root);
  if (!source) throw new IndexFailedError("index completed but the source row is missing");
  return { db, source, config, coldStarted: true };
}

// In-process coalescing: two concurrent first tool calls share one index promise
// instead of the second hitting the cross-process RunActiveError sentinel.
function coldStart(
  db: Db,
  root: string,
  config: Config,
  onProgress?: (ev: StageEvent) => void,
): Promise<void> {
  const running = inflight.get(root);
  if (running) return running;
  const promise = doIndex(db, root, config, onProgress).finally(() => inflight.delete(root));
  inflight.set(root, promise);
  return promise;
}

export async function doIndex(
  db: Db,
  root: string,
  config: Config,
  onProgress?: (ev: StageEvent) => void,
): Promise<void> {
  const source = openProject(db, root);
  const bus = indexerEvents();
  const listener = (ev: StageEvent) => {
    if (ev.sourceId === source.id) onProgress?.(ev);
  };
  bus.on("event", listener);
  try {
    // stdout is the MCP JSON-RPC stream here; keep indexer progress off it
    // (progress reaches the client via onProgress -> notifications/progress).
    await runIndexer({ db, source, config, full: false, progressWrite: () => {} });
  } catch (e) {
    if (e instanceof RunActiveError) {
      throw new NotIndexedError(
        "an index run is already active for this repo",
        "another process is indexing; retry in a few seconds",
      );
    }
    throw new IndexFailedError(e instanceof Error ? e.message : String(e));
  } finally {
    bus.off("event", listener);
  }
}
