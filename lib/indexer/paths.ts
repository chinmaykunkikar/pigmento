import { relative, sep } from "node:path";

export function relativePath(root: string, path: string): string {
  return forwardSlashes(relative(root, path));
}

export function forwardSlashes(path: string): string {
  return path.split(sep).join("/");
}
