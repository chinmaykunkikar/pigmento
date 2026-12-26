"use client";

import { useEffect, useId, useRef } from "react";
import { cn } from "@/lib/cn";
import { useBatches } from "@/lib/hooks/useBatches";
import type { Row } from "@/lib/picker/rows";
import { useProjectPicker } from "@/lib/picker/useProjectPicker";
import { plural } from "@/lib/search/wording";
import { Search } from "../icons";
import { TextLink } from "../tidy/parts";

type Props = { onAdded: (id: number) => void; className?: string };

export function ProjectPicker({ onAdded, className }: Props) {
  const picker = useProjectPicker(onAdded);
  const { text, rows, active, isLooking, error, doubt } = picker;
  const { shown, onScroll } = useBatches(rows.length, active);
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (doubt) field.current?.focus();
  }, [doubt]);
  const optionId = (i: number) => `${id}-${i}`;
  const hasRows = rows.length > 0;

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <label className="flex h-13 flex-none items-center gap-3 bg-sunken px-4 inset-ring inset-ring-border transition-[background-color,box-shadow] duration-150 focus-within:bg-surface focus-within:inset-ring-2 focus-within:inset-ring-accent phone:px-5">
        <Search size={20} strokeWidth={2} aria-hidden className="flex-none" />
        <input
          ref={field}
          value={text}
          onChange={(e) => picker.type(e.target.value)}
          onKeyDown={picker.onKeyDown}
          // biome-ignore lint/a11y/noAutofocus: choosing a project is the only thing to do here
          autoFocus
          autoComplete="off"
          spellCheck={false}
          role="combobox"
          aria-expanded={hasRows}
          aria-controls={id}
          aria-activedescendant={hasRows ? optionId(active) : undefined}
          aria-label="Search your projects, or paste a folder’s path"
          placeholder="Search, or paste a path"
          className="h-full min-w-0 flex-1 text-ellipsis bg-transparent text-lg outline-0 placeholder:text-text-3 placeholder:opacity-100"
        />
      </label>
      {doubt ? (
        <div role="alert" className="flex-none bg-sunken-2 px-4 pt-3 pb-3.5 phone:px-5">
          <p className="text-base font-bold text-pretty wrap-anywhere">
            {doubt.message} {doubt.holds > 0 ? "Choose one below." : null}
          </p>
          <TextLink
            onClick={picker.addAnyway}
            disabled={picker.addingPath !== null}
            className="mt-1.5 text-sm"
          >
            Add it anyway
          </TextLink>
        </div>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="flex-none bg-danger-bg px-4 py-2.5 text-sm wrap-anywhere text-danger-text phone:px-5"
        >
          {error.message}
        </p>
      ) : null}
      <div
        id={id}
        role="listbox"
        tabIndex={-1}
        aria-label="Projects"
        aria-busy={isLooking}
        onScroll={onScroll}
        className="min-h-0 flex-1 overflow-auto py-1.5 [scrollbar-color:var(--color-border)_transparent] [scrollbar-width:thin]"
      >
        {rows.slice(0, shown).map((row, i) => (
          <Option
            key={row.key}
            id={optionId(i)}
            row={row}
            isActive={i === active}
            isAdding={row.pick.do === "add" && row.pick.path === picker.addingPath}
            onPoint={() => picker.point(row.key)}
            onPick={() => {
              picker.pick(row);
              field.current?.focus();
            }}
          />
        ))}
        {hasRows || isLooking ? null : (
          <Nothing why={nothingText(picker)} canChoose={picker.canChoose} />
        )}
      </div>
      {picker.canChoose ? (
        <div className="flex-none border-t border-border px-4 py-3 phone:px-5">
          <TextLink onClick={picker.choose} disabled={picker.isChoosing} className="text-base">
            {picker.isChoosing ? "Choose it in the window that opened" : "Choose another folder…"}
          </TextLink>
        </div>
      ) : null}
      <p role="status" className="sr-only">
        {isLooking ? "" : plural(rows.length, "folder")}
      </p>
    </div>
  );
}

type OptionProps = {
  id: string;
  row: Row;
  isActive: boolean;
  isAdding: boolean;
  onPoint: () => void;
  onPick: () => void;
};

function Option({ id, row, isActive, isAdding, onPoint, onPick }: OptionProps) {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isActive) element.current?.scrollIntoView({ block: "nearest" });
  }, [isActive]);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the field above handles every key for the list
    <div
      ref={element}
      id={id}
      role="option"
      tabIndex={-1}
      aria-selected={isActive}
      onPointerMove={isActive ? undefined : onPoint}
      onClick={(e) => {
        if (e.detail < 2) onPick();
      }}
      className="flex h-11 cursor-pointer items-baseline gap-3 px-4 pt-2.5 aria-selected:bg-sunken-2 phone:px-5"
    >
      <span className="max-w-[60%] flex-none truncate text-md font-bold">{row.name}</span>
      <span className="min-w-0 flex-1 truncate font-mono text-2xs text-text-3">{row.where}</span>
      <span className="flex-none text-xs text-text-3 tabular-nums">
        {isAdding ? "Adding…" : row.note}
      </span>
    </div>
  );
}

type NothingFound = { text: string; typedPath: string | null; couldNotLook: boolean };

function nothingText({ text, typedPath, couldNotLook }: NothingFound): string {
  if (typedPath) return `There is no folder at ${typedPath}.`;
  if (couldNotLook) return "Pigmento couldn’t look for your projects.";
  if (text.trim()) return `No project here is called “${text.trim()}”.`;
  return "No projects found in your home folder.";
}

function Nothing({ why, canChoose }: { why: string; canChoose: boolean }) {
  return (
    <p className="px-4 py-3 text-base text-pretty wrap-anywhere phone:px-5">
      {why} Paste a path{canChoose ? ", or choose the folder below" : ""}.
    </p>
  );
}
