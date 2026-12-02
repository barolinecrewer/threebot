import assert from "node:assert/strict";
import { test } from "node:test";
import { avatarPetdexPatch } from "./avatar-petdex.mts";

test("Petdex avatar patches accept slugs and clearing but reject URLs and malformed values", () => {
  assert.deepEqual(avatarPetdexPatch({ name: "bot" }), { name: "bot" });
  assert.deepEqual(avatarPetdexPatch({ avatarPetdex: "boba-2" }), { avatarPetdex: "boba-2" });
  assert.deepEqual(avatarPetdexPatch({ avatarPetdex: null }), { avatarPetdex: null });
  for (const value of ["https://assets.petdex.dev/pet.webp", "../boba", "Boba", "", 2, {}]) {
    assert.throws(() => avatarPetdexPatch({ avatarPetdex: value }), (error: { status?: number }) => error.status === 400);
  }
});
