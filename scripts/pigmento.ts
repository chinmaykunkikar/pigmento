import { readFile, stat } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { Command } from "commander";
import { loadConfig } from "@/lib/config/load";
import { getDb } from "@/lib/db/client";
import { countAssets } from "@/lib/db/queries/assets";
import { addSource, listSources } from "@/lib/db/queries/sources";
import { runIndexer } from "@/lib/indexer/run";
import { isAllowedExt } from "@/lib/match/ext";
import { PictureProblem, type Problem, type RankedImage, rankMatches } from "@/lib/match/find";
import type { VerdictKind } from "@/lib/match/verdict";
import { runInit } from "@/lib/mcp/init";
import { readToolLogTail } from "@/lib/mcp/log";
import { repoRootOf } from "@/lib/mcp/repo";
import { runMcpServer } from "@/lib/mcp/server";
import { version } from "@/lib/version";

const out = (s: string) => process.stdout.write(`${s}\n`);
const err = (s: string) => process.stderr.write(`${s}\n`);

const PROBLEMS: Record<Problem, string> = {
  blank: "that image is blank, so there is nothing to compare",
  unreadable: "that file couldn't be read as an image",
  "empty-project": "no images in the index. run `pnpm pigmento index` first",
};

const program = new Command();

program
  .name("pigmento")
  .description("pigmento · find out whether your codebase already has an icon")
  .version(version);

program
  .command("index")
  .description("Index all configured sources")
  .option("--full", "drop caches and re-scan everything", false)
  .action(async (opts: { full: boolean }) => {
    const db = getDb();
    const config = await loadConfig();
    const srcs = listSources(db);
    if (srcs.length === 0) {
      err("no sources configured. run `pnpm pigmento source add <path>` first");
      process.exit(1);
    }
    let failed = 0;
    for (const source of srcs) {
      await runIndexer({ db, source, config, full: opts.full }).catch((e: Error) => {
        failed += 1;
        err(`${source.label}: ${e.message}`);
      });
    }
    if (failed > 0) process.exit(1);
  });

program
  .command("status")
  .description("Show index status per source")
  .option("--agent", "show recent MCP tool calls instead", false)
  .action((opts: { agent: boolean }) => {
    if (opts.agent) {
      const tail = readToolLogTail(`${repoRootOf(process.cwd())}/data/pika.db`);
      if (tail.length === 0) {
        out("no agent tool calls logged");
        return;
      }
      for (const e of tail) {
        out(`${e.ts}  ${e.tool.padEnd(24)} ${e.code.padEnd(12)} ${String(e.ms).padStart(6)}ms`);
      }
      return;
    }
    const db = getDb();
    const srcs = listSources(db);
    if (srcs.length === 0) {
      out("no sources configured");
      return;
    }
    for (const s of srcs) {
      const n = countAssets(db, s.id);
      const label = s.label.padEnd(24);
      const n6 = String(n).padStart(6);
      out(`[${s.id}] ${label} ${n6} assets  ${s.root}`);
    }
  });

const sourceCmd = program.command("source").description("Manage sources");

sourceCmd
  .command("add <path>")
  .description("Add a new source directory")
  .option("-l, --label <label>", "human-readable label")
  .action(async (path: string, opts: { label?: string }) => {
    const abs = resolve(path);
    const st = await stat(abs).catch(() => null);
    if (!st) {
      err(`path does not exist: ${abs}`);
      process.exit(1);
    }
    if (!st.isDirectory()) {
      err(`not a directory: ${abs}`);
      process.exit(1);
    }
    const db = getDb();
    const label = opts.label ?? basename(abs);
    const row = addSource(db, { root: abs, label });
    out(`added [${row.id}] ${row.label} -> ${row.root}`);
  });

sourceCmd
  .command("list")
  .description("List configured sources")
  .action(() => {
    const db = getDb();
    const srcs = listSources(db);
    if (srcs.length === 0) {
      out("no sources configured");
      return;
    }
    for (const s of srcs) {
      out(`[${s.id}] ${s.label}  ${s.root}`);
    }
  });

program
  .command("match <file>")
  .description("Find matches for a file in an indexed source")
  .option("-s, --source <id>", "source id (defaults to first source)")
  .option("-n, --top <n>", "how many files to list", "10")
  .option("--json", "machine-readable output", false)
  .action(async (file: string, opts: { source?: string; top: string; json: boolean }) => {
    const abs = resolve(file);
    const st = await stat(abs).catch(() => null);
    if (!st?.isFile()) {
      err(`not a file: ${abs}`);
      process.exit(1);
    }
    if (!isAllowedExt(basename(abs))) {
      err("unsupported file type (svg, png, jpg, webp, gif only)");
      process.exit(1);
    }

    const db = getDb();
    const sources = listSources(db);
    const source = opts.source ? sources.find((s) => s.id === Number(opts.source)) : sources[0];
    if (!source) {
      err(opts.source ? `source ${opts.source} not found` : "no sources configured");
      process.exit(1);
    }

    const top = Number(opts.top);
    if (!Number.isInteger(top) || top < 1 || top > 50) {
      err("--top must be an integer between 1 and 50");
      process.exit(1);
    }

    const buf = await readFile(abs);
    const found = await rankMatches(db, source, buf, basename(abs), top).catch((e) => {
      if (!(e instanceof PictureProblem)) throw e;
      err(PROBLEMS[e.problem]);
      process.exit(1);
    });
    if (opts.json) {
      out(JSON.stringify(found, null, 2));
      return;
    }
    out(headline(found.verdict, source.label));
    for (const m of found.matches) out(row(m));
  });

program
  .command("mcp")
  .description("Run the MCP stdio server (agent surface)")
  .action(async () => {
    await runMcpServer();
  });

program
  .command("init")
  .description("Write the pigmento agent-guidance block into CLAUDE.md / AGENTS.md")
  .action(() => {
    for (const p of runInit().written) out(`wrote block -> ${p}`);
  });

function refs(n: number): string {
  return `${String(n).padStart(3)} ref${n === 1 ? " " : "s"}`;
}

function headline(verdict: VerdictKind, project: string): string {
  if (verdict === "same") return `${project} already has it`;
  if (verdict === "near") return `${project} has one very like it`;
  if (verdict === "none") return `No clear match in ${project}. Nearest shapes:`;
  return `${project} may have it`;
}

function row({ score, usageCount, relPath }: RankedImage): string {
  return `  ${String(Math.round(score * 100)).padStart(3)}%  ${refs(usageCount)}  ${relPath}`;
}

program.parseAsync(process.argv).catch((e) => {
  err(String(e));
  process.exit(1);
});
