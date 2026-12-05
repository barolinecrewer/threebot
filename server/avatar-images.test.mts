import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { randomBytes } from 'node:crypto';
import { decodeAvatarImage, storeAvatarImage, avatarImagePatch, avatarImageFile, readAvatarImage, MAX_AVATAR_BYTES, MAX_ANIMATED_BYTES, MAX_FRAMES } from './avatar-images.mts';
import { ensureBotFavicon } from './bot-avatar.mts';

const dataUrl = (bytes: Buffer, type = 'png') => `data:image/${type};base64,${bytes.toString('base64')}`;
const png = await sharp({ create: { width: 8, height: 6, channels: 4, background: '#ff1234' } }).png().toBuffer();

test('avatar upload validates decoded content, MIME and size; SVG is never accepted', async () => {
  for (const invalid of [null, {}, '', dataUrl(Buffer.from('<svg onload="alert(1)"/>')), dataUrl(png, 'jpeg'), 'data:image/svg+xml;base64,' + Buffer.from('<svg/>').toString('base64'), dataUrl(Buffer.from('not an image')), dataUrl(png.subarray(0, 25))]) {
    await assert.rejects(decodeAvatarImage(invalid), /That image could not be loaded/);
  }
  await assert.rejects(decodeAvatarImage(dataUrl(Buffer.alloc(MAX_AVATAR_BYTES + 1))), (error: { status?: number }) => error.status === 413);
  const huge = await sharp({ create: { width: 7000, height: 6000, channels: 3, background: 'red' } }).png().toBuffer();
  await assert.rejects(decodeAvatarImage(dataUrl(huge)), /That image could not be loaded/);
});

test('pictures above 3 MB save as bounded static PNGs without metadata', async () => {
  const original = await sharp(randomBytes(1300 * 1300 * 3), { raw: { width: 1300, height: 1300, channels: 3 } }).png().toBuffer();
  assert.ok(original.length > 3 * 1024 * 1024);
  const decoded = await decodeAvatarImage(dataUrl(original));
  const meta = await sharp(decoded).metadata();
  assert.equal(meta.format, 'png'); assert.equal(meta.width, 1024); assert.equal(meta.height, 1024);
  assert.equal(meta.exif, undefined); assert.equal(meta.pages, undefined);
});

test('an animated GIF or WebP stays animated, square, with its first frame stored beside it as a PNG', async t => {
  const workspaceRoot = await mkdtemp(path.join(tmpdir(), 'bot-avatar-animated-'));
  t.after(() => rm(workspaceRoot, { recursive: true, force: true }));
  const frame = (background: string) => sharp({ create: { width: 800, height: 600, channels: 4, background } }).png().toBuffer();
  const webp = await sharp([await frame('#ff0000'), await frame('#0000ff')], { join: { animated: true } }).webp({ loop: 0 }).toBuffer();
  const gif = await sharp(webp, { animated: true }).gif().toBuffer();
  for (const [type, bytes] of [['webp', webp], ['gif', gif]] as const) {
    const decoded = await decodeAvatarImage(dataUrl(bytes, type));
    const meta = await sharp(decoded, { animated: true }).metadata();
    assert.equal(meta.format, 'webp'); assert.equal(meta.pages, 2); assert.equal(meta.width, 512); assert.equal(meta.pageHeight, 512);
    const bot = { slug: 'test', workspaceRoot };
    const url = await storeAvatarImage(bot, decoded);
    assert.match(url, /^\/api\/bots\/test\/avatar\/[a-f0-9]{64}\.webp$/);
    assert.deepEqual(await readAvatarImage(bot, url), decoded);
    const still = await sharp(await readFile(path.join(workspaceRoot, avatarImageFile(url)!.replace(/\.webp$/, '.png')))).metadata();
    assert.equal(still.format, 'png'); assert.equal(still.pages, undefined); assert.equal(still.width, 512); assert.equal(still.height, 512);
    assert.equal(await ensureBotFavicon({ ...bot, shape: 'blob', color: 'teal', avatarImage: url }), avatarImageFile(url)!.replace(/\.webp$/, '.png'), 'the favicon is the still');
  }
  // Too many frames (alternating colours so GIF compression doesn't collapse them to one) falls back to a static PNG.
  const red = await sharp({ create: { width: 1, height: 1, channels: 4, background: '#ff0000' } }).png().toBuffer();
  const blue = await sharp({ create: { width: 1, height: 1, channels: 4, background: '#0000ff' } }).png().toBuffer();
  const long = await sharp(Array.from({ length: MAX_FRAMES + 1 }, (_, i) => i % 2 ? blue : red), { join: { animated: true } }).gif().toBuffer();
  assert.equal((await sharp(long, { animated: false }).metadata()).pages, MAX_FRAMES + 1, 'fixture really has over MAX_FRAMES frames');
  const fallback = await sharp(await decodeAvatarImage(dataUrl(long, 'gif'))).metadata();
  assert.equal(fallback.format, 'png'); assert.equal(fallback.pages, undefined);
});

test('small non-square GIFs (animated and static) are cropped square without enlarging', async t => {
  const workspaceRoot = await mkdtemp(path.join(tmpdir(), 'bot-avatar-square-'));
  t.after(() => rm(workspaceRoot, { recursive: true, force: true }));
  const frame = (background: string) => sharp({ create: { width: 480, height: 270, channels: 4, background } }).png().toBuffer();
  const animGif = await sharp([await frame('#ff0000'), await frame('#0000ff')], { join: { animated: true } }).gif().toBuffer();
  const decodedAnim = await decodeAvatarImage(dataUrl(animGif, 'gif'));
  const animMeta = await sharp(decodedAnim, { animated: true }).metadata();
  assert.equal(animMeta.format, 'webp'); assert.equal(animMeta.pages, 2);
  assert.equal(animMeta.width, 270); assert.equal(animMeta.pageHeight, 270);
  const url = await storeAvatarImage({ slug: 'small', workspaceRoot }, decodedAnim);
  const stillMeta = await sharp(await readFile(path.join(workspaceRoot, avatarImageFile(url)!.replace(/\.webp$/, '.png')))).metadata();
  assert.equal(stillMeta.format, 'png'); assert.equal(stillMeta.width, 270); assert.equal(stillMeta.height, 270);

  const staticGif = await sharp(await frame('#00ff00')).gif().toBuffer();
  const staticMeta = await sharp(await decodeAvatarImage(dataUrl(staticGif, 'gif')), { animated: true }).metadata();
  assert.equal(staticMeta.format, 'png'); assert.equal(staticMeta.pages, undefined);
  assert.equal(staticMeta.width, 270); assert.equal(staticMeta.height, 270);
});

test('animations exceeding the animated output cap or total pixel limit fall back to a static PNG', async () => {
  const noisyFrames = await Promise.all(Array.from({ length: 45 }, () => sharp(randomBytes(512 * 512 * 3), { raw: { width: 512, height: 512, channels: 3 } }).png({ compressionLevel: 0 }).toBuffer()));
  const noisy = await sharp(noisyFrames, { join: { animated: true } }).webp({ loop: 0, effort: 0, quality: 90 }).toBuffer();
  assert.ok(noisy.length > MAX_ANIMATED_BYTES && noisy.length <= MAX_AVATAR_BYTES);
  assert.equal((await sharp(noisy, { animated: false }).metadata()).pages, 45);
  const noisyFallback = await sharp(await decodeAvatarImage(dataUrl(noisy, 'webp')), { animated: true }).metadata();
  assert.equal(noisyFallback.format, 'png'); assert.equal(noisyFallback.pages, undefined);
  assert.equal(noisyFallback.width, 512); assert.equal(noisyFallback.height, 512);

  const bigA = await sharp({ create: { width: 3000, height: 3000, channels: 3, background: '#ff0000' } }).png().toBuffer();
  const bigB = await sharp({ create: { width: 3000, height: 3000, channels: 3, background: '#0000ff' } }).png().toBuffer();
  const overPixels = await sharp([bigA, bigB, bigA, bigB, bigA], { join: { animated: true } }).webp({ loop: 0, effort: 0 }).toBuffer();
  const overMeta = await sharp(overPixels, { animated: false }).metadata();
  assert.equal(overMeta.pages, 5); assert.equal(overMeta.width, 3000); assert.equal(overMeta.height, 3000);
  assert.ok(overMeta.width! * overMeta.height! < 40_000_000 && overMeta.width! * overMeta.height! * overMeta.pages! > 40_000_000);
  const pixelFallback = await sharp(await decodeAvatarImage(dataUrl(overPixels, 'webp')), { animated: true }).metadata();
  assert.equal(pixelFallback.format, 'png'); assert.equal(pixelFallback.pages, undefined);
  assert.equal(pixelFallback.width, 1024); assert.equal(pixelFallback.height, 1024);
});

test('avatar image references stay within Bot data, survive reads, and become the project favicon', async t => {
  const workspaceRoot = await mkdtemp(path.join(tmpdir(), 'bot-avatar-upload-'));
  t.after(() => rm(workspaceRoot, { recursive: true, force: true }));
  const bot = { slug: 'test', workspaceRoot, shape: 'cylinder', color: 'amber' };
  const patch = await avatarImagePatch(bot, { avatarImage: dataUrl(png) });
  assert.match(patch.avatarImage, /^\/api\/bots\/test\/avatar\/[a-f0-9]{64}\.png$/);
  const bytes = await readAvatarImage(bot, patch.avatarImage);
  assert.equal((await sharp(bytes).metadata()).format, 'png');
  assert.equal(await storeAvatarImage(bot, bytes), patch.avatarImage, 'identical uploads converge');
  assert.deepEqual(await avatarImagePatch({ ...bot, ...patch }, patch), patch);
  assert.deepEqual(await avatarImagePatch({ ...bot, ...patch }, { avatarImage: null }), { avatarImage: null });
  const favicon = await ensureBotFavicon({ ...bot, ...patch });
  assert.equal(favicon, avatarImageFile(patch.avatarImage));
  assert.deepEqual(await readFile(path.join(workspaceRoot, favicon)), bytes);
  for (const value of ['https://example.invalid/image.png', '/etc/passwd', patch.avatarImage.replace('/test/', '/other/'), '../avatar.svg']) {
    await assert.rejects(avatarImagePatch(bot, { avatarImage: value }), /That image could not be loaded/);
  }
  assert.equal(avatarImageFile('/etc/passwd'), null);
});

test('gateway upload persists through restart and archive, serves PNG and animated WebP, and rejects invalid writes', { timeout: 60000 }, async t => {
  const { createFixture } = await import('../scripts/fixture.mts');
  const fixture = await createFixture(); t.after(() => fixture.close());
  const original = (await fixture.request('/api/bots/alpha')).body;
  assert.equal((await fixture.request('/api/bots/alpha', 'PUT', { avatarImage: dataUrl(Buffer.from('<svg/>')) })).status, 400);
  assert.deepEqual((await fixture.request('/api/bots/alpha')).body, original);
  const saved = await fixture.request('/api/bots/alpha', 'PUT', { avatarImage: dataUrl(png) });
  assert.equal(saved.status, 200);
  const image = saved.body.avatarImage;
  const response = await fetch(fixture.url + image);
  assert.equal(response.status, 200); assert.equal(response.headers.get('content-type'), 'image/png');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('content-security-policy'), "default-src 'none'");
  const stored = Buffer.from(await response.arrayBuffer());
  assert.equal((await sharp(stored).metadata()).format, 'png');
  const form = await fetch(fixture.url + '/api/bots/alpha', { method: 'PUT', body: JSON.stringify({ avatarImage: null }) });
  assert.equal(form.status, 415);
  await fixture.restart();
  assert.equal((await fixture.request('/api/bots/alpha')).body.avatarImage, image);
  assert.deepEqual(Buffer.from(await (await fetch(fixture.url + image)).arrayBuffer()), stored);
  const created = await fixture.request('/api/bots', 'POST', { name: 'Picture Bot', shape: 'blob', color: 'black', avatarImage: dataUrl(png), model: original.model });
  assert.equal(created.status, 200);
  assert.match(created.body.avatarImage, /^\/api\/bots\/picture-bot\/avatar\/[a-f0-9]{64}\.png$/);
  assert.equal((await fetch(fixture.url + created.body.avatarImage)).status, 200);
  const frame = (background: string) => sharp({ create: { width: 8, height: 8, channels: 4, background } }).png().toBuffer();
  const animated = await fixture.request('/api/bots/beta', 'PUT', { avatarImage: dataUrl(await sharp([await frame('red'), await frame('blue')], { join: { animated: true } }).webp().toBuffer(), 'webp') });
  assert.match(animated.body.avatarImage, /\.webp$/);
  const moving = await fetch(fixture.url + animated.body.avatarImage);
  assert.equal(moving.headers.get('content-type'), 'image/webp'); assert.equal(moving.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await sharp(Buffer.from(await moving.arrayBuffer()), { animated: true }).metadata()).pages, 2);
  const still = await fetch(fixture.url + animated.body.avatarImage.replace(/\.webp$/, '.png'));
  assert.equal(still.headers.get('content-type'), 'image/png');
  assert.equal((await sharp(Buffer.from(await still.arrayBuffer())).metadata()).format, 'png');
  await fixture.request('/api/main-bot', 'PUT', { slug: 'beta' });
  assert.equal((await fixture.request('/api/bots/alpha', 'DELETE')).status, 200);
  assert.deepEqual(Buffer.from(await (await fetch(fixture.url + image)).arrayBuffer()), stored);
  assert.ok((await fixture.request('/api/bot-identities')).body.bots.some((bot: { avatarImage?: string | null }) => bot.avatarImage === image));
});

test('notification images come from the drawn avatar, and a photo has no monochrome badge', { timeout: 60000 }, async t => {
  const { createFixture } = await import('../scripts/fixture.mts');
  const fixture = await createFixture(); t.after(() => fixture.close());
  const icon = await fetch(fixture.url + '/api/bots/alpha/avatar.png');
  assert.equal(icon.status, 200);
  assert.equal(icon.headers.get('content-type'), 'image/png');
  assert.equal(icon.headers.get('content-security-policy'), "default-src 'none'");
  assert.equal((await sharp(Buffer.from(await icon.arrayBuffer())).metadata()).width, 192);
  const badge = await fetch(fixture.url + '/api/bots/alpha/badge.png');
  assert.equal(badge.status, 200);
  assert.equal((await sharp(Buffer.from(await badge.arrayBuffer())).metadata()).width, 96);
  await fixture.request('/api/bots/alpha', 'PUT', { avatarImage: dataUrl(png) });
  assert.equal((await fetch(fixture.url + '/api/bots/alpha/badge.png')).status, 404);
  const pictureIcon = await fetch(fixture.url + '/api/bots/alpha/avatar.png');
  assert.equal(pictureIcon.status, 200);
  assert.equal((await sharp(Buffer.from(await pictureIcon.arrayBuffer())).metadata()).width, 192);
  assert.equal((await fetch(fixture.url + '/api/bots/unknown/avatar.png')).status, 404);
  // The Settings test reaches only the device that names itself: no form posts, no broadcast.
  assert.equal((await fetch(fixture.url + '/api/push/test', { method: 'POST' })).status, 415);
  assert.equal((await fixture.request('/api/push/test', 'POST', {})).status, 400);
  assert.equal((await fixture.request('/api/push/test', 'POST', { endpoint: 'https://push.example/unknown' })).body.sent, 0);
  // A worker renewing a rotated subscription: refused when the old one was turned off, swapped in otherwise.
  const keys = { p256dh: 'p256dh-value-1234567890', auth: 'auth-value-1234' };
  const old = { endpoint: 'https://push.example/device-old', keys };
  const renewed = { endpoint: 'https://push.example/device-new', keys };
  assert.equal((await fixture.request('/api/push/subscribe', 'POST', { subscription: renewed, replaces: old.endpoint })).status, 409);
  assert.equal((await fixture.request('/api/push/subscribe', 'POST', { subscription: old })).status, 200);
  assert.equal((await fixture.request('/api/push/subscribe', 'POST', { subscription: renewed, replaces: old.endpoint })).status, 200);
  assert.equal((await fixture.request(`/api/push?endpoint=${encodeURIComponent(old.endpoint)}`)).body.registered, false);
  assert.equal((await fixture.request(`/api/push?endpoint=${encodeURIComponent(renewed.endpoint)}`)).body.registered, true);
});
