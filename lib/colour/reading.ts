export type Role = "text" | "background" | "border" | "icon" | "shadow" | "other";
export type Aside = "data" | "drawing" | "email" | "rainbow";

type Spot = { file: string; line: number; role: Role; dark: boolean; inside?: string };

export type Definition = {
  name: string;
  value: string;
  file: string;
  line: number;
  dark: boolean;
  shared: boolean;
  base?: boolean;
  under?: string;
  code?: boolean;
};

export type Written = Spot & {
  hex: string;
  alpha: number;
  raw: string;
  part?: boolean;
  behind?: string;
  aside?: Aside;
  outsideStyles?: boolean;
};

export type NameUse = Spot & { name: string; backup: boolean; behind?: string };

export type Reading = {
  definitions: Definition[];
  written: Written[];
  nameUses: NameUse[];
  mentioned: string[];
  channels: string[];
  built: string[];
  set: string[];
};

export function roleOf(property: string): Role {
  const name = property.toLowerCase();
  if (/shadow/.test(name)) return "shadow";
  if (/fill|stroke|icon/.test(name)) return "icon";
  if (/border|outline|ring|divide|rule|line/.test(name)) return "border";
  if (/background|^bg|surface|^from$|^via$|^to$/.test(name)) return "background";
  if (/^-*(text|color|caret|placeholder|foreground|font)/.test(name)) return "text";
  return "other";
}

export function takesColour(property: string): boolean {
  return /^(--|\$|@)|colou?r|background|border|outline|fill|stroke|shadow|text-decoration|column-rule/i.test(
    property,
  );
}

const FARTHEST_WRAPPER = 2000;

type Wrapper = { name: string; argument: number; first: string };

function wrappersOf(value: string, at: number): Wrapper[] {
  const found: Wrapper[] = [];
  let depth = 0;
  let commas = 0;
  for (let i = at - 1; i >= Math.max(0, at - FARTHEST_WRAPPER); i--) {
    const char = value[i];
    if (char === ")") depth++;
    else if (char === "," && depth === 0) commas++;
    else if (char === "(" && depth-- === 0) {
      const name = /([\w-]*)$/.exec(value.slice(0, i))?.[1] ?? "";
      const first = /^\s*(--[\w-]+)/.exec(value.slice(i + 1))?.[1] ?? "";
      found.push({ name, argument: commas, first });
      depth = 0;
      commas = 0;
    }
  }
  return found;
}

export function backedUpBy(value: string, at: number): string | undefined {
  return wrappersOf(value, at).find(({ name, argument }) => name === "var" && argument > 0)?.first;
}

const PURE = /#(?:f00|ff0|0f0|0ff|00f|f0f|ff0000|ffff00|00ff00|00ffff|0000ff|ff00ff)\b/gi;

export function circumstances(value: string, at: number, dark: boolean): Partial<Written> {
  const around = wrappersOf(value, at);
  const themed = around.find(({ name }) => name === "light-dark");
  const behind = backedUpBy(value, at);
  const inGradient = around.some(({ name }) => /gradient/.test(name));
  const isRainbow = inGradient && new Set(value.toLowerCase().match(PURE)).size >= 3;
  return {
    ...(around.some(({ name }) => name === "drop-shadow") ? { role: "shadow" as const } : {}),
    dark: themed ? themed.argument > 0 : dark,
    ...(around.some(({ name }) => name !== "drop-shadow") ? { part: true } : {}),
    ...(behind ? { behind } : {}),
    ...(isRainbow ? { aside: "rainbow" as const } : {}),
  };
}
