import type { Item } from "./stock";

export function previewUrl({ id, hash }: Item): string {
  return `/api/preview/${id}?v=${hash}`;
}
