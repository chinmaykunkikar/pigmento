import type { ReactNode } from "react";
import { type Book, fileName, fixesIn, type ListKey, skipKey } from "@/lib/colour/book";
import type { PaletteColour } from "@/lib/colour/palette";
import { grouped } from "@/lib/colour/project";
import type { Repeat } from "@/lib/colour/repeats";
import type { Colours } from "@/lib/colour/useColours";
import type { View } from "@/lib/colour/views";
import { listText, usesText } from "@/lib/colour/wording";
import { useBatches } from "@/lib/hooks/useBatches";
import { plural } from "@/lib/search/wording";
import { Act } from "../tidy/parts";
import { About, Body, CopyAct, Row, Rows, Title } from "./parts";

type Line = { key: string; hexes: string[]; title: ReactNode; note: string; view?: View };

const opens = (hex: string): View => ({ type: "colour", hex });

function colourLine(colour: PaletteColour): Line {
  const { hex, kind, best, uses, nameCount, near, typed } = colour;
  const line = { key: hex, view: opens(hex) };
  if (kind === "token") {
    const more = nameCount > 1 ? `, ${plural(nameCount, "name")}` : "";
    return { ...line, hexes: [hex], title: best, note: `${usesText(uses)}${more}` };
  }
  if (kind === "drift" && near) {
    const note = `${hex}, ${plural(typed.length, "place")}`;
    return { ...line, hexes: [hex, near.hex], title: near.name, note };
  }
  const [first] = typed;
  if (kind === "once" && first) {
    const hexes = near ? [hex, near.hex] : [hex];
    return { ...line, hexes, title: hex, note: `${fileName(first.file)}:${first.line}` };
  }
  const files = new Set(typed.map(({ file }) => file)).size;
  const note = `${plural(typed.length, "place")} in ${plural(files, "file")}`;
  return { ...line, hexes: [hex], title: hex, note };
}

function skipLine(colour: PaletteColour): Line {
  const fixes = fixesIn(colour);
  const names = [...grouped(fixes, ({ fix }) => fix)]
    .sort(([, a], [, b]) => b.length - a.length)
    .map(([name]) => name);
  const more = names.length > 1 ? `, and ${plural(names.length - 1, "other name")}` : "";
  return {
    key: colour.hex,
    hexes: [colour.hex],
    title: names[0],
    note: `${plural(fixes.length, "place")}${more}`,
    view: opens(colour.hex),
  };
}

function repeatLine({ name, hex, uses, others }: Repeat): Line {
  return {
    key: name,
    hexes: [hex, ...others.map((other) => other.hex)],
    title: (
      <>
        {name}
        {others.map((other) => (
          <span key={other.name} className="block text-text-3">
            {other.name}
          </span>
        ))}
      </>
    ),
    note: `keep the first, ${usesText(uses)}`,
    view: opens(hex),
  };
}

function linesFor(list: ListKey, { byKind, skipping, missing, repeats, idle }: Book): Line[] {
  if (list === "skips") return skipping.map(skipLine);
  if (list === "missing") {
    return missing.map(({ name, closest, hex, places }) => ({
      key: name,
      hexes: hex ? [hex] : [],
      title: (
        <>
          <del className="block decoration-text-3">{name}</del>
          {closest ? `${closest}?` : null}
        </>
      ),
      note: plural(places.length, "place"),
      view: { type: "missing", name },
    }));
  }
  if (list === "repeats") return repeats.map(repeatLine);
  if (list === "idle") {
    return idle.map(({ name, hex, file, line }) => ({
      key: name,
      hexes: [hex],
      title: name,
      note: `${fileName(file)}:${line}`,
    }));
  }
  return byKind[list].map(colourLine);
}

const PLANNED: ListKey[] = ["drift", "skips", "missing", "repeats", "idle"];

export function ColourList({ colours, list }: { colours: Colours; list: ListKey }) {
  const { book, top, open, skipped, skip, briefFor, merge } = colours;
  const lines = linesFor(list, book);
  const { shown, onScroll } = useBatches(lines.length, top.left.button);
  const { title, about } = listText(list, book);
  const isPlanned = PLANNED.includes(list);
  const brief = briefFor(list);
  return (
    <>
      <Body onScroll={onScroll}>
        <Title>{title}</Title>
        <About>{about}</About>
        <Rows>
          {lines.slice(0, shown).map(({ key, view, ...line }) => (
            <Row
              key={key}
              {...line}
              onOpen={view && (() => open(view))}
              tick={
                isPlanned
                  ? {
                      on: !skipped.has(skipKey(list, key)),
                      label: `Put ${key} in the plan`,
                      onChange: () => skip(list, key),
                    }
                  : undefined
              }
            />
          ))}
        </Rows>
      </Body>
      {isPlanned ? (
        <div className="flex-none border-t border-border px-5 pt-4 pb-5.5 phone:px-6">
          {list === "drift" ? (
            <Act main keyName="↵" disabled={!brief} onClick={merge}>
              Merge them
            </Act>
          ) : (
            <PlanAct colours={colours} brief={brief} />
          )}
        </div>
      ) : null}
    </>
  );
}

function PlanAct({ colours, brief }: { colours: Colours; brief: string | null }) {
  if (!brief) {
    return (
      <Act main disabled>
        Nothing ticked
      </Act>
    );
  }
  return (
    <CopyAct main colours={colours} text={brief} called="the plan">
      Copy the plan
    </CopyAct>
  );
}
