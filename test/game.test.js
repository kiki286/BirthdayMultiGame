import assert from 'node:assert/strict';
import { test } from 'node:test';
import real from '../content.js';
import { control, createState, play, publicContent, publicView, reconcile } from '../server/game.js';

// Everyone starts on 0 here, which keeps the sums plain.
// The wheel is even too, so a test can say where it stops.
const content = { ...real, startPoints: 0, wheel: real.wheel.map(({ chance, ...w }) => w) };
const dev = (n) => String(n).padStart(32, '0');
const faces = content.avatars.map((a) => a.id);
let clock = 1000;
const ctx = (extra = {}) => ({ content, now: (clock += 10_000), ...extra });
const party = (n = 7) => {
  let s = createState();
  for (let i = 0; i < n; i++) s = play(s, { type: 'join', name: `P${i}`, avatar: faces[i] }, ctx({ device: dev(i) }));
  return s;
};
const pts = (s) => s.players.map((p) => p.points);

test('a face and a name can only be taken once, and rejoining keeps points', () => {
  let s = party(2);
  assert.throws(() => play(s, { type: 'join', name: 'New', avatar: faces[0] }, ctx({ device: dev(9) })), /took that face/);
  assert.throws(() => play(s, { type: 'join', name: 'p0', avatar: faces[5] }, ctx({ device: dev(9) })), /that name/);
  s = control(s, { type: 'points', player: s.players[0].id, delta: 2 }, ctx());
  s = play(s, { type: 'join', name: 'Renamed', avatar: faces[4] }, ctx({ device: dev(0) }));
  assert.equal(s.players.length, 2);
  assert.deepEqual([s.players[0].name, s.players[0].points], ['Renamed', 2]);
});

test('points stop at 0, undo puts back what changed, and a reset gives the starting points', () => {
  let s = party(1);
  const player = s.players[0].id;
  s = control(s, { type: 'points', player, delta: 4 }, ctx());
  s = control(s, { type: 'points', player, delta: -9 }, ctx());
  assert.deepEqual(pts(s), [0]);
  s = control(s, { type: 'undo' }, ctx());
  assert.deepEqual(pts(s), [4]);
  s = control(s, { type: 'game.reset' }, { ...ctx(), content: real });
  assert.deepEqual(pts(s), [1]);
  assert.equal(play(createState(), { type: 'join', name: 'A', avatar: faces[0] }, { ...ctx({ device: dev(0) }), content: real }).players[0].points, 1);
});

test('the race: two rounds of bets, a point for each right one, given once', () => {
  let s = party(3);
  const [a, b, c] = s.players.map((p) => p.id);
  const bet = (i, knight) => { s = play(s, { type: 'bet', knight }, ctx({ device: dev(i) })); };
  const move = (i) => { s = control(s, { type: 'race.move' }, ctx({ pick: () => i })); };
  s = control(s, { type: 'race.start' }, ctx());
  assert.throws(() => move(0), /Close the bets/);
  bet(0, 'loin'); bet(1, 'age'); bet(1, 'render');
  s = control(s, { type: 'race.close' }, ctx());
  assert.throws(() => bet(2, 'loin'), /closed/);
  for (let i = 0; i < 4; i++) move(0);
  assert.equal(s.race.phase, 'last');
  bet(0, 'loin'); bet(1, 'loin'); bet(2, 'age');
  s = control(s, { type: 'race.close' }, ctx());
  for (let i = 0; i < 4; i++) move(0);
  assert.equal(s.race.winner, 'loin');
  s = control(s, { type: 'race.award' }, ctx());
  assert.deepEqual(pts(s), [2, 1, 0]);
  assert.throws(() => control(s, { type: 'race.award' }, ctx()), /have been given/);
  s = control(s, { type: 'undo' }, ctx());
  assert.deepEqual(pts(s), [0, 0, 0]);
  s = control(s, { type: 'race.award' }, ctx());
  assert.deepEqual([a, b, c].length, 3);
  assert.deepEqual(pts(s), [2, 1, 0]);
});

test('Jeopardy: seven split four and three, and the winning team gets 3 each', () => {
  let s = control(party(7), { type: 'jeopardy.start' }, ctx());
  const sizes = [0, 1].map((t) => Object.values(s.jeopardy.teams).filter((x) => x === t).length).sort();
  assert.deepEqual(sizes, [3, 4]);
  assert.throws(() => control(s, { type: 'jeopardy.award' }, ctx()), /tie/);
  s = control(s, { type: 'jeopardy.open', c: 0, q: 1 }, ctx());
  s = control(s, { type: 'jeopardy.score', team: 1 }, ctx());
  assert.deepEqual([s.jeopardy.scores, s.jeopardy.turn], [[0, 200], 1]);
  assert.throws(() => control(s, { type: 'jeopardy.open', c: 0, q: 1 }, ctx()), /used/);
  s = control(s, { type: 'jeopardy.award' }, ctx());
  for (const p of s.players) assert.equal(p.points, s.jeopardy.teams[p.id] === 1 ? 3 : 0);
});

test('the quiz: one answer each, none after time, and faster right answers score more', () => {
  let s = control(party(4), { type: 'quiz.open', index: 0 }, ctx());
  const at = s.quiz.at;
  const right = content.quiz.questions[0].answer - 1;
  const answer = (i, option, ms) => play(s, { type: 'answer', option }, { content, now: at + ms, device: dev(i) });
  s = answer(0, right, 0);
  s = answer(1, right, 10_000);
  s = answer(2, right, 20_900);
  s = answer(3, right === 0 ? 1 : 0, 100);
  assert.throws(() => answer(3, right, 200), /locked/);
  assert.throws(() => play(party(1), { type: 'answer', option: 0 }, ctx({ device: dev(0) })), /over/);
  assert.throws(() => answer(9, right, 200), /Join/);
  assert.throws(() => play(control(s, { type: 'quiz.open', index: 0 }, { content, now: at }), { type: 'answer', option: 0 }, { content, now: at + 60_000, device: dev(0) }), /Time/);
  s = control(s, { type: 'quiz.show' }, ctx());
  assert.deepEqual(Object.values(s.quiz.totals), [1000, 750, 500]);
  assert.throws(() => control(s, { type: 'quiz.show' }, ctx()), /already/);
  assert.throws(() => control(s, { type: 'quiz.open', index: 0 }, ctx()), /been asked/);
  assert.deepEqual(pts(s), [0, 0, 0, 0]);
});

test('the quiz podium: totals carry over, then 3, 2 and 1, shared on a tie and given once', () => {
  let s = party(5);
  const round = (index, times) => {
    s = control(s, { type: 'quiz.open', index }, ctx());
    const { at } = s.quiz;
    const option = content.quiz.questions[index].answer - 1;
    times.forEach((ms, i) => { if (ms !== null) s = play(s, { type: 'answer', option }, { content, now: at + ms, device: dev(i) }); });
    s = control(s, { type: 'quiz.show' }, ctx());
  };
  round(0, [0, 4000, 8000, 12_000, null]);
  round(1, [0, 4000, 8000, 12_000, null]);
  assert.equal(s.quiz.totals[s.players[0].id], 2000);
  s = control(s, { type: 'quiz.finish' }, ctx());
  assert.deepEqual(pts(s), [3, 2, 1, 0, 0]);
  assert.throws(() => control(s, { type: 'quiz.finish' }, ctx()), /have been given/);
  s = control(s, { type: 'undo' }, ctx());
  assert.deepEqual(pts(s), [0, 0, 0, 0, 0]);
  s = control(s, { type: 'quiz.finish' }, ctx());
  assert.deepEqual(pts(s), [3, 2, 1, 0, 0]);
  // The next question starts a new quiz.
  round(2, [5000, 5000, null, 9000, null]);
  s = control(s, { type: 'quiz.finish' }, ctx());
  assert.deepEqual(pts(s), [6, 5, 1, 1, 0]);
});

test('punishing: it costs the right points, lands on the target, and can be stacked, done or undone', () => {
  let s = party(3);
  const [a, b] = s.players.map((p) => p.id);
  const punish = (i, target, item, extra) => play(s, { type: 'punish', target, item }, ctx({ device: dev(i), ...extra }));
  const at = (name) => content.punishments.findIndex((p) => p.name === name);
  assert.throws(() => punish(0, b, at('Drink')), /costs 1/);
  s = control(s, { type: 'points', player: a, delta: 4 }, ctx());
  assert.throws(() => punish(0, a, at('Drink')), /someone else/);
  assert.throws(() => punish(0, b, 99), /no such punishment/);
  s = punish(0, b, at('Drink'));
  s = punish(0, b, at('Potion'));
  assert.deepEqual([pts(s), s.players[1].owes.map((o) => o.name)], [[1, 0, 0], ['Drink', 'Potion']]);
  assert.throws(() => punish(0, b, at('Potion')), /costs 2/);
  assert.throws(() => play(s, { type: 'done', owe: s.players[1].owes[0].id }, ctx({ device: dev(0) })), /already done/);
  s = play(s, { type: 'done', owe: s.players[1].owes[0].id }, ctx({ device: dev(1) }));
  s = control(s, { type: 'undo' }, ctx());
  assert.deepEqual([pts(s), s.players[1].owes], [[3, 0, 0], []]);
});

test('the wheel: costs 3, spins for the target, again after Betrayal, and waits for games', () => {
  let s = party(2);
  const [a, b] = s.players.map((p) => p.id);
  s = control(s, { type: 'points', player: a, delta: 6 }, ctx());
  const wheel = (state, pick) => play(state, { type: 'punish', target: b, item: 'wheel' }, ctx({ device: dev(0), pick: () => pick }));
  assert.throws(() => wheel(control(s, { type: 'race.start' }, ctx()), 0), /wait/);
  const betrayal = content.wheel.findIndex((w) => w.again);
  s = wheel(s, betrayal);
  assert.deepEqual([pts(s), s.screen, s.wheel.player, s.wheel.by], [[3, 0], 'wheel', b, a]);
  s = play(s, { type: 'respin', owe: s.players[1].owes[0].id }, ctx({ device: dev(1), pick: () => 0 }));
  assert.deepEqual([pts(s), s.players[1].owes.map((o) => o.name)], [[3, 0], [content.wheel[0].name]]);
  assert.throws(() => play(s, { type: 'respin', owe: s.players[1].owes[0].id }, ctx({ device: dev(1) })), /cannot/);
  assert.deepEqual(reconcile({ ...s, players: [{ ...s.players[0], owes: 2 }] }, content).players[0].owes, []);
});

test('the wheel lands as often as the content says, and tells no screen the odds', () => {
  let s = party(2);
  const landed = {};
  const steps = 1000;
  for (let i = 0; i < steps; i++) {
    const t = control(s, { type: 'wheel.spin', player: s.players[0].id }, { ...ctx({ pick: (n) => Math.floor((i * n) / steps) }), content: real });
    const { name } = real.wheel[t.wheel.result];
    landed[name] = (landed[name] ?? 0) + 1;
  }
  assert.deepEqual(landed, { Alchemist: 225, 'Double Potion': 225, 'Court Jester': 100, Betrayal: 225, 'Centre Cup': 225 });
  assert.ok(!JSON.stringify([publicContent(real), publicView(s, real)]).includes('chance'));
});

test('people sitting out keep their points but are left out of Jeopardy and the quiz', () => {
  let s = party(7);
  const [lilli, kiki] = s.players.map((p) => p.id);
  for (const player of [lilli, kiki]) s = control(s, { type: 'player.sits', player }, ctx());
  s = control(s, { type: 'jeopardy.start' }, ctx());
  assert.equal(Object.keys(s.jeopardy.teams).length, 5);
  assert.ok(!(lilli in s.jeopardy.teams) && !(kiki in s.jeopardy.teams));
  assert.throws(() => control(s, { type: 'jeopardy.swap', player: lilli }, ctx()), /sitting out/);
  s = control(s, { type: 'jeopardy.adjust', team: 0, by: 100 }, ctx());
  s = control(s, { type: 'jeopardy.award' }, ctx());
  assert.deepEqual(pts(s).slice(0, 2), [0, 0]);
  s = control(s, { type: 'quiz.open', index: 0 }, ctx());
  assert.throws(() => play(s, { type: 'answer', option: 0 }, { content, now: s.quiz.at + 5, device: dev(0) }), /sitting/);
  s = control(s, { type: 'player.sits', player: kiki }, ctx());
  assert.equal(Object.keys(s.jeopardy.teams).length, 6);
  s = control(s, { type: 'game.reset' }, ctx());
  assert.deepEqual(s.players.map((p) => Boolean(p.sits)), [true, false, false, false, false, false, false]);
});

test('screens never receive devices, answers or unopened questions', () => {
  let s = control(party(2), { type: 'quiz.open', index: 0 }, ctx());
  s = play(s, { type: 'answer', option: 1 }, { content, now: s.quiz.at + 5, device: dev(0) });
  let view = publicView(s, content);
  assert.equal(view.quiz.right, null);
  assert.deepEqual(view.quiz.answers, {});
  assert.equal(view.quiz.answered.length, 1);
  s = control(s, { type: 'jeopardy.start' }, ctx());
  s = control(s, { type: 'jeopardy.open', c: 0, q: 3 }, ctx());
  view = publicView(s, content);
  const all = JSON.stringify([view, publicContent(content)]);
  assert.ok(!all.includes(dev(0)) && !all.includes('Lightning Lane') && !all.includes('Matilda'));
  assert.equal(publicView(control(s, { type: 'jeopardy.reveal' }, ctx()), content).jeopardy.open.answer, 'Lightning Lane');
});

test('a saved game survives the round trip', () => {
  const s = control(party(7), { type: 'race.start' }, ctx());
  assert.deepEqual(reconcile(JSON.parse(JSON.stringify(s)), content), s);
  assert.throws(() => reconcile({ hello: 1 }, content));
});

test('the content is playable', () => {
  for (const { q, options, answer } of content.quiz.questions) assert.ok(q && options.length === 4 && options[answer - 1], q);
  for (const c of content.jeopardy.categories) {
    assert.equal(c.questions.length, 4, c.name);
    for (const { q, a } of c.questions) assert.ok(q && a, `${c.name}: ${q}`);
  }
});
