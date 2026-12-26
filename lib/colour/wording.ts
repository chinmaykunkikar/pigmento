import { plural } from "@/lib/search/wording";
import { either } from "@/lib/tidy/wording";
import type { Answer } from "./answer";
import {
  type Book,
  fileName,
  fixesIn,
  type ListKey,
  leavesWhole,
  type OnlyWhen,
  onlyWhen,
  placesUsing,
} from "./book";
import type { PaletteColour } from "./palette";
import type { Aside, Role } from "./reading";
import type { ColourKind } from "./sort";
import { SAME } from "./value";

const count = (n: number) => n.toLocaleString("en");

export const usesText = (uses: number) => (uses > 0 ? plural(uses, "use") : "no reference found");

const ASIDES: Record<Aside, string> = {
  data: "a list of data",
  drawing: "a drawing",
  email: "an email",
  rainbow: "a rainbow",
};

export const ROLES: Partial<Record<Role, string>> = {
  text: "Text",
  background: "Background",
  border: "Border",
  icon: "Icon",
};

export const BADGES: Record<ColourKind, string> = {
  token: "Token",
  drift: "Drifting",
  loose: "Hard-coded",
  once: "Used once",
};

export const KINDS: [ColourKind, string, string][] = [
  ["token", "Tokens", "have a shared name"],
  ["drift", "Drifting", "almost a token, typed by hand"],
  ["loose", "Hard-coded", "typed in several places, no name"],
  ["once", "Used once", "typed in one place, no name"],
];

const stuckIn = ({ fixes }: Book) => fixes.filter(({ stuck }) => stuck).length;

export function worthFixing(book: Book): [ListKey, number, string, string][] {
  const { missing, missingPlaces, fixes, repeatCount, idle } = book;
  const stuck = stuckIn(book);
  const asks = `${plural(missingPlaces, "place asks", "places ask")} for a colour nobody defined`;
  const skips = stuck > 0 ? `${count(stuck)} look stuck in dark mode` : "they type the value";
  const rows: [ListKey, number, string, string][] = [
    ["missing", missing.length, "Missing names", asks],
    ["skips", fixes.length, "Places that skip the token", skips],
    ["repeats", repeatCount, "Repeated tokens", "a second name for the same colour"],
    ["idle", idle.length, "Tokens with no reference", "no line here asks for them"],
  ];
  return rows.filter(([, total]) => total > 0);
}

export function asideText({ aside, asideCount }: Book): string | null {
  if (asideCount === 0) return null;
  const kinds = [...new Set(aside.map(({ why }) => ASIDES[why]))];
  const where = [kinds.slice(0, -1).join(", "), ...kinds.slice(-1)].filter(Boolean).join(" or ");
  const sit = either(asideCount, "it sits", "they sit");
  return `${plural(asideCount, "value")} left out, because ${sit} in ${where}.`;
}

export function unreadText({ unread }: Book): string | null {
  if (unread.length === 0) return null;
  const [first, ...more] = unread;
  const others = more.length > 0 ? ` and ${plural(more.length, "other stylesheet")}` : "";
  return `${first}${others} couldn’t be found, so missing names weren’t checked everywhere. Install the project’s packages, then read it again.`;
}

export function listText(list: ListKey, book: Book): { title: string; about: string } {
  const { byKind, missing, fixes, repeatCount, idle } = book;
  const stuck = stuckIn(book);
  const dark = `${plural(stuck, "place stays", "places stay")} the same in dark mode while the token changes, unless another rule steps in.`;
  const texts: Record<ListKey, [string, string]> = {
    token: [
      plural(byKind.token.length, "token"),
      "These have a shared name. Click one for the name to use and where.",
    ],
    drift: [
      plural(byKind.drift.length, "drifting colour"),
      "Typed out by hand, and so close to a token that you’d only notice side by side. The plan swaps each one for the token’s name.",
    ],
    once: [
      `${plural(byKind.once.length, "colour")} used once`,
      "Typed out in a single place, with no name. Fine for a one-off. If not, the nearest token is shown beside it.",
    ],
    loose: [
      plural(byKind.loose.length, "hard-coded colour"),
      "Typed out again and again, with no shared name. These are the ones that may need a token.",
    ],
    skips: [
      plural(fixes.length, "place skips the token", "places skip the token"),
      `The colour has a token, but the value is typed out instead.${stuck > 0 ? ` ${dark}` : ""}`,
    ],
    missing: [
      plural(missing.length, "missing name"),
      "The code asks for these names, but Pigmento found nothing that defines them. The browser then skips the colour without an error.",
    ],
    repeats: [
      plural(repeatCount, "token repeats another", "tokens repeat another"),
      "Each looks the same as a shade from another scale, in light and dark mode. The plan points it at the one used most, but only where both are loaded.",
    ],
    idle: [
      `${plural(idle.length, "token")} with no reference`,
      "Pigmento found no line in this project that uses them. Another project still could.",
    ],
  };
  const [title, about] = texts[list];
  return { title, about };
}

function whenText({ why, name }: OnlyWhen): string {
  const parts: string[] = [];
  if (name.alpha < 1) parts.push(`at ${Math.round(name.alpha * 100)}% opacity`);
  if (why === "dark-only") parts.push("in dark mode");
  if (why === "elsewhere") parts.push("in some places, such as another theme or one component");
  return parts.join(" and ");
}

function tokenText(colour: PaletteColour): string {
  const { names, uses, usesByName, nameCount, darkNameCount, typed } = colour;
  const inLight = names.some(({ light }) => light);
  const byName = inLight ? usesByName : uses - typed.length;
  const lightNames = nameCount - darkNameCount;
  const parts = [
    byName > 0
      ? `${plural(byName, "place uses", "places use")} it by name`
      : "No place uses it by name",
  ];
  if (typed.length > 0) {
    parts.push(`, and ${count(typed.length)} ${either(typed.length, "types", "type")} it out`);
  }
  parts.push(".");
  const only = onlyWhen(colour);
  if (only) parts.push(` It’s this colour only ${whenText(only)}.`);
  if (inLight && lightNames > 1) {
    const more =
      darkNameCount > 0
        ? `, and ${count(darkNameCount)} more ${either(darkNameCount, "turns", "turn")} into it in dark mode`
        : "";
    parts.push(` It goes by ${count(lightNames)} names${more}.`);
  }
  return parts.join("");
}

function driftText(colour: PaletteColour): string {
  const { typed, near } = colour;
  const reach = leavesWhole(colour)
    ? ""
    : `, but the token only reaches ${count(fixesIn(colour).length)} of them`;
  const seen =
    (near?.apart ?? 0) < 1
      ? "Even side by side you can’t see where one ends."
      : "You’d only notice next to the token.";
  const dark = typed.find(({ fix, turns }) => fix && turns)?.turns;
  const follow = dark
    ? ` In dark mode the token turns ${dark}, and these places would follow.`
    : "";
  return `Typed out in ${plural(typed.length, "place")}${reach}. ${seen}${follow}`;
}

export function colourText(colour: PaletteColour): string {
  const { kind, typed, near } = colour;
  if (kind === "token") return tokenText(colour);
  if (kind === "drift") return driftText(colour);
  let beside = "";
  if (near) {
    beside =
      near.apart < SAME
        ? " It looks like the token below, but these lines can’t simply swap to it."
        : " The nearest token is clearly different.";
  }
  if (kind === "once") return `Typed out in one place, with no name.${beside}`;
  return `Typed out in ${plural(typed.length, "place")}, with no shared name.${beside}`;
}

export const ANSWERS: Record<Answer["verdict"], string> = {
  have: "Yes, you have it",
  "use-token": "Yes, but use the token",
  "see-through": "Only see-through",
  "dark-only": "Only in dark mode",
  elsewhere: "Only in some places",
  near: "Yes, near enough",
  new: "No, this is new",
};

export function answerText(answer: Answer, hex: string, alpha: number, project: string): string {
  const { verdict, colour, typedOut, name, isFaded, distance, aside } = answer;
  const places = colour.names.find((n) => n.name === name)?.uses ?? placesUsing(colour);
  const opacity = `${Math.round(alpha * 100)}%`;
  const used = places > 0 ? `used in ${plural(places, "place")}` : "with no reference found";
  const only = verdict === "new" || isFaded ? null : onlyWhen(colour);
  const parts: string[] = [];
  if (typedOut) {
    const typed = plural(typedOut.typed.length, "place types", "places type");
    parts.push(`${typed} ${hex} out by hand. The one with a name is ${name}, ${used}.`);
  } else if (only) {
    parts.push(`${only.name.name} is this colour, but only ${whenText(only)}.`);
  } else if (verdict === "new") {
    const closest = [name, colour.hex].filter(Boolean).join(", ");
    parts.push(
      `Nothing in ${project} looks the same. The closest is ${closest}, and you’d see the difference.`,
    );
  } else if (name) {
    parts.push(`It’s ${name}, ${used}.`);
  } else {
    parts.push(`It has no name yet, but ${plural(places, "place types", "places type")} it out.`);
  }
  if (verdict !== "new" && distance > 0) {
    parts.push(
      distance < 1
        ? "Side by side you can’t see where one ends."
        : "You’d only notice side by side.",
    );
  }
  if (isFaded) parts.push(`It has the same ${opacity} opacity.`);
  else if (alpha < 1) {
    parts.push(`Yours is ${opacity} opaque; this compares the solid colour.`);
  }
  if (aside) {
    parts.push(
      `${hex} itself is only in ${ASIDES[aside.why]}, at ${fileName(aside.file)}:${aside.line}, so it isn’t on the wall.`,
    );
  }
  return parts.join(" ");
}

export function hoverText({ kind, near, uses }: PaletteColour): string {
  const labels: Record<ColourKind, string> = {
    token: "token",
    drift: `drifting from ${near?.name}`,
    once: "used once, no name",
    loose: "hard-coded, no name",
  };
  return `${labels[kind]}, ${usesText(uses)}`;
}
