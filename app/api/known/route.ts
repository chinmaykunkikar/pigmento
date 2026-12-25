import { after } from "next/server";
import { ok } from "@/lib/api/response";
import { knownDrawings, knownIcons } from "@/lib/match/known";

export function GET() {
  after(knownDrawings);
  return ok(knownIcons().map(({ words, tags }) => [words, tags] as const));
}
