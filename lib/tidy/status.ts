import type { CodeLine } from "@/lib/db/schema";
import type { Kind } from "@/lib/match/kind";

export type Copy = { id: number; path: string; uses: number; open: CodeLine[] };

export type Change = { file: string; line: number; old: string; next: string | null };

export type CopySet = {
  hash: string;
  kind: Kind;
  pale: boolean;
  packages: number;
  maybeOnPurpose: boolean;
  copies: Copy[];
  changes: Change[][];
  suggested: number;
  decision: { keep: string | null; done: boolean } | null;
  keepIsGone: boolean;
  gone: string[];
  leftover: (CodeLine & { sure: boolean })[];
};

export type Choice = { keep: string } | "separate" | "open" | "done";

export type Status = "open" | "separate" | "waiting" | "left" | "done";

export function statusOf(set: CopySet): Status {
  const { decision, gone, keepIsGone } = set;
  if (!decision) return "open";
  if (decision.keep === null) return "separate";
  if (decision.done) return "done";
  return gone.length > 0 || keepIsGone ? "left" : "waiting";
}

export function isUnfinished(set: CopySet): boolean {
  const status = statusOf(set);
  return status === "waiting" || status === "left";
}

export function toDelete({ decision, copies }: CopySet): Copy[] {
  return copies.filter(({ path }) => path !== decision?.keep);
}

export function changesFor({ decision, copies, changes }: CopySet): Change[] {
  return changes[copies.findIndex(({ path }) => path === decision?.keep)] ?? [];
}

export function withChoice(set: CopySet, choice: Choice): CopySet {
  if (choice === "open") return { ...set, decision: null };
  if (choice === "separate") return { ...set, decision: { keep: null, done: false }, gone: [] };
  if (choice === "done") {
    return { ...set, decision: { keep: set.decision?.keep ?? null, done: true } };
  }
  return { ...set, decision: { keep: choice.keep, done: false }, keepIsGone: false };
}

export function choiceOf({ decision }: CopySet): Choice {
  if (!decision) return "open";
  return decision.keep === null ? "separate" : { keep: decision.keep };
}

export function openLines(set: CopySet): { likely: CodeLine[]; unclear: CodeLine[] } {
  const seen = new Map<string, { line: CodeLine; likely: boolean }>();
  for (const { path, open } of toDelete(set)) {
    const tail = `/${path.split("/").slice(-2).join("/")}`;
    for (const line of open) {
      const likely =
        line.text.includes(tail) || seen.get(`${line.file}:${line.line}`)?.likely === true;
      seen.set(`${line.file}:${line.line}`, { line, likely });
    }
  }
  const lines = [...seen.values()];
  return {
    likely: lines.filter(({ likely }) => likely).map(({ line }) => line),
    unclear: lines.filter(({ likely }) => !likely).map(({ line }) => line),
  };
}
