const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** Petdex is a slug only. URLs always come from the public manifest, never a Bot request. */
export function avatarPetdexPatch<T extends { avatarPetdex?: unknown; [key: string]: unknown }>(patch: T): T {
  if (!Object.hasOwn(patch, "avatarPetdex") || patch.avatarPetdex === null) return patch;
  if (typeof patch.avatarPetdex !== "string" || !SLUG.test(patch.avatarPetdex)) {
    throw Object.assign(new Error("Choose a Petdex pet from the gallery"), { status: 400 });
  }
  return patch;
}
