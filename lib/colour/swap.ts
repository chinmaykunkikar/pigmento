import type { Project } from "./project";
import type { Role, Written } from "./reading";
import type { TokenName, Tokens } from "./tokens";

const ENOUGH_OF_ITS_USES = 0.25;
const ROLE_WORDS: Partial<Record<Role, RegExp>> = {
  text: /text|font/i,
  background: /background|surface|(^|-)bg(-|$)/i,
  border: /border|outline|divider/i,
  icon: /icon/i,
  shadow: /shadow/i,
};
export const NAMES_A_JOB =
  /text|background|bg|border|icon|button|overlay|dialog|shadow|hover|active|focus|disabled|foreground|surface/i;
const SERVED_AS_IT_IS = /(^|\/)public\//;

function isPaletteName({ at, name }: TokenName): boolean {
  return !/var\(|^[$@]/.test(at.value) && !NAMES_A_JOB.test(name);
}

function isGeneral({ inCode, aliased, uses }: TokenName): boolean {
  return inCode || aliased || new Set(uses.map(({ file }) => file)).size >= 2;
}

export function mayBeFor(name: string, role: Role): boolean {
  if (ROLE_WORDS[role]?.test(name)) return true;
  return !Object.values(ROLE_WORDS).some((word) => word.test(name));
}

function suits(name: TokenName, role: Role): boolean {
  if (isPaletteName(name)) return true;
  const mine = name.uses.filter((use) => use.role === role).length;
  if (mine === 0 || mine < name.uses.length * ENOUGH_OF_ITS_USES) return false;
  return mayBeFor(name.name, role);
}

export type CanSwap = (name: TokenName, place: Written) => boolean;

export function createSwaps(project: Project, tokens: Tokens): CanSwap {
  const { byName, usesOf, packageOf } = project;
  const packages = new Map(
    [...tokens.names].map((name) => [
      name,
      new Set(
        [...(byName.get(name) ?? []), ...(usesOf.get(name) ?? [])].map(({ file }) =>
          packageOf(file),
        ),
      ),
    ]),
  );
  const usedIn = new Map<string, Set<string>>();
  for (const { file, name } of project.nameUses) {
    const names = usedIn.get(file) ?? new Set();
    usedIn.set(file, names.add(name));
  }
  const scopesNear = new Map<string, Set<string>>();
  const scopesOf = (file: string): Set<string> => {
    const known = scopesNear.get(file);
    if (known) return known;
    const near = [...(usedIn.get(file) ?? [])]
      .flatMap((name) => byName.get(name) ?? [])
      .filter((d) => !d.shared);
    const files = new Set(near.map((d) => d.file));
    scopesNear.set(file, files);
    return files;
  };
  const isInScope = ({ name }: TokenName, file: string): boolean => {
    const all = byName.get(name) ?? [];
    if (all.some((d) => d.shared || d.file === file)) return true;
    return all.some((d) => scopesOf(file).has(d.file));
  };
  const canBeRead = (
    { name }: TokenName,
    { file, line, inside, outsideStyles }: Written,
  ): boolean => {
    if (inside && inside[0] !== name[0]) return false;
    if (name.startsWith("--")) return true;
    const isDefinedAbove = byName.get(name)?.some((d) => d.file === file && d.line < line);
    return !outsideStyles && (isDefinedAbove || usedIn.get(file)?.has(name) === true);
  };
  const setsTheOtherMode = ({ inside, dark }: Written): boolean =>
    inside !== undefined && (byName.get(inside) ?? []).some((d) => d.dark !== dark);

  return (name, place) => {
    if (place.part || name.inCode || SERVED_AS_IT_IS.test(place.file)) return false;
    if (place.role === "other" && !place.inside) return false;
    if (!(place.dark ? name.dark : name.light)) return false;
    return (
      isGeneral(name) &&
      packages.get(name.name)?.has(packageOf(place.file)) === true &&
      suits(name, place.role) &&
      canBeRead(name, place) &&
      !setsTheOtherMode(place) &&
      isInScope(name, place.file)
    );
  };
}
