import { hasMistakes, reportOn, reportText } from "@/lib/colour/branch";
import { loadConfig } from "@/lib/config/load";
import { changesSince } from "@/lib/git/changes";
import { FailureLog } from "@/lib/indexer/attempt";
import { readColours } from "@/lib/indexer/colours";
import { repoRootOf } from "@/lib/mcp/repo";

export async function checkBranch(
  branch: string | undefined,
  { strict }: { strict: boolean },
): Promise<void> {
  const root = repoRootOf(process.cwd());
  const { ignore } = await loadConfig(root);
  const failures = new FailureLog();
  const [changes, palette] = await Promise.all([
    changesSince(root, branch),
    readColours({ root, ignore, failures }),
  ]);
  if (!palette) throw new Error(`the colours couldn't be read: ${failures.summary()}`);
  const report = reportOn(palette, changes);
  process.stdout.write(`${reportText(report)}\n`);
  if (strict && hasMistakes(report)) process.exitCode = 1;
}
