import assert from 'node:assert/strict';
import { test } from 'node:test';
import content from '../content.js';
import { control, createState, play, publicContent, publicView, reconcile } from '../server/game.js';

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

test('paying resets to 0, points stop at 0, and undo puts back what changed', () => {
  let s = party(1);
  const player = s.players[0].id;
  s = control(s, { type: 'points', player, delta: 4 }, ctx());
  s = control(s, { type: 'paid', player }, ctx());
  assert.deepEqual(pts(s), [0]);
  s = control(s, { type: 'points', player, delta: -1 }, ctx());
  assert.deepEqual(pts(s), [0]);
  s = control(s, { type: 'undo' }, ctx());
  assert.deepEqual(pts(s), [4]);
});

test('the race: two rounds of bets, a point for each wrong or missing one, given once', () => {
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
  assert.deepEqual(pts(s), [0, 1, 2]);
  assert.throws(() => control(s, { type: 'race.award' }, ctx()), /have been given/);
  s = control(s, { type: 'undo' }, ctx());
  assert.deepEqual(pts(s), [0, 0, 0]);
  s = control(s, { type: 'race.award' }, ctx());
  assert.deepEqual([a, b, c].length, 3);
  assert.deepEqual(pts(s), [0, 1, 2]);
});

test('someone who joins after the first bets is not charged for missing them', () => {
  let s = control(party(1), { type: 'race.start' }, ctx());
  s = control(s, { type: 'race.close' }, ctx());
  s = play(s, { type: 'join', name: 'Late', avatar: faces[8] }, ctx({ device: dev(8) }));
  for (let i = 0; i < 4; i++) s = control(s, { type: 'race.move' }, ctx({ pick: () => 0 }));
  s = play(s, { type: 'bet', knight: 'loin' }, ctx({ device: dev(8) }));
  s = control(s, { type: 'race.close' }, ctx());
  for (let i = 0; i < 4; i++) s = control(s, { type: 'race.move' }, ctx({ pick: () => 0 }));
  s = control(s, { type: 'race.award' }, ctx());
  assert.deepEqual(pts(s), [2, 0]);
});

test('Jeopardy: seven split four and three, and the losing team gets 3 each', () => {
  let s = control(party(7), { type: 'jeopardy.start' }, ctx());
  const sizes = [0, 1].map((t) => Object.values(s.jeopardy.teams).filter((x) => x === t).length).sort();
  assert.deepEqual(sizes, [3, 4]);
  assert.throws(() => control(s, { type: 'jeopardy.award' }, ctx()), /tie/);
  s = control(s, { type: 'jeopardy.open', c: 0, q: 1 }, ctx());
  s = control(s, { type: 'jeopardy.score', team: 1 }, ctx());
  assert.deepEqual([s.jeopardy.scores, s.jeopardy.turn], [[0, 200], 1]);
  assert.throws(() => control(s, { type: 'jeopardy.open', c: 0, q: 1 }, ctx()), /used/);
  s = control(s, { type: 'jeopardy.award' }, ctx());
  for (const p of s.players) assert.equal(p.points, s.jeopardy.teams[p.id] === 0 ? 3 : 0);
});

test('the quiz: one answer each, none after time, a point if wrong', () => {
  let s = control(party(3), { type: 'quiz.open', index: 0 }, ctx());
  const at = s.quiz.at;
  s = play(s, { type: 'answer', option: 1 }, { content, now: at + 1000, device: dev(0) });
  s = play(s, { type: 'answer', option: 0 }, { content, now: at + 1000, device: dev(1) });
  assert.throws(() => play(s, { type: 'answer', option: 1 }, { content, now: at + 1000, device: dev(1) }), /locked/);
  assert.throws(() => play(s, { type: 'answer', option: 1 }, { content, now: at + 60_000, device: dev(2) }), /Time/);
  s = control(s, { type: 'quiz.show' }, ctx());
  s = control(s, { type: 'quiz.award' }, ctx());
  assert.deepEqual(pts(s), [0, 1, 1]);
});

test('the wheel: from 3 points, once until paid, again after Betrayal, not during a game', () => {
  let s = party(1);
  const player = s.players[0].id;
  const spin = (pick) => play(s, { type: 'spin' }, ctx({ device: dev(0), pick: () => pick }));
  assert.throws(() => spin(0), /need 3/);
  s = control(s, { type: 'points', player, delta: 3 }, ctx());
  assert.throws(() => { const t = control(s, { type: 'race.start' }, ctx()); play(t, { type: 'spin' }, ctx({ device: dev(0) })); }, /Wait/);
  s = spin(3);
  s = spin(0);
  assert.equal(s.wheel.result, 0);
  assert.throws(() => spin(1), /already spun/);
  s = control(s, { type: 'paid', player }, ctx());
  assert.throws(() => spin(1), /need 3/);
});

test('screens never receive devices, answers or unopened questions', () => {
  let s = control(party(2), { type: 'quiz.open', index: 0 }, ctx());
  s = play(s, { type: 'answer', option: 1 }, { content, now: s.quiz.at + 5, device: dev(0) });
  let view = publicView(s, content);
  assert.equal(view.quiz.right, null);
  assert.deepEqual(view.quiz.answers, {});
  assert.equal(view.quiz.answered.length, 1);
  s = control(s, { type: 'jeopardy.start' }, ctx());
  s = control(s, { type: 'jeopardy.open', c: 0, q: 1 }, ctx());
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
  for (const c of content.jeopardy.categories) assert.ok(c.questions.length <= 5);
});
