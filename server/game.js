// The rules. Every change to the game goes through `control` (the organiser)
// or `play` (a player's phone). Both take the state and return a new one, or
// throw a GameError that says why not.
import { randomInt } from 'node:crypto';

export class GameError extends Error {}
export const SCREENS = ['scores', 'race', 'jeopardy', 'quiz', 'wheel'];
export const SPIN_MS = 5200;
const LOG_LENGTH = 40;
const NAME_LENGTH = 12;

export function createState() {
  return { rev: 0, changedAt: 0, nextId: 1, screen: 'scores', players: [], log: [], race: null, jeopardy: null, quiz: null, wheel: null };
}

// A saved game, checked enough that a damaged one is refused.
export function reconcile(saved, content) {
  if (!saved || typeof saved !== 'object' || !Array.isArray(saved.players) || !Array.isArray(saved.log)) throw new GameError('That is not a saved game.');
  const state = { ...createState(), ...structuredClone(saved) };
  if (!SCREENS.includes(state.screen)) state.screen = 'scores';
  const known = new Set(content.avatars.map((a) => a.id));
  state.players = state.players.filter((p) => known.has(p.avatar)).map((p) => ({ ...p, owes: Array.isArray(p.owes) ? p.owes : [] }));
  if (state.quiz && (!state.quiz.totals || !content.quiz.questions[state.quiz.index])) state.quiz = null;
  return state;
}

const find = (state, id) => {
  const player = state.players.find((p) => p.id === id);
  if (!player) throw new GameError('That player is not in the game.');
  return player;
};
const knightExists = (content, id) => content.race.knights.some((k) => k.id === id);
const slot = (c, q) => `${c}-${q}`;
const question = (content, c, q) => {
  const found = content.jeopardy.categories[c]?.questions[q];
  if (!found?.q) throw new GameError('There is no question there.');
  return found;
};

// Points never go below 0, so the log keeps what really changed. That is what
// Undo puts back.
function give(state, changes, why, now, from = null, more = {}) {
  const real = [];
  for (const [id, delta] of changes) {
    const player = find(state, id);
    const next = Math.max(0, Math.min(99, player.points + delta));
    if (next !== player.points) real.push({ player: id, delta: next - player.points });
    player.points = next;
  }
  if (!real.length) return;
  state.log.push({ id: state.nextId++, at: now, why: String(why ?? '').slice(0, 40), from, changes: real, ...more });
  state.log = state.log.slice(-LOG_LENGTH);
}

export const rightBets = ({ race }, id) => ['first', 'last'].filter((round) => race.bets[round][id] === race.winner).length;

// What a player has to do. `by` is who paid for it, or null for the organiser.
function owe(state, target, by, { name, text, again = false }) {
  const id = state.nextId++;
  find(state, target).owes.push({ id, by, name, text, again });
  return id;
}

// Those who play Jeopardy and the quiz. Whoever runs them, or is the subject
// of the questions, sits out but keeps their points and everything else.
const playing = ({ players }) => players.filter((p) => !p.sits);

const joinSmallerTeam = ({ jeopardy: j }, id) => {
  const count = [0, 1].map((t) => Object.values(j.teams).filter((x) => x === t).length);
  j.teams[id] = count[0] <= count[1] ? 0 : 1;
};

// Everyone's place in the quiz. People level on points share a place, and
// someone with no points has none.
function quizPlaces(state) {
  const { quiz } = state;
  const players = playing(state);
  const total = (p) => quiz.totals[p.id] ?? 0;
  return Object.fromEntries(players.filter(total).map((p) => [p.id, 1 + players.filter((x) => total(x) > total(p)).length]));
}

// Where the wheel stops: evenly, unless some slices have a `chance`.
function stopAt(wheel, pick) {
  const set = wheel.filter((w) => w.chance !== undefined);
  if (!set.length) return pick(wheel.length);
  const rest = (100 - set.reduce((sum, w) => sum + w.chance, 0)) / (wheel.length - set.length || 1);
  let left = pick(10_000) / 100;
  const at = wheel.findIndex((w) => (left -= w.chance ?? rest) < 0);
  return at < 0 ? wheel.length - 1 : at;
}

function spin(state, target, by, content, now, pick) {
  if (state.wheel && now - state.wheel.at < SPIN_MS) throw new GameError('The wheel is already spinning.');
  const result = stopAt(content.wheel, pick);
  const id = owe(state, target, by, content.wheel[result]);
  state.wheel = { id, player: target, by, result, at: now };
  state.screen = 'wheel';
  return id;
}

function done(state, player, id) {
  const owes = player.owes.filter((o) => o.id !== id);
  if (owes.length === player.owes.length) throw new GameError('That one is already done.');
  player.owes = owes;
}

function closeBets(state) {
  const { race } = state;
  race.phase = race.phase === 'first' ? 'running' : 'finalRun';
}

const CONTROL = {
  screen(s, { screen }) {
    if (!SCREENS.includes(screen)) throw new GameError('There is no such screen.');
    s.screen = screen;
  },
  points(s, { player, delta, why }, { now }) {
    if (!Number.isInteger(delta) || Math.abs(delta) > 10) throw new GameError('That is not a number of points.');
    give(s, [[player, delta]], why, now);
  },
  done(s, { player, owe: id }) {
    done(s, find(s, player), id);
  },
  undo(s) {
    const entry = s.log.pop();
    if (!entry) throw new GameError('There is nothing to undo.');
    for (const { player, delta } of entry.changes) {
      const p = s.players.find((x) => x.id === player);
      if (p) p.points = Math.max(0, p.points - delta);
    }
    // Taking back a punishment calls it off too.
    if (entry.owe) for (const p of s.players) p.owes = p.owes.filter((o) => o.id !== entry.owe);
    if (entry.owe && s.wheel?.id === entry.owe) s.wheel = null;
    if (entry.from === 'race' && s.race) s.race.awarded = false;
    if (entry.from === 'jeopardy' && s.jeopardy) s.jeopardy.awarded = false;
    if (entry.from === 'quiz' && s.quiz) s.quiz.over = false;
  },
  'player.sits'(s, { player }) {
    const p = find(s, player);
    p.sits = !p.sits;
    if (!s.jeopardy) return;
    if (p.sits) delete s.jeopardy.teams[player];
    else joinSmallerTeam(s, player);
  },
  'player.remove'(s, { player }) {
    find(s, player);
    s.players = s.players.filter((p) => p.id !== player);
    if (s.wheel?.player === player) s.wheel = null;
    if (s.jeopardy) delete s.jeopardy.teams[player];
  },
  'game.reset'(s, _, { content }) {
    Object.assign(s, { ...createState(), rev: s.rev, nextId: s.nextId, players: s.players.map((p) => ({ ...p, points: content.startPoints, owes: [] })) });
  },

  'race.start'(s, _, { content }) {
    s.race = { phase: 'first', at: Object.fromEntries(content.race.knights.map((k) => [k.id, 0])), bets: { first: {}, last: {} }, winner: null, awarded: false };
    s.screen = 'race';
  },
  'race.close'(s) {
    if (!s.race || !['first', 'last'].includes(s.race.phase)) throw new GameError('Bets are not open.');
    closeBets(s);
  },
  'race.move'(s, _, { content, pick }) {
    const { race } = s;
    if (!race || !['running', 'finalRun'].includes(race.phase)) throw new GameError('Close the bets first.');
    const { knights, finish, halfway } = content.race;
    const knight = knights[pick(knights.length)].id;
    race.at[knight] += 1;
    race.moved = knight;
    if (race.at[knight] >= finish) Object.assign(race, { phase: 'finished', winner: knight });
    else if (race.phase === 'running' && race.at[knight] >= halfway) race.phase = 'last';
  },
  'race.award'(s, _, { now }) {
    const { race } = s;
    if (race?.phase !== 'finished') throw new GameError('The race is not over yet.');
    if (race.awarded) throw new GameError('The points for this race have been given.');
    give(s, s.players.map((p) => [p.id, rightBets(s, p.id)]), 'Right bets', now, 'race');
    race.awarded = true;
  },

  'jeopardy.start'(s, _, { pick }) {
    const order = playing(s);
    if (order.length < 2) throw new GameError('Jeopardy needs at least two people playing.');
    for (let i = order.length - 1; i > 0; i--) {
      const j = pick(i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    s.jeopardy = { teams: Object.fromEntries(order.map((p, i) => [p.id, i % 2])), scores: [0, 0], used: [], open: null, turn: 0, hints: [true, true], awarded: false };
    s.screen = 'jeopardy';
  },
  'jeopardy.swap'(s, { player }) {
    const j = needJeopardy(s);
    if (!(player in j.teams)) throw new GameError('That player is sitting out.');
    j.teams[player] = j.teams[player] === 0 ? 1 : 0;
  },
  'jeopardy.open'(s, { c, q }, { content }) {
    const j = needJeopardy(s);
    question(content, c, q);
    if (j.used.includes(slot(c, q))) throw new GameError('That question has been used.');
    j.open = { c, q, shown: false };
    s.screen = 'jeopardy';
  },
  'jeopardy.reveal'(s) {
    const j = needJeopardy(s);
    if (!j.open) throw new GameError('No question is open.');
    j.open.shown = true;
  },
  'jeopardy.back'(s) {
    needJeopardy(s).open = null;
  },
  // The team that got it right scores and picks next. With no team, the pick
  // passes to the other side.
  'jeopardy.score'(s, { team, double = false }) {
    const j = needJeopardy(s);
    if (!j.open) throw new GameError('No question is open.');
    if (![0, 1, null].includes(team)) throw new GameError('There are only two teams.');
    if (team === null) j.turn = 1 - j.turn;
    else {
      j.scores[team] += (j.open.q + 1) * 100 * (double ? 2 : 1);
      j.turn = team;
    }
    j.used.push(slot(j.open.c, j.open.q));
    j.open = null;
  },
  'jeopardy.adjust'(s, { team, by }) {
    const j = needJeopardy(s);
    if (![0, 1].includes(team) || ![100, -100].includes(by)) throw new GameError('That is not a score.');
    j.scores[team] += by;
  },
  'jeopardy.hint'(s, { team }) {
    const j = needJeopardy(s);
    if (![0, 1].includes(team)) throw new GameError('There are only two teams.');
    j.hints[team] = !j.hints[team];
  },
  'jeopardy.award'(s, _, { content, now }) {
    const j = needJeopardy(s);
    if (j.awarded) throw new GameError('The points for this game have been given.');
    if (j.scores[0] === j.scores[1]) throw new GameError('It is a tie, so there is no winning team.');
    const winner = j.scores[0] > j.scores[1] ? 0 : 1;
    give(s, s.players.filter((p) => j.teams[p.id] === winner).map((p) => [p.id, content.jeopardy.winnersGet]), 'Won Jeopardy', now, 'jeopardy');
    j.awarded = true;
    j.open = null;
  },

  // Questions add up until the quiz is finished. Opening another before the
  // answer is shown drops the one that was open, unscored.
  'quiz.open'(s, { index }, { content, now }) {
    if (!content.quiz.questions[index]) throw new GameError('There is no such question.');
    const going = s.quiz && !s.quiz.over ? s.quiz : { totals: {}, asked: [] };
    if (going.asked.includes(index)) throw new GameError('That question has been asked.');
    s.quiz = { index, at: now, shown: false, answers: {}, gains: {}, totals: going.totals, asked: going.asked, over: false };
    s.screen = 'quiz';
  },
  'quiz.show'(s, _, { content }) {
    const { quiz } = s;
    if (!quiz) throw new GameError('No question is open.');
    if (quiz.shown) throw new GameError('The answer is already up.');
    const right = content.quiz.questions[quiz.index].answer - 1;
    for (const [id, { option, ms }] of Object.entries(quiz.answers)) {
      if (option !== right) continue;
      quiz.gains[id] = 10 * Math.round(Math.max(500, 1000 - (500 * ms) / (content.quiz.seconds * 1000)) / 10);
      quiz.totals[id] = (quiz.totals[id] ?? 0) + quiz.gains[id];
    }
    quiz.shown = true;
    quiz.asked.push(quiz.index);
  },
  'quiz.finish'(s, _, { content, now }) {
    const { quiz } = s;
    if (!quiz?.shown) throw new GameError('Show the answer first.');
    if (quiz.over) throw new GameError('The points for this quiz have been given.');
    const { prizes } = content.quiz;
    give(s, Object.entries(quizPlaces(s)).filter(([, place]) => prizes[place - 1]).map(([id, place]) => [id, prizes[place - 1]]), 'Quiz podium', now, 'quiz');
    quiz.over = true;
  },
  'quiz.reset'(s) {
    s.quiz = null;
  },

  'wheel.spin'(s, { player }, { content, now, pick }) {
    spin(s, player, null, content, now, pick);
  },
};

function needJeopardy(s) {
  if (!s.jeopardy) throw new GameError('Start Jeopardy first.');
  return s.jeopardy;
}

const mine = (s, device) => {
  const player = s.players.find((p) => p.device === device);
  if (!player) throw new GameError('Join the party first.');
  return player;
};

const PLAY = {
  join(s, { name, avatar }, { content, device }) {
    const clean = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_LENGTH);
    if (!clean) throw new GameError('Type your name first.');
    if (!content.avatars.some((a) => a.id === avatar)) throw new GameError('Pick a face first.');
    const me = s.players.find((p) => p.device === device);
    if (s.players.some((p) => p !== me && p.avatar === avatar)) throw new GameError('Someone just took that face. Pick another.');
    if (s.players.some((p) => p !== me && p.name.toLowerCase() === clean.toLowerCase())) throw new GameError('Someone already has that name.');
    if (me) Object.assign(me, { name: clean, avatar });
    else {
      const id = `p${s.nextId++}`;
      s.players.push({ id, device, name: clean, avatar, points: content.startPoints, owes: [] });
      if (s.jeopardy) joinSmallerTeam(s, id);
    }
  },
  bet(s, { knight }, { content, device }) {
    const me = mine(s, device);
    if (!knightExists(content, knight)) throw new GameError('There is no such knight.');
    if (!s.race || !['first', 'last'].includes(s.race.phase)) throw new GameError('Bets are closed.');
    s.race.bets[s.race.phase][me.id] = knight;
  },
  answer(s, { option }, { content, device, now }) {
    const me = mine(s, device);
    const { quiz } = s;
    if (me.sits) throw new GameError('You are sitting this one out.');
    if (!quiz || quiz.shown) throw new GameError('Too late, that one is over.');
    if (now - quiz.at > content.quiz.seconds * 1000 + 1000) throw new GameError('Time is up.');
    if (!Number.isInteger(option) || !content.quiz.questions[quiz.index].options[option]) throw new GameError('That is not one of the answers.');
    if (me.id in quiz.answers) throw new GameError('Your answer is locked in.');
    quiz.answers[me.id] = { option, ms: Math.max(0, now - quiz.at) };
  },
  // `item` is a punishment's place in the content, or 'wheel'.
  punish(s, { target, item }, { content, device, now, pick }) {
    const me = mine(s, device);
    const victim = find(s, target);
    if (victim === me) throw new GameError('Pick someone else.');
    const wheel = item === 'wheel';
    const punishment = wheel ? { name: 'the wheel', cost: content.wheelCost } : Number.isInteger(item) ? content.punishments[item] : null;
    if (!punishment) throw new GameError('There is no such punishment.');
    if (me.points < punishment.cost) throw new GameError(`That costs ${punishment.cost} points. You have ${me.points}.`);
    if (wheel && !['scores', 'wheel'].includes(s.screen)) throw new GameError('The wheel has to wait until this game is over.');
    const id = wheel ? spin(s, target, me.id, content, now, pick) : owe(s, target, me.id, punishment);
    give(s, [[me.id, -punishment.cost]], punishment.name, now, wheel ? 'wheel' : 'punish', { target, owe: id });
  },
  done(s, { owe: id }, { device }) {
    done(s, mine(s, device), id);
  },
  // Betrayal: the same player spins again, for nothing.
  respin(s, { owe: id }, { content, device, now, pick }) {
    const me = mine(s, device);
    const last = me.owes.find((o) => o.id === id);
    if (!last?.again) throw new GameError('You cannot spin that one again.');
    if (!['scores', 'wheel'].includes(s.screen)) throw new GameError('Wait until this game is over.');
    spin(s, me.id, last.by, content, now, pick);
    done(s, me, id);
  },
};

function run(table, state, action, context) {
  if (!action || typeof action.type !== 'string' || !Object.hasOwn(table, action.type)) throw new GameError('There is no such move.');
  const next = structuredClone(state);
  table[action.type](next, action, { pick: randomInt, ...context });
  next.rev += 1;
  next.changedAt = Math.max(context.now, state.changedAt + 1);
  return next;
}
export const control = (state, action, context) => run(CONTROL, state, action, context);
export const play = (state, action, context) => run(PLAY, state, action, context);

// What anyone who opens the site may see. Device ids, and any question or
// answer that has not been shown yet, stay out of it.
export function publicView(state, content) {
  const { jeopardy: j, quiz } = state;
  const view = { ...state, players: state.players.map(({ device, ...p }) => p), log: state.log.slice(-8) };
  if (state.race) view.right = state.race.winner ? Object.fromEntries(state.players.map((p) => [p.id, rightBets(state, p.id)])) : null;
  if (j?.open) {
    const { q, a } = question(content, j.open.c, j.open.q);
    view.jeopardy = { ...j, open: { ...j.open, text: q, answer: j.open.shown ? a : null } };
  }
  if (quiz) {
    const { q, options, answer } = content.quiz.questions[quiz.index];
    // Until the answer is shown, screens learn who has answered, not what.
    view.quiz = { ...quiz, text: q, options, right: quiz.shown ? answer - 1 : null, answers: quiz.shown ? Object.fromEntries(Object.entries(quiz.answers).map(([id, a]) => [id, a.option])) : {}, answered: Object.keys(quiz.answers), places: quizPlaces(state) };
  }
  return view;
}

export function publicContent(content) {
  const { quiz, jeopardy, ...rest } = content;
  return {
    ...rest,
    wheel: rest.wheel.map(({ chance, ...slice }) => slice),
    quiz: { seconds: quiz.seconds, prizes: quiz.prizes },
    jeopardy: { winnersGet: jeopardy.winnersGet, categories: jeopardy.categories.map((c) => ({ name: c.name, has: c.questions.map((x) => Boolean(x.q)) })) },
  };
}
