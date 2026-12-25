export type GivenPicture = { file: File; shown: File; name: string | null };

const PASTED_NAME = /^image\.\w+$/;

function plainSvg(text: string): string {
  return text
    .replace(/\s\{\.\.\.[^}]*\}/g, "")
    .replace(/=\{\s*["'`]?([^{}"'`]*)["'`]?\s*\}/g, '="$1"')
    .replace(
      /\b(stroke|fill|clip|stop)([A-Z][a-z]+)=/g,
      (_, group: string, rest: string) => `${group}-${rest.toLowerCase()}=`,
    )
    .replace(/\sclassName=/g, " class=");
}

export function svgIn(text: string): string | null {
  const from = text.search(/<svg[\s>]/i);
  const to = text.lastIndexOf("</svg>");
  return from >= 0 && to > from ? plainSvg(text.slice(from, to + 6)) : null;
}

export function svgPicture(markup: string, name: string | null): GivenPicture {
  const root = new DOMParser().parseFromString(markup, "image/svg+xml").documentElement;
  let text = markup;
  if (root.nodeName === "svg") {
    const size = (side: string) => Number.parseFloat(root.getAttribute(side) ?? "") || 24;
    const given = root.getAttribute("viewBox") ?? `0 0 ${size("width")} ${size("height")}`;
    const [, , width = 24, height = 24] = given.split(/[\s,]+/).map(Number);
    const scale = 320 / Math.max(width, height);
    root.setAttribute("viewBox", given);
    root.setAttribute("width", String(width * scale));
    root.setAttribute("height", String(height * scale));
    text = new XMLSerializer().serializeToString(root);
  }
  if (!/<svg[^>]*\sxmlns=/.test(text)) {
    text = text.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  const file = new File([text], `${name ?? ""}.svg`, { type: "image/svg+xml" });
  return { file, shown: file, name };
}

export async function filePicture(file: File): Promise<GivenPicture> {
  if (/\.svg$/i.test(file.name) || file.type === "image/svg+xml") {
    const { shown } = svgPicture(await file.text(), null);
    const named = /\.svg$/i.test(file.name) ? file : new File([file], ".svg", { type: file.type });
    return { file: named, shown, name: file.name || null };
  }
  if (!PASTED_NAME.test(file.name)) return { file, shown: file, name: file.name };
  const ending = file.name.slice(file.name.lastIndexOf("."));
  const unnamed = new File([file], ending, { type: file.type });
  return { file: unnamed, shown: file, name: null };
}

export async function pictureFrom(data: DataTransfer): Promise<GivenPicture | null> {
  const [file] = data.files;
  if (file) return filePicture(file);
  const markup = svgIn(data.getData("text/plain"));
  return markup ? svgPicture(markup, null) : null;
}
