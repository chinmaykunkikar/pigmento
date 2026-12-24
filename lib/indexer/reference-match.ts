const IMAGE_EXT = "\\.(?:svg|png|jpe?g|webp|gif)\\b";
const REFERENCE_END = new RegExp(`${IMAGE_EXT}(?![\\w.-]*${IMAGE_EXT})`, "gi");
const PLAIN_NAME_CHAR = /[\w.-]/;

type Encode = (name: string) => string;
type Spelling = { name: string; encode: Encode };

const asWritten: Encode = (name) => name;
const ENCODINGS = [asWritten, encodeURI, encodeURIComponent];

export type AssetReference = Spelling & { index: number; length: number };
export type ReferenceMatcher = (line: string) => AssetReference[];

export function createReferenceMatcher(names: string[]): ReferenceMatcher {
  const spellings = indexSpellings(names);
  const lengths = [...new Set([...spellings.keys()].map((s) => s.length))].sort((a, b) => b - a);

  const longestEndingAt = (line: string, end: number): AssetReference | null => {
    for (const length of lengths) {
      const index = end - length;
      if (index < 0) continue;
      const spelling = spellings.get(line.slice(index, end));
      if (!spelling) continue;
      if (index > 0 && PLAIN_NAME_CHAR.test(line.charAt(index - 1))) continue;
      return { ...spelling, index, length };
    }
    return null;
  };

  return (line) => {
    const ends = Array.from(line.matchAll(REFERENCE_END), (m) => m.index + m[0].length);
    const found: AssetReference[] = [];
    let limit = line.length;
    for (const end of ends.reverse()) {
      if (end > limit) continue;
      const reference = longestEndingAt(line, end);
      if (!reference) continue;
      found.push(reference);
      limit = reference.index;
    }
    return found.reverse();
  };
}

function indexSpellings(names: string[]): Map<string, Spelling> {
  const spellings = new Map<string, Spelling>();
  for (const name of names) spellings.set(name, { name, encode: asWritten });
  for (const name of names) {
    for (const form of [name, name.normalize("NFC"), name.normalize("NFD")]) {
      for (const encode of ENCODINGS) {
        const spelling = encode(form);
        if (!spellings.has(spelling)) spellings.set(spelling, { name, encode });
      }
    }
  }
  return spellings;
}
