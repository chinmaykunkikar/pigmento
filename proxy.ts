import { fail } from "@/lib/api/response";

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export const config = { matcher: "/api/:path*" };

export function proxy(req: Request) {
  const site = req.headers.get("sec-fetch-site") ?? "none";
  const own = site === "same-origin" || site === "none";
  if (own && LOCAL_HOST.test(req.headers.get("host") ?? "")) return;
  return fail("pigmento only answers its own page on this computer", 403);
}
