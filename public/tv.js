import { INK, byId, colourOf, connect, esc, face, keepAwake, knight, serverNow, spiral, swirls } from './common.js';

const stage = document.getElementById('stage');
const screen = document.getElementById('screen');
const pop = document.getElementById('pop');
const fit = () => {
  const k = Math.min(innerWidth / 1280, innerHeight / 720);
  stage.style.transform = `translate(${(innerWidth - 1280 * k) / 2}px, ${(innerHeight - 720 * k) / 2}px) scale(${k})`;
};
addEventListener('resize', fit);
fit();

const SPIN_MS = 5200;
const CATS = ['#d2332b', '#f0852d', '#1d8f8a', '#6d3f8f', '#7d9a2c'];
const ANSWERS = [['#d2332b', '#fff'], ['#f0852d', INK], ['#6d3f8f', '#fff'], ['#cfe23f', INK]];
const TILT = [-3, 2, -2, 3, -3, 2, -2];
const loopback = /^(localhost|127\.|\[::1\])/.test(location.hostname);
let snap = null;
let lastPoints = null;
let shownLog = null;
let popTimer;

const address = () => (snap.join && (snap.join.chosen || loopback) ? snap.join.address : location.host);
const names = (n) => (n.length > 7 ? `style="font-size:${Math.floor(27 * 7.8 / n.length)}px"` : '');
const title = (t) => `<h1 class="title">${esc(t)}</h1>`;
const tag = (t) => (t ? `<div class="tag">${esc(t)}</div>` : '');

function scores({ state, content }) {
  const { players } = state;
  const before = lastPoints ?? Object.fromEntries(players.map((p) => [p.id, p.points]));
  // A tall stack gets shorter blocks, so the face always stays on screen.
  const most = Math.max(5, ...players.map((p) => p.points));
  const height = Math.min(47, Math.floor((most > 5 ? 330 : 1000) / most) + 6);
  const stacks = players.map((p, i) => {
    const colour = colourOf(content, p);
    const blocks = Array.from({ length: p.points }, (_, k) => {
      const q = p.points - 1 - k;
      const fresh = q >= (before[p.id] ?? 0);
      return `<div class="block${fresh ? ' new' : ''}" style="height:${height}px;${height < 30 ? 'border-width:3px;margin-bottom:-4px;' : ''}width:${[112, 100, 116, 104, 110][(q + i) % 5]}px;background:${colour};border-radius:var(--wonk${q % 2 ? '' : '2'});rotate:${[-3, 2, -1, 3, -2][(q + i) % 5]}deg"></div>`;
    }).join('');
    return `<div class="stack">${face(content, p, 134, 8)}${blocks}<div class="plate" style="border-radius:var(--wonk${i % 2 ? '' : '2'});box-shadow:0 0 0 4px ${colour};transform:rotate(${TILT[i % 7]}deg)"><span ${names(p.name)}>${esc(p.name)}</span><b class="num">${p.points}</b></div></div>`;
  }).join('');
  const empty = players.length ? '' : `<div class="empty">On your phone, go to <b>${esc(address())}</b> and pick a face.</div>`;
  return `<section class="scores"><img class="hidden" src="/img/hidden.png" alt="">${title(content.title)}${tag(`Join at ${address()}`)}${empty}<div class="stacks">${stacks}</div></section>`;
}

const RACE_TOP = (() => {
  let rope = 'M-10 10', flags = '', crowd = '';
  for (let i = 0; i < 22; i++) {
    const y = 10 + (i % 4 === 2 ? 22 : i % 2 ? 14 : 0);
    rope += `L${i * 64 + 23} ${y}`;
    flags += `<path d="M${i * 64} ${y}h46l-23 38z" fill="${['#d2332b', '#cfe23f', '#f0852d', '#7b4f9e'][i % 4]}"/>`;
  }
  for (let i = 0; i < 26; i++) {
    const x = i * 52, d = ((i * 7) % 5) * 6;
    crowd += `<path d="M${x - 8} 114V${58 + d}Q${x + 18} ${24 + d} ${x + 44} ${58 + d}V114Z" fill="${['#14302f', '#1c3f3b', '#241b2e'][i % 3]}"/><ellipse cx="${x + 11}" cy="${62 + d}" rx="7" ry="${[8, 5, 9][i % 3]}" fill="#cfe23f"/><ellipse cx="${x + 28}" cy="${60 + d}" rx="6" ry="${[6, 7, 4][i % 3]}" fill="#cfe23f"/><circle cx="${x + 13}" cy="${63 + d}" r="2.5"/><circle cx="${x + 29}" cy="${61 + d}" r="2.5"/>`;
  }
  return `${swirls(1280, 720, [[980, 120, 190, 3, 40, '#268a7c'], [620, 60, 150, 3, 32, '#268a7c', 2], [130, 170, 150, 3, 32, '#268a7c', 4]])}<svg class="top" style="top:128px" height="110" viewBox="0 0 1330 114" aria-hidden="true">${crowd}</svg><svg class="top" style="top:0" height="70" viewBox="0 0 1330 73" aria-hidden="true"><path d="${rope}" fill="none" stroke="${INK}" stroke-width="5"/>${flags}</svg>`;
})();

function raceTag({ state, content }) {
  const { race, players } = state;
  if (!race) return 'Starting soon';
  const round = race.phase === 'first' ? 'first' : 'last';
  if (['first', 'last'].includes(race.phase)) {
    const inNow = players.filter((p) => race.bets[round][p.id]).length;
    return `${round === 'first' ? 'First' : 'Last'} bets: ${inNow} of ${players.length} in`;
  }
  if (race.winner) return `${content.race.knights.find((k) => k.id === race.winner).name} wins!`;
  return race.phase === 'running' ? 'Last bets at halfway' : 'No more bets';
}
// The race keeps its elements between updates so the knights glide.
function drawRace(snapshot) {
  const { state, content } = snapshot;
  const { knights, finish } = content.race;
  if (!screen.querySelector('.race')) {
    screen.innerHTML = `<section class="race">${RACE_TOP}${title('The Tourney')}<div class="tag"></div><div class="fence"></div><div style="position:absolute;left:0;right:0;top:240px">${knights.map((k) => `<div class="lane" data-id="${k.id}">${Array.from({ length: 9 }, (_, j) => `<i style="left:${330 + j * 92}px"></i>`).join('')}<div class="line"></div><div class="who"><b>${esc(k.name)}</b><div></div></div><div class="rider" style="left:240px">${knight(k, 182)}</div></div>`).join('')}</div></section>`;
  }
  const { race } = state;
  screen.querySelector('.tag').textContent = raceTag(snapshot);
  for (const lane of screen.querySelectorAll('.lane')) {
    const { id } = lane.dataset;
    const bettors = state.players.filter((p) => (race?.bets.last[p.id] ?? race?.bets.first[p.id]) === id);
    const html = bettors.map((p) => face(content, p, bettors.length > 4 ? 48 : 62, 5)).join('');
    const box = lane.querySelector('.who div');
    if (box.dataset.shown !== html) { box.innerHTML = html; box.dataset.shown = html; }
    const at = race?.at[id] ?? 0;
    const rider = lane.querySelector('.rider');
    if (rider.dataset.at !== undefined && Number(rider.dataset.at) < at) {
      rider.classList.remove('moved');
      void rider.offsetWidth;
      rider.classList.add('moved');
    }
    rider.dataset.at = at;
    rider.style.left = `${240 + (at * 800) / finish}px`;
    lane.classList.toggle('won', race?.winner === id);
  }
}

const TEAL_SWIRLS = swirls(1280, 720, [[1040, 160, 330, 3.5, 60, '#17645f'], [170, 600, 300, 3, 56, '#17645f', 2]]);
function jeopardy({ state, content }) {
  const j = state.jeopardy;
  const cats = content.jeopardy.categories;
  const rows = Math.max(1, ...cats.map((c) => c.has.lastIndexOf(true) + 1));
  let middle;
  if (j?.open) {
    const { c, q, text, answer, shown } = j.open;
    middle = `<div class="big"><em>${esc(cats[c].name)} for ${(q + 1) * 100}</em><p>${esc(text)}</p>${shown && answer ? `<strong>${esc(answer)}</strong>` : ''}</div>`;
  } else {
    middle = `<div class="board" style="grid-template-rows:repeat(${rows + 1},minmax(0,1fr))">${cats.map((cat, c) => `<div class="cat">${esc(cat.name)}</div>${Array.from({ length: rows }, (_, q) => (!cat.has[q] || j?.used.includes(`${c}-${q}`)
      ? `<div class="gone"><svg viewBox="0 0 200 74" aria-hidden="true">${spiral(100, 37, 46, 2.5, 11, '#17504f')}</svg></div>`
      : `<div class="val" style="background:${CATS[c % 5]}">${(q + 1) * 100}</div>`)).join('')}`).join('')}</div>`;
  }
  const team = (t) => `<div class="team${j.turn === t ? ' turn' : ''}"><span>Team ${t + 1}</span><b class="num">${j.scores[t]}</b>${state.players.filter((p) => j.teams[p.id] === t).map((p) => face(content, p, 56, 5)).join('')}</div>`;
  const over = j?.awarded ? `Team ${j.scores[0] > j.scores[1] ? 1 : 2} wins!` : null;
  return `<section class="jeopardy">${TEAL_SWIRLS}<img class="hidden" src="/img/hidden.png" alt="">${title('Jeopardy')}${tag(j ? over ?? `Team ${j.turn + 1} ${j.open ? 'answers' : 'picks'}` : 'Starting soon')}${middle}${j ? `<div class="teams">${team(0)}${team(1)}</div>` : ''}</section>`;
}

function quiz({ state, content }) {
  const q = state.quiz;
  const back = swirls(1280, 720, [[640, 270, 560, 4, 90, '#83301f']]);
  if (!q) return `<section class="quiz">${back}${title('Quiz')}<div class="ask" style="top:270px">Get your phones out</div></section>`;
  if (q.over) return podium({ state, content }, back);
  const options = q.options.map((text, i) => {
    const pickers = q.right === null ? [] : state.players.filter((p) => q.answers[p.id] === i);
    return `<div class="option${q.right === null ? '' : q.right === i ? ' yes' : ' no'}" style="background:${ANSWERS[i][0]};color:${ANSWERS[i][1]}">${esc(text)}${pickers.length ? `<span>${pickers.map((p) => face(content, p, 58, 4)).join('')}</span>` : ''}</div>`;
  }).join('');
  const inNow = state.players.filter((p) => q.answered.includes(p.id));
  const table = ranked(state).map((p) => `<div class="rank">${face(content, p, 62, 5)}<div><b class="num">${q.totals[p.id] ?? 0}</b><span>${q.gains[p.id] ? `+${q.gains[p.id]}` : '&nbsp;'}</span></div></div>`).join('');
  return `<section class="quiz">${back}${title('Quiz')}<div class="tag" id="time">${q.right === null ? '' : 'Answer'}</div><div class="ask">${esc(q.text)}</div><div class="options">${options}</div>${q.right === null ? `<div class="answered">Answered${inNow.map((p) => face(content, p, 76, 6)).join('')}</div>` : `<div class="ranks">${table}</div>`}</section>`;
}
const ranked = ({ players, quiz: q }) => players.filter((p) => !p.sits).sort((a, b) => (q.totals[b.id] ?? 0) - (q.totals[a.id] ?? 0));
// Second, first, third, as on a real podium. A tie shares a step.
function podium({ state, content }, back) {
  const { quiz: q } = state;
  const steps = [2, 1, 3].map((place) => {
    const people = state.players.filter((p) => q.places[p.id] === place);
    if (!people.length) return '';
    const size = people.length > 1 ? 112 : 168;
    return `<div class="step s${place}"><div class="on">${people.map((p) => `<div>${face(content, p, size, 8)}<span ${names(p.name)}>${esc(p.name)}</span><small>${q.totals[p.id]}</small></div>`).join('')}</div><div class="base"><b class="num">+${content.quiz.prizes[place - 1] ?? 0}</b></div></div>`;
  }).join('');
  return `<section class="quiz">${back}${title('The podium')}<div class="podium">${steps || '<div class="ask" style="position:static;width:100%">Nobody got one right!</div>'}</div></section>`;
}
function tickQuiz() {
  const time = document.getElementById('time');
  const q = snap?.state.quiz;
  if (!time || !q || q.right !== null) return;
  const left = Math.ceil((q.at + snap.content.quiz.seconds * 1000 - serverNow()) / 1000);
  const text = left > 0 ? `${left} second${left === 1 ? '' : 's'}` : "Time's up";
  if (time.textContent !== text) time.textContent = text;
}
setInterval(tickQuiz, 200);

let wheelShown = null;
let fateTimer;
function drawWheel({ state, content }) {
  const w = state.wheel;
  const parts = content.wheel;
  const step = 360 / parts.length;
  if (!screen.querySelector('.wheel')) {
    let slices = '', labels = '';
    parts.forEach((part, i) => {
      const at = (deg, r) => [330 + r * Math.cos((deg * Math.PI) / 180), 330 + r * Math.sin((deg * Math.PI) / 180)].map((v) => v.toFixed(1)).join(' ');
      const deg = i * step;
      const flip = deg > 90 && deg < 270;
      const [x, y] = at(deg, 178).split(' ');
      slices += `<path d="M330 330L${at(deg - step / 2, 292)}A292 292 0 0 1 ${at(deg + step / 2, 292)}Z" fill="${part.colour}" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`;
      labels += `<b style="left:${x - 110}px;top:${y - 20}px;color:${part.ink};transform:rotate(${flip ? deg - 180 : deg}deg)">${esc(part.name)}</b>`;
    });
    screen.innerHTML = `<section class="wheel">${swirls(1280, 720, [[1010, 330, 520, 4, 84, '#4c2f66']])}<div class="disc"><svg viewBox="0 0 660 660" aria-hidden="true"><circle cx="330" cy="330" r="314" fill="${INK}"/></svg><div class="turn"><svg viewBox="0 0 660 660" aria-hidden="true">${slices}<circle cx="330" cy="330" r="60" fill="#f3e9c8" stroke="${INK}" stroke-width="8"/>${spiral(330, 330, 46, 2.5, 13, INK)}</svg>${labels}</div><svg viewBox="0 0 660 660" aria-hidden="true"><path d="M600 330 656 296V364Z" fill="#f3e9c8" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/></svg></div><div class="spinner"></div></section>`;
    wheelShown = null;
  }
  const side = screen.querySelector('.spinner');
  const player = w && byId(state, w.player);
  if (!player) { side.innerHTML = '<h2>Who gets punished?</h2>'; wheelShown = null; return; }
  if (wheelShown === w.id) return;
  wheelShown = w.id;
  clearTimeout(fateTimer);
  const turn = screen.querySelector('.turn');
  // Stops somewhere inside the slice, the same place on every screen.
  const rest = 2160 - w.result * step + (((w.id * 37) % 41) - 20) * (step / 72);
  const left = w.at + SPIN_MS - serverNow();
  const by = byId(state, w.by);
  const who = `${by ? `<p class="by">${esc(by.name)} makes</p>` : ''}${face(content, player, 190, 10)}<h2>${esc(player.name)}</h2>`;
  const land = () => { side.innerHTML = `${who}<div class="fate" style="box-shadow:0 0 0 5px ${parts[w.result].colour}"><b>${esc(parts[w.result].name)}</b><p>${esc(parts[w.result].text)}</p></div>`; };
  turn.style.transition = 'none';
  if (left < 400) {
    turn.style.transform = `rotate(${rest}deg)`;
    land();
    return;
  }
  side.innerHTML = `${who}${by ? '<p class="by">spin the wheel</p>' : ''}`;
  turn.style.transform = 'rotate(0deg)';
  void turn.offsetWidth;
  turn.style.transition = `transform ${left - 300}ms cubic-bezier(.12, .7, .14, 1)`;
  turn.style.transform = `rotate(${rest}deg)`;
  fateTimer = setTimeout(land, left);
}

// A card over any screen for each new change of points.
function popUp({ state, content }) {
  const entry = state.log.at(-1);
  const id = entry?.id ?? 0;
  const first = shownLog === null;
  if (!first && entry && id > shownLog && serverNow() - entry.at < 15_000) {
    const deltas = [...new Set(entry.changes.map((c) => c.delta))];
    const people = entry.changes.map((c) => byId(state, c.player)).filter(Boolean);
    if (people.length) {
      const single = people.length === 1;
      const victim = entry.from === 'punish' && byId(state, entry.target);
      const head = deltas.length === 1 ? `${deltas[0] > 0 ? '+' : ''}${deltas[0]}` : 'Points!';
      const text = `${single ? esc(people[0].name) : ''}${single && entry.why ? '<br>' : ''}${esc(entry.why)}`;
      if (victim) pop.innerHTML = `<div>${face(content, people[0], 92, 6)}<p>${esc(people[0].name)}<br>punishes ${esc(victim.name)}</p><b class="num">${esc(entry.why)}</b>${face(content, victim, 92, 6)}</div>`;
      // The wheel says who paid for the spin, and the podium who won.
      else if (!['wheel', 'quiz'].includes(entry.from)) pop.innerHTML = `<div>${people.map((p) => face(content, p, single ? 92 : 68, 6)).join('')}<b class="num" style="color:${deltas[0] > 0 ? '#1b6b2f' : '#b3261e'}">${head}</b><p>${text}</p></div>`;
      clearTimeout(popTimer);
      popTimer = setTimeout(() => { pop.innerHTML = ''; }, 5000);
    }
  } else if (id !== shownLog && id < (shownLog ?? 0)) pop.innerHTML = '';
  shownLog = id;
}

// What the audience is looking at. A pop-up never outlives it.
const scene = ({ state: s }) => JSON.stringify([s.screen, s.quiz?.index, s.quiz?.at, s.quiz?.over, s.jeopardy?.open, s.wheel?.id]);
let sceneShown = null;

const DRAW = { scores, jeopardy, quiz };
let shown = null;
function draw(snapshot) {
  snap = snapshot;
  const { state } = snapshot;
  if (state.screen === 'race') { shown = null; drawRace(snapshot); }
  else if (state.screen === 'wheel') { shown = null; drawWheel(snapshot); }
  else {
    const html = DRAW[state.screen](snapshot);
    // A new block only drops in once, so its class is not a reason to redraw.
    const key = html.replaceAll(' new"', '"');
    if (key !== shown) { screen.innerHTML = html; shown = key; }
    tickQuiz();
  }
  if (scene(snapshot) !== sceneShown) { pop.innerHTML = ''; sceneShown = scene(snapshot); }
  pop.className = state.screen;
  popUp(snapshot);
  if (state.screen === 'scores' || !lastPoints) lastPoints = Object.fromEntries(state.players.map((p) => [p.id, p.points]));
}

connect('/api/stream', {
  // After a restart the site is briefly empty until a control panel puts the
  // game back. Keep showing the game meanwhile.
  onUpdate(s) { if (!(s.restorable && snap && !s.state.players.length && snap.state.players.length)) draw(s); },
  onLink(up) { document.getElementById('lost').hidden = up; },
});
keepAwake();
