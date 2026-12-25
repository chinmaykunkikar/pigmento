import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import type { Db } from "./client";

// The CLI bundle ships the folder beside itself and tsx runs from lib/db. Next's server bundle
// knows neither, so it falls back to the folder it was started in, which holds a copy.
function findMigrations(): string {
  const folder = [
    import.meta.dirname && resolve(import.meta.dirname, "migrations"),
    resolve(process.cwd(), "lib/db/migrations"),
  ].find((path) => path && existsSync(path));
  if (!folder)
    throw new Error("pigmento can't find its database migrations; run it from its own folder");
  return folder;
}

// Another pigmento process may be upgrading the same index; the second try sees its result.
export function ensureMigrated(db: Db): void {
  const migrationsFolder = findMigrations();
  try {
    migrate(db, { migrationsFolder });
  } catch {
    migrate(db, { migrationsFolder });
  }
}
