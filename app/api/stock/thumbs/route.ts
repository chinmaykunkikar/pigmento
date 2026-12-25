import { z } from "zod";
import { fail } from "@/lib/api/response";
import { getDb } from "@/lib/db/client";
import { listThumbs } from "@/lib/db/queries/stock";

const Query = z.object({ sourceId: z.coerce.number().int().positive() });

export function GET(req: Request) {
  const parsed = Query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return fail("sourceId required", 400);
  const parts = listThumbs(getDb(), parsed.data.sourceId).flatMap(({ id, thumb }) => {
    const head = Buffer.alloc(8);
    head.writeUInt32LE(id, 0);
    head.writeUInt32LE(thumb.length, 4);
    return [head, thumb];
  });
  return new Response(Buffer.concat(parts), {
    headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store" },
  });
}
