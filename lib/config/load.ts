import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createJiti } from "jiti";
import { type Config, ConfigSchema } from "./schema";

const NAMES = ["pigmento.config.ts", "pika.config.ts"];

const configIn = (folder: string) =>
  NAMES.map((name) => resolve(folder, name)).find((path) => existsSync(path));

export const hasConfig = (folder: string): boolean => configIn(folder) !== undefined;

export async function loadConfig(projectRoot: string): Promise<Config> {
  const path = configIn(projectRoot);
  if (!path) return ConfigSchema.parse({});
  const jiti = createJiti(import.meta.url);
  const mod = await jiti.import<{ default: unknown }>(path);
  return ConfigSchema.parse(mod.default);
}
