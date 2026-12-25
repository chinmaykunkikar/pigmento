import { useCallback, useRef, useState } from "react";

const COPIED_MS = 1400;

export function useCopying(say: (text: string) => void) {
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const copy = useCallback(
    async (text: string, called = text) => {
      const done = await navigator.clipboard.writeText(text).then(
        () => "Copied",
        () => "Copy failed",
      );
      setCopied(done);
      say(`${done} ${called}`);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(null), COPIED_MS);
    },
    [say],
  );
  return { copied, copy };
}
