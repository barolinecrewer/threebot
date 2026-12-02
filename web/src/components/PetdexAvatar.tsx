import { useEffect, useState } from "react";
import type { AvatarState } from "../lib/character";
import { petdexManifest, petdexRows, petdexStateRow } from "../lib/petdex";

export function PetdexAvatar({ slug, picture, state, size, still }: { slug: string; picture?: string | null; state: AvatarState; size: number; still?: boolean }) {
  const [pet, setPet] = useState<{ url: string; rows: number } | null>(null);
  useEffect(() => {
    let live = true;
    petdexManifest().then(pets => {
      const selected = pets.find(item => item.slug === slug);
      if (live && selected) setPet({ url: selected.spritesheetUrl, rows: petdexRows(selected.spriteVersionNumber) });
    }).catch(() => {});
    return () => { live = false; };
  }, [slug]);
  if (!pet) return picture ? <img src={picture} width="100%" height="100%" alt="" className="size-full rounded-full object-cover" /> : null;
  const row = petdexStateRow(state);
  return <span className="petdex-avatar size-full rounded-full" aria-hidden="true">
    <span className={`petdex-sprites${still || size < 18 ? " petdex-still" : ""}`} style={{ backgroundImage: `url(${JSON.stringify(pet.url)})`, backgroundSize: `738.5% ${pet.rows * 100}%`, backgroundPositionY: `${row / (pet.rows - 1) * 100}%` }} />
  </span>;
}
