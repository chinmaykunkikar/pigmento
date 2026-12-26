import { at, code, section } from "@/lib/tidy/brief";
import { type Book, type Fix, fixesIn, type ListKey, mergeOf, skipKey, written } from "./book";
import type { CodePlace } from "./palette";
import { grouped } from "./project";

const RULES = [
  "- Read AGENTS.md, CLAUDE.md or CONTRIBUTING.md first if the project has them, and work on a new branch.",
  "- Change only the lines below. Line numbers are from before you start, so if a line has moved, find it by its text.",
  "- Keep any opacity the value has.",
  "- If a line feeds a canvas, a chart or an email, leave it and tell me: those can't read a CSS name.",
];
const IN_DARK_MODE =
  "- Some of these names change in dark mode. Where one does, check that the text and the background around it still go together, and tell me if they don't.";
const SASS_NAMES =
  "- Write a name that starts with $ or @ the way its file already does, for example with the module name in front.";
const PICKED =
  "- The name is picked from how the project uses it: text, background or border. If the lines around it point to a better one, use that.";
const WHEN_DONE = [
  "- Run the project's formatter, type check and tests.",
  "- Tell me which lines you changed, which you left, and why.",
];

const lineOf = (place: CodePlace) => `- ${code(at(place))}: ${code(place.code)}`;

function turnsText(places: Fix[]): string {
  const dark = places.find(({ turns }) => turns)?.turns;
  return dark ? `, which turns ${dark} in dark mode` : "";
}

type Change = { title: string; places: Fix[] };

function swapBrief(title: string, intro: string, changes: Change[], more: string[]): string {
  const inSass = changes.some(({ places }) => places.some(({ fix }) => /^[$@]/.test(fix)));
  const inDark = changes.some(({ places }) => places.some(({ turns }) => turns));
  return [
    `# ${title}`,
    "",
    intro,
    "",
    ...section("## Rules\n", [
      ...RULES,
      ...more,
      ...(inSass ? [SASS_NAMES] : []),
      ...(inDark ? [IN_DARK_MODE] : []),
    ]),
    ...changes.flatMap((change) =>
      section(`## ${change.title}${turnsText(change.places)}\n`, change.places.map(lineOf)),
    ),
    ...section("## When you are done\n", WHEN_DONE),
  ].join("\n");
}

function driftBrief(project: string, book: Book, skipped: Set<string>): string | null {
  const { colours } = mergeOf(book, skipped);
  if (colours.length === 0) return null;
  const changes = colours.map((colour) => ({
    title: `${colour.hex} becomes ${written(colour.near?.name ?? "")} (${colour.near?.hex})`,
    places: fixesIn(colour),
  }));
  const intro =
    "These colours are typed by hand and look the same as a colour that already has a name. Use the name instead.";
  return swapBrief(`Merge near-identical colours in ${project}`, intro, changes, []);
}

function skipsBrief(project: string, { skipping }: Book, skipped: Set<string>): string | null {
  const colours = skipping.filter(({ hex }) => !skipped.has(skipKey("skips", hex)));
  if (colours.length === 0) return null;
  const changes = colours.flatMap((colour) =>
    [...grouped(fixesIn(colour), ({ fix }) => fix)].map(([name, places]) => ({
      title: `${colour.hex} becomes ${written(name)}`,
      places,
    })),
  );
  const intro =
    "These places type out a colour that already has a name. Use the name instead of the value.";
  return swapBrief(`Use the colour names in ${project}`, intro, changes, [PICKED]);
}

function missingBrief(project: string, book: Book, skipped: Set<string>): string | null {
  const names = book.missing.filter(({ name }) => !skipped.has(skipKey("missing", name)));
  if (names.length === 0) return null;
  return [
    `# Fix colour names that nothing defines in ${project}`,
    "",
    "The code uses these names, but Pigmento found no place that defines them. The browser then ignores the line without an error. Find out what each one should be, and fix it.",
    "",
    ...section("## Rules\n", [
      "- Read AGENTS.md, CLAUDE.md or CONTRIBUTING.md first if the project has them, and work on a new branch.",
      "- A suggestion is only the closest name that exists. Check it against the code around it.",
      "- If a name is set somewhere else, such as by a library or at run time, leave it and tell me.",
    ]),
    ...names.flatMap(({ name, closest, places }) =>
      section(`## ${name}${closest ? `, maybe ${closest}` : ""}\n`, places.map(lineOf)),
    ),
    ...section("## When you are done\n", WHEN_DONE),
  ].join("\n");
}

function repeatsBrief(project: string, { repeats }: Book, skipped: Set<string>): string | null {
  const kept = repeats.filter(({ name }) => !skipped.has(skipKey("repeats", name)));
  if (kept.length === 0) return null;
  const inSass = kept.some(({ name }) => /^[$@]/.test(name));
  return [
    `# Point repeated colour names at one in ${project}`,
    "",
    "The project defines the same colour under more than one name. Point each repeat at the name used most. Nothing anyone can see should change.",
    "",
    ...section("## Rules\n", [
      "- Read AGENTS.md, CLAUDE.md or CONTRIBUTING.md first if the project has them, and work on a new branch.",
      "- Change only the value on the lines below. Keep every name, and leave the places that use them as they are. Line numbers are from before you start.",
      "- Check that the name you point at is loaded everywhere the other one is. If it isn't, leave that line and tell me.",
      ...(inSass ? ["- A Sass name has to be defined above the line that points at it."] : []),
    ]),
    ...kept.flatMap(({ name, hex, others, ...place }) =>
      section(
        `## Point these at ${written(name)} (${hex}, defined at ${at(place)})\n`,
        others.flatMap(({ name: other, places }) =>
          places.map((place) => `- ${code(other)} at ${lineOf(place).slice(2)}`),
        ),
      ),
    ),
    ...section("## When you are done\n", WHEN_DONE),
  ].join("\n");
}

function idleBrief(project: string, { idle }: Book, skipped: Set<string>): string | null {
  const names = idle.filter(({ name }) => !skipped.has(skipKey("idle", name)));
  if (names.length === 0) return null;
  return [
    `# Check colour names with no reference in ${project}`,
    "",
    "Pigmento found no line that uses the names below. That doesn't prove nothing does. Don't delete anything until I say so.",
    "",
    ...section("## What to check\n", [
      "- Search the whole repository for each name, and for names put together from pieces.",
      "- If this package is published, another project may use them. Say so.",
    ]),
    "## What to tell me",
    "",
    "Give me three lists: names that are used, with the line that shows it; names you are sure nothing uses; and names you can't tell about, with the reason.",
    "",
    ...section(
      "## Names\n",
      names.map((place) => `- ${code(place.name)}: ${code(at(place))}`),
    ),
  ].join("\n");
}

const BRIEFS: Partial<Record<ListKey, typeof driftBrief>> = {
  drift: driftBrief,
  skips: skipsBrief,
  missing: missingBrief,
  repeats: repeatsBrief,
  idle: idleBrief,
};

export function colourBrief(
  list: ListKey,
  project: string,
  book: Book,
  skipped: Set<string>,
): string | null {
  return BRIEFS[list]?.(project, book, skipped) ?? null;
}
