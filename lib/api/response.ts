export type ApiResponse<T> =
  | { success: true; data: T; meta?: { total: number; page?: number; limit?: number } }
  | { success: false; error: string; holds?: number };

export function ok<T>(
  data: T,
  meta?: { total: number; page?: number; limit?: number },
  status = 200,
) {
  return Response.json(
    { success: true, data, ...(meta ? { meta } : {}) } satisfies ApiResponse<T>,
    { status },
  );
}

export function fail(error: string, status = 400, more: { holds?: number } = {}) {
  return Response.json({ success: false, error, ...more } satisfies ApiResponse<never>, {
    status,
  });
}
