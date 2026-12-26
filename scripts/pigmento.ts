import { readFile, stat } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { Command } from "commander";
import { loadConfig } from "@/lib/config/load";
import { type Db, getDb } from "@/lib/db/client";
import { countAssets } from "@/lib/db/queries/assets";
import { getSource, listSources } from "@/lib/db/queries/sources";
import type { Source } from "@/lib/db/schema";
import { requireProject } from "@/lib/find-projects";
import { runIndexer } from "@/lib/indexer/run";
import { isAllowedExt } from "@/lib/match/ext";
import {
  type NewFile,
  PictureProblem,
  type Problem,
  type RankedImage,
  rankMatches,
} from "@/lib/match/find";
import type { VerdictKind } from "@/lib/match/verdict";
import { runInit } from "@/lib/mcp/init";
import { readToolLogTail } from "@/lib/mcp/log";
import { realpathOrSelf } from "@/lib/mcp/repo";
import { runMcpServer } from "@/lib/mcp/server";
import { doIndex, resolveRepoSource } from "@/lib/mcp/source";
import { forgetProject, NotAProject, openProject, projectRoot } from "@/lib/projects";
import { mergeBrief } from "@/lib/tidy/brief";
import { listSets } from "@/lib/tidy/sets";
import { isUnfinished } from "@/lib/tidy/status";
import { version } from "@/lib/version";
import { checkBranch } from "./check";
import { closePage, HOW_TO_ADD_ANYWAY, openPage } from "./open";

const out = (s: string) => process.stdout.write(`${s}\n`);
const err = (s: string) => process.stderr.write(`${s}\n`);

const PROBLEMS: Record<Problem, string> = {
  blank: "that image is blank, so there is nothing to compare",
  unreadable: "that file couldn't be read as an image",
  "empty-project": "this project has no images to compare it with",
};

const program = new Command();

program
  .name("pigmento")
  .description("Find out whether your project already has an icon")
  .version(version);

program
  .command("open [folder]", { isDefault: true })
  .description("Read a project's images and open the page (default: the project you are in)")
  .option("-p, --port <n>", "port for the page (default: the first free one from 9900)")
  .option("--no-browser", "print the address instead of opening it")
  .option("--anyway", "add the folder even if it doesn't look like a project", false)
  .action(openPage);

program.command("stop").description("Stop the page that runs in the background").action(closePage);

program
  .command("index")
  .description("Read new and changed files in every project")
  .option("--full", "read every image again", false)
  .action(async (opts: { full: boolean }) => {
    const db = getDb();
    const projects = listSources(db);
    if (projects.length === 0) throw new Error("no projects yet. run `pigmento` inside one");
    let failed = 0;
    for (const source of projects) {
      try {
        const config = await loadConfig(source.root);
        await runIndexer({ db, source, config, full: opts.full });
      } catch (e) {
        failed += 1;
        err(`${source.label}: ${e instanceof Error ? e.message : e}`);
      }
    }
    if (failed > 0) process.exitCode = 1;
  });

program
  .command("status")
  .description("List projects and how many images each one has")
  .option("--agent", "show recent agent tool calls instead", false)
  .action((opts: { agent: boolean }) => (opts.agent ? printToolCalls() : printProjects()));

const sourceCmd = program.command("source").description("Add, list or remove projects");

sourceCmd
  .command("add <folder>")
  .description("Add a project without opening the page")
  .option("-l, --label <label>", "name to show (default: the folder's name)")
  .option("--anyway", "add it even if it doesn't look like a project", false)
  .action(async (folder: string, opts: { label?: string; anyway: boolean }) => {
    if (!opts.anyway) {
      await requireProject(projectRoot(folder)).catch((e) => {
        throw e instanceof NotAProject ? new Error(`${e.message} ${HOW_TO_ADD_ANYWAY}`) : e;
      });
    }
    const { id, label, root } = openProject(getDb(), folder, opts.label);
    out(`added [${id}] ${label} -> ${root}`);
  });

sourceCmd.command("list").description("List projects").action(printProjects);

sourceCmd
  .command("remove <id-or-folder>")
  .description("Forget a project. Its files are not touched")
  .action((which: string) => {
    const db = getDb();
    const known = listSources(db).find(
      (s) => String(s.id) === which || s.root === realpathOrSelf(resolve(which)),
    );
    if (!known) throw new Error(`no project matches ${which}. see \`pigmento source list\``);
    out(`removed ${forgetProject(db, known.id).label}. its files were not touched`);
  });

program
  .command("match <file>")
  .description("Check a file against the project you are in")
  .option("-s, --source <id>", "check another project, by id")
  .option("-n, --top <n>", "how many files to list", "10")
  .option("--json", "machine-readable output", false)
  .action(async (file: string, opts: { source?: string; top: string; json: boolean }) => {
    const abs = resolve(file);
    const st = await stat(abs).catch(() => null);
    if (!st?.isFile()) throw new Error(`not a file: ${abs}`);
    if (!isAllowedExt(basename(abs))) {
      throw new Error("unsupported file type (svg, png, jpg, webp, gif only)");
    }
    const top = Number(opts.top);
    if (!Number.isInteger(top) || top < 1 || top > 50) {
      throw new Error("--top must be a number between 1 and 50");
    }

    const db = getDb();
    const source = opts.source
      ? await readProject(db, Number(opts.source))
      : (await resolveRepoSource()).source;

    const buf = await readFile(abs);
    const found = await rankMatches(db, source, buf, basename(abs), top).catch((e) => {
      throw e instanceof PictureProblem ? new Error(PROBLEMS[e.problem]) : e;
    });
    if (opts.json) {
      out(JSON.stringify(found, null, 2));
      return;
    }
    out(headline(found.verdict, source.label));
    for (const m of found.matches) out(row(m));
    const [first] = found.matches;
    if (first?.writeAs && found.verdict !== "none") out(`\nWrite it as ${first.writeAs}`);
    if (found.ifNew) out(`\n${newFileText(found.ifNew)}`);
  });

program
  .command("check [branch]")
  .description(
    "Check the colours your branch adds, compared with another one (default: the main one)",
  )
  .option("--strict", "fail when a colour has a name, or a name is not defined", false)
  .action(checkBranch);

program
  .command("plan")
  .description("Print the merges you chose on the page, as text for your coding agent")
  .action(async () => {
    const { db, source, config, coldStarted } = await resolveRepoSource();
    if (!coldStarted) await doIndex(db, source.root, config);
    const sets = listSets(db, source).filter(isUnfinished);
    if (sets.length > 0) out(mergeBrief(source.label, sets));
    else err(`no merges are waiting in ${source.label}. choose them on the page: run \`pigmento\``);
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

function printProjects(): void {
  const db = getDb();
  const projects = listSources(db);
  if (projects.length === 0) out("no projects yet. run `pigmento` inside one");
  for (const { id, label, root } of projects) {
    const images = String(countAssets(db, id)).padStart(6);
    out(`[${id}] ${label.padEnd(24)} ${images} images  ${root}`);
  }
}

function printToolCalls(): void {
  const calls = readToolLogTail();
  if (calls.length === 0) out("no agent tool calls logged");
  for (const { ts, tool, code, ms } of calls) {
    out(`${ts}  ${tool.padEnd(24)} ${code.padEnd(12)} ${String(ms).padStart(6)}ms`);
  }
}

async function readProject(db: Db, id: number): Promise<Source> {
  const known = getSource(db, id);
  if (known && !known.lastIndexedAt) {
    await doIndex(db, known.root, await loadConfig(known.root));
  }
  const source = getSource(db, id);
  if (!source) throw new Error(`no project has id ${id}`);
  return source;
}

function refs(n: number): string {
  return `${String(n).padStart(3)} ref${n === 1 ? " " : "s"}`;
}

function headline(verdict: VerdictKind, project: string): string {
  if (verdict === "same") return `${project} already has it`;
  if (verdict === "near") return `${project} has one very like it`;
  if (verdict === "none") return `No clear match in ${project}. Closest files:`;
  return `${project} may have it`;
}

function newFileText(file: NewFile): string {
  if ("folder" in file) return `If you add it, save it in ${file.folder}`;
  const written = file.writeAs ? ` and write it as ${file.writeAs}` : "";
  return `If you add it, save it as ${file.saveAs}${written}`;
}

function row({ score, usageCount, maybeUsageCount, relPath }: RankedImage): string {
  const maybe = maybeUsageCount > 0 ? `  (${maybeUsageCount} more might be this one)` : "";
  return `  ${String(Math.round(score * 100)).padStart(3)}%  ${refs(usageCount)}  ${relPath}${maybe}`;
}

program.parseAsync(process.argv).catch((e) => {
  err(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
