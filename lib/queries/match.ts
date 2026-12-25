import type { ApiResponse } from "@/lib/api/response";
import type { PictureMatch } from "@/lib/match/find";

export async function postPicture(file: File, sourceId: number): Promise<PictureMatch> {
  const body = new FormData();
  body.append("file", file);
  body.append("sourceId", String(sourceId));
  const res = await fetch("/api/match", { method: "POST", body });
  const json = (await res.json()) as ApiResponse<PictureMatch>;
  if (!json.success) throw new Error(json.error);
  return json.data;
}
