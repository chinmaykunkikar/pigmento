import { readFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, resolve, sep } from "node:path";
import type { Db } from "@/lib/db/client";
import type { Source } from "@/lib/db/schema";
import { isAllowedExt } from "@/lib/match/ext";
import { MAX_MATCH_BYTES, PictureProblem, rankMatches } from "@/lib/match/find";
import { err, ok } from "./envelope";
import { realpathOrSelf } from "./repo";

export async function findSimilarAsset(
  db: Db,
  source: Source,
  input: { path: string; topN?: number },
) {
  const topN = clamp(input.topN ?? 10, 1, 50);
  const abs = safePath(input.path, source.root);
  if (!abs) {
    return err(
      "invalid_input",
      "path is not under an indexed source or the OS temp dir",
      "pass a file inside the repo or the OS temp dir",
    );
  }
  if (!isAllowedExt(abs)) {
    return err("unsupported", "unsupported file type", "supported: svg, png, jpg, jpeg, webp, gif");
  }
  const st = await stat(abs).catch(() => null);
  if (!st?.isFile()) {
    return err("invalid_input", "path is not a readable file", "pass an existing image file");
  }
  if (st.size > MAX_MATCH_BYTES) {
    return err(
      "invalid_input",
      `file exceeds ${MAX_MATCH_BYTES / 1024 / 1024} MB`,
      "pass a smaller file",
    );
  }
  const buf = await readFile(abs);
  try {
    return ok(await rankMatches(db, source, buf, basename(abs), topN));
  } catch (e) {
    if (e instanceof PictureProblem) return problem(e);
    throw e;
  }
}

function problem({ problem: code }: PictureProblem) {
  if (code === "empty-project") {
    return err("not_indexed", "the index has no images", "run `pigmento index`, then retry");
  }
  const what = code === "blank" ? "the image is blank" : "the file could not be read as an image";
  return err("invalid_input", what, "check the file, or pass another one");
}

// realpath the input and the roots so a symlink under the repo pointing outside is
// rejected. A path outside the boundary returns null with the same message whether
// or not it exists (existence-indistinguishable).
function safePath(input: string, sourceRoot: string): string | null {
  // Both raw and realpathed roots, so a symlinked temp dir (macOS /var -> /private/var)
  // still matches an in-bounds file while a symlink escaping the root is caught.
  const allowed = [sourceRoot, tmpdir(), ...(process.platform === "win32" ? [] : ["/tmp"])];
  const roots = [...new Set(allowed.flatMap((root) => [root, realpathOrSelf(root)]))];
  const abs = resolve(input);
  if (!underAny(abs, roots)) return null; // lexically outside the boundary
  if (!underAny(realpathOrSelf(abs), roots)) return null; // symlink escapes the boundary
  return abs;
}

function underAny(p: string, roots: string[]): boolean {
  return roots.some((r) => p === r || p.startsWith(r + sep));
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.round(n)));
}
