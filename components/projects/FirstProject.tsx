import { ProjectPicker } from "./ProjectPicker";

export function FirstProject({ onAdded }: { onAdded: (id: number) => void }) {
  return (
    <div className="mx-auto flex h-full w-full max-w-160 flex-col overflow-y-auto px-4 *:flex-none pt-8 pb-6 phone:px-6 phone:pt-[8dvh]">
      <p className="text-2xl font-bold">pigmento</p>
      <h1 className="mt-6 text-hero-xs font-bold text-balance phone:text-hero-sm low:mt-4 low:text-hero-xs">
        Do we have this icon?
      </h1>
      <p className="mt-4 text-lg text-pretty">
        Choose a project. Pigmento reads its images and colours, then tells you if a new one is
        already there and where it’s used. Everything stays on your machine.
      </p>
      <ProjectPicker onAdded={onAdded} className="mt-6 min-h-60 flex-1! border border-border" />
      <p className="mt-4 text-sm text-text-3">
        Or run <code className="font-mono text-2xs text-text">npx pigmento</code> inside a project.
      </p>
    </div>
  );
}
