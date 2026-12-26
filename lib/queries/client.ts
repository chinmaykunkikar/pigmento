import type { ApiResponse } from "../api/response";

export class ApiError extends Error {
  readonly name = "ApiError";
  constructor(
    readonly status: number,
    readonly statusText: string,
    readonly path: string,
    message: string,
    readonly holds?: number,
  ) {
    super(message);
  }
}

function ensureJson(res: Response, path: string): void {
  const ct = res.headers.get("content-type") ?? "";
  if (!ct.includes("application/json")) {
    const statusText = res.statusText || "error";
    throw new ApiError(res.status, statusText, path, `${res.status} ${statusText}: ${path}`);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { Accept: "application/json", ...init.headers },
  });
  ensureJson(res, path);
  const json = (await res.json()) as ApiResponse<T>;
  if (!json.success) {
    throw new ApiError(res.status, res.statusText || "error", path, json.error, json.holds);
  }
  return json.data;
}

export function apiGet<T>(path: string): Promise<T> {
  return request(path);
}

export function apiPost<T, B>(path: string, body: B, signal?: AbortSignal): Promise<T> {
  const headers = { "Content-Type": "application/json" };
  return request(path, { method: "POST", headers, body: JSON.stringify(body), signal });
}

export function apiDelete<T>(path: string): Promise<T> {
  return request(path, { method: "DELETE" });
}
