import { readFile } from "node:fs/promises";
import { extname, posix } from "node:path";
import fg from "fast-glob";
import pLimit from "p-limit";
import { classifyLine, initialBlockState, syntaxFor } from "./comment-detect";
import { forwardSlashes, relativePath } from "./paths";
import { createPinner, type ImageFile } from "./pin";
import { createReferenceMatcher } from "./reference-match";
import { writtenAs } from "./written-path";

const CODE_GLOB =
  "**/*.{ts,tsx,js,jsx,mjs,cjs,vue,svelte,astro,html,htm,css,scss,sass,less,styl,json,md,mdx,yml,yaml}";
const MOST_UNSURE = 50;

export type UsageHit = {
  assetId: number;
  sourceId: number;
  relPath: string;
  absPath: string;
  line: number;
  snippet: string;
  commented: boolean;
  sure: boolean;
  written: string | null;
};

type ScanOpts = {
  sourceId: number;
  codeRoots: string[];
  ignore: string[];
  assets: ImageFile[];
};

export async function scanUsages(opts: ScanOpts): Promise<UsageHit[]> {
  const { sourceId, codeRoots, ignore, assets } = opts;
  const findReferences = createReferenceMatcher([...new Set(assets.map((a) => a.name))]);

  const unsurePerAsset = new Map<number, number>();
  const out: UsageHit[] = [];
  const limit = pLimit(16);

  const code = await Promise.all(
    codeRoots.map(async (root) => {
      const files = await fg(CODE_GLOB, {
        cwd: root,
        ignore,
        absolute: true,
        onlyFiles: true,
        dot: false,
        suppressErrors: true,
      });
      return { root, files };
    }),
  );
  const pin = createPinner(assets, code.flatMap(packageFolders));

  for (const { root, files } of code) {
    await Promise.all(
      files.map((codeFile) =>
        limit(async () => {
          let text: string;
          try {
            text = await readFile(codeFile, "utf8");
          } catch {
            return;
          }
          if (!text || text.length > 2_000_000) return;

          const ext = extname(codeFile).slice(1).toLowerCase();
          const syntax = syntaxFor(ext);
          let blockState = initialBlockState();

          const lines = text.split("\n");
          for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            if (!line) continue;
            const hits = findReferences(line).map((reference) => ({ reference, commented: false }));
            if (hits.length > 0) {
              for (const h of hits) {
                const res = classifyLine(line, h.reference.index, syntax, blockState);
                h.commented = res.commented;
                blockState = res.state;
              }
            } else {
              const res = classifyLine(line, line.length, syntax, blockState);
              blockState = res.state;
            }
            const unsureHere = new Set<number>();
            for (const h of hits) {
              const { name, index, length } = h.reference;
              const mention = { codeFile, previous: lines[i - 1] ?? "", line, index };
              const { assets: meant, sure } = pin(mention, name);
              const written = sure ? writtenAs(mention, length) : null;
              for (const a of meant) {
                if (!sure && !h.commented) {
                  const n = unsurePerAsset.get(a.id) ?? 0;
                  if (n >= MOST_UNSURE || unsureHere.has(a.id)) continue;
                  unsurePerAsset.set(a.id, n + 1);
                  unsureHere.add(a.id);
                }
                out.push({
                  assetId: a.id,
                  sourceId,
                  relPath: relativePath(root, codeFile),
                  absPath: codeFile,
                  line: i + 1,
                  snippet: line.trim().slice(0, 200),
                  commented: h.commented,
                  sure,
                  written,
                });
              }
            }
          }
        }),
      ),
    );
  }

  return out;
}

function packageFolders({ root, files }: { root: string; files: string[] }): string[] {
  const inside = files.filter((file) => posix.basename(file) === "package.json");
  return [forwardSlashes(root), ...inside.map((file) => posix.dirname(file))];
}
