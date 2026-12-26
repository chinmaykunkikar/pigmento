import type { Place } from "@/lib/match/place";
import { placeText } from "@/lib/search/wording";
import { CopyButton, CopyLink, type CopyProps, LongPath } from "./CopyPath";

type Props = Omit<CopyProps, "path"> & { place: Place; alone: boolean };

export function NewFile({ place, alone, copied, onCopyText }: Props) {
  const { title, note } = placeText(place, alone);
  const copying = { path: place.path, copied, onCopyText };
  return (
    <section className="border-t border-border px-5 py-4.5 phone:px-6">
      <h3 className="text-base font-bold">{title}</h3>
      <LongPath path={place.path} className="mt-1 text-2xs" />
      <p className="mt-1.5 mb-3 text-sm text-pretty text-text-3">{note}</p>
      {alone ? <CopyButton {...copying} /> : <CopyLink {...copying} />}
    </section>
  );
}
