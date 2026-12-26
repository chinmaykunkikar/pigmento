import { fixesIn, isSolidInLight, written } from "@/lib/colour/book";
import type { PaletteColour } from "@/lib/colour/palette";
import type { Colours } from "@/lib/colour/useColours";
import { BADGES, colourText } from "@/lib/colour/wording";
import { plural } from "@/lib/search/wording";
import {
  About,
  Badge,
  Body,
  CopyAct,
  Heading,
  NameRow,
  NameRows,
  Pair,
  Places,
  Swatch,
  Title,
  WhichName,
} from "./parts";

export function ColourCard({ colours, colour }: { colours: Colours; colour: PaletteColour }) {
  const { hex, kind, best, names } = colour;
  const near = names.length === 0 ? colour.near : null;
  const name = kind === "drift" ? (near?.name ?? null) : best;
  const sides = near ? [hex, near.hex] : [hex];
  return (
    <>
      <Swatch sides={sides.map((side) => ({ hex: side, label: near || best ? side : "" }))} />
      <Body>
        <Badge sure={kind === "token"}>{BADGES[kind]}</Badge>
        <Title>
          {kind === "drift" ? "Almost " : null}
          <code>{name ?? hex}</code>
        </Title>
        <About>{colourText(colour)}</About>
        <div className="flex flex-wrap gap-2 pt-4.5">
          {name ? (
            <CopyAct main colours={colours} text={written(name)}>
              Copy name
            </CopyAct>
          ) : null}
          <CopyAct main={!name} colours={colours} text={hex}>
            Copy value
          </CopyAct>
        </div>
        {near && kind !== "drift" ? (
          <>
            <Heading>Nearest token</Heading>
            <NameRows>
              <NameRow
                lead={<Pair small hexes={[near.hex]} />}
                name={near.name}
                note={near.hex}
                onClick={() => colours.open({ type: "colour", hex: near.hex })}
              />
            </NameRows>
          </>
        ) : null}
        {names.length > 0 ? <WhichName colours={colours} colour={colour} /> : null}
        <InDarkMode colours={colours} colour={colour} />
        <TypedOut colour={colour} />
      </Body>
    </>
  );
}

function InDarkMode({ colours, colour }: { colours: Colours; colour: PaletteColour }) {
  const { names, byRole } = colour;
  const { book, open } = colours;
  const turning = names.flatMap((name) => {
    const shown = isSolidInLight(name) && byRole.some((row) => row.name === name.name);
    return shown && name.other ? [{ name: name.name, dark: name.other }] : [];
  });
  if (turning.length === 0) return null;
  return (
    <>
      <Heading>In dark mode</Heading>
      <NameRows>
        {turning.map(({ name, dark }) => (
          <NameRow
            key={name}
            lead={<Pair small hexes={[dark]} />}
            name={name}
            note={dark}
            onClick={() => {
              if (book.byHex.has(dark)) open({ type: "colour", hex: dark });
            }}
          />
        ))}
      </NameRows>
    </>
  );
}

function TypedOut({ colour }: { colour: PaletteColour }) {
  const { kind, typed } = colour;
  const fixed = fixesIn(colour).length;
  if (typed.length === 0) return null;
  let reach = `${fixed.toLocaleString("en")} could use the name.`;
  if (fixed === typed.length)
    reach = fixed === 1 ? "It could use the name." : "All of them could use the name.";
  return (
    <>
      <Heading>Typed out in {plural(typed.length, "place")}</Heading>
      {kind === "token" && fixed > 0 ? (
        <p className="-mt-1 pb-2 text-sm text-text-3">{reach}</p>
      ) : null}
      <Places places={[...typed].sort((a, b) => Number(!a.fix) - Number(!b.fix))} />
    </>
  );
}
