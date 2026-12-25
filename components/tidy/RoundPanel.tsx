import { type Change, type CopySet, openLines, withChoice } from "@/lib/tidy/status";
import { goText, openText } from "@/lib/tidy/wording";
import { Act, Acts, PanelTitle, PathText } from "./parts";

type Props = {
  set: CopySet;
  picked: string | null;
  onDecide: (separate: boolean) => void;
};

const TEXT = "flex-none px-5 pt-3 text-md text-pretty phone:px-6";

export function RoundPanel({ set, picked, onDecide }: Props) {
  const at = set.copies.findIndex(({ path }) => path === picked);
  if (picked === null || at < 0) {
    return (
      <>
        <PanelTitle>Keep them apart, or pick one</PanelTitle>
        <p className={TEXT}>
          If they are separate on purpose, nothing changes. To merge them, choose the one that
          stays.
        </p>
        <Acts>
          <Act main keyName="↵" onClick={() => onDecide(true)}>
            Separate on purpose
          </Act>
        </Acts>
      </>
    );
  }
  const changes = set.changes[at] ?? [];
  const { likely, unclear } = openLines(withChoice(set, { keep: picked }));
  const open = likely.length + unclear.length;
  const lines = new Set(changes.map(({ file, line }) => `${file}:${line}`)).size;
  const [files, rest] = goText(set.copies.length - 1, lines, open);
  return (
    <>
      <PanelTitle>
        <span className="whitespace-nowrap">{files}</span>{" "}
        <span className="whitespace-nowrap">{rest}</span>
      </PanelTitle>
      <div className={TEXT}>
        This one stays:
        <code className="mt-1.5 block font-mono text-2xs leading-normal wrap-anywhere">
          <PathText path={picked} />
        </code>
      </div>
      {set.packages > 1 ? (
        <p className={TEXT}>
          These files are in different packages. If a package is built or published on its own, it
          can’t read a file from another one.
        </p>
      ) : null}
      {open > 0 ? <p className={TEXT}>{openText(open, changes.length > 0)}</p> : null}
      <Lines changes={changes} />
      <Acts>
        <Act main keyName="↵" onClick={() => onDecide(false)}>
          Keep this one
        </Act>
        <Act keyName="S" onClick={() => onDecide(true)}>
          Separate on purpose
        </Act>
      </Acts>
    </>
  );
}

const MOST_SHOWN = 24;

function Lines({ changes }: { changes: Change[] }) {
  const more = changes.length - MOST_SHOWN;
  return (
    <ul className="mt-5 grid min-h-0 content-start gap-4 px-5 [scrollbar-color:var(--color-border)_transparent] [scrollbar-width:thin] phone:overflow-auto phone:px-6">
      {changes.slice(0, MOST_SHOWN).map(({ file, line, old, next }, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: one line can name the same file twice
        <li key={`${file}:${line} ${i}`}>
          <strong className="block text-sm font-bold wrap-anywhere">
            <PathText path={file.slice(file.lastIndexOf("/") + 1)} />:{line}
          </strong>
          <code
            title={`${file}:${line}`}
            className="mt-1 block bg-surface px-2.5 py-1.5 font-mono text-2xs leading-normal wrap-anywhere"
          >
            <del className="block text-text-3 decoration-border-2">{old}</del>
            {next}
          </code>
          {next === null ? (
            <small className="mt-1 block text-sm text-text-3">
              Your agent will work this one out.
            </small>
          ) : null}
        </li>
      ))}
      {more > 0 ? <li className="text-sm text-text-3">and {more} more</li> : null}
    </ul>
  );
}
