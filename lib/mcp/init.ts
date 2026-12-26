import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { repoRootOf } from "./repo";

const START = "<!-- pigmento:start -->";
const END = "<!-- pigmento:end -->";

const BLOCK = `${START}
## Icons, images and colours (pigmento)
Before adding an icon or image, call find_similar_asset on the pigmento MCP server to check whether this repo already has one like it. Reuse that file if so, with the path in writeAs when there is one. If you do add the file, save it where ifNew says.

Before typing a colour value into code, call find_colour on the same server with the value and what it is for. Write the name in writeAs when there is one, the way the line in like does. Before you finish work that touched colours, run \`pigmento check\` (\`npx -y pigmento check\` where it isn't installed) and look at what it lists.
${END}`;

export function renderBlock(): string {
  return BLOCK;
}

// Idempotent: replace an existing marker block in place, else append. Re-running
// produces a byte-identical file.
export function upsertBlock(content: string): string {
  const s = content.indexOf(START);
  const e = content.indexOf(END);
  if (s !== -1 && e !== -1 && e > s) {
    return content.slice(0, s) + BLOCK + content.slice(e + END.length);
  }
  const sep = content.length === 0 ? "" : content.endsWith("\n") ? "\n" : "\n\n";
  return `${content}${sep}${BLOCK}\n`;
}

export function runInit(cwd: string = process.cwd()): { written: string[] } {
  const root = repoRootOf(cwd);
  const present = ["CLAUDE.md", "AGENTS.md"].map((f) => join(root, f)).filter((p) => existsSync(p));
  const targets = present.length > 0 ? present : [join(root, "AGENTS.md")];
  const written: string[] = [];
  for (const path of targets) {
    const cur = existsSync(path) ? readFileSync(path, "utf8") : "";
    const next = upsertBlock(cur);
    if (next !== cur) writeFileSync(path, next);
    written.push(path);
  }
  return { written };
}
