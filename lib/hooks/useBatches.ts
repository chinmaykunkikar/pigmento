import { type UIEvent, useState } from "react";

const BATCH = 48;

export function useBatches(total: number, reached = 0) {
  const [shown, setShown] = useState(reached + BATCH);
  const onScroll = ({ target: box }: UIEvent) => {
    if (shown >= total || !(box instanceof Element)) return;
    if (box.scrollTop + box.clientHeight * 2 > box.scrollHeight) setShown(shown + BATCH);
  };
  return { shown, onScroll };
}
