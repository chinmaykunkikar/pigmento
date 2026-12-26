import { eq } from "drizzle-orm";
import type { Palette } from "@/lib/colour/palette";
import type { Db } from "../client";
import { palettes } from "../schema";

export function findPalette(db: Db, sourceId: number): Palette | null {
  const row = db.select().from(palettes).where(eq(palettes.sourceId, sourceId)).get();
  return row?.palette ?? null;
}

export function savePalette(db: Db, sourceId: number, palette: Palette): void {
  db.insert(palettes)
    .values({ sourceId, palette })
    .onConflictDoUpdate({ target: palettes.sourceId, set: { palette } })
    .run();
}
