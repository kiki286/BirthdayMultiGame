import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import content from '../content.js';
import { createApp } from '../server/app.js';

const device = 'a'.repeat(32);
async function start(t, dir = mkdtempSync(path.join(os.tmpdir(), 'party-'))) {
  const app = createApp({ content, dataFile: path.join(dir, 'state.json'), passcode: 'pw', log() {} });
  const base = `http://127.0.0.1:${await app.listen(0, '127.0.0.1')}`;
  t.after(() => app.close());
  const post = async (at, body, headers = {}) => {
    const r = await fetch(base + at, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
    return [r.status, await r.json()];
  };
  return { app, base, post, dir };
}

test('control needs the passcode, and guessing is slowed', async (t) => {
  const { post, app } = await start(t);
  assert.equal((await post('/api/control', { type: 'screen', screen: 'race' }))[0], 401);
  assert.equal(app.getState().screen, 'scores');
  for (let i = 0; i < 7; i++) await post('/api/unlock', {}, { 'X-Passcode': 'no' });
  assert.equal((await post('/api/unlock', {}, { 'X-Passcode': 'pw' }))[0], 429);
  assert.equal((await post('/api/unlock', {}, { 'X-Passcode': 'pw', 'X-Device-Id': device }))[0], 200);
});

test('phones cannot use control moves, and the control stream needs the passcode', async (t) => {
  const { post, base } = await start(t);
  assert.equal((await post('/api/play', { type: 'points', delta: 5 }, { 'X-Device-Id': device }))[0], 400);
  assert.equal((await post('/api/play', { type: '__proto__' }, { 'X-Device-Id': device }))[0], 400);
  assert.equal((await fetch(`${base}/api/stream?view=control`)).status, 401);
});

test('a control panel can put the game back after the disk is wiped, but not over a game', async (t) => {
  const first = await start(t);
  const [, joined] = await first.post('/api/play', { type: 'join', name: 'Lilli', avatar: 'dragon' }, { 'X-Device-Id': device });
  assert.ok(joined.me);
  const saved = first.app.getState();
  const second = await start(t);
  const key = { 'X-Passcode': 'pw' };
  assert.equal((await second.post('/api/control', { type: 'screen', screen: 'race' }, { ...key, 'X-Game-Changed-At': saved.changedAt }))[0], 409);
  assert.equal((await second.post('/api/restore', { state: saved }, key))[0], 200);
  assert.equal((await second.post('/api/play', { type: 'me' }, { 'X-Device-Id': device }))[1].me, joined.me);
  assert.equal((await second.post('/api/restore', { state: { ...saved, changedAt: saved.changedAt + 1e6 } }, key))[0], 409);
});

test('pages load and nothing outside public is served', async (t) => {
  const { base } = await start(t);
  for (const at of ['/', '/tv', '/control', '/TV', '/img/bear.jpg', '/tv.js']) assert.equal((await fetch(base + at)).status, 200, at);
  for (const at of ['/content.js', '/..%2fcontent.js', '/server/game.js', '/nope']) assert.equal((await fetch(base + at)).status, 404, at);
});
