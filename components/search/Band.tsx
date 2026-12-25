import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Headline } from "@/lib/search/wording";

const TONES: Record<Headline["tone"], string> = {
  sure: "bg-accent text-on-accent",
  maybe: "bg-sunken-2",
  plain: "",
};

type Props = { headline: Headline; children?: ReactNode };

export function Band({ headline, children }: Props) {
  return (
    <div
      className={cn(
        "flex-none px-5 pt-3 pb-3.5 phone:px-6 phone:pt-4.5 phone:pb-5",
        TONES[headline.tone],
      )}
    >
      <h2 className="text-2xl font-bold text-balance phone:text-3xl">{headline.title}</h2>
      <p className="mt-1.5 text-base text-pretty phone:mt-2 phone:text-md">{headline.note}</p>
      {children}
    </div>
  );
}
