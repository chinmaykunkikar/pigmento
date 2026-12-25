import { mkdirSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { pigmentoHome } from "@/lib/home";
import { ensureMigrated } from "./migrate";
import * as schema from "./schema";

export type Db = ReturnType<typeof drizzle<typeof schema>>;

const DB_KEY = Symbol.for("pigmento.db");

type DbStore = { [k: symbol]: Db | undefined };

export function getDb(): Db {
  const g = globalThis as unknown as DbStore;
  const open = g[DB_KEY];
  if (open) return open;
  const home = pigmentoHome();
  mkdirSync(home, { recursive: true });
  const sqlite = new Database(join(home, "pigmento.db"));
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite, { schema });
  ensureMigrated(db);
  g[DB_KEY] = db;
  return db;
}
