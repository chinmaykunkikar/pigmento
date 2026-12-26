import { answerFor } from "@/lib/colour/answer";
import { familyIn, searchColours } from "@/lib/colour/ask";
import { findMissing, mergeOf, onlyWhen, written } from "@/lib/colour/book";
import type { Colours } from "@/lib/colour/useColours";
import { ANSWERS, answerText, usesText } from "@/lib/colour/wording";
import { useBatches } from "@/lib/hooks/useBatches";
import { plural, shortProject } from "@/lib/search/wording";
import { either } from "@/lib/tidy/wording";
import { Act } from "../tidy/parts";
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
  Row,
  Rows,
  Swatch,
  Title,
  WhichName,
} from "./parts";

type AnswerProps = { colours: Colours; hex: string; alpha: number };

export function AnswerCard({ colours, hex, alpha }: AnswerProps) {
  const { book, project, open } = colours;
  const answer = answerFor(book, hex, alpha);
  if (!answer) return null;
  const { verdict, colour, name, isFaded, distance, next } = answer;
  const isClose = verdict !== "new";
  const value = colour.kind === "token" ? null : colour.hex;
  const text = name ? written(name) : value;
  const closest = distance > 0 ? `closest ${colour.hex}` : colour.hex;
  return (
    <>
      <Swatch
        sides={[
          { hex, label: `yours ${hex}` },
          { hex: colour.hex, label: closest },
        ]}
      />
      <Body>
        <Title>{ANSWERS[verdict]}</Title>
        <About name={name ?? onlyWhen(colour)?.name.name}>
          {answerText(answer, hex, alpha, shortProject(project))}
        </About>
        <div className="flex flex-wrap gap-2 pt-4.5">
          {isClose && text ? (
            <CopyAct main colours={colours} text={text}>
              {name ? "Copy name" : "Copy value"}
            </CopyAct>
          ) : null}
          <Act onClick={() => open({ type: "colour", hex: colour.hex })}>See where it’s used</Act>
        </div>
        {isClose && name && !isFaded ? <WhichName colours={colours} colour={colour} /> : null}
        {next.length > 0 ? <Heading>Next closest</Heading> : null}
        <ul className="border-t border-border">
          {next.map((other) => (
            <Row
              key={other.hex}
              hexes={[hex, other.hex]}
              title={other.best ?? other.hex}
              note={`${other.best ? `${other.hex}, ` : ""}${usesText(other.uses)}`}
              onOpen={() => open({ type: "colour", hex: other.hex })}
            />
          ))}
        </ul>
      </Body>
    </>
  );
}

export function Words({ colours, text }: { colours: Colours; text: string }) {
  const { book, open, top } = colours;
  const hits = searchColours(text, book);
  const { shown, onScroll } = useBatches(hits.length, top.left.button);
  const family = familyIn(text);
  if (hits.length === 0) {
    return (
      <Body>
        <Title>No colour called “{text}”</Title>
        <About>Try part of a token’s name, a value like #e6e6e6, or a word like red or grey.</About>
      </Body>
    );
  }
  const named = hits.filter(({ colour }) => colour.kind === "token").length;
  const typed = hits.length - named;
  return (
    <Body onScroll={onScroll}>
      <Title>
        {family ? plural(hits.length, family) : `${plural(hits.length, "colour")} named “${text}”`}
      </Title>
      {family ? (
        <About>
          {`${named.toLocaleString("en")} ${either(named, "has", "have")} a name. ${typed.toLocaleString("en")} ${either(typed, "is", "are")} typed out by hand.`}
        </About>
      ) : null}
      <Rows>
        {hits.slice(0, shown).map(({ colour: { hex, best, uses }, name }) => (
          <Row
            key={hex}
            hexes={[hex]}
            title={name ?? best ?? hex}
            note={`${best ? `${hex}, ` : ""}${usesText(uses)}`}
            onOpen={() => open({ type: "colour", hex })}
          />
        ))}
      </Rows>
    </Body>
  );
}

export function MissingCard({ colours, name }: { colours: Colours; name: string }) {
  const { book, copied, copy } = colours;
  const missing = findMissing(book, name);
  if (!missing) return null;
  const { closest, hex, places } = missing;
  const asks = plural(places.length, "place asks", "places ask");
  return (
    <Body>
      <Badge>Missing name</Badge>
      <Title>
        <code>{name}</code>
      </Title>
      <About>
        {`${asks} for it, and Pigmento found nothing that defines it. Unless something sets it at run time, the browser skips the colour and falls back to whatever is around it.`}
      </About>
      {closest ? (
        <>
          <Heading>Closest name that exists</Heading>
          <NameRows>
            <NameRow
              lead={hex ? <Pair small hexes={[hex]} /> : null}
              name={closest}
              note={copied?.text === written(closest) ? copied.done : "Copy"}
              onClick={() => copy(written(closest))}
            />
          </NameRows>
        </>
      ) : null}
      <Heading>Where</Heading>
      <Places places={places.map((place) => ({ ...place, raw: name }))} />
    </Body>
  );
}

export function Merged({ colours }: { colours: Colours }) {
  const { book, merges, skipped, briefFor, back } = colours;
  const brief = briefFor("drift");
  const { places } = mergeOf(book, skipped);
  const fewer = merges.size;
  const count = fewer || places;
  const label = fewer
    ? either(fewer, "fewer colour", "fewer colours")
    : either(places, "place to swap", "places to swap");
  return (
    <Body>
      <h1 tabIndex={-1} className="pt-8.5 font-bold outline-none">
        <span className="-ml-1.25 block text-count tabular-nums">{count.toLocaleString("en")}</span>
        <span className="mt-3 block text-3xl">{label}</span>
      </h1>
      <About>
        Nothing has changed in the code yet. The plan is copied: paste it to your agent and it swaps
        each value for the token’s name.
      </About>
      <div className="flex flex-wrap gap-2 pt-4.5">
        {brief ? (
          <CopyAct main colours={colours} text={brief} called="the plan">
            Copy the plan again
          </CopyAct>
        ) : null}
        <Act onClick={back}>Put them back</Act>
      </div>
    </Body>
  );
}
