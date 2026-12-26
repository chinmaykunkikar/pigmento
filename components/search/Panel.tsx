"use client";

import { useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import type { Copied } from "@/lib/hooks/useCopying";
import { previewUrl } from "@/lib/search/preview";
import type { SAMPLES } from "@/lib/search/samples";
import type { Item, Stock } from "@/lib/search/stock";
import type { Scene } from "@/lib/search/useSearch";
import { copiesOf } from "@/lib/search/views";
import { matchHeadline, pickHeadline } from "@/lib/search/wording";
import type { Stop } from "@/lib/tidy/round";
import type { CopySet } from "@/lib/tidy/status";
import { Band } from "./Band";
import { FileCard } from "./FileCard";
import type { Spot } from "./flight";
import { Ledger } from "./Ledger";
import { NewFile } from "./NewFile";
import { Overlay, STAGE } from "./Overlay";
import { type Half, SideBySide } from "./SideBySide";
import { Start } from "./Start";
import { ItemThumb, Thumb } from "./Thumb";

export type PanelProps = {
  scene: Scene;
  stock: Stock;
  sets: CopySet[] | undefined;
  label: string;
  project: string;
  problem: string | null;
  checking: boolean;
  copied: Copied | null;
  origin: (id: number) => Spot | null;
  onCopyText: (text: string) => void;
  onOpen: (item: Item) => void;
  onTidy: (stop: Stop) => void;
  say: (text: string) => void;
  onChooseFile: () => void;
  onSample: (sample: (typeof SAMPLES)[number]) => void;
};

export function Panel(props: PanelProps) {
  const { scene, stock, sets, label, onOpen, onTidy, say } = props;
  const { view, chosen } = scene;
  if (view.type === "filter") {
    return (
      <Ledger
        key={`${scene.kind} ${view.key}`}
        filter={view.key}
        kind={scene.kind}
        stock={stock}
        sets={sets}
        label={label}
        onOpen={onOpen}
        onTidy={onTidy}
        say={say}
      />
    );
  }
  if (view.type === "all" || (view.type === "search" && !chosen)) {
    return <Start {...props} kind={scene.kind} onChoose={props.onChooseFile} />;
  }
  return <Answer {...props} />;
}

function Answer(props: PanelProps) {
  const { scene, project, stock, origin } = props;
  const { kind, view, laid, chosen, inks } = scene;
  const halves = kind === "picture" ? halvesOf(scene) : [];
  const place = view.type === "check" ? view.check.match.place : null;
  const box = useRef<HTMLElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: each new view starts at the top
  useLayoutEffect(() => {
    if (box.current) box.current.scrollTop = 0;
  }, [view]);

  return (
    <section
      ref={box}
      className="flex h-full max-h-[52dvh] flex-col overflow-auto [scrollbar-color:var(--color-border)_transparent] [scrollbar-width:thin] phone:max-h-none"
    >
      {view.type === "check" ? <Band headline={matchHeadline(view.check.match, project)} /> : null}
      {view.type === "pick" ? (
        <Band
          headline={pickHeadline(
            copiesOf(view.item, stock).length,
            laid.groups ?? [],
            view.near !== null,
            kind,
            project,
          )}
        />
      ) : null}
      {inks ? <Overlay inks={inks} arrival={chosen === laid.first ? "far" : "near"} /> : null}
      {halves.length > 0 ? <SideBySide halves={halves} /> : null}
      {!inks && chosen && halves.length === 0 ? (
        <Portrait
          key={chosen.id}
          item={chosen}
          from={view.type === "pick" ? origin(chosen.id) : null}
        />
      ) : null}
      {inks?.theirs && chosen ? <Sides {...props} chosen={chosen} /> : null}
      {chosen ? (
        <FileCard {...props} item={chosen} opened={view.type === "pick" && view.item === chosen} />
      ) : null}
      {!chosen && laid.groups?.length ? (
        <p className="px-5 py-4.5 text-md phone:px-6">
          Pick one on the left to {kind === "icon" ? "lay it over" : "see it next to"} yours.
        </p>
      ) : null}
      {place ? <NewFile {...props} place={place} alone={!chosen} /> : null}
    </section>
  );
}

function halfOf(title: string, item: Item): Half {
  const { name, pale, width, height, size } = item;
  return { title, name, src: previewUrl(item), pale, width, height, size };
}

function halvesOf({ view, chosen }: Scene): Half[] {
  if (view.type === "check") {
    const { picture, match } = view.check;
    const { pale, width, height } = match;
    const name = picture.name ?? "Pasted";
    const mine = { title: "Yours", name, src: picture.url, pale, width, height };
    return chosen ? [mine, halfOf("In project", chosen)] : [mine];
  }
  if (view.type !== "pick" || !chosen || chosen.id === view.item.id) return [];
  return [halfOf("Picked", view.item), halfOf("Compared", chosen)];
}

function Portrait({ item, from }: { item: Item; from: Spot | null }) {
  const box = useRef<HTMLDivElement>(null);
  const start = useRef(from);
  useLayoutEffect(() => {
    const image = box.current?.firstElementChild;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!image || !box.current || !start.current || calm) return;
    const to = image.getBoundingClientRect();
    const ghost = image.cloneNode() as HTMLElement;
    ghost.style.cssText = `position:fixed;z-index:6;pointer-events:none;left:${to.left}px;top:${to.top}px;width:${to.width}px;height:${to.height}px`;
    document.body.append(ghost);
    const { x, y, size } = start.current;
    const dx = x - to.left - to.width / 2;
    const dy = y - to.top - to.height / 2;
    const hidden = image.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 360 });
    const flight = ghost.animate(
      [
        { transform: `translate(${dx}px,${dy}px) scale(${size / to.width})` },
        { transform: "none" },
      ],
      { duration: 360, easing: "cubic-bezier(.16,1,.3,1)", fill: "forwards" },
    );
    flight.onfinish = () => ghost.remove();
    return () => {
      hidden.cancel();
      flight.cancel();
      ghost.remove();
    };
  }, []);
  return (
    <div ref={box} className={STAGE}>
      <Thumb
        src={previewUrl(item)}
        pale={item.pale}
        className={
          item.kind === "icon"
            ? "size-25 phone:size-39 low:phone:size-34 short:phone:size-25"
            : "h-32 w-72 phone:h-54 phone:w-88 low:phone:h-46 short:phone:h-32"
        }
      />
    </div>
  );
}

function Sides({ scene, chosen }: PanelProps & { chosen: Item }) {
  const { view } = scene;
  const picture = view.type === "check" ? view.check.picture : null;
  return (
    <div className="grid flex-none grid-cols-2 border-y border-border bg-surface">
      {view.type === "check" ? (
        <Side title="Yours" name={picture?.name ?? "Pasted"} dot="bg-yours">
          <Thumb src={view.check.picture.url} pale={view.check.match.pale} className="size-8" />
        </Side>
      ) : null}
      {view.type === "pick" ? (
        <Side title="Picked" name={view.item.name} dot="bg-yours">
          <ItemThumb item={view.item} className="size-8" />
        </Side>
      ) : null}
      <Side
        title={view.type === "check" ? "In project" : "Compared"}
        name={chosen.name}
        dot="bg-theirs"
      >
        <ItemThumb item={chosen} className="size-8" />
      </Side>
    </div>
  );
}

type SideProps = { title: string; name: string; dot: string; children: React.ReactNode };

function Side({ title, name, dot, children }: SideProps) {
  return (
    <figure className="flex min-w-0 items-center gap-3 py-2.5 pr-3 pl-3.5 first:pl-5 phone:first:pl-6">
      <span className="grid size-11 flex-none place-items-center bg-sunken">{children}</span>
      <figcaption className="min-w-0 leading-tight font-bold">
        <i className={cn("mr-1.5 inline-block size-2.5 rounded-full", dot)} />
        {title}
        <span className="block truncate text-xs font-medium">{name}</span>
      </figcaption>
    </figure>
  );
}
