const EASE = "cubic-bezier(0.25, 1, 0.5, 1)";
const LEAVING = { duration: 320, easing: EASE, fill: "forwards" } as const;

export const prefersCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const cardsIn = (box: HTMLElement) => [...box.children];

export function foldInto(box: HTMLElement, at: number): Animation[] {
  const cards = cardsIn(box);
  const home = cards[at]?.getBoundingClientRect();
  if (!home) return [];
  const moves = cards.map((card) => {
    const { left, top } = card.getBoundingClientRect();
    return `translate(${home.left - left}px, ${home.top - top}px) scale(0.86)`;
  });
  return cards.map((card, i) => {
    if (i === at) {
      const frames = [
        { transform: "none" },
        { transform: "scale(1.04)", offset: 0.6 },
        { transform: "none" },
      ];
      return card.animate(frames, { ...LEAVING, duration: 340 });
    }
    const frames = [
      { transform: "none", opacity: 1 },
      { opacity: 1, offset: 0.7 },
      { transform: moves[i] ?? "none", opacity: 0 },
    ];
    return card.animate(frames, LEAVING);
  });
}

export function moveApart(box: HTMLElement): Animation[] {
  const cards = cardsIn(box);
  const middle = (cards.length - 1) / 2;
  return cards.map((card, i) => {
    const away = `translateX(${Math.sign(i - middle) * 36}px)`;
    const frames = [
      { transform: "none", opacity: 1 },
      { transform: away, opacity: 0 },
    ];
    return card.animate(frames, { ...LEAVING, duration: 240 });
  });
}

export function comeIn(box: HTMLElement): void {
  if (prefersCalm()) return;
  cardsIn(box).forEach((card, i) => {
    card.animate(
      [
        { opacity: 0, transform: "translateY(10px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 200, delay: Math.min(i, 8) * 25, easing: EASE, fill: "backwards" },
    );
  });
}
