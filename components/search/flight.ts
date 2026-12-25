const EASE = "cubic-bezier(.16,1,.3,1)";
const FLYING = 60;

export type Spot = { x: number; y: number; size: number };
export type Spots = Map<number, DOMRect>;

function tilesIn(box: HTMLElement): HTMLElement[] {
  return [...box.querySelectorAll<HTMLElement>("[data-tile]")];
}

export function tileSpots(box: HTMLElement): Spots {
  return new Map(
    tilesIn(box).flatMap((tile): [number, DOMRect][] => {
      const face = tile.firstElementChild;
      return face ? [[Number(tile.dataset.tile), face.getBoundingClientRect()]] : [];
    }),
  );
}

export function flyTiles(box: HTMLElement, before: Spots, origin: (id: number) => Spot | null) {
  const moves = tilesIn(box)
    .slice(0, FLYING)
    .flatMap((tile) => {
      const [face, label] = tile.children;
      const to = face?.getBoundingClientRect();
      if (!face || !label || !to || to.top > window.innerHeight) return [];
      const id = Number(tile.dataset.tile);
      const old = before.get(id);
      if (old) return [{ face, label, dx: old.left - to.left, dy: old.top - to.top, scale: 1 }];
      const from = origin(id);
      if (!from) return [];
      const dx = from.x - to.width / 2 - to.left;
      const dy = from.y - to.height / 2 - to.top;
      return [{ face, label, dx, dy, scale: from.size / to.width }];
    });

  moves.forEach(({ face, label, dx, dy, scale }, n) => {
    if (Math.hypot(dx, dy) < 1) return;
    const fresh = scale !== 1;
    const delay = before.size > 0 ? 0 : Math.min(n, 14) * 9;
    face.animate(
      [{ transform: `translate(${dx}px,${dy}px) scale(${scale})` }, { transform: "none" }],
      { duration: fresh ? 340 : 200, delay, easing: EASE, fill: "backwards" },
    );
    if (!fresh) return;
    label.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 160,
      delay: delay + 110,
      fill: "backwards",
    });
  });
}
