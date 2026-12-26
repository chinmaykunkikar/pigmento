"use client";

import { type ReactNode, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { holdsColour, valueIn } from "@/lib/colour/ask";
import { openBook } from "@/lib/colour/book";
import type { Palette } from "@/lib/colour/palette";
import { useColourKeys } from "@/lib/colour/useColourKeys";
import { type Colours, useColours } from "@/lib/colour/useColours";
import type { Source } from "@/lib/db/schema";
import { usePastedText } from "@/lib/search/usePastedText";
import { plural } from "@/lib/search/wording";
import type { Stop } from "@/lib/tidy/round";
import type { CopySet } from "@/lib/tidy/status";
import { drawColours } from "@/lib/wall/colours";
import { downloadPicture } from "@/lib/wall/download";
import { type countTabs, KindTabs, type Tab } from "../search/KindTabs";
import { Key } from "../search/Matches";
import { ProjectMenu } from "../search/ProjectMenu";
import { SearchField } from "../search/SearchField";
import { ColourCard } from "./ColourCard";
import { ColourList } from "./ColourList";
import { ColourWall } from "./ColourWall";
import { AnswerCard, Merged, MissingCard, Words } from "./Found";
import { Home } from "./Home";
import { Pair } from "./parts";

type Props = {
  source: Source;
  palette: Palette;
  asked: string;
  tabs: ReturnType<typeof countTabs>;
  sets: CopySet[] | undefined;
  onShow: (tab: Tab) => void;
  onTidy: (stop: Stop) => void;
};

const buttonsIn = (panel: HTMLElement | null) => [
  ...(panel?.querySelectorAll<HTMLElement>("button") ?? []),
];

export function ColourScreen({ source, palette, asked, tabs, sets, onShow, onTidy }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [spoken, setSpoken] = useState("");
  const book = useMemo(() => openBook(palette), [palette]);
  const leftAt = useCallback(
    () => ({
      scroll: panel.current?.querySelector("[data-body]")?.scrollTop ?? 0,
      button: buttonsIn(panel.current).indexOf(document.activeElement as HTMLElement),
    }),
    [],
  );
  const project = source.label;
  const colours = useColours({ book, project, asked, leftAt, say: setSpoken });
  const { trail, top, lit, merges, type, back } = colours;
  const { view, text, left } = top;
  const screen = `${trail.length} ${JSON.stringify(view)}`;
  const standing = book.colours.filter(({ hex }) => !merges.has(hex));
  const value = view.type === "answer" ? valueIn(text) : null;

  useColourKeys({ root, field, onBack: back });
  usePastedText((pasted, inField) => {
    if (inField && !holdsColour(pasted)) return false;
    type(pasted);
    field.current?.focus();
    return true;
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: focus and scroll move once, when a new screen opens
  useLayoutEffect(() => {
    const heading = panel.current?.querySelector("h1");
    const body = panel.current?.querySelector("[data-body]");
    if (body) body.scrollTop = left.scroll;
    if (view.type !== "home" || trail.length > 1) setSpoken(heading?.textContent ?? "");
    if (document.activeElement?.matches("input, canvas")) return;
    const target = buttonsIn(panel.current)[left.button] ?? heading;
    target?.focus({ preventScroll: true });
  }, [screen]);

  const save = async () => {
    const blob = await drawColours(standing, project);
    if (!blob) return;
    downloadPicture(blob, `${project}-colours.png`);
    setSpoken("Picture saved");
  };

  return (
    <div
      ref={root}
      data-colours
      className="absolute inset-0 z-10 grid grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] bg-surface phone:grid-cols-[minmax(0,1fr)_21.25rem] phone:grid-rows-[auto_minmax(0,1fr)] wide:grid-cols-[minmax(0,1fr)_22.5rem] wide:grid-rows-[4rem_minmax(0,1fr)] full:grid-cols-[minmax(0,1fr)_25rem]"
    >
      <header className="flex flex-wrap border-b border-border bg-surface wide:flex-nowrap wide:items-stretch wide:pr-2">
        <ProjectMenu
          source={source}
          summary={plural(standing.length, "colour")}
          sets={sets}
          onTidy={onTidy}
        />
        <SearchField
          field={field}
          value={text}
          onType={type}
          placeholder="Paste a colour, or type a name like danger or white"
          label="Paste a colour, or type part of its name"
          count={view.type === "words" ? lit?.size : undefined}
          total={standing.length}
        >
          {value ? <Pair small hexes={[value.hex]} /> : null}
        </SearchField>
      </header>
      <p className="hidden items-center border-b border-l border-border bg-surface px-6 pb-1 text-2xl font-bold phone:flex">
        pigmento
      </p>
      <main className="flex min-h-0 min-w-0 flex-col bg-surface">
        <KindTabs
          counts={tabs.map((tab) =>
            tab.tab === "colour" ? { ...tab, count: standing.length } : tab,
          )}
          shown="colour"
          onShow={onShow}
        >
          <button
            type="button"
            onClick={save}
            className="ml-auto hidden cursor-pointer px-2.5 text-sm font-semibold hover:underline hover:underline-offset-3 focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-accent phone:block"
          >
            Save as a picture
          </button>
        </KindTabs>
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <ColourWall colours={colours} say={setSpoken} />
        </div>
      </main>
      <aside className="flex h-[46dvh] min-h-0 flex-col border-t border-border bg-sunken phone:h-auto phone:border-t-0 phone:border-l">
        {trail.length > 1 ? (
          <button
            type="button"
            onClick={back}
            className="flex h-11 flex-none cursor-pointer items-center justify-between border-b border-border bg-surface px-5 text-sm font-semibold hover:bg-sunken phone:px-6"
          >
            {trail.length > 2 ? "Back" : "All colours"}
            <Key>esc</Key>
          </button>
        ) : null}
        <section
          key={screen}
          ref={panel}
          aria-label="Details"
          className="flex min-h-0 flex-1 flex-col"
        >
          <Details colours={colours} />
        </section>
      </aside>
      <p role="status" className="sr-only">
        {spoken}
      </p>
    </div>
  );
}

function Details({ colours }: { colours: Colours }): ReactNode {
  const { book, top } = colours;
  const { view } = top;
  switch (view.type) {
    case "home":
      return <Home colours={colours} />;
    case "list":
      return <ColourList colours={colours} list={view.of} />;
    case "answer":
      return <AnswerCard colours={colours} hex={view.hex} alpha={view.alpha} />;
    case "words":
      return <Words colours={colours} text={view.text} />;
    case "missing":
      return <MissingCard colours={colours} name={view.name} />;
    case "merged":
      return <Merged colours={colours} />;
    case "colour": {
      const colour = book.byHex.get(view.hex);
      return colour ? <ColourCard colours={colours} colour={colour} /> : null;
    }
  }
}
