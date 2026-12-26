import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { resolve } from "node:path";
import type { ApiResponse } from "@/lib/api/response";
import type { Source } from "@/lib/db/schema";
import { repoRootOf } from "@/lib/mcp/repo";
import { projectRoot } from "@/lib/projects";

const HOST = "127.0.0.1";
const FIRST_PORT = 9900;
const STARTUP_MS = 20_000;
export const HOW_TO_ADD_ANYWAY = "To add it all the same, use --anyway.";

type Options = { port?: string; browser: boolean; anyway: boolean };

const say = (line: string) => process.stdout.write(`${line}\n`);

export async function openPage(folder: string | undefined, options: Options): Promise<void> {
  const root = projectRoot(folder ?? repoRootOf(process.cwd()));
  const wanted = Number(options.port ?? FIRST_PORT);
  if (!Number.isInteger(wanted) || wanted < 1 || wanted > 65_535) {
    throw new Error("--port must be a number between 1 and 65535");
  }

  if (await isPigmento(wanted)) {
    show(await openIn(wanted, root, options.anyway), options.browser);
    return;
  }

  const port = options.port ? wanted : await freePort(wanted);
  const server = startServer(port);
  const stopped = new Promise<number>((done) => {
    server.on("exit", (code) => done(code ?? 0));
  });
  try {
    await Promise.race([
      waitFor(port),
      stopped.then((code) => {
        throw new Error(`the page stopped before it was ready (code ${code})`);
      }),
    ]);
    show(await openIn(port, root, options.anyway), options.browser);
  } catch (e) {
    server.kill();
    throw e;
  }
  say("Press Ctrl+C to stop.");
  const stopWithoutWaitingForOpenTabs = () => server.kill("SIGKILL");
  process.on("SIGINT", stopWithoutWaitingForOpenTabs);
  process.on("SIGTERM", stopWithoutWaitingForOpenTabs);
  await stopped;
}

function startServer(port: number) {
  const app = resolve(import.meta.dirname, "app");
  const entry = resolve(app, "server.js");
  if (!existsSync(entry)) {
    throw new Error(
      "this checkout has no packaged page. use `pnpm dev`, or `pnpm build:cli` first",
    );
  }
  return spawn(process.execPath, [entry], {
    cwd: app,
    env: { ...process.env, NODE_ENV: "production", PORT: String(port), HOSTNAME: HOST },
    stdio: ["ignore", "ignore", "inherit"],
  });
}

async function isPigmento(port: number): Promise<boolean> {
  const res = await fetch(`http://${HOST}:${port}/api/sources`, {
    signal: AbortSignal.timeout(1500),
  }).catch(() => null);
  if (!res?.ok) return false;
  const body = await res.json().catch(() => null);
  return body?.success === true && Array.isArray(body.data);
}

function isFree(port: number): Promise<boolean> {
  return new Promise((done) => {
    const probe = createServer();
    probe.once("error", () => done(false));
    probe.listen(port, HOST, () => probe.close(() => done(true)));
  });
}

async function freePort(first: number): Promise<number> {
  for (let port = first; port < first + 50; port++) {
    if (await isFree(port)) return port;
  }
  throw new Error(`ports ${first} to ${first + 49} are all in use. pass --port`);
}

async function waitFor(port: number): Promise<void> {
  const end = Date.now() + STARTUP_MS;
  while (Date.now() < end) {
    if (await isPigmento(port)) return;
    await new Promise((next) => setTimeout(next, 100));
  }
  throw new Error("the page did not start in time");
}

async function openIn(port: number, root: string, anyway: boolean): Promise<string> {
  const res = await fetch(`http://${HOST}:${port}/api/sources`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ root, anyway }),
  });
  const body = (await res.json()) as ApiResponse<Source>;
  if (!body.success) {
    throw new Error(res.status === 409 ? `${body.error} ${HOW_TO_ADD_ANYWAY}` : body.error);
  }
  say(`${body.data.label} is open at`);
  return `http://localhost:${port}/?project=${body.data.id}`;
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
