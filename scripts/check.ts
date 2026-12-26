import { dirname } from "node:path";
import { hasMistakes, reportOn, reportText } from "@/lib/colour/branch";
import { READS } from "@/lib/colour/read";
import { hasConfig, loadConfig } from "@/lib/config/load";
import { changesSince } from "@/lib/git/changes";
import { FailureLog } from "@/lib/indexer/attempt";
import { readColours } from "@/lib/indexer/colours";
import { realpathOrSelf, repoRootOf } from "@/lib/mcp/repo";

function projectAround(folder: string): string {
  const top = repoRootOf(folder);
  for (let at = realpathOrSelf(folder); at.startsWith(top); at = dirname(at)) {
    if (at === top || hasConfig(at)) return at;
  }
  return top;
}

export async function checkBranch(
  branch: string | undefined,
  { strict }: { strict: boolean },
): Promise<void> {
  const root = projectAround(process.cwd());
  const { ignore } = await loadConfig(root);
  const failures = new FailureLog();
  const [changes, palette] = await Promise.all([
    changesSince(root, READS, branch),
    readColours({ root, ignore, failures }),
  ]);
  if (!palette) throw new Error(`the colours couldn't be read: ${failures.summary()}`);
  const report = reportOn(palette, changes);
  process.stdout.write(`${reportText(report)}\n`);
  if (palette.unread.length > 0) {
    process.stderr.write(
      `Names nothing defines weren't checked everywhere, because these stylesheets weren't found: ${palette.unread.slice(0, 5).join(", ")}. Install the project's packages first.\n`,
    );
  }
  if (strict && hasMistakes(report)) process.exitCode = 1;
}
