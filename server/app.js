// One HTTP process with no dependencies: serves the pages, takes moves from
// the control panel (with the passcode) and from phones, and pushes every
// change to every screen over server-sent events.
import { createHash, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameError, control, createState, play, publicContent, publicView, reconcile } from './game.js';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const ROUTES = { '/': 'phone.html', '/tv': 'tv.html', '/control': 'control.html' };
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png' };
const DEVICE = /^[0-9a-f]{32}$/;
const TRIES = 8;
const LOCKOUT_MS = 60_000;
const digest = (text) => createHash('sha256').update(String(text)).digest();

export function createApp({ content, dataFile, passcode, join = null, behindProxy = false, log = console.log, now = Date.now, pick }) {
  if (!passcode) throw new Error('createApp needs a passcode.');
  const secret = digest(passcode);
  const context = () => ({ content, now: now(), ...(pick && { pick }) });
  let state = createState();
  // Render wipes the disk on every restart. Until the first change after
  // starting without a game, a control panel may send back its own copy.
  let restorable = true;
  if (existsSync(dataFile)) {
    try {
      state = reconcile(JSON.parse(readFileSync(dataFile, 'utf8')), content);
      restorable = false;
    } catch (error) {
      renameSync(dataFile, `${dataFile}.corrupt-${now()}`);
      log(`The saved game could not be read (${error.message}), so a new one was started.`);
    }
  }
  const clients = new Set();
  const wrong = new Map();
  const shown = publicContent(content);

  const snapshot = (full) => JSON.stringify({
    state: publicView(state, content), content: shown, join, restorable, serverNow: now(),
    ...(full && { full: state, secrets: { jeopardy: content.jeopardy, quiz: content.quiz } }),
  });
  const send = (client) => {
    if (client.res.writableLength > 1024 * 1024) return client.res.destroy();
    client.res.write(`data: ${snapshot(client.full)}\n\n`);
  };

  function save(next) {
    mkdirSync(path.dirname(dataFile), { recursive: true });
    writeFileSync(`${dataFile}.tmp`, JSON.stringify(next));
    renameSync(`${dataFile}.tmp`, dataFile);
    state = next;
    restorable = false;
    for (const client of clients) send(client);
  }

  const json = (res, status, body) => {
    res.writeHead(status, { 'Content-Type': MIME['.js'].replace('text/javascript', 'application/json'), 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  const who = (req) => (DEVICE.test(req.headers['x-device-id'] ?? '') ? req.headers['x-device-id']
    : (behindProxy && req.headers['x-forwarded-for']?.split(',')[0].trim()) || req.socket.remoteAddress);

  function unlocked(req, res) {
    const key = who(req);
    const past = wrong.get(key);
    const recent = past && now() - past.at < LOCKOUT_MS;
    if (recent && past.count >= TRIES) {
      json(res, 429, { error: 'Too many wrong passcodes. Wait a minute, then try again.', passcode: true });
      return false;
    }
    if (timingSafeEqual(digest(req.headers['x-passcode'] ?? ''), secret)) {
      wrong.delete(key);
      return true;
    }
    wrong.set(key, { at: now(), count: recent ? past.count + 1 : 1 });
    json(res, 401, { error: 'That is not the passcode.', passcode: true });
    return false;
  }

  async function body(req, max = 16 * 1024) {
    if (!(req.headers['content-type'] ?? '').startsWith('application/json')) throw new GameError('Send moves as JSON.');
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > max) throw new GameError('That is too much to send.');
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }

  const POST = {
    '/api/control': async (req, res) => {
      if (!unlocked(req, res)) return;
      const action = await body(req);
      if (restorable && Number(req.headers['x-game-changed-at']) > state.changedAt) {
        return json(res, 409, { error: 'The site has just restarted. Your game is being put back; try again in a moment.' });
      }
      save(control(state, action, context()));
      json(res, 200, { ok: true });
    },
    '/api/unlock': async (req, res) => {
      if (unlocked(req, res)) json(res, 200, { ok: true });
    },
    '/api/restore': async (req, res) => {
      if (!unlocked(req, res)) return;
      const saved = (await body(req, 1024 * 1024))?.state;
      if (!Number.isInteger(saved?.changedAt)) throw new GameError('That is not a saved game.');
      if (!restorable || saved.changedAt <= state.changedAt) return json(res, 409, { error: 'This site already has a game, so it was kept.' });
      save(reconcile(saved, content));
      log('A control panel put the game back after a restart.');
      json(res, 200, { ok: true });
    },
    '/api/play': async (req, res) => {
      const device = req.headers['x-device-id'];
      if (!DEVICE.test(device ?? '')) throw new GameError('This phone could not be recognised. Reload the page.');
      const action = await body(req);
      if (action?.type !== 'me') {
        // A game about to be put back must not be replaced by a new one.
        if (restorable && Number(req.headers['x-game-changed-at']) > state.changedAt) return json(res, 503, { error: 'The site has just restarted. Try again in a moment.' });
        save(play(state, action, { ...context(), device }));
      }
      json(res, 200, { ok: true, me: state.players.find((p) => p.device === device)?.id ?? null });
    },
  };

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      const at = decodeURIComponent(url.pathname);
      if (req.method === 'POST' && Object.hasOwn(POST, at)) return await POST[at](req, res);
      if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
      if (at === '/api/awake') return res.writeHead(204, { 'Cache-Control': 'no-store' }).end();
      if (at === '/api/stream') {
        const full = url.searchParams.get('view') === 'control';
        if (full && !unlocked(req, res)) return;
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
        const client = { res, full };
        clients.add(client);
        res.on('close', () => clients.delete(client));
        return send(client);
      }
      const file = path.resolve(PUBLIC, ROUTES[at.toLowerCase().replace(/(.)\/$/, '$1')] ?? `.${at}`);
      const type = MIME[path.extname(file)];
      if (!file.startsWith(PUBLIC) || !type || !existsSync(file) || !statSync(file).isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Nothing here. Players join at /, the TV is /tv and the control panel is /control.');
      }
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': /\.(jpg|png|woff2)$/.test(file) ? 'max-age=86400' : 'no-cache' });
      if (req.method === 'HEAD') return res.end();
      createReadStream(file).pipe(res);
    } catch (error) {
      if (res.headersSent) return res.destroy();
      if (error instanceof GameError) return json(res, 400, { error: error.message });
      if (error instanceof SyntaxError || error instanceof URIError || error instanceof TypeError) {
        if (error instanceof TypeError) log(error.stack);
        return json(res, 400, { error: 'The site did not understand that.' });
      }
      log(error.stack);
      json(res, 500, { error: 'The site could not save that.' });
    }
  });
  const heartbeat = setInterval(() => { for (const c of clients) c.res.write(': still here\n\n'); }, 15_000);
  heartbeat.unref();
  return {
    getState: () => state,
    listen: (port, host) => new Promise((ok, no) => { server.once('error', no); server.listen(port, host, () => ok(server.address().port)); }),
    close: () => new Promise((ok) => { clearInterval(heartbeat); server.closeAllConnections(); server.close(ok); }),
  };
}
