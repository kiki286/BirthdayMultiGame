import { act, byId, connect, esc, face, keepAwake, painter, post, store } from './common.js';

const lock = document.getElementById('lock');
const panel = document.getElementById('panel');
const note = document.getElementById('note');
const paint = painter(panel);
let pass = store.get('party-pass') ?? '';
let snap = null;
let why = '';
let sure = null;
let linked = false;
let noteTimer, sureTimer;

const TABS = { scores: 'Scores', race: 'Tourney', jeopardy: 'Jeopardy', quiz: 'Quiz', wheel: 'Wheel' };
const auth = () => ({ 'X-Passcode': pass, 'X-Game-Changed-At': snap?.full.changedAt ?? 0 });

function say(text) {
  note.textContent = text;
  note.hidden = false;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => { note.hidden = true; }, 4000);
}
const btn = (label, action, { cls = '', off = false, aria } = {}) => `<button type="button" class="${cls}" ${off ? 'disabled' : ''} ${aria ? `aria-label="${esc(aria)}"` : ''} ${act(action)}>${esc(label)}</button>`;
// Anything hard to take back asks for a second press.
const twice = (label, action, opts = {}) => {
  const key = JSON.stringify(action);
  return `<button type="button" class="${sure === key ? 'do' : opts.cls ?? ''}" ${opts.off ? 'disabled' : ''} data-twice="${esc(key)}">${esc(sure === key ? 'Press again to confirm' : label)}</button>`;
};
const box = (head, body) => `<section class="box"><h2>${esc(head)}</h2>${body}</section>`;

// Shown with Jeopardy and the quiz, and before they start.
const sitting = ({ state }) => (state.players.length ? box('Sitting out Jeopardy and the quiz', `<p>Press anyone who isn't playing those. They keep their points and still play the Tourney.</p><div class="row">${state.players.map((p) => btn(p.name, { type: 'player.sits', player: p.id }, { cls: p.sits ? 'on' : '', aria: `${p.name}: ${p.sits ? 'sitting out' : 'playing'}` })).join('')}</div>`) : '');

const GAME = {
  scores({ state }) {
    return box('Get people in', `<p>${state.players.length ? `${state.players.length} joined. ` : ''}Players open the address on the TV, type a name and pick a face.</p>`) + sitting({ state });
  },
  race({ state, content }) {
    const r = state.race;
    if (!r) return box('The Tourney', `<p>Everyone bets at the start, then again when a knight gets halfway. Each right bet earns 1 point.</p><div class="row">${btn('Open first bets', { type: 'race.start' }, { cls: 'do' })}</div>`);
    const open = r.phase === 'first' || r.phase === 'last';
    const waiting = open ? state.players.filter((p) => !r.bets[r.phase][p.id]).map((p) => p.name) : [];
    const winner = content.race.knights.find((k) => k.id === r.winner)?.name;
    const text = open ? `${r.phase === 'first' ? 'First' : 'Last'} bets are open. ${waiting.length ? `Waiting for ${waiting.join(', ')}.` : 'Everyone is in.'}` : winner ? `${winner} won. ${r.awarded ? 'Points given.' : ''}` : 'They are off. Each press moves a random knight one step.';
    return box('The Tourney', `<p>${esc(text)}</p><div class="row">${open ? btn('Close bets', { type: 'race.close' }, { cls: 'do' }) : ''}${!open && !winner ? btn('Move a knight', { type: 'race.move' }, { cls: 'do' }) : ''}${winner ? btn('Give points for right bets', { type: 'race.award' }, { cls: 'do', off: r.awarded }) : ''}${winner ? btn('New race', { type: 'race.start' }) : twice('Start over', { type: 'race.start' })}</div>`);
  },
  jeopardy({ state, content, secrets }) {
    const j = state.jeopardy;
    if (!j) return box('Jeopardy', `<p>This splits everyone who is playing into two random teams. You can move people afterwards.</p><div class="row">${btn('Make teams and start', { type: 'jeopardy.start' }, { cls: 'do', off: state.players.filter((p) => !p.sits).length < 2 })}</div>`) + sitting({ state });
    const cats = secrets.jeopardy.categories;
    let main;
    if (j.open) {
      const { c, q } = j.open;
      const it = cats[c].questions[q];
      main = `<p>${esc(cats[c].name)} for ${(q + 1) * 100}: ${esc(it.q)}</p><p class="${it.a ? 'ans' : 'warn'}">${it.a ? esc(it.a) : 'No answer is written for this one. Ask Lilli.'}</p><div class="row">${it.a ? btn('Show answer on TV', { type: 'jeopardy.reveal' }, { off: j.open.shown }) : ''}${btn('Team 1 got it', { type: 'jeopardy.score', team: 0 }, { cls: 'do' })}${btn('Team 2 got it', { type: 'jeopardy.score', team: 1 }, { cls: 'do' })}${btn('Nobody', { type: 'jeopardy.score', team: null })}</div><div class="row">${btn('Team 1, double', { type: 'jeopardy.score', team: 0, double: true })}${btn('Team 2, double', { type: 'jeopardy.score', team: 1, double: true })}${btn('Back to board', { type: 'jeopardy.back' })}</div>`;
    } else {
      const rows = Math.max(1, ...content.jeopardy.categories.map((c) => c.has.lastIndexOf(true) + 1));
      main = `<p>Team ${j.turn + 1} picks. A star means no answer is written.</p><div class="grid" style="grid-template-rows:repeat(${rows + 1},auto)">${cats.map((cat, c) => `<div>${esc(cat.name)}</div>${Array.from({ length: rows }, (_, q) => {
        const it = cat.questions[q];
        return it?.q ? btn(`${(q + 1) * 100}${it.a ? '' : ' *'}`, { type: 'jeopardy.open', c, q }, { off: j.used.includes(`${c}-${q}`), aria: `${cat.name} for ${(q + 1) * 100}${it.a ? '' : ', no answer written'}` }) : '<div></div>';
      }).join('')}`).join('')}</div>`;
    }
    const team = (t) => `<div class="row"><b>Team ${t + 1}: ${j.scores[t]}</b>${btn('−100', { type: 'jeopardy.adjust', team: t, by: -100 }, { aria: `Take 100 from Team ${t + 1}` })}${btn('+100', { type: 'jeopardy.adjust', team: t, by: 100 }, { aria: `Give 100 to Team ${t + 1}` })}${btn(j.hints[t] ? 'Use Lilli hint' : 'Hint used', { type: 'jeopardy.hint', team: t }, { cls: j.hints[t] ? '' : 'on' })}</div><div class="row">${state.players.filter((p) => j.teams[p.id] === t).map((p) => btn(`${p.name} ⇄`, { type: 'jeopardy.swap', player: p.id }, { aria: `Move ${p.name} to the other team` })).join('')}</div>`;
    return box('Jeopardy', main) + box('Teams', `${team(0)}<hr style="margin:14px 0;border:0;border-top:3px solid #d3c498">${team(1)}<div class="row" style="margin-top:16px">${twice(`Finish: winning team gets ${content.jeopardy.winnersGet} each`, { type: 'jeopardy.award' }, { cls: 'do', off: j.awarded })}${twice('New game', { type: 'jeopardy.start' })}</div>`);
  },
  quiz({ state, secrets }) {
    const q = state.quiz;
    const list = secrets.quiz.questions;
    let top = '';
    if (q) {
      const it = list[q.index];
      const missing = state.players.filter((p) => !p.sits && !q.answered.includes(p.id)).map((p) => p.name);
      const left = list.findIndex((_, i) => !q.asked.includes(i) && i !== q.index);
      const finish = q.asked.length ? twice(`Finish: podium gets ${secrets.quiz.prizes.join(', ')}`, { type: 'quiz.finish' }, { cls: left < 0 ? 'do' : '', off: !q.shown }) : '';
      if (q.over) top = box('The podium', `<p>The podium is on the TV and the points have been given.</p><div class="row">${twice('Start a new quiz', { type: 'quiz.reset' })}</div>`);
      else top = box(`Question ${q.index + 1}`, `<p>${esc(it.q)}</p><p class="ans">${esc(it.options[it.answer - 1])}</p><p>${missing.length ? `Waiting for ${esc(missing.join(', '))}.` : 'Everyone has answered.'}</p><div class="row">${q.shown ? '' : btn('Show answer', { type: 'quiz.show' }, { cls: 'do' })}${left >= 0 ? btn('Next question', { type: 'quiz.open', index: left }, { cls: q.shown ? 'do' : '', off: !q.shown }) : ''}${finish}</div>`);
    }
    return top + box('Questions', `<p>Pressing one puts it on the TV and starts the clock. Faster right answers score more, and the top three win party points at the end.</p><div class="qs">${list.map((it, i) => btn(`${i + 1}. ${it.q}`, { type: 'quiz.open', index: i }, { cls: q && !q.over && q.index === i ? 'on' : '', off: Boolean(q && !q.over && q.asked.includes(i)) })).join('')}</div>`) + (q && !q.over ? '' : sitting({ state }));
  },
  wheel({ state, content }) {
    return box('Spin for someone', `<p>This one is free. Players can also spend ${content.wheelCost} points on their phones to make someone spin, while the TV shows the scores or the wheel.</p><div class="row">${state.players.map((p) => btn(p.name, { type: 'wheel.spin', player: p.id }, { aria: `Spin the wheel for ${p.name}` })).join('') || 'Nobody has joined yet.'}</div>`);
  },
};

function draw() {
  if (!snap) return;
  const { state, content } = snap;
  const rows = state.players.map((p) => {
    const owes = p.owes.map((o) => btn(`${o.name}: done`, { type: 'done', player: p.id, owe: o.id }, { cls: 'owed', aria: `${p.name} has done ${o.name}` })).join('');
    return `<div class="player">${face(content, p, 62, 5)}<div class="name">${esc(p.name)}${owes ? `<div class="row">${owes}</div>` : ''}</div>${btn('−', { type: 'points', player: p.id, delta: -1 }, { aria: `Take a point off ${p.name}`, off: !p.points })}<b class="num">${p.points}</b>${btn('+', { type: 'points', player: p.id, delta: 1 }, { cls: 'do', aria: `Give ${p.name} a point` })}</div>`;
  }).join('') || '<p style="margin:0">Nobody has joined yet.</p>';
  const log = [...state.log].reverse().slice(0, 4).map((e) => `<li>${e.changes.map((c) => `${esc(byId(state, c.player)?.name ?? 'Someone')} ${c.delta > 0 ? '+' : ''}${c.delta}`).join(', ')}${e.why ? `: ${esc(e.why)}` : ''}</li>`).join('');
  paint(`<header><h1 class="title">Control</h1><span>${linked ? `${state.players.length} joined` : 'Reconnecting'}</span><a href="/tv" target="_blank">Open the TV</a></header>
<div class="cols"><div>
<section class="box">${rows}</section>
${box('Reason for the next point', `<div class="row">${content.reasons.map((r) => `<button type="button" class="${why === r ? 'on' : ''}" aria-pressed="${why === r}" data-why="${esc(r)}">${esc(r)}</button>`).join('')}</div>`)}
${box('Latest changes', `<div class="row">${btn('Undo the last one', { type: 'undo' }, { off: !state.log.length })}</div><ul class="log">${log}</ul>`)}
</div><div>
${box('On the TV', `<div class="row">${Object.entries(TABS).map(([id, label]) => btn(label, { type: 'screen', screen: id }, { cls: state.screen === id ? 'on' : '' })).join('')}</div>`)}
${GAME[state.screen](snap)}
${box('Housekeeping', `<div class="row">${state.players.map((p) => twice(`Remove ${p.name}`, { type: 'player.remove', player: p.id })).join('')}</div><div class="row">${twice('Reset all points and games', { type: 'game.reset' })}</div>`)}
</div></div>`);
}

async function send(action) {
  try {
    await post('/api/control', action, auth());
  } catch (error) {
    if (error.passcode) return refuse(error.message);
    say(error.message);
  }
}
panel.addEventListener('click', (event) => {
  const b = event.target.closest('button');
  if (!b || b.disabled) return;
  if (b.dataset.why) { why = why === b.dataset.why ? '' : b.dataset.why; return draw(); }
  if (b.dataset.twice) {
    clearTimeout(sureTimer);
    if (sure === b.dataset.twice) { sure = null; send(JSON.parse(b.dataset.twice)); }
    else { sure = b.dataset.twice; sureTimer = setTimeout(() => { sure = null; draw(); }, 4000); }
    return draw();
  }
  if (!b.dataset.act) return;
  const action = JSON.parse(b.dataset.act);
  if (action.type === 'points') action.why = why;
  send(action);
});

function refuse(text) {
  panel.hidden = true;
  lock.hidden = false;
  document.getElementById('refused').textContent = pass ? text : '';
  document.getElementById('pass').focus();
}
lock.addEventListener('submit', async (event) => {
  event.preventDefault();
  pass = document.getElementById('pass').value.trim();
  try {
    await post('/api/unlock', {}, { 'X-Passcode': pass });
    store.set('party-pass', pass);
    lock.hidden = true;
    start();
  } catch (error) { refuse(error.message); }
});

// This device keeps a copy of the whole game. If the site restarts with
// nothing saved, as Render's free plan does, the copy goes straight back.
async function putBack(s) {
  const text = store.get('party-game');
  if (!s.restorable || !text) return false;
  const copy = JSON.parse(text);
  if (!(copy.changedAt > s.full.changedAt)) return false;
  try { await post('/api/restore', { state: copy }, { 'X-Passcode': pass }); return true; } catch { return false; }
}
function start() {
  connect('/api/stream?view=control', {
    headers: () => ({ 'X-Passcode': pass }),
    onRefused: refuse,
    onLink(up) { linked = up; draw(); },
    async onUpdate(s) {
      if (await putBack(s)) return;
      if (!s.restorable) store.set('party-game', JSON.stringify(s.full));
      snap = s;
      panel.hidden = false;
      lock.hidden = true;
      draw();
    },
  });
}
if (pass) start(); else refuse('');
keepAwake();
