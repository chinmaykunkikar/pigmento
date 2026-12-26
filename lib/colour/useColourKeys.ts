"use client";

import { type RefObject, useEffect, useRef } from "react";

type Options = {
  root: RefObject<HTMLDivElement | null>;
  field: RefObject<HTMLInputElement | null>;
  onBack: () => void;
};

export function useColourKeys(options: Options): void {
  const latest = useRef(options);
  latest.current = options;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { root, field, onBack } = latest.current;
      if (e.defaultPrevented || document.querySelector("[role=dialog],[role=menu]")) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        field.current?.focus();
        field.current?.select();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const on = e.target instanceof Element ? e.target : document.body;
      if (e.key === "Escape") {
        e.preventDefault();
        onBack();
      } else if (e.key === "Enter" && !on.closest("button")) {
        e.preventDefault();
        if (e.repeat) return;
        root.current?.querySelector<HTMLButtonElement>("[data-main=true]")?.click();
      } else if (e.key.length === 1 && e.key !== " " && !on.matches("input")) {
        field.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
