import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync, readFileSync, renameSync, statSync } from "node:fs";
import { join } from "node:path";
import { pigmentoHome } from "@/lib/home";

// ponytail: single-file JSONL with one .1 rollover; bump to N-file rotation only
// if an agent session ever fills a megabyte of tool calls in practice.
const MAX_LOG_BYTES = 1_000_000;
const LOG_NAME = "agent-tool-calls.jsonl";

export type ToolLogEntry = {
  ts: string;
  tool: string;
  argDigest: string;
  code: string;
  ms: number;
};

// Never log raw arg values or paths (they leak project structure); a stable
// short hash is enough to correlate repeated calls.
export function argDigest(args: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(args ?? null))
    .digest("hex")
    .slice(0, 12);
}

function logPath(): string {
  return join(pigmentoHome(), LOG_NAME);
}

export function appendToolLog(entry: ToolLogEntry): void {
  const file = logPath();
  mkdirSync(pigmentoHome(), { recursive: true });
  const size = statSync(file, { throwIfNoEntry: false })?.size ?? 0;
  if (size >= MAX_LOG_BYTES) renameSync(file, `${file}.1`);
  appendFileSync(file, `${JSON.stringify(entry)}\n`);
}

export function readToolLogTail(n = 20): ToolLogEntry[] {
  let raw: string;
  try {
    raw = readFileSync(logPath(), "utf8");
  } catch {
    return [];
  }
  return raw
    .split("\n")
    .filter(Boolean)
    .slice(-n)
    .map((l) => JSON.parse(l) as ToolLogEntry);
}
