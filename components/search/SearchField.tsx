import type { ReactNode, RefObject } from "react";
import { Search } from "../icons";

type Props = {
  field: RefObject<HTMLInputElement | null>;
  value: string;
  onType: (text: string) => void;
  placeholder: string;
  label: string;
  count: number | undefined;
  total: number;
  children?: ReactNode;
};

export function SearchField(props: Props) {
  const { field, value, onType, placeholder, label, count, total, children } = props;
  return (
    <search className="contents">
      <form
        onSubmit={(e) => e.preventDefault()}
        className="order-3 mx-2 mb-2 flex h-12 min-w-0 flex-[0_0_calc(100%-1rem)] items-center gap-3 bg-sunken px-4 inset-ring inset-ring-border transition-[background-color,box-shadow] duration-150 focus-within:bg-surface focus-within:inset-ring-2 focus-within:inset-ring-accent wide:order-2 wide:mx-0 wide:my-2 wide:h-auto wide:flex-1"
      >
        {children ?? <Search size={20} strokeWidth={2} aria-hidden className="flex-none" />}
        <input
          ref={field}
          value={value}
          onChange={(e) => onType(e.target.value)}
          // biome-ignore lint/a11y/noAutofocus: the page is one search field, and typing is the first thing to do
          autoFocus
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          aria-label={label}
          className="h-full min-w-0 flex-1 text-ellipsis bg-transparent text-lg outline-0 placeholder:text-text-3 placeholder:opacity-100"
        />
        {count === undefined ? null : (
          <output className="text-base whitespace-nowrap text-text-3 tabular-nums">
            {count.toLocaleString("en")} of {total.toLocaleString("en")}
          </output>
        )}
      </form>
    </search>
  );
}
