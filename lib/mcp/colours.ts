import { type Answer, answerFor } from "@/lib/colour/answer";
import { valueIn } from "@/lib/colour/ask";
import { openBook, worksInLight, written } from "@/lib/colour/book";
import type { PaletteColour } from "@/lib/colour/palette";
import type { Value } from "@/lib/colour/value";
import { answerText } from "@/lib/colour/wording";
import type { Db } from "@/lib/db/client";
import { findPalette } from "@/lib/db/queries/palettes";
import type { Source } from "@/lib/db/schema";
import { at } from "@/lib/tidy/brief";
import { err, ok } from "./envelope";

export const JOBS = ["text", "background", "border", "icon"] as const;
type Job = (typeof JOBS)[number];

const A_JOB: Record<Job, string> = {
  text: "text",
  background: "a background",
  border: "a border",
  icon: "an icon",
};
const MOST_PLACES = 5;

const isStyleName = (name: string) => /^(--|[$@])/.test(name);
const asWritten = (name: string | null) => (name && isStyleName(name) ? written(name) : null);

function namesOf({ colour, name: main, isFaded }: Answer) {
  const describe = (name: string) => {
    const known = colour.names.find((n) => n.name === name);
    return {
      name,
      writeAs: asWritten(name),
      uses: known?.uses ?? 0,
      inDark: known?.other ?? null,
      definedIn: known ? at(known) : null,
    };
  };
  if (!main) return [];
  if (isFaded || colour.byRole.length === 0) return [{ job: null, ...describe(main), like: null }];
  return colour.byRole.map(({ role, name, uses, like }) => ({
    job: role,
    ...describe(name),
    uses,
    like: { at: at(like), code: like.code },
  }));
}

const asOption = (colour: PaletteColour) => ({
  hex: colour.hex,
  writeAs: worksInLight(colour) ? asWritten(colour.best) : null,
  uses: colour.uses,
});

function optionsBeside({ verdict, colour, name, next }: Answer): PaletteColour[] {
  if (verdict === "new") return [colour, ...next];
  return name || colour.kind !== "token" ? [] : next;
}

function adviceFor(answer: Answer, { hex, alpha }: Value, project: string, job?: Job) {
  const { verdict, colour } = answer;
  const isNew = verdict === "new";
  const names = isNew ? [] : namesOf(answer);
  const fit = names.find((n) => n.job === job);
  const name = fit?.name ?? answer.name;
  const isIdle = names.find((n) => n.name === name)?.uses === 0;
  const isUnproven = job !== undefined && !fit && !isIdle && !answer.isFaded && names.length > 0;
  const isTyped = !isNew && !name && colour.kind !== "token";
  const value = isTyped && alpha === 1 ? colour.hex : null;
  const writeAs = isNew || isUnproven || isIdle ? null : (asWritten(name) ?? value);

  const say = [answerText({ ...answer, name }, hex, alpha, project)];
  if (isUnproven) {
    say.push(
      `No name for this colour is used for ${A_JOB[job]} yet. Use one from names only if it means the right thing.`,
    );
  }
  if (isIdle) say.push("Check that it reaches the file you are in before you use it.");
  if (writeAs && name && alpha < 1 && !answer.isFaded) say.push("Keep your opacity with it.");
  if (writeAs && /^[$@]/.test(writeAs)) {
    say.push("It is a Sass or Less name, so it works only in files that load it.");
  }
  return {
    verdict,
    say: say.join(" "),
    writeAs,
    names,
    typedIn: isTyped ? colour.typed.slice(0, MOST_PLACES).map(at) : [],
    closest: optionsBeside(answer).map(asOption),
  };
}

export function findColour(db: Db, source: Source, input: { colour: string; job?: Job }) {
  const value = valueIn(input.colour);
  if (!value) {
    return err(
      "invalid_input",
      "that is not a colour value",
      "pass one CSS colour, such as #e6e6e6, rgb(0 0 0 / 50%) or oklch(0.7 0.1 250)",
    );
  }
  const palette = findPalette(db, source.id);
  if (!palette) {
    return err("not_indexed", "the colours have not been read", "run `pigmento index`, then retry");
  }
  const answer = answerFor(openBook(palette), value.hex, value.alpha);
  if (answer) return ok(adviceFor(answer, value, source.label, input.job));
  const say = `${source.label} has no colours in its code yet.`;
  return ok({ verdict: "new", say, writeAs: null, names: [], typedIn: [], closest: [] });
}
