"use client";

import { useEffect, useRef } from "react";

const LONGEST = 300;

export function usePastedText(take: (text: string, inField: boolean) => boolean): void {
  const latest = useRef(take);
  latest.current = take;

  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const { target } = e;
      if (e.defaultPrevented || !(target instanceof Element)) return;
      if (target.closest("[role=dialog]")) return;
      const text = e.clipboardData?.getData("text").trim().slice(0, LONGEST);
      if (text && latest.current(text, target instanceof HTMLInputElement)) e.preventDefault();
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, []);
}
