import { type ChildProcess, spawn } from "node:child_process";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { z } from "zod";
import { pigmentoHome } from "@/lib/home";
import { version } from "@/lib/version";

export const HOST = "127.0.0.1";
const FIRST_PORT = 9900;
const STARTUP_MS = 20_000;
const STOPPING_MS = 3_000;
const BUSY_MS = 30_000;
const ALL_LOCAL_ADDRESSES = [HOST, "::1", "::"];

const Saved = z.object({ port: z.number(), pid: z.number() });
const Answer = z.object({
  data: z.object({ pid: z.number(), version: z.string().nullable() }),
});

type Saved = z.infer<typeof Saved>;
type Running = Saved & { version: string | null };
type Started = { port: number; isNew: boolean };

const savedAt = () => join(pigmentoHome(), "page.json");
const logAt = () => join(pigmentoHome(), "page.log");
const pause = (ms: number) => new Promise((next) => setTimeout(next, ms));

function saved(): Saved | null {
  try {
    return Saved.parse(JSON.parse(readFileSync(savedAt(), "utf8")));
  } catch {
    return null;
  }
}

async function answers({ port, pid }: Saved): Promise<Running | null> {
  const res = await fetch(`http://${HOST}:${port}/api/page`, {
    signal: AbortSignal.timeout(BUSY_MS),
  }).catch(() => null);
  const answer = Answer.safeParse(await res?.json().catch(() => null));
  if (!answer.success || answer.data.data.pid !== pid) return null;
  return { port, pid, version: answer.data.data.version };
}

async function running(): Promise<Running | null> {
  const page = saved();
  return page && answers(page);
}

export function startPage(wanted: number | null): Promise<Started> {
  return inTurn(async () => {
    const page = await running();
    const isRightPort = wanted === null || wanted === page?.port;
    if (page && isRightPort && page.version === version) return { port: page.port, isNew: false };
    if (!isRightPort && !(await isFree(wanted))) {
      throw new Error(`port ${wanted} is in use. leave out --port to use a free one`);
    }
    if (page) await stop(page);
    const port = wanted ?? (await freePort(page?.port ?? FIRST_PORT));
    await start(port);
    return { port, isNew: true };
  });
}

export function stopPage(): Promise<boolean> {
  return inTurn(async () => {
    const page = await running();
    if (page) await stop(page);
    return page !== null;
  });
}

async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  mkdirSync(pigmentoHome(), { recursive: true });
  const lock = join(pigmentoHome(), "page.lock");
  const end = Date.now() + STARTUP_MS;
  while (!claim(lock)) {
    if (isAbandoned(lock) || Date.now() > end) rmSync(lock, { force: true });
    else await pause(50);
  }
  try {
    return await work();
  } finally {
    rmSync(lock, { force: true });
  }
}

function claim(lock: string): boolean {
  try {
    writeFileSync(lock, String(process.pid), { flag: "wx" });
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw e;
  }
}

function isAbandoned(lock: string): boolean {
  try {
    const holder = Number(readFileSync(lock, "utf8"));
    if (holder > 0) process.kill(holder, 0);
    return false;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "ESRCH";
  }
}

async function stop({ port, pid }: Saved): Promise<void> {
  process.kill(pid, "SIGKILL");
  const end = Date.now() + STOPPING_MS;
  while (!(await isFree(port)) && Date.now() < end) await pause(50);
  rmSync(savedAt(), { force: true });
}

async function start(port: number): Promise<void> {
  const server = launch(port);
  const giveUp = () => {
    server.kill("SIGKILL");
    process.exit(130);
  };
  process.once("SIGINT", giveUp);
  const page = { port, pid: await pidOf(server) };
  const isUp = await isReady(server, page);
  process.off("SIGINT", giveUp);
  if (!isUp) {
    server.kill("SIGKILL");
    throw new Error(`the page did not start. what it said is in ${logAt()}`);
  }
  writeFileSync(savedAt(), JSON.stringify(page));
}

function launch(port: number): ChildProcess {
  const app = resolve(import.meta.dirname, "app");
  const entry = resolve(app, "server.js");
  if (!existsSync(entry)) {
    throw new Error(
      "this checkout has no packaged page. use `pnpm dev`, or `pnpm build:cli` first",
    );
  }
  const log = openSync(logAt(), "w");
  const server = spawn(process.execPath, [entry], {
    cwd: app,
    env: {
      ...process.env,
      NODE_ENV: "production",
      PORT: String(port),
      HOSTNAME: HOST,
      PIGMENTO_VERSION: version,
    },
    stdio: ["ignore", log, log],
    detached: true,
    windowsHide: true,
  });
  closeSync(log);
  server.unref();
  return server;
}

async function isReady(server: ChildProcess, page: Saved): Promise<boolean> {
  const end = Date.now() + STARTUP_MS;
  while (server.exitCode === null && server.signalCode === null && Date.now() < end) {
    if (await answers(page)) return true;
    await pause(100);
  }
  return false;
}

function pidOf(server: ChildProcess): Promise<number> {
  return new Promise((done, failed) => {
    server.once("error", failed);
    server.once("spawn", () => done(server.pid as number));
  });
}

async function isFree(port: number): Promise<boolean> {
  for (const address of ALL_LOCAL_ADDRESSES) {
    if (await isTaken(port, address)) return false;
  }
  return true;
}

function isTaken(port: number, address: string): Promise<boolean> {
  return new Promise((done) => {
    const probe = createServer();
    probe.once("error", ({ code }: NodeJS.ErrnoException) => {
      done(code === "EADDRINUSE" || code === "EACCES");
    });
    probe.listen(port, address, () => probe.close(() => done(false)));
  });
}

async function freePort(first: number): Promise<number> {
  for (let port = first; port < first + 50; port++) {
    if (await isFree(port)) return port;
  }
  throw new Error(`ports ${first} to ${first + 49} are all in use. pass --port`);
}
