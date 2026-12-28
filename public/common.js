// Shared by the TV, the phones and the control panel.
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const INK = '#1a120e';

function made() { return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''); }
export const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* storage is off or full */ } },
};
export const device = (() => {
  const kept = store.get('party-device');
  if (/^[0-9a-f]{32}$/.test(kept ?? '')) return kept;
  const id = made();
  store.set('party-device', id);
  return id;
})();

export async function post(path, body, headers = {}) {
  let response;
  try {
    response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Device-Id': device, ...headers }, body: JSON.stringify(body) });
  } catch {
    throw Object.assign(new Error('No connection. Try again.'), { offline: true });
  }
  const answer = await response.json().catch(() => ({ error: 'The site is waking up. Try again.' }));
  if (!response.ok) throw Object.assign(new Error(answer.error), answer);
  return answer;
}

// Live updates. Read by hand rather than with EventSource, which cannot send
// the control panel's passcode. Reopens by itself whenever it drops.
let offset = 0;
export const serverNow = () => Date.now() + offset;
export function connect(path, { onUpdate, onLink, onRefused, headers = () => ({}) }) {
  let built = null;
  let quiet;
  const open = async () => {
    const stop = new AbortController();
    const alive = () => { clearTimeout(quiet); quiet = setTimeout(() => stop.abort(), 40_000); };
    try {
      alive();
      const response = await fetch(path, { headers: { 'X-Device-Id': device, ...headers() }, cache: 'no-store', signal: stop.signal });
      if (response.status === 401 || response.status === 429) return onRefused?.((await response.json()).error);
      if (!response.ok || !response.headers.get('Content-Type')?.startsWith('text/event-stream')) throw new Error('not the stream');
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        alive();
        buffer += value;
        for (let end; (end = buffer.indexOf('\n\n')) !== -1; buffer = buffer.slice(end + 2)) {
          const line = buffer.slice(0, end);
          if (!line.startsWith('data: ')) continue;
          const snapshot = JSON.parse(line.slice(6));
          const content = JSON.stringify(snapshot.content);
          if (built && content !== built) return location.reload();
          built = content;
          offset = snapshot.serverNow - Date.now();
          onLink?.(true);
          try { onUpdate(snapshot); } catch (error) { reportError(error); }
        }
      }
    } catch { /* dropped: open it again below */ }
    clearTimeout(quiet);
    onLink?.(false);
    setTimeout(open, 2000);
  };
  open();
}
// Free hosting sleeps after 15 quiet minutes, and an open stream does not count.
export const keepAwake = () => setInterval(() => fetch('/api/awake').catch(() => {}), 240_000);

export const face = (content, player, size, border = 6) => {
  const avatar = content.avatars.find((a) => a.id === player.avatar);
  return `<img class="face" src="/img/${avatar.id}.jpg" alt="" style="width:${size}px;height:${size}px;border-width:${border}px;border-color:${avatar.colour}">`;
};
export const colourOf = (content, player) => content.avatars.find((a) => a.id === player.avatar).colour;
export const byId = (state, id) => state.players.find((p) => p.id === id);

export function spiral(cx, cy, R, turns, width, colour, phase = 0) {
  const out = [], back = [];
  const n = Math.round(turns * 26);
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = phase + u * turns * 2 * Math.PI, r = R * u;
    const h = width * (0.25 + 0.75 * u) * (u < 0.8 ? 1 : (1 - u) / 0.2) / 2;
    out.push(`${(cx + (r + h) * Math.cos(a)).toFixed()} ${(cy + (r + h) * Math.sin(a)).toFixed()}`);
    back.unshift(`${(cx + (r - h) * Math.cos(a)).toFixed()} ${(cy + (r - h) * Math.sin(a)).toFixed()}`);
  }
  return `<path d="M${[...out, ...back].join('L')}Z" fill="${colour}"/>`;
}
export const swirls = (w, h, list) => `<svg class="swirls" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${list.map((s) => spiral(...s)).join('')}</svg>`;

export function knight({ coat, trim, horse }, width) {
  const s = `stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"`;
  return `<svg class="knight" width="${width}" height="${Math.round(width * 0.8)}" viewBox="0 -28 200 160" aria-hidden="true"><path d="M30 62C6 52 0 78 8 98 18 92 24 86 32 82Z" fill="${INK}"/><path d="M44 94 26 124H40L58 98ZM62 96 60 126H74L76 98ZM100 96 112 124H126L114 94ZM114 92 138 112 148 102 124 84Z" fill="${horse}" ${s}/><path d="M104 66 122 22C127 11 138 11 146 18L168 34C174 42 168 52 158 50L144 48 134 76Z" fill="${horse}" ${s}/><path d="M124 22 122 4 136 14Z" fill="${horse}" ${s}/><path d="M120 24C108 32 104 46 100 58" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round"/><circle cx="143" cy="29" r="4" fill="${INK}"/><path d="M28 60C60 50 96 50 126 60L130 102C122 110 116 108 112 100 104 112 96 110 92 101 84 112 76 110 72 101 64 112 56 110 52 101 44 112 34 110 28 104Z" fill="${coat}" ${s}/><path d="M30 78C60 70 98 70 128 78" fill="none" stroke="${trim}" stroke-width="8"/><path d="M54 62 58 32C70 24 86 24 96 32L98 62Z" fill="#cfd8e6" ${s}/><path d="M70 0C62 -22 36 -24 28 -6 40 -10 46 0 56 6Z" fill="${trim}" ${s}/><path d="M54 32V12C58 -8 94 -8 98 12V32C86 40 66 40 54 32Z" fill="#e8eef7" ${s}/><path d="M76 13H98V21H76Z" fill="${INK}"/><path d="M48 46 196 38 48 60Z" fill="#fff" ${s}/><path d="M62 40H92V58C92 68 84 74 77 77 70 74 62 68 62 58Z" fill="${trim}" ${s}/></svg>`;
}

// Replaces what is inside `root` only when it differs. A press that is under
// way, and the focused button, survive an update that arrives meanwhile.
export function painter(root) {
  let shown = null, waiting = null, pressing = false;
  const paint = (html) => {
    if (html === shown) return;
    if (pressing) { waiting = html; return; }
    const focused = root.contains(document.activeElement) ? document.activeElement.dataset.act : null;
    const scroll = root.scrollTop;
    root.innerHTML = html;
    shown = html;
    root.scrollTop = scroll;
    if (focused) [...root.querySelectorAll('[data-act]')].find((b) => b.dataset.act === focused)?.focus({ preventScroll: true });
  };
  const release = () => setTimeout(() => {
    pressing = false;
    if (waiting !== null) { const html = waiting; waiting = null; paint(html); }
  }, 60);
  root.addEventListener('pointerdown', () => { pressing = true; });
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  return paint;
}
export const act = (action) => `data-act="${esc(JSON.stringify(action))}"`;
