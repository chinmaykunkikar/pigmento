import { Fragment } from "react";
import { cn } from "@/lib/cn";
import type { Copied } from "@/lib/hooks/useCopying";
import { TextLink } from "../tidy/parts";
import { Key } from "./Matches";

export function LongPath({ path, className }: { path: string; className: string }) {
  return (
    <code className={cn("block font-mono leading-snug wrap-anywhere", className)}>
      {path.split(/(?<=\/)/).map((part, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the folders of one path never reorder
        <Fragment key={i}>
          {part}
          <wbr />
        </Fragment>
      ))}
    </code>
  );
}

export type CopyProps = {
  path: string;
  copied: Copied | null;
  onCopyText: (text: string) => void;
};

export function CopyButton({ path, copied, onCopyText }: CopyProps) {
  const done = copied?.text === path && copied.done;
  return (
    <button
      type="button"
      onClick={() => onCopyText(path)}
      className={cn(
        "min-w-35 cursor-pointer bg-accent px-3.5 pt-2 pb-2.5 text-left text-base font-bold text-on-accent transition-colors duration-120 hover:bg-accent-hover",
        done && "bg-accent-hover",
      )}
    >
      {done || (
        <>
          Copy path
          <Key>↵</Key>
        </>
      )}
    </button>
  );
}

export function CopyLink({ path, copied, onCopyText }: CopyProps) {
  const done = copied?.text === path && copied.done;
  return (
    <p className="mt-1 text-sm">
      <TextLink onClick={() => onCopyText(path)}>{done || "Copy this path"}</TextLink>
    </p>
  );
}
