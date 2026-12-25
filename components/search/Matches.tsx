"use client";

import { Component, createRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Item } from "@/lib/search/stock";
import type { Scene } from "@/lib/search/useSearch";
import type { Group, View } from "@/lib/search/views";
import { flyTiles, type Spot, type Spots, tileSpots } from "./flight";
import { ItemThumb, Thumb } from "./Thumb";
import { Tile } from "./Tile";

type Props = {
  scene: Scene;
  leaving: boolean;
  columns: number;
  rowHeight: number;
  origin: (id: number) => Spot | null;
  onChoose: (item: Item) => void;
  onOpen: (item: Item) => void;
  onHome: () => void;
  onBack: () => void;
};

export class Matches extends Component<Props> {
  private readonly box = createRef<HTMLElement>();

  componentDidMount() {
    this.arrive(new Map());
  }

  getSnapshotBeforeUpdate(before: Props): Spots | null {
    const { scene } = this.props;
    const same = before.scene.laid === scene.laid || !this.box.current;
    return same || !this.box.current ? null : tileSpots(this.box.current);
  }

  componentDidUpdate(before: Props, _state: unknown, spots: Spots | null) {
    if (spots) this.arrive(spots, before.scene.view === this.props.scene.view);
  }

  private arrive(before: Spots, still = false) {
    const box = this.box.current;
    const room = box?.parentElement?.clientHeight;
    if (!box || !room) return;
    const { columns, rowHeight, origin } = this.props;
    box.style.setProperty("--columns", String(columns));
    box.style.height = "";
    if (!still) box.scrollTop = 0;
    const rows = Math.ceil((box.scrollHeight - 14) / rowHeight);
    box.style.height = `${Math.min(room, 14 + rows * rowHeight)}px`;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!calm && !still) flyTiles(box, before, origin);
  }

  render() {
    const { scene, leaving, onChoose, onOpen } = this.props;
    const { laid, chosen, view } = scene;
    const groups = laid.groups ?? [];
    return (
      <section
        ref={this.box}
        id="matches"
        aria-label="Matches"
        className={cn(
          "absolute inset-x-0 top-0 max-h-full animate-appear overflow-auto bg-surface px-5 pb-2 [scrollbar-color:var(--color-border)_transparent] [scrollbar-width:thin] phone:max-h-[calc(100%-2.25rem)]",
          leaving && "pointer-events-none opacity-0 transition-opacity duration-120",
        )}
      >
        <About {...this.props} />
        {groups.length === 0 ? <Nothing view={view} /> : null}
        {groups.map((group) => (
          <Section key={group.title} group={group}>
            {group.items.map((item) => (
              <Tile
                key={item.id}
                item={item}
                lead={group.lead}
                mark={laid.mark}
                chosen={item === chosen}
                onChoose={onChoose}
                onOpen={onOpen}
              />
            ))}
          </Section>
        ))}
      </section>
    );
  }
}

function Section({ group, children }: { group: Group; children: ReactNode }) {
  return (
    <section className="mb-4.5">
      {group.title ? (
        <h3 className="mb-1.5 text-base font-bold">
          {group.title}
          <span className="ml-2 font-medium text-text-3 tabular-nums">{group.count}</span>
        </h3>
      ) : null}
      <div
        className={cn(
          "-mx-2 grid grid-cols-[repeat(var(--columns),minmax(0,1fr))] gap-1",
          group.lead && "phone:grid-cols-[repeat(auto-fill,minmax(9.375rem,1fr))]",
        )}
      >
        {children}
      </div>
    </section>
  );
}

function About({ scene, onChoose, onBack, onHome }: Props) {
  const { view, laid, trail } = scene;
  const deep = trail.length > 1;
  const title = (
    <strong className="min-w-0 truncate text-lg font-bold group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4">
      {laid.title}
    </strong>
  );
  return (
    <div className="sticky top-0 z-2 flex h-11.5 items-center gap-3 bg-surface phone:h-15">
      {view.type === "pick" ? (
        <button
          type="button"
          onClick={() => onChoose(view.item)}
          className="group flex min-w-0 cursor-pointer items-center gap-3 text-left"
        >
          <ItemThumb item={view.item} className="size-7 phone:size-9" />
          {title}
        </button>
      ) : null}
      {view.type === "check" ? (
        <Thumb
          src={view.check.picture.url}
          pale={view.check.match.pale}
          className="size-7 phone:size-9"
        />
      ) : null}
      {view.type === "pick" ? null : title}
      <div className="ml-auto flex flex-none">
        {deep ? <Way label="Back" onClick={onBack} closes /> : null}
        <Way label="All images" onClick={onHome} closes={!deep} />
      </div>
    </div>
  );
}

function Way({ label, onClick, closes }: { label: string; onClick: () => void; closes: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="cursor-pointer px-2.5 py-1.5 text-base font-semibold hover:bg-sunken"
    >
      {label}
      {closes ? <Key>esc</Key> : null}
    </button>
  );
}

export function Key({ children }: { children: ReactNode }) {
  return (
    <kbd className="ml-2 hidden px-1.5 pt-0.5 pb-1 font-sans text-xs leading-none font-semibold opacity-85 inset-ring-[1.5px] inset-ring-current phone:inline-block">
      {children}
    </kbd>
  );
}

function Nothing({ view }: { view: View }) {
  let text = "No copies, look-alikes or similar names. This one stands alone.";
  if (view.type === "search") text = "Paste a picture to search by shape instead.";
  if (view.type === "pick" && !view.near) text = "No copies or similar names.";
  return <p className="max-w-[46ch] pt-1 pb-5 text-lg text-pretty">{text}</p>;
}
