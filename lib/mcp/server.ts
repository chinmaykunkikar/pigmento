import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import type { StageEvent } from "@/lib/indexer/events";
import { ProjectError } from "@/lib/projects";
import { version } from "@/lib/version";
import { findColour, JOBS } from "./colours";
import { err } from "./envelope";
import { appendToolLog, argDigest } from "./log";
import { IndexFailedError, NotIndexedError, type ResolvedRepo, resolveRepoSource } from "./source";
import { findSimilarAsset } from "./tools";

type ProgressExtra = {
  _meta?: { progressToken?: string | number };
  sendNotification: (n: {
    method: "notifications/progress";
    params: { progressToken: string | number; progress: number; message?: string };
  }) => Promise<void>;
};

function mapError(e: unknown): object {
  if (e instanceof ProjectError) {
    return err("invalid_input", e.message, "start the MCP server from inside a project folder");
  }
  if (e instanceof NotIndexedError) return err("not_indexed", e.message, e.remedy);
  if (e instanceof IndexFailedError) {
    return { ...err("index_failed", e.message, e.remedy), stage: e.stage };
  }
  return err(
    "internal",
    e instanceof Error ? e.message : String(e),
    "retry; if it persists, run `pigmento index` manually",
  );
}

function toResult(env: object) {
  const isError = "ok" in env && (env as { ok: unknown }).ok === false;
  return { content: [{ type: "text" as const, text: JSON.stringify(env, null, 2) }], isError };
}

function progressForwarder(extra: ProgressExtra) {
  let n = 0;
  return (ev: StageEvent) => {
    const token = extra._meta?.progressToken;
    if (token === undefined || ev.type !== "stage-end") return;
    n += 1;
    void extra.sendNotification({
      method: "notifications/progress",
      params: {
        progressToken: token,
        progress: n,
        message: `indexing: ${ev.stage} (${ev.detail})`,
      },
    });
  };
}

const SERVER_INSTRUCTIONS = `pigmento knows every icon, image file and colour in this repository. Before adding a new icon or image, call find_similar_asset with its path to check whether the repo already has one like it, and reuse that file if so, with the path in writeAs when there is one. If you do add the file, save it where ifNew says.
Before typing a colour value into code, call find_colour with the value and what it is for, and write the name in writeAs when there is one.
Both tools are read-only. The first call on an unindexed repo runs a synchronous full index and may take a while; if a call times out, retry and the index resumes.`;

export function buildServer(): McpServer {
  const server = new McpServer(
    { name: "pigmento", version },
    { instructions: SERVER_INSTRUCTIONS },
  );
  async function dispatch(
    name: string,
    args: unknown,
    extra: ProgressExtra,
    fn: (repo: ResolvedRepo) => Promise<object> | object,
  ) {
    const t0 = Date.now();
    let env: object;
    try {
      const repo = await resolveRepoSource({ onProgress: progressForwarder(extra) });
      env = await fn(repo);
    } catch (e) {
      env = mapError(e);
    }
    const code =
      "ok" in env && (env as { ok: unknown }).ok === false
        ? String((env as Record<string, unknown>).code)
        : "ok";
    try {
      appendToolLog({
        ts: new Date().toISOString(),
        tool: name,
        argDigest: argDigest(args),
        code,
        ms: Date.now() - t0,
      });
    } catch {
      // logging is best-effort; never fail a tool call over the audit log
    }
    return toResult(env);
  }

  const FIRST_CALL =
    "First call on an unindexed repo triggers a synchronous full index and may take a while; retry on timeout.";
  const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;

  server.registerTool(
    "find_similar_asset",
    {
      title: "Find similar asset",
      description: `Find out whether the repo already has an icon or image like this one. Icons are compared by shape, photos and illustrations as whole images. Returns a verdict (same, near, drawn, named, close, none) and the closest files, best first. usageCount is lines that use that exact file; maybeUsageCount is lines that name it but could mean another file. writeAs is the path as this repo's code writes it, or null when the code uses relative paths or has no example. When there is no sure match, ifNew says where the nearest files suggest saving a new one, or is null when they don't agree. ${FIRST_CALL}`,
      inputSchema: {
        path: z.string().describe("path to an image file inside the repo or OS temp dir"),
        topN: z.number().int().min(1).max(50).optional().describe("max results (default 10)"),
      },
      annotations: READ_ONLY,
    },
    (args, extra) =>
      dispatch("find_similar_asset", args, extra, (r) => findSimilarAsset(r.db, r.source, args)),
  );

  server.registerTool(
    "find_colour",
    {
      title: "Find colour",
      description: `Find out whether this repo's code already has a colour, and which name to write for it. verdict: have; use-token (typed by hand here, but a named colour looks the same); near (you couldn't tell it from yours); see-through, dark-only or elsewhere (a name gives this colour only at some opacity, in dark mode or in another theme, so it won't do here); new (nothing looks the same, so check closest before you add yours). say is the answer in words. writeAs is what to write: a name, or the value the code already uses when it has no name; null when nothing fits for sure, or when a name would lose the opacity. names has the name used most for each job, where it is defined, what it turns into in dark mode, and like, a real line that uses it: write it the way that line or the file you are editing does, for example as a Tailwind class or with a Sass module in front. ${FIRST_CALL} It answers from the last time the repo was read; \`pigmento index\` reads it again.`,
      inputSchema: {
        colour: z
          .string()
          .min(1)
          .max(300)
          .describe("one CSS colour value, such as #e6e6e6 or rgb(0 0 0 / 50%)"),
        job: z.enum(JOBS).optional().describe("what the colour is for"),
      },
      annotations: READ_ONLY,
    },
    (args, extra) => dispatch("find_colour", args, extra, (r) => findColour(r.db, r.source, args)),
  );

  return server;
}

export async function runMcpServer(): Promise<void> {
  const server = buildServer();
  await server.connect(new StdioServerTransport());
}
