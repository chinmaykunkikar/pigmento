import type { Definition, NameUse, Reading, Written } from "./reading";
import { createResolver, type Resolve } from "./resolve";

export type Project = {
  files: number;
  written: Written[];
  nameUses: NameUse[];
  usesOf: Map<string, NameUse[]>;
  byName: Map<string, Definition[]>;
  mentions: Map<string, number>;
  channels: Set<string>;
  built: string[];
  set: string[];
  gaps: Set<string>;
  packageOf: (file: string) => string;
  resolve: Resolve;
};

export function grouped<T, K>(items: T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

function packageFinder(folders: string[]): (file: string) => string {
  const deepestFirst = [...folders].sort((a, b) => b.length - a.length);
  const known = new Map<string, string>();
  return (file) => {
    const found = known.get(file) ?? deepestFirst.find((folder) => file.startsWith(folder)) ?? "";
    known.set(file, found);
    return found;
  };
}

export function gather(
  readings: Reading[],
  packageFolders: string[],
  withGaps: string[] = [],
): Project {
  const packageOf = packageFinder(packageFolders);
  const nameUses = readings.flatMap((r) => r.nameUses);
  const byName = grouped(
    readings.flatMap((r) => r.definitions),
    ({ name }) => name,
  );
  const mentions = new Map<string, number>();
  for (const { mentioned } of readings) {
    for (const name of mentioned) mentions.set(name, (mentions.get(name) ?? 0) + 1);
  }
  return {
    files: readings.length,
    written: readings.flatMap((r) => r.written),
    nameUses,
    usesOf: grouped(nameUses, ({ name }) => name),
    byName,
    mentions,
    channels: new Set(readings.flatMap((r) => r.channels)),
    built: [...new Set(readings.flatMap((r) => r.built))],
    set: [...new Set(readings.flatMap((r) => r.set))],
    gaps: new Set(withGaps.map(packageOf)),
    packageOf,
    resolve: createResolver(byName),
  };
}

export function backsUpAKnownName(project: Project, behind: string | undefined): boolean {
  if (!behind) return false;
  return project.byName.has(behind) || project.mentions.has(behind);
}
