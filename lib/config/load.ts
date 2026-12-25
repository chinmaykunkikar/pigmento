import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createJiti } from "jiti";
import { type Config, ConfigSchema } from "./schema";

const NAMES = ["pigmento.config.ts", "pika.config.ts"];

export async function loadConfig(projectRoot: string): Promise<Config> {
  const path = NAMES.map((name) => resolve(projectRoot, name)).find(existsSync);
  if (!path) return ConfigSchema.parse({});
  const jiti = createJiti(import.meta.url);
  const mod = await jiti.import<{ default: unknown }>(path);
  return ConfigSchema.parse(mod.default);
}
