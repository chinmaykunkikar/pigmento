import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import type { Db } from "./client";

function findMigrations(): string {
  const folder = [
    import.meta.dirname && resolve(import.meta.dirname, "migrations"),
    resolve(process.cwd(), "lib/db/migrations"),
  ].find((path) => path && existsSync(path));
  if (!folder)
    throw new Error("pigmento can't find its database migrations; run it from its own folder");
  return folder;
}

export function ensureMigrated(db: Db): void {
  const migrationsFolder = findMigrations();
  const upgradeUnlessAnotherProcessDid = () => migrate(db, { migrationsFolder });
  try {
    upgradeUnlessAnotherProcessDid();
  } catch {
    upgradeUnlessAnotherProcessDid();
  }
}
