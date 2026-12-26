import { spawn } from "node:child_process";
import type { ApiResponse } from "@/lib/api/response";
import type { Source } from "@/lib/db/schema";
import { repoRootOf } from "@/lib/mcp/repo";
import { projectRoot } from "@/lib/projects";
import { HOST, startPage, stopPage } from "./page";

export const HOW_TO_ADD_ANYWAY = "To add it all the same, use --anyway.";

type Options = { port?: string; browser: boolean; anyway: boolean };

const say = (line: string) => process.stdout.write(`${line}\n`);

export async function openPage(folder: string | undefined, options: Options): Promise<void> {
  const wanted = options.port === undefined ? null : Number(options.port);
  if (wanted !== null && (!Number.isInteger(wanted) || wanted < 1 || wanted > 65_535)) {
    throw new Error("--port must be a number between 1 and 65535");
  }
  const root = folder === undefined ? repoRootOf(process.cwd()) : projectRoot(folder);

  const { port, isNew } = await startPage(wanted);
  const project = await openIn(port, root, options.anyway);
  if ("error" in project && folder !== undefined) {
    if (isNew) await stopPage();
    throw new Error(project.isDoubt ? `${project.error} ${HOW_TO_ADD_ANYWAY}` : project.error);
  }
  if ("error" in project) {
    say(`${project.error} Pigmento is open at`);
    show(`http://localhost:${port}/`, options.browser);
  } else {
    say(`${project.label} is open at`);
    show(`http://localhost:${port}/?project=${project.id}`, options.browser);
  }
  const command = process.env.npm_command === "exec" ? "npx pigmento" : "pigmento";
  say(`It keeps running in the background. \`${command} stop\` ends it.`);
}

export async function closePage(): Promise<void> {
  say((await stopPage()) ? "Pigmento has stopped." : "Pigmento isn’t running.");
}

async function openIn(
  port: number,
  root: string,
  anyway: boolean,
): Promise<Source | { error: string; isDoubt: boolean }> {
  const res = await fetch(`http://${HOST}:${port}/api/sources`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ root, anyway }),
  });
  const unread = { success: false, error: `Pigmento couldn’t read ${root}.` } as const;
  const body: ApiResponse<Source> = await res.json().catch(() => unread);
  return body.success ? body.data : { error: body.error, isDoubt: res.status === 409 };
}

const OPENERS: Partial<Record<NodeJS.Platform, [string, string[]]>> = {
  darwin: ["open", []],
  win32: ["cmd", ["/c", "start", ""]],
};

function show(url: string, browser: boolean): void {
  say(`  ${url}`);
  if (!browser) return;
  const [command, args] = OPENERS[process.platform] ?? ["xdg-open", []];
  spawn(command, [...args, url], { stdio: "ignore", detached: true })
    .on("error", () => say("Open that address in your browser."))
    .unref();
}
