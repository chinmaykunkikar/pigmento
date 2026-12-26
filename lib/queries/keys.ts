export const qk = {
  sources: ["sources"] as const,
  projects: ["projects"] as const,
  folders: (path: string) => ["folders", path] as const,
  stock: (sourceId: number) => ["stock", sourceId] as const,
  thumbs: (sourceId: number) => ["stock", sourceId, "thumbs"] as const,
  sets: (sourceId: number) => ["sets", sourceId] as const,
  colours: (sourceId: number) => ["colours", sourceId] as const,
  similar: (assetId: number) => ["asset", assetId, "similar"] as const,
  usages: (assetId: number) => ["asset", assetId, "usages"] as const,
  known: ["known"] as const,
};
