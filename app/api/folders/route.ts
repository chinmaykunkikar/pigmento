import { z } from "zod";
import { fail, ok } from "@/lib/api/response";
import { foldersAt } from "@/lib/find-projects";

const Query = z.object({
  path: z
    .string()
    .max(4096)
    .regex(/^(~([/\\]|$)|[/\\]|[a-z]:[/\\])/i),
});

export async function GET(req: Request) {
  const parsed = Query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return fail("path must start with /, ~ or a drive letter", 400);
  return ok(await foldersAt(parsed.data.path));
}
