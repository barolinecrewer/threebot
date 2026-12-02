export type PetdexPet = {
  slug: string;
  displayName: string;
  submittedBy: string;
  spritesheetUrl: string;
  spriteVersionNumber: number;
};

let manifest: Promise<PetdexPet[]> | null = null;

export function petdexManifest() {
  if (!manifest) manifest = fetch("https://petdex.dev/api/manifest")
    .then(response => { if (!response.ok) throw Error("Petdex is unavailable"); return response.json(); })
    .then(data => {
      if (!Array.isArray(data.pets)) throw Error("Invalid Petdex manifest");
      return data.pets.filter((pet: unknown): pet is PetdexPet => {
        if (!pet || typeof pet !== "object") return false;
        const item = pet as Partial<PetdexPet>;
        return typeof item.slug === "string" && /^[a-z0-9][a-z0-9-]{0,63}$/.test(item.slug)
          && typeof item.displayName === "string" && typeof item.submittedBy === "string"
          && typeof item.spritesheetUrl === "string" && item.spritesheetUrl.startsWith("https://assets.petdex.dev/")
          && (item.spriteVersionNumber === 1 || item.spriteVersionNumber === 2);
      });
    }).catch(error => { manifest = null; throw error; });
  return manifest;
}

export function petdexRows(version: number) { return version >= 2 ? 11 : 9; }

/** Rows in Petdex's stable 8x9 activity atlas, selected for Threebot avatar states. */
export function petdexStateRow(state: string): number {
  if (["failed", "angry", "alerting", "notifying", "scared", "sad"].includes(state)) return 5;
  if (["waiting", "listening", "confused", "surprised", "shy"].includes(state)) return 6;
  if (["happy", "excited", "celebrate", "laughing", "proud", "playful"].includes(state)) return 3;
  if (["thinking", "searching", "curious", "suspicious", "writing"].includes(state)) return 8;
  if (["working", "sending", "receiving", "uploading", "dictating", "spawning", "progress"].includes(state)) return 7;
  if (["orbit", "bouncing", "dragging", "waking"].includes(state)) return 4;
  if (["sleeping", "drowsy", "powering-down", "bored"].includes(state)) return 0;
  return 0;
}
