import { type CopySet, isUnfinished, statusOf } from "./status";

export type Stop = "next" | "best" | "hand" | { hash: string };
export type Place = { view: "round" | "hand" | "end"; hash: string | null; picked: string | null };

export const isOpen = (set: CopySet) => statusOf(set) === "open";
export const isLikely = (set: CopySet) => isOpen(set) && !set.maybeOnPurpose;
export const isMerged = ({ decision, gone }: CopySet) =>
  Boolean(decision?.keep) && (decision?.done === true || gone.length > 0);
export const goneIn = (sets: CopySet[]) => sets.reduce((n, { gone }) => n + gone.length, 0);

export function partWith({ maybeOnPurpose }: CopySet, sets: CopySet[]): CopySet[] {
  return sets.filter((set) => set.copies.length > 1 && set.maybeOnPurpose === maybeOnPurpose);
}

export function placeAt(set: CopySet): Place {
  const suggested = set.maybeOnPurpose ? null : (set.copies[set.suggested]?.path ?? null);
  const stays = set.copies.some(({ path }) => path === set.decision?.keep);
  const picked = stays ? (set.decision?.keep ?? null) : suggested;
  return { view: "round", hash: set.hash, picked };
}

const handOver: Place = { view: "hand", hash: null, picked: null };
const ending: Place = { view: "end", hash: null, picked: null };

export function placeFor(stop: Stop, sets: CopySet[]): Place {
  const wanted = typeof stop === "object" && sets.find(({ hash }) => hash === stop.hash);
  if (wanted) return placeAt(wanted);
  const open = stop === "hand" ? undefined : firstOpen(sets);
  if (open) return placeAt(open);
  return sets.some(isUnfinished) ? handOver : ending;
}

export function firstOpen(sets: CopySet[]): CopySet | undefined {
  return sets.find(isLikely) ?? sets.find(isOpen);
}

export function placeAfter(set: CopySet, sets: CopySet[]): Place {
  const part = partWith(set, sets);
  const at = part.findIndex(({ hash }) => hash === set.hash);
  const next = part.slice(at + 1).find(isOpen) ?? part.find(isOpen);
  if (next) return placeAt(next);
  return sets.some(isUnfinished) ? handOver : placeFor("next", sets);
}
