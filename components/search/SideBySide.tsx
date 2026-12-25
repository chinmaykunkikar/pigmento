import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/time";

export type Half = {
  title: string;
  name: string;
  src: string;
  pale: boolean;
  width: number | null;
  height: number | null;
  size?: number;
};

function facts({ width, height, size }: Half): string {
  const sides = width && height ? `${width} × ${height}` : "";
  return [sides, size ? formatBytes(size) : ""].filter(Boolean).join(", ");
}

export function SideBySide({ halves }: { halves: Half[] }) {
  return (
    <div
      className={cn(
        "grid flex-none gap-px border-b border-border bg-border",
        halves.length > 1 && "grid-cols-2",
      )}
    >
      {halves.map((half) => (
        <figure key={half.title} className="flex min-w-0 flex-col gap-3 bg-surface p-4">
          <span
            className={cn(
              "block h-30 phone:h-49 low:phone:h-40 short:phone:h-24",
              half.pale && "bg-text",
            )}
          >
            {/* biome-ignore lint/performance/noImgElement: local previews gain nothing from next/image */}
            <img src={half.src} alt="" className="block size-full object-contain" />
          </span>
          <figcaption className="leading-tight font-bold">
            {half.title}
            <span className="mt-0.5 block truncate text-xs font-medium">{half.name}</span>
            <span className="block text-xs font-medium text-text-3 tabular-nums">
              {facts(half)}
            </span>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
