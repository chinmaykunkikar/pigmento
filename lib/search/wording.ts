import type { PictureMatch } from "@/lib/match/find";
import type { Kind } from "@/lib/match/kind";
import type { Place } from "@/lib/match/place";
import type { Item } from "./stock";
import type { Group } from "./views";

export type Tone = "sure" | "maybe" | "plain";
export type Headline = { tone: Tone; title: string; note: string };

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
}

export function shortProject(label: string): string {
  return label.length > 18 ? "the project" : label;
}

function starting(text: string): string {
  return text.startsWith("the ") ? `T${text.slice(1)}` : text;
}

export function matchHeadline(match: PictureMatch, project: string): Headline {
  const Project = starting(project);
  const recoloured = "Same shape, different colour.";
  if (match.of === "picture" && match.kind === "near") {
    const note = match.recoloured
      ? "It’s the same picture in another colour. Compare the two."
      : "It’s in another size or crop. Compare the two.";
    return { tone: "sure", title: `${Project} has this picture`, note };
  }
  if (match.kind === "same") {
    const plain = match.of === "icon" ? "The shapes match." : "It’s the same picture.";
    const note = match.recoloured ? recoloured : `${plain} Use this one.`;
    return { tone: "sure", title: `${Project} already has it`, note };
  }
  if (match.kind === "near") {
    const note = match.recoloured ? recoloured : "Compare the two before you add yours.";
    return { tone: "sure", title: `${Project} has one very like it`, note };
  }
  if (match.kind === "drawn") {
    const note = `Yours looks like “${match.idea}”, and ${project} has one. Check it before you add yours.`;
    return { tone: "maybe", title: `${Project} may have it, drawn differently`, note };
  }
  if (match.kind === "named") {
    const note = "It has a file with the same name. Check it before you add yours.";
    return { tone: "maybe", title: `${Project} may have it`, note };
  }
  if (match.kind === "close") {
    const note = "This one comes closest. Check it before you add yours.";
    return { tone: "maybe", title: `${Project} may have it`, note };
  }
  const nearest = match.of === "icon" ? "shapes" : "pictures";
  const note =
    match.near.length > 0
      ? `Check these nearest ${nearest}, or search by name, before you add yours.`
      : "Search by name before you add yours.";
  return { tone: "plain", title: `No clear match in ${project}`, note };
}

export function placeText({ named, agree, of, type, coloured }: Place, alone: boolean) {
  const alike = `nearest ${type} files ${coloured ? "in colour" : "without colour"}`;
  const nearest = agree === of ? `All ${of} ${alike}` : `${agree} of the ${of} ${alike}`;
  const reason = `${nearest} are in this folder.`;
  const title = alone ? "If you add it, save it here" : "Not the same? Save yours here";
  return { title, note: named ? reason : `${reason} Give it a name yourself.` };
}

export function pickHeadline(
  copies: number,
  groups: Group[],
  compared: boolean,
  kind: Kind,
  project: string,
): Headline {
  if (copies > 0) {
    const note = `This ${kind} is saved ${copies + 1} times.`;
    return { tone: "plain", title: plural(copies, "exact copy", "exact copies"), note };
  }
  const alike = groups
    .filter((g) => g.title === "Look-alikes" || g.title === "Other sizes and styles")
    .reduce((sum, g) => sum + g.total, 0);
  if (alike > 0) {
    const note = "Pick one on the left to compare.";
    return { tone: "plain", title: plural(alike, `similar ${kind}`), note };
  }
  if (!compared) {
    const note = "It may be too plain to compare, or the file couldn’t be read.";
    return { tone: "plain", title: "Not compared", note };
  }
  return {
    tone: "plain",
    title: "One of a kind",
    note: `Nothing else in ${project} looks like this.`,
  };
}

export function problemText(problem: string, project: string): string {
  if (problem === "blank") {
    return "That picture is blank, so there is nothing to compare. Check that you copied the right one.";
  }
  if (problem === "empty-project") {
    return `There is nothing to compare it with yet, because ${project} has no images.`;
  }
  if (problem === "too-big") return "That file is over 10 MB. Try a smaller copy.";
  if (problem === "unreadable") {
    return "That file couldn’t be read as a picture. Try an SVG, PNG, JPG, WebP or GIF.";
  }
  return "Pigmento couldn’t check that picture. Is it still running? Try again.";
}

type Uses = Pick<Item, "uses" | "maybe">;

export const COUNTED = 50;

export function usesText({ uses, maybe }: Uses): string {
  if (uses > 0) return plural(uses, "use");
  return maybe > 0 ? "might be used" : "no reference found";
}

export function maybeText({ uses, maybe }: Uses): string {
  const more = uses > 0 ? "more " : "";
  return maybe < COUNTED
    ? `Might be used in ${plural(maybe, `${more}place`)}`
    : `Might be used in ${COUNTED}+ ${more}places`;
}
