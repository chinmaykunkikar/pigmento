import { z } from "zod";

export const ConfigSchema = z.object({
  codeRoots: z.array(z.string()).default([]),
  extensions: z.array(z.string()).default(["svg", "png", "jpg", "jpeg", "webp", "gif"]),
  ignore: z
    .array(z.string())
    .default(["**/node_modules/**", "**/.next/**", "**/.nuxt/**", "**/dist/**"]),
});

export type Config = z.infer<typeof ConfigSchema>;
