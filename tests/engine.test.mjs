import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, rollForOrder, takeTurn, chooseBusiness, timeExpired, currentPlayer, standings, revealAnswer, judge, cardById, startTieBreak, revealTie, settleTie } from '../js/engine.js';
import { CARDS } from '../js/cards.js';
import { BOARD } from '../js/content.js';

const two = () => newGame([{ name: 'Aina', token: 'container' }, { name: 'Ben', token: 'tanker' }]);
const three = () => newGame([{ name: 'A', token: 'container' }, { name: 'B', token: 'tanker' }, { name: 'C', token: 'bulk' }]);
const started = (g = two()) => rollForOrder(rollForOrder(g, 'p1', 6), 'p2', 2);

test('board has 30 spaces with confirmed spaces in place', () => {
  assert.equal(BOARD.length, 30);
  assert.equal(BOARD[0].type, 'start');
  assert.ok(BOARD.every((b) => b.type));
  assert.equal(BOARD[4].difficulty, 'Recall'); assert.equal(BOARD[4].topic, 'Implied Duties');
  assert.equal(BOARD[23].type, 'legal'); assert.equal(BOARD[28].type, 'prep');
  assert.deepEqual(BOARD.filter((b) => b.type === 'event').map((b) => b.n), [6, 12, 17, 21, 25]);
  assert.equal(BOARD[29].type, 'finish');
  for (const n of [3, 14]) assert.equal(BOARD[n - 1].type, 'business');
  for (const n of [9, 23]) assert.equal(BOARD[n - 1].type, 'port');
  assert.equal(BOARD[10].twist, 'landmark');
  assert.equal(BOARD[15].twist, 'cargo');
  assert.equal(BOARD[17].twist, 'charter');
});

test('setup: 2–6 players, names, unique tokens, RM10,000 each', () => {
  assert.throws(() => newGame([{ name: 'A', token: 'container' }]));
  assert.throws(() => newGame([{ name: 'A', token: 'container' }, { name: 'B', token: 'container' }]));
  assert.throws(() => newGame([{ name: '', token: 'container' }, { name: 'B', token: 'tanker' }]));
  const g = two();
  assert.deepEqual(g.players.map((p) => p.capital), [10000, 10000]);
  assert.deepEqual(g.players.map((p) => p.pos), [1, 1]);
});

test('starting order: highest roll starts, then seating order', () => {
  let g = three();
  g = rollForOrder(g, 'p1', 2); g = rollForOrder(g, 'p2', 5); g = rollForOrder(g, 'p3', 3);
  assert.equal(g.phase, 'play');
  assert.deepEqual(g.order, ['p2', 'p3', 'p1']);
});

test('starting order: only tied highest players roll again', () => {
  let g = three();
  g = rollForOrder(g, 'p1', 6); g = rollForOrder(g, 'p2', 6); g = rollForOrder(g, 'p3', 1);
  assert.equal(g.phase, 'order');
  assert.deepEqual(g.orderRoll.contenders, ['p1', 'p2']);
  assert.throws(() => rollForOrder(g, 'p3', 6));
  g = rollForOrder(g, 'p1', 2); g = rollForOrder(g, 'p2', 4);
  assert.deepEqual(g.order, ['p2', 'p3', 'p1']);
});

test('movement and turn order', () => {
  let g = started();
  assert.equal(currentPlayer(g).id, 'p1');
  g = takeTurn(g, 5); // 1 -> 6 (event, not active yet)
  assert.equal(g.players[0].pos, 6);
  assert.equal(currentPlayer(g).id, 'p2');
});

test('business opportunity: pay and track, turn waits for a choice', () => {
  let g = started();
  g = takeTurn(g, 2); // p1 -> space 3
  assert.equal(g.pending.kind, 'business');
  assert.throws(() => takeTurn(g, 3));
  g = chooseBusiness(g, 'insurance');
  assert.equal(g.players[0].capital, 8500);
  assert.equal(g.players[0].insurance, 1);
  assert.equal(currentPlayer(g).id, 'p2');
  g = takeTurn(g, 2); // p2 -> 3
  g = chooseBusiness(g, 'maintenance');
  assert.equal(g.players[1].capital, 9000);
  assert.equal(g.players[1].maintenance, 1);
});

test('FINISH: stop at 30, RM3,000 once, no more turns, game ends when all finish', () => {
  let g = started();
  g.players[0].pos = 27; g.players[1].pos = 28;
  g = takeTurn(g, 6); // p1 overshoots -> 30
  assert.equal(g.players[0].pos, 30);
  assert.equal(g.players[0].capital, 13000);
  assert.equal(currentPlayer(g).id, 'p2');
  g = takeTurn(g, 1); // p2 29
  assert.equal(currentPlayer(g).id, 'p2'); // p1 skipped
  g = takeTurn(g, 5);
  assert.equal(g.phase, 'over');
  assert.equal(g.players[1].capital, 13000);
  assert.equal(g.results.winner, null); // tie -> Analysis tie-breaker
  assert.deepEqual(g.results.tieBreak, ['p1', 'p2']);
});

test('time limit completes the current round', () => {
  let g = rollForOrder(rollForOrder(rollForOrder(three(), 'p1', 6), 'p2', 2), 'p3', 1);
  // order p1, p2, p3
  g = takeTurn(g, 5);
  g = timeExpired(g);
  assert.equal(g.phase, 'play');
  g = takeTurn(g, 5);
  g = takeTurn(g, 5);
  assert.equal(g.phase, 'over');
  assert.ok(g.players.every((p) => p.turns === 1));
});

test('time up between rounds ends at once', () => {
  let g = started();
  g = timeExpired(g);
  assert.equal(g.phase, 'over');
});

test('standings: finished above unfinished, then capital; bankrupt cannot win', () => {
  const s = { players: [
    { id: 'a', name: 'A', capital: 20000, finished: false, bankrupt: false },
    { id: 'b', name: 'B', capital: 9000, finished: true, bankrupt: false },
    { id: 'c', name: 'C', capital: 50000, finished: true, bankrupt: true },
  ] };
  const r = standings(s);
  assert.equal(r.winner, 'b');
  assert.deepEqual(r.rows.map((x) => x.id), ['b', 'a', 'c']);
});

test('cards: 40 cards, 15/15/10, every card has a topic and all question pools exist', () => {
  assert.equal(CARDS.length, 40);
  const n = (d) => CARDS.filter((c) => c.difficulty === d).length;
  assert.deepEqual([n('Recall'), n('Application'), n('Analysis')], [15, 15, 10]);
  assert.ok(CARDS.every((c) => ['Charter Party', 'Implied Duties', 'Limitation Clause'].includes(c.topic)));
});

const at = (g, pos) => { g = JSON.parse(JSON.stringify(g)); g.players[0].pos = pos; return g; };
const zero = () => 0;

test('challenge space: draws matching card, Game Master must reveal, then money applies', () => {
  let g = at(started(), 1);
  g = takeTurn(g, 1, zero); // space 2: Recall, Charter Party
  const card = cardById(g.pending.card);
  assert.equal(card.difficulty, 'Recall'); assert.equal(card.topic, 'Charter Party');
  assert.throws(() => judge(g, true));
  g = judge(revealAnswer(g), true);
  assert.equal(g.players[0].capital, 10500);
  assert.equal(currentPlayer(g).id, 'p2');
});

test('wrong answers cost the difficulty penalty', () => {
  let g = at(started(), 7);
  g = takeTurn(g, 6, zero); // space 13: Analysis, Implied Duties
  assert.equal(cardById(g.pending.card).difficulty, 'Analysis');
  g = judge(revealAnswer(g), false);
  assert.equal(g.players[0].capital, 8000);
});

test('Any topic draws across topics; Limitation Clause Recall deck reshuffles its one card', () => {
  let g = at(started(), 4);
  g = takeTurn(g, 6, zero); // space 10: Recall LC
  assert.equal(g.pending.card, 'R12');
  g = judge(revealAnswer(g), true);
  g = at(g, 4); g.turn = 0;
  g = takeTurn(g, 6, zero);
  assert.equal(g.pending.card, 'R12');
});

test('Port Checkpoint: RM500 fee, Recall question, +RM1,000 if correct, no normal Recall money', () => {
  let g = at(started(), 7);
  g = takeTurn(g, 2, zero);
  assert.equal(g.players[0].capital, 9500);
  assert.equal(cardById(g.pending.card).difficulty, 'Recall');
  let ok = judge(revealAnswer(g), true);
  assert.equal(ok.players[0].capital, 10500);
  let bad = judge(revealAnswer(g), false);
  assert.equal(bad.players[0].capital, 9500);
});

test('Ship Inspection (space 5) pays Vessel Maintenance once when correct', () => {
  let g = at(started(), 1);
  g.players[0].maintenance = 1;
  g = takeTurn(g, 4, zero);
  assert.equal(cardById(g.pending.card).topic, 'Implied Duties');
  g = judge(revealAnswer(g), true);
  assert.equal(g.players[0].capital, 10000 + 500 + 2000);
  assert.equal(g.players[0].maintenance, 0);
});

test('distress: recovery question, then pay; bankrupt if still short', () => {
  let g = at(started(), 7);
  g.players[0].capital = 1000;
  g = takeTurn(g, 6, zero); // Analysis, wrong costs 2,000
  g = judge(revealAnswer(g), false);
  assert.equal(g.pending.context, 'recovery');
  assert.equal(g.players[0].capital, 1000);
  const saved = judge(revealAnswer(g), true); // +2,000 then pay 2,000
  assert.equal(saved.players[0].capital, 1000);
  assert.equal(saved.players[0].bankrupt, false);
  assert.equal(saved.players[0].recoveryUsed, true);
  const lost = judge(revealAnswer(g), false);
  assert.equal(lost.players[0].bankrupt, true);
  assert.equal(lost.players[0].capital, 1000); // never negative
});

test('distress after recovery is used means bankruptcy', () => {
  let g = at(started(), 7);
  g.players[0].capital = 1000; g.players[0].recoveryUsed = true;
  g = takeTurn(g, 6, zero);
  g = judge(revealAnswer(g), false);
  assert.equal(g.players[0].bankrupt, true);
  assert.equal(currentPlayer(g).id, 'p2');
});

test('tie-breaker: Game Master names the winner after an Analysis card', () => {
  let g = started();
  g.players[0].pos = 27; g.players[1].pos = 27;
  g = takeTurn(g, 6); g = takeTurn(g, 6);
  assert.deepEqual(g.results.tieBreak, ['p1', 'p2']);
  g = startTieBreak(g, zero);
  assert.equal(cardById(g.tieCard).difficulty, 'Analysis');
  assert.throws(() => settleTie(g, 'p2'));
  g = settleTie(revealTie(g), 'p2');
  assert.equal(g.results.winner, 'p2');
  assert.equal(g.results.rows[0].id, 'p2');
});

test('twist spaces: normal Analysis challenge with its topic, then the twist activates on landing only', () => {
  const want = { 11: 'Any', 16: 'Limitation Clause', 18: 'Charter Party' };
  for (const [n, topic] of Object.entries(want)) {
    assert.equal(BOARD[n - 1].type, 'twist'); assert.equal(BOARD[n - 1].difficulty, 'Analysis'); assert.equal(BOARD[n - 1].topic, topic);
  }
  let g = at(started(), 12);
  g = takeTurn(g, 4, zero); // land on 16
  const c = cardById(g.pending.card);
  assert.equal(c.difficulty, 'Analysis'); assert.equal(c.topic, 'Limitation Clause');
  g = judge(revealAnswer(g), true);
  assert.equal(g.players[0].capital, 12500);
  assert.ok(g.log.some((l) => l.text.startsWith('Cargo Claim Twist Card activates')));
  let h = at(started(), 10);
  h = takeTurn(h, 3, zero); // pass 11, land on 13 (no twist)
  h = judge(revealAnswer(h), true);
  assert.ok(!h.log.some((l) => l.text.includes('Twist Card activates')));
});

test('no card has a case assigned until the group verifies it', () => {
  assert.ok(CARDS.every((c) => c.authority.cases.length === 0 && c.authority.status === 'pending'));
});
