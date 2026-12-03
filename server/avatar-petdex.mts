import sharp from 'sharp';
import { storeAvatarImage } from './avatar-images.mts';
import { PETDEX_SHEET_HEIGHT, PETDEX_SHEET_WIDTH } from '../shared/petdex-sheet.mts';

const MAX_SHEET_BYTES = 4 * 1024 * 1024;
const fail = (message: string, status = 400) => Object.assign(new Error(message), { status });

/** A Petdex avatar is the small animation sheet the web app drew from the gallery, never a URL to fetch from.
 * Only a PNG of exactly the saved layout is accepted, and it is re-encoded as a static PNG. */
export async function decodePetdexSheet(value: unknown) {
  if (typeof value !== 'string' || value.length > Math.ceil(MAX_SHEET_BYTES / 3) * 4 + 32) throw fail('Choose a Petdex pet from the gallery');
  const match = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) throw fail('Choose a Petdex pet from the gallery');
  try {
    const bytes = Buffer.from(match[1], 'base64');
    const options = { limitInputPixels: PETDEX_SHEET_WIDTH * PETDEX_SHEET_HEIGHT, failOn: 'warning', animated: false } as const;
    const { format, width, height } = await sharp(bytes, options).metadata();
    if (format !== 'png' || width !== PETDEX_SHEET_WIDTH || height !== PETDEX_SHEET_HEIGHT) throw Error('layout');
    return await sharp(bytes, options).png().toBuffer();
  } catch { throw fail('Choose a Petdex pet from the gallery'); }
}

/** Clearing and keeping what the Bot already has pass through; a new sheet is checked and stored. */
export async function avatarPetdexPatch<T extends { avatarPetdex?: unknown; avatarImage?: unknown; [key: string]: unknown }>(bot: { workspaceRoot: string; slug: string; avatarPetdex?: unknown; avatarImage?: unknown }, patch: T): Promise<T> {
  // A new still without a new sheet means the pet is gone, or the animation would disagree with the picture.
  if (!Object.hasOwn(patch, 'avatarPetdex')) return Object.hasOwn(patch, 'avatarImage') && patch.avatarImage !== bot.avatarImage && bot.avatarPetdex ? { ...patch, avatarPetdex: null } : patch;
  if (patch.avatarPetdex === null || patch.avatarPetdex === bot.avatarPetdex) return patch;
  if (typeof patch.avatarImage !== 'string') throw fail('A Petdex pet needs its still picture');
  return { ...patch, avatarPetdex: await storeAvatarImage(bot, await decodePetdexSheet(patch.avatarPetdex)) };
}
