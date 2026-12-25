const ALLOWED = new Set(["svg", "png", "jpg", "jpeg", "webp", "gif"]);

export function extensionOf(name: string): string {
  const raw = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  return raw === "jpeg" ? "jpg" : raw;
}

export function isAllowedExt(name: string): boolean {
  return name.includes(".") && ALLOWED.has(extensionOf(name));
}
