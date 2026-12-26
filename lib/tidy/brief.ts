import type { CodeLine } from "@/lib/db/schema";
import { COUNTED, plural } from "@/lib/search/wording";
import { type CopySet, changesFor, openLines, statusOf, toDelete } from "./status";

const RULES = [
  "- Read AGENTS.md, CLAUDE.md or CONTRIBUTING.md first if the project has them, and work on a new branch.",
  "- A path is not always resolved from the file it is written in. Some projects resolve it from the file that loads it. Find out how this project does it before you change or trust a line.",
  "- If a listed line doesn't really mean a file that goes, leave it and tell me.",
  "- Some files are used by their place or name alone, and no line says so: favicons, app icons, share images, native app folders. If a file under Delete could be one of those, leave the set and tell me.",
  "- If a line is in a generated file, use the project's own command to update it. If there is none, edit it by hand.",
  "- If a set can't be merged safely, leave the whole set as it was and tell me why.",
  "- Don't rename, optimise or touch any image that isn't listed under Delete. There may be other identical images in this project. Leave them alone.",
];

const PACKAGES =
  "These files are in different packages. Merge them only if one package may read a file from the other, also when it is built or published on its own. Otherwise leave this set.";

const WHEN_DONE = [
  "- Search for every deleted path and file name once more.",
  "- Run the project's formatter and type check, and the tests of the packages you touched.",
  "- Tell me which sets are merged, which you left, and why.",
];

export const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);

export const section = (title: string, lines: string[]) =>
  lines.length > 0 ? [title, ...lines, ""] : [];
export const code = (text: string) => (text.includes("`") ? `\`\` ${text} \`\`` : `\`${text}\``);
export const at = ({ file, line }: { file: string; line: number }) => `${file}:${line}`;

export function mergeBrief(project: string, sets: CopySet[]): string {
  const started = sets.filter((set) => statusOf(set) === "left");
  const fresh = sets.filter((set) => statusOf(set) === "waiting");
  const files = fresh.reduce((n, set) => n + toDelete(set).length, 0);
  const intro: string[] = [];
  if (fresh.length > 0) {
    const which = fresh.length === 1 ? "the set" : `each of the ${fresh.length} sets`;
    intro.push(
      `Pigmento found images that are saved more than once, byte for byte. For ${which} ${started.length > 0 ? "marked New" : "below"}: change the lines, then delete the listed files. ${plural(files, "file goes", "files go")} in total. Line numbers are from before you start, so if a line has moved, find it by its old text.`,
      "",
    );
  }
  if (started.length > 0) {
    intro.push(
      `Pigmento read the code again after the last merge. ${plural(started.length, "set doesn't", "sets don't")} match yet.`,
      "",
    );
  }
  const ordered = [...started, ...fresh];
  return [
    `# ${fresh.length > 0 ? "Merge" : "Finish merging"} duplicate images in ${project}`,
    "",
    ...intro,
    ...section("## Rules\n", RULES),
    ...ordered.flatMap((set, i) => {
      const isNew = started.length > 0 && statusOf(set) === "waiting";
      return [
        `## ${i + 1}. ${isNew ? "New: " : ""}${nameOf(set.decision?.keep ?? "")}`,
        "",
        ...setText(set),
      ];
    }),
    ...section("## When you are done\n", WHEN_DONE),
  ].join("\n");
}

function setText(set: CopySet): string[] {
  const { decision, packages, leftover, keepIsGone } = set;
  const drops = toDelete(set);
  const changes = changesFor(set);
  const still = leftover.filter(({ sure }) => sure);
  const { likely, unclear } = openLines(set);
  const nothing = changes.length + still.length + likely.length + unclear.length === 0;
  const names = [...new Set(drops.map(({ path }) => code(nameOf(path))))];
  return [
    `Keep: ${code(decision?.keep ?? "")}`,
    "",
    ...(keepIsGone
      ? [
          "The file that should stay is missing. Restore it first, then point every line that uses a deleted copy at it.",
          "",
        ]
      : []),
    ...section(
      "Delete:",
      drops.map(({ path }) => `- ${code(path)}`),
    ),
    ...(packages > 1 ? [PACKAGES, ""] : []),
    ...section(
      "Change:",
      changes
        .filter(({ next }) => next !== null)
        .map((c) => `- ${code(at(c))}: ${code(c.old)} becomes ${code(c.next ?? "")}`),
    ),
    ...section(
      "Change, but work out the new path yourself:",
      changes.filter(({ next }) => next === null).map((c) => `- ${code(at(c))}: ${code(c.old)}`),
    ),
    ...section(
      "These lines still seem to lead to a file that is gone. Point them at the one that stays, or tell me why they are right as they are:",
      still.map((line) => `- ${code(at(line))}: ${code(line.text)}`),
    ),
    ...section("Probably change: these lines seem to mean a deleted copy:", inFiles(likely)),
    ...section(
      "Check: these lines name the file, and Pigmento can't tell which copy they mean. Change the ones that mean a deleted copy:",
      inFiles(unclear),
    ),
    ...(likely.length + unclear.length >= COUNTED
      ? [`There may be more. Search for ${names.join(", ")}.`, ""]
      : []),
    ...(nothing && !keepIsGone && drops.length > 0
      ? [
          "No line in the code leads to the deleted files. Search for their names once before you delete them.",
          "",
        ]
      : []),
  ];
}

function inFiles(lines: CodeLine[]): string[] {
  const byFile = new Map<string, number[]>();
  for (const { file, line } of lines) byFile.set(file, [...(byFile.get(file) ?? []), line]);
  return [...byFile].map(
    ([file, numbers]) =>
      `- ${code(file)}: ${numbers.length === 1 ? "line" : "lines"} ${numbers.join(", ")}`,
  );
}

export function unusedBrief(project: string, paths: string[]): string {
  return [
    `# Check images with no reference in ${project}`,
    "",
    `Pigmento found no line in the code that leads to the ${plural(paths.length, "image")} below. That doesn't prove nothing uses them. Don't delete anything until I say so.`,
    "",
    "## What to check",
    "",
    "- Read AGENTS.md, CLAUDE.md or CONTRIBUTING.md first if the project has them.",
    "- Search for each file name without its extension, and for the folder it is in. Code can build a path from pieces, or load every file in a folder.",
    "- Look where Pigmento doesn't: server templates, scripts, native app folders, build settings, emails and test snapshots.",
    "- Some files are used by their place alone, such as favicons, app icons and share images.",
    "",
    "## What to tell me",
    "",
    "Give me three lists: images that are used, with the line that shows it; images you are sure nothing uses; and images you can't tell about, with the reason.",
    "",
    "## Images",
    "",
    ...paths.map((path) => `- ${code(path)}`),
    "",
  ].join("\n");
}
