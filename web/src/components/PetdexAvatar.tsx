import { useState } from "react";
import type { AvatarState } from "../lib/character";
import { petdexSheetRow } from "../lib/petdex";
import { PETDEX_SHEET_ROWS } from "../../../shared/petdex-sheet.mts";

/** The saved still always shows; the animation plays over it once its sheet has loaded, and goes away if the sheet fails. */
export function PetdexAvatar({ sheet, picture, state, size, still }: { sheet: string; picture?: string | null; state: AvatarState; size: number; still?: boolean }) {
  const [loaded, setLoaded] = useState("");
  // Saves from before the sheet existed hold a catalog slug instead: they keep their still.
  const usable = sheet.startsWith("data:image/") || sheet.startsWith("/api/");
  const rows = PETDEX_SHEET_ROWS.length, ready = usable && loaded === sheet;
  return <span className="petdex-avatar size-full rounded-full" aria-hidden="true">
    {picture && !ready && <img src={picture} width="100%" height="100%" alt="" className="size-full rounded-full object-cover" />}
    {usable && <img src={sheet} hidden alt="" onLoad={() => setLoaded(sheet)} onError={() => setLoaded("")} />}
    {ready && <span className={`petdex-sprites${still || size < 18 ? " petdex-still" : ""}`} style={{ backgroundImage: `url(${JSON.stringify(sheet)})`, backgroundSize: `800% ${rows * 100}%`, backgroundPositionY: `${petdexSheetRow(state) / (rows - 1) * 100}%` }} />}
  </span>;
}
