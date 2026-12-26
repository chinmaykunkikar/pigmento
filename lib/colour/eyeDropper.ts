type Dropper = { open: () => Promise<{ sRGBHex: string }> };

declare global {
  interface Window {
    EyeDropper?: new () => Dropper;
  }
}

export const canPickFromScreen = () => window.EyeDropper !== undefined;

export async function pickFromScreen(): Promise<string | null> {
  if (!window.EyeDropper) return null;
  return new window.EyeDropper().open().then(
    ({ sRGBHex }) => sRGBHex,
    () => null,
  );
}
