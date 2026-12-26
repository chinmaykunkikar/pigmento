"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { type ReactNode, useRef, useState } from "react";
import type { Source } from "@/lib/db/schema";
import { useReindex } from "@/lib/queries/reindex";
import { useRemoveSource, useSources } from "@/lib/queries/sources";
import { plural } from "@/lib/search/wording";
import { useExplorerStore } from "@/lib/store";
import { goneIn, isOpen, type Stop } from "@/lib/tidy/round";
import { type CopySet, isUnfinished } from "@/lib/tidy/status";
import { relativeTime } from "@/lib/time";
import { ChevronDown } from "../icons";
import { AddProject } from "../projects/AddProject";

type Props = {
  source: Source;
  summary: string;
  sets: CopySet[] | undefined;
  onTidy: (stop: Stop) => void;
};

function tidyNote(sets: CopySet[]): string {
  const open = sets.filter(isOpen).length;
  if (open > 0) return `${plural(open, "set")} to go`;
  const waiting = sets.filter(isUnfinished).length;
  if (waiting > 0) return `${plural(waiting, "set")} to merge`;
  const gone = goneIn(sets);
  return gone > 0 ? `${plural(gone, "file")} gone` : "";
}

const ITEM =
  "flex cursor-pointer items-baseline gap-4 px-3 py-2 text-base outline-none data-[highlighted]:bg-sunken data-[disabled]:cursor-default data-[disabled]:text-text-3";

export function ProjectMenu({ source, summary, sets = [], onTidy }: Props) {
  const [adding, setAdding] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const sources = useSources().data ?? [];
  const select = useExplorerStore((s) => s.setSelectedSource);
  const reindex = useReindex(source.id);
  const remove = useRemoveSource(source.id);
  const indexed = source.lastIndexedAt ? relativeTime(source.lastIndexedAt) : "";

  return (
    <>
      <DropdownMenu.Root
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          setRemoving(false);
        }}
      >
        <DropdownMenu.Trigger
          ref={trigger}
          title={source.root}
          className="group order-1 flex h-14 min-w-0 flex-1 cursor-pointer items-center gap-2 pr-2 pl-5 text-left leading-tight hover:bg-sunken wide:h-auto wide:max-w-60 wide:flex-none wide:pr-4"
        >
          <span className="min-w-0">
            <strong className="block truncate text-xl font-bold">{source.label}</strong>
            <span className="block truncate text-xs tabular-nums">{summary}</span>
          </span>
          <ChevronDown
            size={14}
            strokeWidth={2.25}
            className="flex-none text-text-3 group-hover:text-text"
          />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="start"
            sideOffset={1}
            className="z-40 w-80 animate-appear border border-border bg-surface py-1.5 shadow-drawer"
          >
            <DropdownMenu.RadioGroup
              value={String(source.id)}
              onValueChange={(id) => select(Number(id))}
            >
              {sources.map((s) => (
                <DropdownMenu.RadioItem key={s.id} value={String(s.id)} className={ITEM}>
                  <span className="min-w-0 truncate font-semibold">{s.label}</span>
                  <DropdownMenu.ItemIndicator className="ml-auto text-xs text-text-3">
                    Open
                  </DropdownMenu.ItemIndicator>
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
            <DropdownMenu.Separator className="my-1.5 h-px bg-border" />
            <Action label="Add a project…" onSelect={() => setAdding(true)} />
            <Action
              label={reindex.isPending ? "Checking…" : "Check for new files"}
              note={reindex.error?.message ?? indexed}
              disabled={reindex.isPending}
              onSelect={(e) => {
                e.preventDefault();
                reindex.mutate(undefined, { onSuccess: () => setOpen(false) });
              }}
            />
            <Action
              label="Tidy up copies"
              note={sets.length > 0 ? tidyNote(sets) : "None"}
              disabled={sets.length === 0}
              onSelect={() => onTidy("next")}
            />
            <Action
              label={removing ? "Yes, remove it" : `Remove ${source.label}…`}
              note={remove.error?.message ?? (removing ? "Your files stay" : "")}
              disabled={remove.isPending}
              onSelect={(e) => {
                e.preventDefault();
                if (removing) remove.mutate(undefined, { onSuccess: () => setOpen(false) });
                else setRemoving(true);
              }}
            />
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <AddProject
        open={adding}
        onOpenChange={setAdding}
        onAdded={select}
        onClosed={() => trigger.current?.focus()}
      />
    </>
  );
}

type ActionProps = {
  label: ReactNode;
  note?: string;
  disabled?: boolean;
  onSelect: (event: Event) => void;
};

function Action({ label, note, disabled, onSelect }: ActionProps) {
  return (
    <DropdownMenu.Item disabled={disabled} onSelect={onSelect} className={ITEM}>
      <span className="min-w-0 truncate">{label}</span>
      <span className="ml-auto text-right text-xs text-text-3 tabular-nums">{note}</span>
    </DropdownMenu.Item>
  );
}
