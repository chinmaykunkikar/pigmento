import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import type { Db } from "./client";

const migrated = new Set<string>();

// The CLI bundle ships the folder beside itself, tsx runs from lib/db, and Next's server
// bundle knows neither, so it falls back to the checkout it was started in.
function migrationsFolder(): string {
  const folder = [
    import.meta.dirname && resolve(import.meta.dirname, "migrations"),
    resolve(process.cwd(), "lib/db/migrations"),
  ].find((path) => path && existsSync(path));
  if (!folder)
    throw new Error("pigmento can't find its database migrations; run it from its own folder");
  return folder;
}

export function ensureMigrated(dbPath: string, db: Db): void {
  if (migrated.has(dbPath)) return;
  migrate(db, { migrationsFolder: migrationsFolder() });
  migrated.add(dbPath);
}
