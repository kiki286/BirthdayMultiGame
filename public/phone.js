import { INK, act, byId, connect, esc, face, knight, painter, post, serverNow, store, swirls } from './common.js';

const page = document.getElementById('page');
const form = document.getElementById('join');
const faces = document.getElementById('faces');
const nameBox = document.getElementById('name');
const note = document.getElementById('note');
const tabs = document.getElementById('tabs');
const paint = painter(page);
const ANSWERS = [['#d2332b', '#fff'], ['#f0852d', INK], ['#6d3f8f', '#fff'], ['#cfe23f', INK]];
const BACK = {
  teal: ['#0f4a4a', '#17645f'], green: ['#5f7f1f', '#7d9f2b'], red: ['#7a2a1e', '#93382a'], brown: ['#6b2419', '#83301f'], purple: ['#3b2350', '#4c2f66'],
};
const SPIN_MS = 5200;
let snap = null;
let me = store.get('party-me');
let checked = false;
let changing = false;
let picked = null;
let myAnswer = null;
let noteTimer;
let again;
let view = 'game';
let turn = null;
let chosen = null; // the punishment picked, and then who gets it
let victim = null;

function say(text) {
  note.textContent = text;
  note.hidden = false;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => { note.hidden = true; }, 3500);
}
let backShown;
function back(name) {
  if (backShown === name) return;
  backShown = name;
  const [flat, swirl] = BACK[name];
  document.getElementById('back').style.setProperty('--back', flat);
  document.getElementById('back').innerHTML = swirls(390, 844, [[340, 90, 230, 3, 46, swirl], [30, 720, 230, 3, 46, swirl, 2]]);
}

async function send(action) {
  try {
    const answer = await post('/api/play', action, { 'X-Game-Changed-At': snap?.state.changedAt ?? 0 });
    me = answer.me;
    store.set('party-me', me ?? '');
    return true;
  } catch (error) {
    say(error.message);
    return false;
  }
}

function drawJoin() {
  const { state, content } = snap;
  back('teal');
  const taken = new Set(state.players.filter((p) => p.id !== me).map((p) => p.avatar));
  if (taken.has(picked)) picked = null;
  for (const a of content.avatars) {
    let b = faces.querySelector(`[data-id="${a.id}"]`);
    if (!b) {
      faces.insertAdjacentHTML('beforeend', `<button type="button" data-id="${a.id}" aria-label="${esc(a.label)}">${face(content, { avatar: a.id }, 96)}<span hidden>Taken</span></button>`);
      b = faces.lastElementChild;
    }
    b.disabled = taken.has(a.id);
    b.querySelector('span').hidden = !b.disabled;
    b.setAttribute('aria-pressed', String(picked === a.id));
  }
}
faces.addEventListener('click', (event) => {
  const b = event.target.closest('button');
  if (!b) return;
  picked = b.dataset.id;
  drawJoin();
});
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!nameBox.value.trim()) return say('Type your name first.');
  if (!picked) return say('Pick a face first.');
  if (await send({ type: 'join', name: nameBox.value, avatar: picked })) {
    changing = false;
    nameBox.blur();
    scrollTo(0, 0);
    draw();
  }
});

// What someone owes, leaving out a spin still turning on the TV.
const spinning = () => snap.state.wheel && serverNow() - snap.state.wheel.at < SPIN_MS;
const settled = (player) => player.owes.filter((o) => !(spinning() && o.id === snap.state.wheel.id));

const home = (player) => {
  const { state, content } = snap;
  back('green');
  const { points } = player;
  if (spinning()) {
    clearTimeout(again);
    again = setTimeout(draw, state.wheel.at + SPIN_MS - serverNow() + 100);
  }
  const mine = spinning() && state.wheel.player === player.id ? '<div class="card"><b>The wheel is spinning for you</b>Watch the TV.</div>' : '';
  const owes = settled(player).map((o) => {
    const by = byId(state, o.by);
    return `<div class="card"><b>${esc(o.name)}</b>${o.text ? `<p>${esc(o.text)}</p>` : ''}${by ? `<p class="from">From ${esc(by.name)}</p>` : ''}<div class="pair">${o.again ? `<button ${act({ type: 'respin', owe: o.id })}>Spin again</button>` : ''}<button ${act({ type: 'done', owe: o.id })}>Done it</button></div></div>`;
  }).join('');
  const hint = player.sits && ['quiz', 'jeopardy'].includes(state.screen) ? "<p>You're sitting this one out.</p>" : points ? '<p>Save them to win, or spend them on someone.</p>' : '<p>Win games to earn points.</p>';
  return `<div class="mid">${face(content, player, 130, 9)}<h1>${esc(player.name)}</h1><div class="total">${points}</div><p>${points === 1 ? 'point' : 'points'}</p>${mine}${owes || (mine ? '' : hint)}</div>${points ? '<button class="go" data-open="punish">Punish someone</button>' : ''}<button class="link" data-change>Change name or face</button>`;
};

const punish = (player) => {
  const { state, content } = snap;
  back('red');
  const wheelOpen = ['scores', 'wheel'].includes(state.screen) && !spinning();
  const items = [...content.punishments.map((x, i) => ({ ...x, i })), { i: 'wheel', name: 'Spin the wheel', cost: content.wheelCost, text: 'Let fate decide.' }];
  const options = items.map(({ i, name, cost, text }) => {
    const off = player.points < cost || (i === 'wheel' && !wheelOpen);
    return `<button class="buy" data-item="${i}" aria-pressed="${chosen === i}" ${off ? 'disabled' : ''}><span><b>${esc(name)}</b>${esc(text)}</span><i class="num" aria-label="costs ${cost}">${cost}</i></button>`;
  }).join('');
  const others = state.players.filter((p) => p.id !== player.id);
  const target = others.find((p) => p.id === victim);
  const item = items.find((x) => x.i === chosen && x.cost <= player.points && (x.i !== 'wheel' || wheelOpen));
  const people = others.map((p) => `<button data-victim="${p.id}" aria-pressed="${victim === p.id}">${face(content, p, 72, 6)}${esc(p.name)}</button>`).join('');
  return `<h1 class="title">Punish</h1><p class="chip">You have ${player.points} point${player.points === 1 ? '' : 's'}</p>${options}<h2>Who?</h2><div class="victims">${people || 'Nobody else is here yet.'}</div><button class="go" ${item && target ? act({ type: 'punish', target: target.id, item: item.i }) : 'disabled'}>${item && target ? `Punish ${esc(target.name)}` : item ? 'Pick a person' : 'Pick a punishment'}</button><button class="link" data-open="game">Never mind</button>`;
};

const race = (player) => {
  const { state: { race: r }, content } = snap;
  if (!r) return null;
  back('red');
  const nameOf = (id) => content.race.knights.find((k) => k.id === id)?.name;
  const first = r.bets.first[player.id], last = r.bets.last[player.id];
  if (r.phase === 'first' || r.phase === 'last') {
    const mine = r.bets[r.phase][player.id];
    return `<h1 class="title">Pick a knight</h1><p class="chip">${r.phase === 'first' ? 'First' : 'Last'} bet. Get it right for 1 point</p>${r.phase === 'last' && first ? `<p>Your first bet is still on ${esc(nameOf(first))}.</p>` : ''}${content.race.knights.map((k) => `<button class="choice" aria-pressed="${mine === k.id}" ${act({ type: 'bet', knight: k.id })}>${knight(k, 118)}<span>${esc(k.name)}</span></button>`).join('')}<p>${mine ? 'You can change your mind until bets close.' : ''}</p>`;
  }
  const bets = `<p>First bet: ${esc(nameOf(first) ?? 'none')}</p>${r.phase === 'running' ? '' : `<p>Last bet: ${esc(nameOf(last) ?? 'none')}</p>`}`;
  if (!r.winner) return `<div class="mid" style="justify-content:center"><h1>Watch the TV</h1>${bets}</div>`;
  const right = snap.state.right?.[player.id] ?? 0;
  return `<div class="mid" style="justify-content:center">${knight(content.race.knights.find((k) => k.id === r.winner), 230)}<h1>${esc(nameOf(r.winner))} wins</h1>${bets}<div class="card"><b>${right ? `${right} right bet${right === 1 ? '' : 's'}` : 'No luck this time'}</b></div></div>`;
};

const quiz = (player) => {
  const q = snap.state.quiz;
  if (!q || player.sits) return null;
  back('brown');
  const place = q.places[player.id];
  const total = q.totals[player.id] ?? 0;
  const nth = { 1: '1st', 2: '2nd', 3: '3rd' }[place] ?? `${place}th`;
  if (q.over) {
    const prize = snap.content.quiz.prizes[place - 1] ?? 0;
    return `<div class="mid" style="justify-content:center">${face(snap.content, player, 150, 9)}<h1>${place ? `You came ${nth}` : 'No right answers'}</h1><p>${total} quiz points</p><div class="card"><b>${prize ? `+${prize} point${prize === 1 ? '' : 's'}` : 'No points this time'}</b></div></div>`;
  }
  const key = `${q.index}-${q.at}`;
  const mine = q.right !== null ? q.answers[player.id] : myAnswer?.key === key ? myAnswer.option : undefined;
  const done = q.right !== null || q.answered.includes(player.id);
  const result = q.right === null ? (done ? 'Locked in.' : '') : mine === q.right ? `Right! +${q.gains[player.id]}` : `${mine === undefined ? 'Too slow.' : 'Wrong.'} It was ${esc(q.options[q.right])}.`;
  return `<h1 class="ask">${esc(q.text)}</h1>${q.options.map((o, i) => `<button class="choice answer" style="background:${ANSWERS[i][0]};color:${ANSWERS[i][1]}" aria-pressed="${mine === i}" ${done ? 'disabled' : ''} ${act({ type: 'answer', option: i })}>${esc(o)}</button>`).join('')}<p style="text-align:center;font-size:28px">${result}</p><div class="me">${face(snap.content, player, 60, 5)}${q.right !== null && place ? `You're ${nth} with ${total}` : esc(player.name)}</div>`;
};

const jeopardy = (player) => {
  const j = snap.state.jeopardy;
  if (!j || j.teams[player.id] === undefined) return null;
  back('teal');
  const team = j.teams[player.id];
  const others = snap.state.players.filter((p) => p.id !== player.id && j.teams[p.id] === team);
  return `<div class="mid" style="justify-content:center"><h1>You're on Team ${team + 1}</h1><div style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px">${[player, ...others].map((p) => face(snap.content, p, 84, 6)).join('')}</div><div class="total" style="font-size:110px">${j.scores[team]}</div><p>${j.awarded ? '' : j.turn === team ? (j.open ? "Your team's question" : 'Your team picks') : "The other team's turn"}</p><p>${j.hints[team] ? 'Your Lilli hint is still unused.' : 'Your Lilli hint is used.'}</p></div>`;
};

// Everyone's points, the winner first.
const everyone = (player) => {
  back('purple');
  const rows = [...snap.state.players].sort((a, b) => b.points - a.points).map((p) => {
    const owes = settled(p).map((o) => o.name);
    const fate = owes.length ? `<small>Owes: ${esc(owes.join(', '))}</small>` : '';
    return `<li${p.id === player.id ? ' class="mine"' : ''}>${face(snap.content, p, 50, 5)}<span>${esc(p.name)}${p.id === player.id ? ' (you)' : ''}${fate}</span><b class="num">${p.points}</b></li>`;
  }).join('');
  return `<h1 class="title">Scores</h1><ul class="everyone">${rows}</ul>`;
};

const GAME_TABS = { race: 'Tourney', quiz: 'Quiz', jeopardy: 'Jeopardy' };
// Changes whenever this phone has something new to do: bets or a question
// opening. The page then leaves the scores, so nobody misses their turn.
const myTurn = ({ screen, race: r, quiz: q }, player) => {
  if (screen === 'race' && ['first', 'last'].includes(r?.phase)) return `race ${r.phase}`;
  if (screen === 'quiz' && q && q.right === null && !player.sits) return `quiz ${q.at}`;
  return null;
};

function draw() {
  if (!snap || !checked) return;
  const player = me && byId(snap.state, me);
  const joining = !player || changing;
  form.hidden = !joining;
  page.hidden = joining;
  tabs.hidden = joining;
  if (joining) return drawJoin();
  const now = myTurn(snap.state, player);
  if (now && now !== turn) view = 'game';
  if (view === 'punish' && player.points < 1) view = 'game';
  turn = now;
  const game = view === 'game' && { race, quiz, jeopardy }[snap.state.screen]?.(player);
  paint(view === 'all' ? everyone(player) : view === 'punish' ? punish(player) : game || home(player));
  const label = view === 'all' ? snap.state[snap.state.screen] && GAME_TABS[snap.state.screen] : game && GAME_TABS[snap.state.screen];
  tabs.firstElementChild.textContent = label || 'You';
  for (const b of tabs.children) b.setAttribute('aria-pressed', String((b.dataset.view === 'all') === (view === 'all')));
}

page.addEventListener('click', async (event) => {
  if (event.target.closest('[data-change]')) {
    const player = byId(snap.state, me);
    changing = true;
    nameBox.value = player.name;
    picked = player.avatar;
    scrollTo(0, 0);
    return draw();
  }
  const pickOne = event.target.closest('[data-item], [data-victim], [data-open]');
  if (pickOne) {
    if (pickOne.dataset.open) { view = pickOne.dataset.open; chosen = null; victim = null; scrollTo(0, 0); }
    else if (pickOne.dataset.item) chosen = pickOne.dataset.item === 'wheel' ? 'wheel' : Number(pickOne.dataset.item);
    else victim = pickOne.dataset.victim;
    return draw();
  }
  const b = event.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const action = JSON.parse(b.dataset.act);
  const q = snap.state.quiz;
  if (!await send(action)) return;
  if (action.type === 'punish') { view = 'game'; chosen = null; victim = null; scrollTo(0, 0); draw(); }
  if (action.type === 'answer') { myAnswer = { key: `${q.index}-${q.at}`, option: action.option }; draw(); }
});

tabs.addEventListener('click', (event) => {
  const b = event.target.closest('button');
  if (!b) return;
  view = b.dataset.view;
  scrollTo(0, 0);
  draw();
});

// Which player this phone is, asked again each time the link comes back.
async function whoAmI() {
  try {
    me = (await post('/api/play', { type: 'me' })).me;
    store.set('party-me', me ?? '');
    checked = true;
    draw();
  } catch { setTimeout(whoAmI, 2000); }
}
let up = false;
connect('/api/stream', {
  onUpdate(s) {
    if (s.restorable && snap && !s.state.players.length && snap.state.players.length) return;
    const gone = checked && me && !byId(s.state, me);
    snap = s;
    if (!up || gone) { up = true; whoAmI(); }
    draw();
  },
  onLink(now) { if (!now) { up = false; if (snap) say('Reconnecting'); } },
});
