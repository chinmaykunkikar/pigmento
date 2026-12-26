import { statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, resolve } from "node:path";
import type { Db } from "@/lib/db/client";
import { addSource, findSourceByRoot, getSource, removeSource } from "@/lib/db/queries/sources";
import type { Source } from "@/lib/db/schema";
import { isRunActive } from "@/lib/indexer/run-registry";
import { realpathOrSelf } from "@/lib/mcp/repo";

export class ProjectError extends Error {
  readonly name: string = "ProjectError";
}

export class NotAProject extends ProjectError {
  readonly name = "NotAProject";
  constructor(
    message: string,
    readonly holds: number,
  ) {
    super(message);
  }
}

export function projectRoot(path: string): string {
  const typed = resolve(path.replace(/^~(?=[/\\]|$)/, homedir()));
  if (!statSync(typed, { throwIfNoEntry: false })?.isDirectory()) {
    throw new ProjectError(`There is no folder at ${typed}`);
  }
  const root = realpathOrSelf(typed);
  if (root === realpathOrSelf(homedir()) || root === dirname(root)) {
    throw new ProjectError(`${root} holds more than one project. Choose a project folder in it.`);
  }
  return root;
}

export function openProject(db: Db, path: string, label?: string): Source {
  const root = projectRoot(path);
  const known = findSourceByRoot(db, root);
  return known ?? addSource(db, { root, label: label ?? basename(root) });
}

export function forgetProject(db: Db, id: number): Source {
  const source = getSource(db, id);
  if (!source) throw new ProjectError("That project is already gone");
  if (isRunActive(db, id)) {
    throw new ProjectError(`${source.label} is being read. Try again when it is done.`);
  }
  removeSource(db, id);
  return source;
}
