import { cn } from "@/lib/cn";
import type { Kind } from "@/lib/match/kind";
import { SAMPLES } from "@/lib/search/samples";
import { problemText } from "@/lib/search/wording";

type Props = {
  kind: Kind;
  project: string;
  problem: string | null;
  checking: boolean;
  onChoose: () => void;
  onSample: (sample: (typeof SAMPLES)[number]) => void;
};

function help({ kind, project, problem, checking }: Props): string {
  if (checking) return "Looking…";
  if (problem) return problemText(problem, project);
  const how =
    kind === "icon" ? "Paste or drop a picture, or paste SVG code." : "Paste or drop one.";
  return `${how} You’ll see if ${project} has it, and where it’s used.`;
}

export function Start(props: Props) {
  return (
    <div className="flex h-full flex-col items-start overflow-auto px-5 pt-4 pb-4.5 phone:p-6">
      <h1
        className={cn(
          "text-3xl font-bold text-balance phone:-ml-0.75 phone:text-hero-sm low:phone:text-hero-sm",
          props.kind === "icon" && "full:text-hero",
        )}
      >
        Do we have this {props.kind}?
      </h1>
      <p
        role="status"
        className="mt-2 text-base text-pretty phone:mt-5.5 phone:max-w-[30ch] phone:text-lg"
      >
        {help(props)}
      </p>
      <button
        type="button"
        onClick={props.onChoose}
        className="mt-3 cursor-pointer bg-accent px-4 pt-2 pb-2.5 text-base font-bold text-on-accent transition-colors duration-120 hover:bg-accent-hover phone:mt-5 phone:px-5 phone:pt-3 phone:pb-3.5 phone:text-lg"
      >
        Choose a picture
      </button>
      {props.kind === "icon" ? (
        <fieldset className="mt-auto hidden w-full grid-cols-4 gap-1 phone:grid">
          <legend className="mb-1.5 pt-6 text-base font-bold">Try one</legend>
          {SAMPLES.map((sample) => (
            <button
              key={sample.name}
              type="button"
              title={sample.name}
              aria-label={`Try the ${sample.name} icon`}
              onClick={() => props.onSample(sample)}
              className="grid aspect-square cursor-pointer place-items-center bg-surface inset-ring inset-ring-border transition-colors duration-120 hover:bg-sunken-2"
            >
              {/* biome-ignore lint/performance/noImgElement: an inline svg string, not a page image */}
              <img
                src={`data:image/svg+xml,${encodeURIComponent(sample.svg)}`}
                alt=""
                className="block size-2/5 object-contain"
              />
            </button>
          ))}
        </fieldset>
      ) : null}
    </div>
  );
}
