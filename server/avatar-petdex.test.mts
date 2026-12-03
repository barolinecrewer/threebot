import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import sharp from "sharp";
import { avatarPetdexPatch } from "./avatar-petdex.mts";
import { readAvatarImage } from "./avatar-images.mts";

const sheet = (width = 768, height = 672, type: "png" | "webp" = "png", as = type) => sharp({ create: { width, height, channels: 4, background: "#ff1234" } })[type]().toBuffer()
  .then(bytes => `data:image/${as};base64,${bytes.toString("base64")}`);
const rejected = (error: { status?: number }) => error.status === 400;

test("a Petdex avatar is the saved sheet: stored, kept on resend, cleared with null and never a URL or slug", async t => {
  const workspaceRoot = await mkdtemp(path.join(tmpdir(), "bot-petdex-"));
  t.after(() => rm(workspaceRoot, { recursive: true, force: true }));
  const bot: { workspaceRoot: string; slug: string; avatarPetdex?: unknown } = { workspaceRoot, slug: "boba-bot" };

  assert.deepEqual(await avatarPetdexPatch(bot, { name: "bot" }), { name: "bot" });
  for (const value of ["boba", "https://assets.petdex.dev/pet.webp", "/api/bots/other/avatar/" + "a".repeat(64) + ".png", "", 2, {}, await sheet(768, 96), await sheet(1536, 2288), await sheet(768, 672, "webp"), await sheet(768, 672, "webp", "png"), "data:image/png;base64," + "A".repeat(6 * 1024 * 1024), "data:image/png;base64," + Buffer.from("<svg/>").toString("base64")]) {
    await assert.rejects(avatarPetdexPatch(bot, { avatarPetdex: value, avatarImage: "/api/bots/boba-bot/avatar/" + "c".repeat(64) + ".png" }), rejected);
  }

  // Save, then reload: the Bot keeps a reference that reads back as the same static sheet.
  await assert.rejects(avatarPetdexPatch(bot, { avatarPetdex: await sheet() }), rejected, "a pet needs its still");
  const saved = (await avatarPetdexPatch(bot, { avatarPetdex: await sheet(), avatarImage: "/api/bots/boba-bot/avatar/" + "c".repeat(64) + ".png" })).avatarPetdex as string;
  assert.match(saved, /^\/api\/bots\/boba-bot\/avatar\/[a-f0-9]{64}\.png$/);
  const meta = await sharp(await readAvatarImage(bot, saved)).metadata();
  assert.deepEqual([meta.format, meta.width, meta.height], ["png", 768, 672]);
  bot.avatarPetdex = saved;
  assert.deepEqual(await avatarPetdexPatch(bot, { avatarPetdex: saved }), { avatarPetdex: saved }, "a resend of what it already has stays as it is");
  await assert.rejects(avatarPetdexPatch({ workspaceRoot, slug: "other" }, { avatarPetdex: saved }), rejected);

  // A new still without a new sheet drops the pet; the same still keeps it.
  assert.deepEqual(await avatarPetdexPatch(bot, { avatarImage: "/api/bots/boba-bot/avatar/" + "d".repeat(64) + ".png" }), { avatarImage: "/api/bots/boba-bot/avatar/" + "d".repeat(64) + ".png", avatarPetdex: null });
  assert.deepEqual(await avatarPetdexPatch({ ...bot, avatarImage: "x" }, { avatarImage: "x" }), { avatarImage: "x" });

  // Clear, then reload.
  assert.deepEqual(await avatarPetdexPatch(bot, { avatarPetdex: null }), { avatarPetdex: null });
});
