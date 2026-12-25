import { relative, sep } from "node:path";

export function relativePath(root: string, path: string): string {
  return relative(root, path).split(sep).join("/");
}
