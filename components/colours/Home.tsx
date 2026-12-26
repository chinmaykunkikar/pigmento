import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { ListKey } from "@/lib/colour/book";
import { canPickFromScreen, pickFromScreen } from "@/lib/colour/eyeDropper";
import type { Colours } from "@/lib/colour/useColours";
import { asideText, KINDS, unreadText, worthFixing } from "@/lib/colour/wording";
import { shortProject } from "@/lib/search/wording";
import { Act } from "../tidy/parts";
import { Body, Heading, Ribbon } from "./parts";

export function Home({ colours }: { colours: Colours }) {
  const { book, project, open, type } = colours;
  const fixing = worthFixing(book);
  const notes = [asideText(book), unreadText(book)].filter((note) => note !== null);
  const show = (of: ListKey) => open({ type: "list", of });
  const pick = async () => {
    const hex = await pickFromScreen();
    if (hex) type(hex);
  };
  return (
    <Body>
      <h1
        tabIndex={-1}
        className="-ml-0.5 pt-5 text-3xl font-bold text-balance outline-none phone:pt-6 phone:text-hero-xs"
      >
        Do we have this colour?
      </h1>
      <p className="pt-3 text-base text-pretty">
        Paste a value like #e6e6e6. You’ll see if {shortProject(project)} has it, or one you
        couldn’t tell apart, and which name to use.
      </p>
      {canPickFromScreen() ? (
        <Act main onClick={pick} className="mt-4">
          Pick one from your screen
        </Act>
      ) : null}
      <Kinds className="mt-5">
        {KINDS.filter(([kind]) => book.byKind[kind].length > 0).map(([kind, title, note]) => (
          <KindRow
            key={kind}
            count={book.byKind[kind].length}
            title={title}
            note={note}
            onClick={() => show(kind)}
          >
            <Ribbon colours={book.byKind[kind]} />
          </KindRow>
        ))}
      </Kinds>
      {fixing.length > 0 ? (
        <>
          <Heading>Worth fixing</Heading>
          <Kinds>
            {fixing.map(([list, count, title, note]) => (
              <KindRow
                key={list}
                count={count}
                title={title}
                note={note}
                onClick={() => show(list)}
              />
            ))}
          </Kinds>
        </>
      ) : null}
      {notes.map((note) => (
        <p key={note} className="pt-4 text-xs text-pretty wrap-anywhere text-text-3">
          {note}
        </p>
      ))}
    </Body>
  );
}

function Kinds({ className, children }: { className?: string; children: ReactNode }) {
  return <ul className={cn("border-t border-border", className)}>{children}</ul>;
}

type KindRowProps = {
  count: number;
  title: string;
  note: string;
  onClick: () => void;
  children?: ReactNode;
};

function KindRow({ count, title, note, onClick, children }: KindRowProps) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="group grid w-full cursor-pointer grid-cols-[4.25rem_1fr] border-b border-border pt-2 pb-2.5 text-left low:pt-1.5 low:pb-2"
      >
        <strong className="text-xl font-bold tabular-nums">{count.toLocaleString("en")}</strong>
        <span>
          <strong className="block leading-tight font-bold group-hover:underline group-hover:decoration-2 group-hover:underline-offset-3">
            {title}
          </strong>
          <small className="block text-xs text-text-3">{note}</small>
        </span>
        {children}
      </button>
    </li>
  );
}
