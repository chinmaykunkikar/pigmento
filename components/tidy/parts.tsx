import { type ButtonHTMLAttributes, Fragment, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Key } from "../search/Matches";

type ActProps = ButtonHTMLAttributes<HTMLButtonElement> & { main?: boolean; keyName?: string };

export function Act({ main, keyName, className, children, ...props }: ActProps) {
  return (
    <button
      type="button"
      data-main={main}
      {...props}
      className={cn(
        "cursor-pointer px-4 pt-2.5 pb-3 text-md font-bold whitespace-nowrap transition-colors duration-120 disabled:cursor-default disabled:opacity-50",
        main ? "bg-accent text-on-accent hover:bg-accent-hover" : "bg-sunken-2 hover:bg-border",
        className,
      )}
    >
      {children}
      {keyName ? <Key>{keyName}</Key> : null}
    </button>
  );
}

export function TextLink({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "cursor-pointer text-left font-bold text-text underline decoration-border-2 decoration-2 underline-offset-4 hover:decoration-accent",
        className,
      )}
    />
  );
}

export function PathText({ path }: { path: string }) {
  return path.split(/(?<=[-_./])(?=\w)|(?<=[a-z\d])(?=[A-Z])/).map((part, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one path never reorder
    <Fragment key={i}>
      {part}
      <wbr />
    </Fragment>
  ));
}

export function Acts({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 mt-auto flex flex-none flex-wrap gap-2 bg-sunken px-5 pt-5 pb-6 phone:static phone:px-6">
      {children}
    </div>
  );
}

export function PanelTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="flex-none px-5 pt-6 text-3xl font-bold text-balance phone:px-6">{children}</h2>
  );
}

export const STAGE =
  "px-5 pt-7 pb-8 phone:min-h-0 phone:flex-1 phone:overflow-auto phone:px-7 phone:pt-10 full:px-14 full:pt-14 low:full:pt-8 [scrollbar-color:var(--color-border)_transparent] [scrollbar-width:thin]";
export const QUESTION =
  "-ml-0.75 outline-none text-hero-sm font-bold text-balance low:text-hero-xs max-phone:text-hero-xs";
export const ABOUT = "mt-3.5 max-w-[62ch] text-lg text-pretty text-text-3";
