"use client";

import { useState } from "react";
import { AddSourceDialog } from "./AddSourceDialog";

type Props = { onAdded?: (sourceId: number) => void };

export function EmptyState({ onAdded }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <div className="m-auto max-w-140 p-8">
      <p className="text-2xl font-bold">pigmento</p>
      <h1 className="mt-10 text-hero-sm font-bold text-balance">Do we have this icon?</h1>
      <p className="mt-5 text-lg text-pretty">
        Choose a project folder. Pigmento looks at every image in it, then tells you if a new icon
        is already there and where it’s used. Everything stays on your machine.
      </p>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-5 cursor-pointer bg-accent px-5 pt-3 pb-3.5 text-lg font-bold text-on-accent hover:bg-accent-hover"
      >
        Add a project
      </button>
      <p className="mt-8 text-sm text-text-3">
        Or from the terminal:{" "}
        <code className="font-mono text-2xs text-text">
          pnpm pigmento source add /path/to/project
        </code>
      </p>
      <AddSourceDialog open={open} onOpenChange={setOpen} onAdded={onAdded} />
    </div>
  );
}
