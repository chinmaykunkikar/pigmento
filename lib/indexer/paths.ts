import { existsSync } from "node:fs";
import { relative, sep } from "node:path";

export function relativePath(root: string, path: string): string {
  return forwardSlashes(relative(root, path));
}

export function forwardSlashes(path: string): string {
  return path.split(sep).join("/");
}

export function isDeleted(
  root: string,
  path: string,
  indexed: { has: (path: string) => boolean },
): boolean {
  return !indexed.has(path) && !existsSync(`${root}/${path}`);
}
