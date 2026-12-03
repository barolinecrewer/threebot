import { PETDEX_SHEET_ROWS } from "../../../shared/petdex-sheet.mts";

export type PetdexPet = {
  slug: string;
  displayName: string;
  submittedBy: string;
  spritesheetUrl: string;
};

/** Petdex is a third party: send no referrer or cookies, and give up on a stalled host. */
export const petdexFetch = (ms: number): RequestInit => ({ referrerPolicy: "no-referrer", credentials: "omit", signal: AbortSignal.timeout(ms) });

let manifest: Promise<PetdexPet[]> | null = null;

export function petdexManifest() {
  if (!manifest) manifest = fetch("https://petdex.dev/api/manifest", petdexFetch(15_000))
    .then(response => { if (!response.ok) throw Error("Petdex is unavailable"); return response.json(); })
    .then(data => {
      if (!Array.isArray(data.pets)) throw Error("Invalid Petdex manifest");
      return data.pets.filter((pet: unknown): pet is PetdexPet => {
        if (!pet || typeof pet !== "object") return false;
        const item = pet as Partial<PetdexPet>;
        return typeof item.slug === "string" && /^[a-z0-9][a-z0-9-]{0,63}$/.test(item.slug)
          && typeof item.displayName === "string" && typeof item.submittedBy === "string"
          && typeof item.spritesheetUrl === "string" && item.spritesheetUrl.startsWith("https://assets.petdex.dev/");
      });
    }).catch(error => { manifest = null; throw error; });
  return manifest;
}

/** Rows in a live sheet. Petdex labels sheets 1 or 2 but not reliably, so read the pixels: 192 × 208 frames, 8 across, 9 or 11 down. */
export function petdexRows(width: number, height: number): number {
  if (width % 8 || (height * 96) % (width * 13)) throw Error("Unknown Petdex sheet layout");
  const rows = (height * 96) / (width * 13);
  if (rows !== 9 && rows !== 11) throw Error("Unknown Petdex sheet layout");
  return rows;
}

/** Which row of the saved sheet (see shared/petdex-sheet.mts) plays for a state. */
export const petdexSheetRow = (state: string) => PETDEX_SHEET_ROWS.indexOf(petdexStateRow(state));

/** Rows in Petdex's stable 8x9 activity atlas, selected for Threebot avatar states. */
export function petdexStateRow(state: string): number {
  if (["failed", "angry", "alerting", "notifying", "scared", "sad"].includes(state)) return 5;
  if (["waiting", "listening", "confused", "surprised", "shy"].includes(state)) return 6;
  if (["happy", "excited", "celebrate", "laughing", "proud", "playful"].includes(state)) return 3;
  if (["thinking", "searching", "curious", "suspicious", "writing"].includes(state)) return 8;
  if (["working", "sending", "receiving", "uploading", "dictating", "spawning", "progress"].includes(state)) return 7;
  if (["orbit", "bouncing", "dragging", "waking"].includes(state)) return 4;
  return 0;
}
