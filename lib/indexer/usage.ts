import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import fg from "fast-glob";
import pLimit from "p-limit";
import type { Asset } from "../db/schema";
import { classifyLine, initialBlockState, syntaxFor } from "./comment-detect";
import { createReferenceMatcher } from "./reference-match";

const CODE_GLOB =
  "**/*.{ts,tsx,js,jsx,mjs,cjs,vue,svelte,astro,html,htm,css,scss,sass,less,styl,json,md,mdx,yml,yaml}";

export type UsageHit = {
  assetId: number;
  sourceId: number;
  relPath: string;
  absPath: string;
  line: number;
  snippet: string;
  commented: boolean;
};

type ScanOpts = {
  sourceId: number;
  codeRoots: string[];
  ignore: string[];
  assets: Asset[];
  maxHitsPerAsset: number;
};

export async function scanUsages(opts: ScanOpts): Promise<UsageHit[]> {
  const { sourceId, codeRoots, ignore, assets, maxHitsPerAsset } = opts;
  const byName = new Map<string, Asset[]>();
  for (const a of assets) {
    const list = byName.get(a.name) ?? [];
    list.push(a);
    byName.set(a.name, list);
  }
  const findReferences = createReferenceMatcher([...byName.keys()]);

  const hitsPerAsset = new Map<number, number>();
  const out: UsageHit[] = [];
  const limit = pLimit(16);

  for (const root of codeRoots) {
    const files = await fg(CODE_GLOB, {
      cwd: root,
      ignore,
      absolute: true,
      onlyFiles: true,
      dot: false,
      suppressErrors: true,
    });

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
            for (const h of hits) {
              const candidates = byName.get(h.reference.name);
              if (!candidates) continue;
              for (const a of candidates) {
                const n = hitsPerAsset.get(a.id) ?? 0;
                if (n >= maxHitsPerAsset) continue;
                hitsPerAsset.set(a.id, n + 1);
                out.push({
                  assetId: a.id,
                  sourceId,
                  relPath: codeFile.startsWith(`${root}/`)
                    ? codeFile.slice(root.length + 1)
                    : codeFile,
                  absPath: codeFile,
                  line: i + 1,
                  snippet: line.trim().slice(0, 200),
                  commented: h.commented,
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
