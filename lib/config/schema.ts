import { z } from "zod";

export const ConfigSchema = z.object({
  codeRoots: z.array(z.string()).default(["./src", "./app", "./pages", "./layouts"]),
  extensions: z.array(z.string()).default(["svg", "png", "jpg", "jpeg", "webp", "gif"]),
  ignore: z
    .array(z.string())
    .default(["**/node_modules/**", "**/.next/**", "**/.nuxt/**", "**/dist/**"]),
  usage: z
    .object({
      maxHitsPerAsset: z.number().int().min(1).default(50),
    })
    .default({ maxHitsPerAsset: 50 }),
});

export type Config = z.infer<typeof ConfigSchema>;
