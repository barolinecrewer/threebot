import { useState } from "react";
import type { AvatarState } from "../lib/character";
import { petdexSheetRow } from "../lib/petdex";
import { PETDEX_SHEET_ROWS } from "../../../shared/petdex-sheet.mts";

/** The saved still always shows; the animation plays over it once its sheet has loaded, and goes away if the sheet fails. */
export function PetdexAvatar({ sheet, picture, state, size, still }: { sheet: string; picture?: string | null; state: AvatarState; size: number; still?: boolean }) {
  const [loaded, setLoaded] = useState("");
  const rows = PETDEX_SHEET_ROWS.length, ready = loaded === sheet;
  // Small and still avatars are the saved still: they don't load the sheet.
  if (picture && (still || size < 18)) return <img src={picture} width="100%" height="100%" alt="" className="size-full rounded-full object-cover" />;
  return <span className="petdex-avatar size-full rounded-full" aria-hidden="true">
    {picture && !ready && <img src={picture} width="100%" height="100%" alt="" className="size-full rounded-full object-cover" />}
    {!ready && <img key={sheet} src={sheet} hidden alt="" onLoad={() => setLoaded(sheet)} onError={() => setLoaded("")} />}
    {ready && <span className={`petdex-sprites${still || size < 18 ? " petdex-still" : ""}`} style={{ backgroundImage: `url(${JSON.stringify(sheet)})`, backgroundSize: `800% ${rows * 100}%`, backgroundPositionY: `${petdexSheetRow(state) / (rows - 1) * 100}%` }} />}
  </span>;
}
