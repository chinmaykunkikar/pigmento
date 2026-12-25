import { type UIEvent, useState } from "react";

const BATCH = 48;

export function useBatches(total: number) {
  const [shown, setShown] = useState(BATCH);
  const onScroll = ({ target: box }: UIEvent) => {
    if (shown >= total || !(box instanceof Element)) return;
    if (box.scrollTop + box.clientHeight * 2 > box.scrollHeight) setShown(shown + BATCH);
  };
  return { shown, onScroll };
}
