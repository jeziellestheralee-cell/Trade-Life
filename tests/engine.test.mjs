import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, rollForOrder, shuffleOrder, takeTurn, chooseBusiness, timeExpired, currentPlayer, standings, revealAnswer, judge, cardById, startTieBreak, revealTie, settleTie,
  resolveEvent, pickOpponent, judgeTwist, spinWheel } from '../js/engine.js';
import { CARDS, POOLS } from '../js/cards.js';
import { BOARD, EVENT_CARDS, STOP, GAPS } from '../js/content.js';

// Tests count in stops (1 START ... 30 FINISH); STOP[k] is the board space of stop k.
const stopOf = (pos) => STOP.indexOf(pos);
// Move the current player forward n stops: placed one space short of the target stop, then spin 1.
function move(g, n, rng) {
  g = JSON.parse(JSON.stringify(g));
  const p = currentPlayer(g);
  const k = Math.min(30, stopOf(p.pos) + n);
  p.pos = STOP[k] - 1;
  return takeTurn(g, 1, rng);
}

const two = () => newGame([{ name: 'Aina', token: 'container' }, { name: 'Ben', token: 'tanker' }]);
const three = () => newGame([{ name: 'A', token: 'container' }, { name: 'B', token: 'tanker' }, { name: 'C', token: 'bulk' }]);
const started3 = () => rollForOrder(rollForOrder(rollForOrder(three(), 'p1', 6), 'p2', 2), 'p3', 1);
const started = (g = two()) => rollForOrder(rollForOrder(g, 'p1', 6), 'p2', 2);

test('board has 30 spaces with confirmed spaces in place', () => {
  assert.equal(BOARD.length, 70);
  assert.equal(GAPS.length, 29); assert.ok(GAPS.every((d) => d >= 1 && d <= 3));
  assert.equal(STOP[30], 70);
  const stops = BOARD.filter((b) => b.type !== 'sea');
  assert.equal(stops.length, 30); assert.deepEqual(stops.map((b) => b.n), STOP.slice(1));
  const B = (k) => BOARD[STOP[k] - 1];
  assert.equal(BOARD[0].type, 'start');
  assert.ok(BOARD.every((b) => b.type));
  assert.equal(B(5).difficulty, 'Recall'); assert.equal(B(5).topic, 'Implied Duties');
  assert.equal(B(24).type, 'legal'); assert.equal(B(29).type, 'prep');
  assert.deepEqual(BOARD.filter((b) => b.type === 'event').map((b) => b.stop), [6, 12, 17, 21, 25]);
  assert.equal(BOARD[69].type, 'finish');
  for (const n of [3, 14]) assert.equal(B(n).type, 'business');
  for (const n of [9, 23]) assert.equal(B(n).type, 'port');
  assert.equal(B(11).twist, 'landmark');
  assert.equal(B(16).twist, 'cargo');
  assert.equal(B(18).twist, 'charter');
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
  g = takeTurn(g, 3, () => 0); // 1 -> 4 (stop 2, challenge)
  assert.equal(g.players[0].pos, 4);
  assert.throws(() => takeTurn(g, 11));
  g = judge(revealAnswer(g), true);
  assert.equal(currentPlayer(g).id, 'p2');
});

test('business opportunity: pay and track, turn waits for a choice', () => {
  let g = started();
  g = move(g, 2); // p1 -> stop 3
  assert.equal(g.pending.kind, 'business');
  assert.throws(() => takeTurn(g, 3));
  g = chooseBusiness(g, 'insurance');
  assert.equal(g.players[0].capital, 8500);
  assert.equal(g.players[0].insurance, 1);
  assert.equal(currentPlayer(g).id, 'p2');
  g = move(g, 2); // p2 -> stop 3
  g = chooseBusiness(g, 'maintenance');
  assert.equal(g.players[1].capital, 9000);
  g = judge(revealAnswer(g), false);
  assert.equal(g.players[1].maintenance, 1);
});

test('FINISH: stop at 70, RM3,000 once, no more turns, game ends when all finish', () => {
  let g = started();
  g.players[0].pos = 65; g.players[1].pos = 65;
  g = takeTurn(g, 10); // p1 overshoots -> 70
  assert.equal(g.players[0].pos, 70);
  assert.equal(g.players[0].capital, 13000);
  assert.equal(currentPlayer(g).id, 'p2');
  g = takeTurn(g, 3); // p2 to 68 (preparation)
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
  const ev = (x) => { x.pending.card = 'E03'; return resolveEvent(x, 'ok'); }; // land on 6; E03 just pays
  g = ev(move(g, 5));
  g = timeExpired(g);
  assert.equal(g.phase, 'play');
  g = ev(move(g, 5));
  g = ev(move(g, 5));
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

const at = (g, k) => { g = JSON.parse(JSON.stringify(g)); g.players[0].pos = STOP[k]; return g; };
const zero = () => 0;

test('challenge space: draws matching card, Game Master must reveal, then money applies', () => {
  let g = at(started(), 1);
  g = move(g, 1, zero); // space 2: Recall, Charter Party
  const card = cardById(g.pending.card);
  assert.equal(card.difficulty, 'Recall'); assert.equal(card.topic, 'Charter Party');
  assert.throws(() => judge(g, true));
  g = judge(revealAnswer(g), true);
  assert.equal(g.players[0].capital, 10500);
  assert.equal(currentPlayer(g).id, 'p2');
});

test('wrong answers cost the difficulty penalty', () => {
  let g = at(started(), 7);
  g = move(g, 6, zero); // space 13: Analysis, Implied Duties
  assert.equal(cardById(g.pending.card).difficulty, 'Analysis');
  g = judge(revealAnswer(g), false);
  assert.equal(g.players[0].capital, 8000);
});

test('Any topic draws across topics; Limitation Clause Recall deck reshuffles its one card', () => {
  let g = at(started(), 4);
  g = move(g, 6, zero); // space 10: Recall LC
  assert.equal(g.pending.card, 'R12');
  g = judge(revealAnswer(g), true);
  g = at(g, 4); g.turn = 0;
  g = move(g, 6, zero);
  assert.equal(g.pending.card, 'R12');
});

test('Port Checkpoint: RM500 fee, Recall question, +RM1,000 if correct, no normal Recall money', () => {
  let g = at(started(), 7);
  g = move(g, 2, zero);
  assert.equal(g.players[0].capital, 9500);
  assert.equal(cardById(g.pending.card).difficulty, 'Recall');
  let ok = judge(revealAnswer(g), true);
  assert.equal(ok.players[0].capital, 10500);
  let bad = judge(revealAnswer(g), false);
  assert.equal(bad.players[0].capital, 9500);
});

test('Vessel Maintenance: pay RM1,000, then a Ship Inspection question right away; correct pays RM2,000', () => {
  let g = move(started(), 2); // stop 3, Business Opportunity
  g = chooseBusiness(g, 'maintenance', zero);
  assert.equal(g.players[0].capital, 9000);
  assert.equal(g.pending.context, 'maintenance');
  assert.ok(['R08', 'R14'].includes(g.pending.card));
  assert.equal(currentPlayer(g).id, 'p1');
  const ok = judge(revealAnswer(g), true);
  assert.equal(ok.players[0].capital, 11000); assert.equal(currentPlayer(ok).id, 'p2');
  const bad = judge(revealAnswer(g), false);
  assert.equal(bad.players[0].capital, 9000); assert.equal(currentPlayer(bad).id, 'p2');
  // Ship Inspection space is now a normal Recall question
  let h = at(started(), 4); h.players[0].maintenance = 1; h = move(h, 1, zero);
  assert.equal(judge(revealAnswer(h), true).players[0].capital, 10500);
});

test('distress: recovery question, then pay; bankrupt if still short', () => {
  let g = at(started(), 7);
  g.players[0].capital = 1000;
  g = move(g, 6, zero); // Analysis, wrong costs 2,000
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
  let g = at(started3(), 7);
  g.players[0].capital = 1000; g.players[0].recoveryUsed = true;
  g = move(g, 6, zero);
  g = judge(revealAnswer(g), false);
  assert.equal(g.players[0].bankrupt, true);
  assert.equal(currentPlayer(g).id, 'p2');
});

test('tie-breaker: Game Master names the winner after an Analysis card', () => {
  let g = timeExpired(started()); // time up, nobody finished, equal capital
  assert.equal(g.endKind, 'time');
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
    const b = BOARD[STOP[n] - 1]; assert.equal(b.type, 'twist'); assert.equal(b.difficulty, 'Analysis'); assert.equal(b.topic, topic);
  }
  let g = at(started(), 12);
  g = move(g, 4, zero); // land on 16
  const c = cardById(g.pending.card);
  assert.equal(c.difficulty, 'Analysis'); assert.equal(c.topic, 'Limitation Clause');
  g = judge(revealAnswer(g), true);
  assert.equal(g.players[0].capital, 12500);
  assert.equal(g.pending.kind, 'twist'); assert.equal(g.pending.twist, 'cargo');
  let h = at(started(), 10);
  h = move(h, 3, zero); // pass 11, land on 13 (no twist)
  h = judge(revealAnswer(h), true);
  assert.equal(h.pending, null);
});

test('no card has a case assigned until the group verifies it', () => {
  assert.ok(CARDS.every((c) => c.authority.cases.length === 0 && c.authority.status === 'pending'));
});

// ---------- events ----------
const onEvent = (g, card) => { g = at(g, 3); g = move(g, 3, zero); g.pending.card = card; return g; }; // land on 6

test('event spaces draw a random card from all 10 and discard it', () => {
  let g = at(started(), 3);
  g = move(g, 3, zero);
  assert.equal(g.pending.kind, 'event'); assert.equal(g.pending.card, 'E01');
  assert.deepEqual(g.usedEvents, ['E01']);
  assert.equal(EVENT_CARDS.length, 10);
});

test('E01 Storm: pay RM1,000 or move back 2 spaces without activating the new space', () => {
  const g = onEvent(started(), 'E01');
  const pay = resolveEvent(g, 'pay');
  assert.equal(pay.players[0].capital, 9000); assert.equal(currentPlayer(pay).id, 'p2');
  const back = resolveEvent(g, 'back');
  assert.equal(back.players[0].pos, STOP[6] - 2); assert.equal(back.players[0].capital, 10000);
  assert.equal(back.pending, null); assert.equal(currentPlayer(back).id, 'p2');
});

test('E02 Port Congestion: miss one turn', () => {
  let g = resolveEvent(onEvent(started3(), 'E02'), 'ok');
  assert.equal(currentPlayer(g).id, 'p2');
  g = judge(revealAnswer(move(g, 1, zero)), true); // p2 to space 2
  g = judge(revealAnswer(move(g, 1, zero)), true); // p3 to space 2
  assert.equal(currentPlayer(g).id, 'p2'); // p1 skipped
  assert.equal(g.players[0].missTurns, 0);
});

test('E03 and E06 pay out', () => {
  assert.equal(resolveEvent(onEvent(started(), 'E03'), 'ok').players[0].capital, 11500);
  assert.equal(resolveEvent(onEvent(started(), 'E06'), 'ok').players[0].capital, 12000);
});

test('question events use their pools and only the event money applies', () => {
  const pools = { E04: ['A05', 'A13'], E05: ['A04', 'A06', 'AN03'], E07: ['R10', 'R11'], E08: ['AN06'], E09: ['R12', 'A10', 'A11', 'AN07'] };
  const wrong = { E04: 2000, E05: 2000, E07: 1000, E08: 2500, E09: 2000 };
  for (const [ev, ids] of Object.entries(pools)) {
    const g = resolveEvent(onEvent(started(), ev), 'ok', zero);
    assert.ok(ids.includes(g.pending.card), ev);
    assert.equal(judge(revealAnswer(g), true).players[0].capital, 10000);
    assert.equal(judge(revealAnswer(g), false).players[0].capital, 10000 - wrong[ev]);
  }
});

test('Cargo Insurance cancels the Cargo Damage (E04) penalty once', () => {
  let g = onEvent(started(), 'E04'); g.players[0].insurance = 1;
  g = judge(revealAnswer(resolveEvent(g, 'ok')), false);
  assert.equal(g.players[0].capital, 10000); assert.equal(g.players[0].insurance, 0);
  let h = onEvent(started(), 'E05'); h.players[0].insurance = 1;
  h = judge(revealAnswer(resolveEvent(h, 'ok')), false);
  assert.equal(h.players[0].capital, 8000); assert.equal(h.players[0].insurance, 1);
});

test('E10 Delayed Delivery: pay RM1,000, or answer an Application card', () => {
  const g = onEvent(started(), 'E10');
  assert.equal(resolveEvent(g, 'pay').players[0].capital, 9000);
  const q = resolveEvent(g, 'answer');
  assert.equal(cardById(q.pending.card).difficulty, 'Application');
  assert.equal(judge(revealAnswer(q), true).players[0].capital, 10000);
  assert.equal(judge(revealAnswer(q), false).players[0].capital, 9000);
});

// ---------- twists ----------
const onTwist = (g, space) => { g = at(g, space - 6); g = move(g, 6, zero); return judge(revealAnswer(g), true); };

test('Landmark Ruling: every player answers a Recall Implied Duties card, +RM1,000 / -RM500', () => {
  let g = onTwist(started3(), 11);
  assert.equal(g.players[0].capital, 12500);
  assert.deepEqual(g.pending.queue, ['p1', 'p2', 'p3']);
  for (const v of [true, false, true]) {
    const c = cardById(g.pending.card);
    assert.equal(c.difficulty, 'Recall'); assert.equal(c.topic, 'Implied Duties');
    assert.throws(() => judgeTwist(g, v));
    g = judgeTwist(revealAnswer(g), v);
  }
  assert.deepEqual(g.players.map((p) => p.capital), [13500, 9500, 11000]);
  assert.equal(g.pending, null); assert.equal(currentPlayer(g).id, 'p2');
});

test('Cargo Claim: choose an opponent, same Analysis card, stronger answer gets RM2,000', () => {
  let g = onTwist(started3(), 16);
  assert.equal(g.pending.step, 'pick');
  assert.throws(() => pickOpponent(g, 'p1'));
  g = pickOpponent(g, 'p3');
  assert.equal(cardById(g.pending.card).difficulty, 'Analysis');
  const won = judgeTwist(revealAnswer(g), 'p3');
  assert.equal(won.players[2].capital, 12000); assert.equal(won.players[0].capital, 12500);
  const none = judgeTwist(revealAnswer(g), 'none');
  assert.deepEqual(none.players.map((p) => p.capital), [12500, 10000, 10000]);
  assert.equal(currentPlayer(none).id, 'p2');
});

test('Charter Party Dispute: both explain, each judged: +RM1,500 / -RM1,000', () => {
  let g = pickOpponent(onTwist(started(), 18), 'p2');
  assert.equal(g.pending.card, undefined);
  g = judgeTwist(g, true); g = judgeTwist(g, false);
  assert.deepEqual(g.players.map((p) => p.capital), [14000, 9000]);
  assert.equal(currentPlayer(g).id, 'p2');
});

test('a twist penalty can lead to distress and recovery, then the twist continues', () => {
  let g = onTwist(started3(), 11);
  g.players[1].capital = 300;
  g = judgeTwist(revealAnswer(g), true);
  g = judgeTwist(revealAnswer(g), false); // p2 cannot pay 500
  assert.equal(g.pending.context, 'recovery'); assert.equal(g.pending.player, 'p2');
  g = judge(revealAnswer(g), true); // +2,000 then pays 500
  assert.equal(g.players[1].capital, 1800);
  assert.equal(g.pending.kind, 'twist'); assert.equal(g.pending.queue[g.pending.i], 'p3');
});

test('last surviving company wins when every other company is bankrupt', () => {
  let g = at(started(), 7);
  g.players[0].capital = 1000; g.players[0].recoveryUsed = true;
  g = judge(revealAnswer(move(g, 6, zero)), false);
  assert.equal(g.phase, 'over'); assert.equal(g.results.winner, 'p2');
});

test('event cards draw only questions that match what the card says', () => {
  for (const ev of EVENT_CARDS) for (const ch of ev.choices) {
    const q = ch.question; if (!q || !q.pool) continue;
    for (const id of POOLS[q.pool].cards) {
      const c = cardById(id); assert.ok(c, id);
      if (q.difficulty) assert.equal(c.difficulty, q.difficulty, `${ev.id} ${id}`);
      if (ev.id === 'E09') assert.equal(c.topic, 'Limitation Clause');
    }
  }
  for (const [ev, d] of [['E04', 'Application'], ['E07', 'Recall'], ['E08', 'Analysis']]) assert.ok(EVENT_CARDS.find((e) => e.id === ev).effect.includes(d));
});

test('Landmark Ruling draws from the whole Recall Implied Duties deck; finished players answer but do not move', () => {
  let g = onTwist(started3(), 11);
  g.players[2].finished = true; g.players[2].pos = 100;
  const seen = new Set();
  for (let k = 0; k < 3; k++) { seen.add(g.pending.card); g = judgeTwist(revealAnswer(g), true); }
  assert.ok([...seen].every((id) => cardById(id).difficulty === 'Recall' && cardById(id).topic === 'Implied Duties'));
  assert.equal(seen.size, 3);
  assert.equal(g.players[2].pos, 100); assert.equal(g.players[2].capital, 11000);
});

test('open sea spaces do nothing; the wheel spins 1 to 10', () => {
  let g = started();
  g = takeTurn(g, 1); // 1 -> 2, open sea
  assert.equal(BOARD[1].type, 'sea');
  assert.equal(g.pending, null); assert.equal(currentPlayer(g).id, 'p2');
  assert.equal(g.players[0].capital, 10000);
  assert.throws(() => takeTurn(g, 0)); assert.throws(() => takeTurn(g, 11));
  const vals = new Set(); for (let i = 0; i < 10; i++) vals.add(spinWheel(() => i / 10));
  assert.deepEqual([...vals].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('recovery is offered as soon as capital drops below RM3,000, once per game', () => {
  let g = at(started3(), 7);
  g.players[0].capital = 4000;
  g = move(g, 6, zero); // Analysis, wrong costs 2,000
  g = judge(revealAnswer(g), false);
  assert.equal(g.players[0].capital, 2000);
  assert.equal(g.pending.context, 'recovery'); assert.equal(g.pending.offer, true);
  assert.equal(g.pending.player, 'p1'); assert.equal(cardById(g.pending.card).difficulty, 'Analysis');
  assert.equal(currentPlayer(g).id, 'p1');
  const ok = judge(revealAnswer(g), true);
  assert.equal(ok.players[0].capital, 4000); assert.equal(ok.players[0].recoveryUsed, true);
  assert.equal(ok.pending, null); assert.equal(currentPlayer(ok).id, 'p2');
  const no = judge(revealAnswer(g), false);
  assert.equal(no.players[0].capital, 2000); assert.equal(no.players[0].recoveryUsed, true);
  assert.equal(no.pending, null); assert.equal(currentPlayer(no).id, 'p2');
  // used: dropping low again gives no second offer
  let h = JSON.parse(JSON.stringify(no)); h.turn = h.order.indexOf('p1'); h.players[0].capital = 2500;
  h = at(h, 7); h = move(h, 6, zero); h = judge(revealAnswer(h), false);
  assert.notEqual(h.pending && h.pending.context, 'recovery');
});

test('everyone finishes: ranked by capital, podium holds every finished player', () => {
  let g = newGame(['A', 'B', 'C', 'D'].map((n, i) => ({ name: n, token: ['container', 'tanker', 'bulk', 'reefer'][i] })));
  g = rollForOrder(rollForOrder(rollForOrder(rollForOrder(g, 'p1', 9), 'p2', 7), 'p3', 5), 'p4', 3);
  g.players.forEach((p) => { p.pos = 69; });
  g.players[3].capital = 50000; g.players[1].capital = 20000; g.players[0].capital = 5000;
  g = takeTurn(g, 4); g = takeTurn(g, 4); g = takeTurn(g, 4);
  assert.equal(g.phase, 'play');
  g = takeTurn(g, 4);
  assert.equal(g.phase, 'over'); assert.equal(g.endKind, 'finished');
  assert.deepEqual(g.results.rows.map((r) => r.id), ['p4', 'p2', 'p3', 'p1']);
  assert.deepEqual(g.results.podium, ['p4', 'p2', 'p3', 'p1']);
  assert.equal(g.results.winner, 'p4');
});

test('one-tap random order: every player placed at once, game starts', () => {
  let rng = (() => { let k = 0; const v = [0.1, 0.9, 0.5]; return () => v[k++ % v.length]; })();
  const g = shuffleOrder(started3().phase === 'play' ? three() : three(), rng);
  assert.equal(g.phase, 'play');
  assert.deepEqual([...g.order].sort(), ['p1', 'p2', 'p3']);
  assert.deepEqual(g.orderShuffle.order, g.order);
  assert.equal(currentPlayer(g).id, g.order[0]);
  assert.throws(() => shuffleOrder(g));
});
