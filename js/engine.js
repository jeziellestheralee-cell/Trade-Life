// Trade Life rules engine. No screen code lives here.
// Every action takes a game state and returns a new state, so the same
// engine can later run behind online rooms without being rewritten.

import { RULES, BOARD, BUSINESS_OPTIONS, TOKENS, PORT, CHALLENGE_MONEY, MAINTENANCE_PAYOUT, RECOVERY,
  EVENT_DRAW, EVENT_CARDS, TWIST_CARDS } from './content.js?v=20261221c';
import { CARDS, POOLS } from './cards.js?v=20261221c';

const clone = (s) => JSON.parse(JSON.stringify(s));
const fmt = (n) => 'RM' + Math.abs(n).toLocaleString('en-MY');

export class RuleError extends Error {}
const fail = (msg) => { throw new RuleError(msg); };

// The spinning wheel, numbered 1 to RULES.spinMax.
export function spinWheel(rng = Math.random) {
  return 1 + Math.floor(rng() * RULES.spinMax);
}
export const rollDie = spinWheel;

// ---------- setup ----------

export function newGame(entries, opts = {}) {
  if (!Array.isArray(entries)) fail('Players are missing.');
  if (entries.length < RULES.minPlayers || entries.length > RULES.maxPlayers)
    fail(`Trade Life needs ${RULES.minPlayers} to ${RULES.maxPlayers} players.`);
  const names = entries.map((e) => (e.name || '').trim());
  if (names.some((n) => !n)) fail('Every player needs a name.');
  const tokens = entries.map((e) => e.token);
  if (tokens.some((t) => !TOKENS.find((k) => k.id === t))) fail('Every player needs a token.');
  if (new Set(tokens).size !== tokens.length) fail('Each player must pick a different token.');

  const players = entries.map((e, i) => ({
    id: 'p' + (i + 1),
    name: names[i],
    token: e.token,
    pos: 1,
    capital: RULES.startCapital,
    finished: false,
    bankrupt: false,
    maintenance: 0,       // Vessel Maintenance investments bought
    insurance: 0,         // unused Cargo Insurance protections
    recoveryUsed: false,
    missTurns: 0,         // turns to skip (Port Congestion)
    turns: 0,
  }));
  const s = {
    phase: 'order',
    players,
    seating: players.map((p) => p.id),
    order: [],
    turn: 0,
    round: 1,
    turnsThisRound: 0,
    pending: null,
    timeLimit: opts.timeLimit || null, // minutes
    timeUp: false,
    orderRoll: { contenders: players.map((p) => p.id), rolls: {} },
    ledger: [],
    log: [],
    lastRoll: null,
    used: [],          // challenge cards in the discard pile
    usedEvents: [],    // event cards in the discard pile
    seq: 0,
  };
  for (const p of players) addLedger(s, p, RULES.startCapital, 'Starting capital', true);
  note(s, `New game: ${players.length} shipping companies, ${fmt(RULES.startCapital)} each.`);
  return s;
}

// ---------- starting order ----------

export function rollForOrder(state, playerId, value) {
  const s = clone(state);
  if (s.phase !== 'order') fail('The starting order is already decided.');
  const o = s.orderRoll;
  if (!o.contenders.includes(playerId)) fail('This player is not rolling now.');
  if (o.rolls[playerId] != null) fail('This player has already rolled.');
  o.rolls[playerId] = value;
  note(s, `${name(s, playerId)} spun ${value} for the starting order.`);
  s.orderLast = { id: s.seq, player: playerId, value };

  if (Object.keys(o.rolls).length < o.contenders.length) return s;
  const top = Math.max(...Object.values(o.rolls));
  const tied = o.contenders.filter((id) => o.rolls[id] === top);
  if (tied.length > 1) {
    note(s, `Tie on ${top}: ${tied.map((id) => name(s, id)).join(' and ')} spin again.`);
    s.orderRoll = { contenders: tied, rolls: {}, tieRound: (o.tieRound || 0) + 1 };
    return s;
  }
  // Highest roll starts; play then follows seating order (clockwise).
  const start = s.seating.indexOf(tied[0]);
  s.order = [...s.seating.slice(start), ...s.seating.slice(0, start)];
  s.orderRoll.starter = tied[0];
  s.phase = 'play';
  note(s, `${name(s, tied[0])} goes first.`);
  return s;
}

// One-tap random order (Faris, 21 Dec 2026): every player is placed in a random order at once.
export function shuffleOrder(state, rng = Math.random) {
  const s = clone(state);
  if (s.phase !== 'order') fail('The starting order is already decided.');
  const order = [...s.seating];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  s.order = order;
  s.phase = 'play';
  note(s, `Starting order: ${order.map((id, i) => `${i + 1}. ${name(s, id)}`).join(', ')}.`);
  s.orderShuffle = { id: s.seq, order };
  return s;
}

// ---------- turns ----------

export const currentPlayer = (s) =>
  s.phase === 'play' ? s.players.find((p) => p.id === s.order[s.turn]) : null;

export function takeTurn(state, value, rng = Math.random) {
  const s = clone(state);
  if (s.phase !== 'play') fail('The game is not in play.');
  if (s.pending) fail('Finish the current action first.');
  if (!Number.isInteger(value) || value < 1 || value > RULES.spinMax) fail('Bad spin value.');
  const p = currentPlayer(s);
  const from = p.pos;
  p.pos = Math.min(RULES.boardSize, p.pos + value); // stop at FINISH, no exact roll needed
  p.turns += 1;
  note(s, `${p.name} spun ${value} and sailed from space ${from} to ${p.pos}.`);
  s.lastRoll = { id: s.seq, player: p.id, value, from, to: p.pos };
  return landOn(s, p, rng);
}

function landOn(s, p, rng) {
  const space = BOARD[p.pos - 1];
  switch (space.type) {
    case 'finish':
      if (!p.finished) {
        p.finished = true;
        p.finishOrder = s.players.filter((x) => x.finished).length; // 1 = first to reach FINISH
        addLedger(s, p, RULES.finishReward, 'Reached FINISH');
        note(s, `${p.name} reached FINISH and received ${fmt(RULES.finishReward)}.`);
      }
      return endTurn(s);
    case 'business':
      s.pending = { kind: 'business', player: p.id, space: space.n };
      note(s, `${p.name} landed on a Business Opportunity and must choose an option.`);
      return s;
    case 'challenge':
    case 'legal':
    case 'twist':
      // Twist spaces: the normal challenge first, then the Twist Card (on landing only).
      return askCard(s, p, { context: 'space', space: space.n, difficulty: space.difficulty, topic: space.topic,
        shipInspection: !!space.shipInspection, twist: space.twist || null }, rng);
    case 'port':
      note(s, `${p.name} reached a Port Checkpoint and owes a ${fmt(PORT.fee)} port fee.`);
      if (!charge(s, p, PORT.fee, 'Port fee', { then: 'port', space: space.n }, rng)) return s.pending ? s : endTurn(s);
      return portQuestion(s, p, space.n, rng);
    case 'event': {
      const card = drawEvent(s, space, rng);
      s.pending = { kind: 'event', player: p.id, space: space.n, card };
      note(s, `${p.name} drew Event Card ${card}: ${eventById(card).title}`);
      return s;
    }
    case 'sea':
      note(s, `${p.name} is on open sea. Nothing happens.`);
      return endTurn(s);
    case 'prep':
      note(s, `${p.name} is at Final Delivery Preparation. Nothing happens here.`);
      return endTurn(s);
    default:
      return endTurn(s);
  }
}

function portQuestion(s, p, space, rng) {
  return askCard(s, p, { context: 'port', space, difficulty: PORT.difficulty, topic: PORT.topic }, rng);
}

// ---------- event cards ----------

export const eventById = (id) => EVENT_CARDS.find((c) => c.id === id);

function drawEvent(s, space, rng) {
  if (EVENT_DRAW === 'named' && space.event) return space.event;
  let pool = EVENT_CARDS.filter((c) => !s.usedEvents.includes(c.id));
  if (!pool.length) { s.usedEvents = []; pool = EVENT_CARDS.slice(); note(s, 'The Event Cards were reshuffled.'); }
  const card = pool[Math.floor(rng() * pool.length)].id;
  s.usedEvents.push(card);
  return card;
}

// The player (or the Game Master for them) carries out the event card.
export function resolveEvent(state, choiceId, rng = Math.random) {
  const s = clone(state);
  const ev = s.pending;
  if (!ev || ev.kind !== 'event') fail('No Event Card is waiting.');
  const card = eventById(ev.card);
  const ch = card.choices.find((c) => c.id === choiceId);
  if (!ch) fail('Choose one of the options on the card.');
  const p = s.players.find((x) => x.id === ev.player);
  s.pending = null;
  if (ch.question) {
    const q = ch.question;
    let id;
    if (q.pool) {
      const ids = POOLS[q.pool].cards;
      id = ids[Math.floor(rng() * ids.length)];
    } else id = drawCard(s, q.difficulty, q.topic, rng);
    const c = cardById(id);
    s.pending = { kind: 'challenge', context: 'event', player: p.id, card: id, revealed: false, difficulty: c.difficulty,
      space: ev.space, event: card.id, wrong: ch.wrong, cargoDamage: !!ch.cargoDamage };
    note(s, `${p.name} answers ${id} for ${card.id}. Wrong: pay ${fmt(ch.wrong)}.`);
    return s;
  }
  if (ch.receive) {
    addLedger(s, p, ch.receive, `${card.id} ${card.title}`);
    note(s, `${p.name} received ${fmt(ch.receive)}.`);
  }
  if (ch.missTurns) {
    p.missTurns += ch.missTurns;
    note(s, `${p.name} will miss the next turn.`);
  }
  if (ch.back) {
    const from = p.pos;
    p.pos = Math.max(1, p.pos - ch.back);
    note(s, `${p.name} moved back from space ${from} to ${p.pos}. The new space is not activated.`);
  }
  if (ch.pay) {
    note(s, `${p.name} chose to pay ${fmt(ch.pay)}.`);
    if (!charge(s, p, ch.pay, `${card.id} ${card.title}`, null, rng)) return s.pending ? s : endTurn(s);
  }
  return endTurn(s);
}

// ---------- twist cards ----------

function startTwist(s, p, twist, rng) {
  const t = TWIST_CARDS[twist];
  note(s, `Twist Card ${t.id} ${t.title} activates for ${p.name}.`);
  const tw = { kind: 'twist', twist, player: p.id, revealed: false };
  if (t.mode === 'everyone') {
    // Every player still in the game, starting with the landing player, in turn order.
    const start = s.order.indexOf(p.id);
    tw.queue = [...s.order.slice(start), ...s.order.slice(0, start)].filter((id) => !s.players.find((x) => x.id === id).bankrupt);
    tw.i = 0;
    tw.card = drawCard(s, t.question.difficulty, t.question.topic, rng);
    tw.step = 'answer';
  } else {
    if (!opponents(s, p.id).length) { note(s, 'There is no opponent left to challenge, so the twist has no effect.'); return endTurn(s); }
    tw.step = 'pick';
  }
  s.pending = tw;
  return s;
}

const opponents = (s, pid) => s.players.filter((x) => x.id !== pid && !x.bankrupt).map((x) => x.id);

export function pickOpponent(state, opponentId, rng = Math.random) {
  const s = clone(state);
  const tw = s.pending;
  if (!tw || tw.kind !== 'twist' || tw.step !== 'pick') fail('No opponent needs to be chosen.');
  if (!opponents(s, tw.player).includes(opponentId)) fail('Choose another company that is still in the game.');
  const t = TWIST_CARDS[tw.twist];
  tw.opponent = opponentId;
  tw.queue = [tw.player, opponentId];
  tw.i = 0;
  tw.step = 'answer';
  if (t.question) tw.card = drawCard(s, t.question.difficulty, t.question.topic, rng);
  note(s, `${name(s, tw.player)} chose ${name(s, opponentId)} as the opponent.`);
  return s;
}

// verdict: true/false for the player answering now ('everyone' and 'each'),
// or the winning player's id, or 'none', for 'compare'.
export function judgeTwist(state, verdict, rng = Math.random) {
  const s = clone(state);
  const tw = s.pending;
  if (!tw || tw.kind !== 'twist' || tw.step !== 'answer') fail('No twist answer is waiting.');
  const t = TWIST_CARDS[tw.twist];
  if (tw.card && !tw.revealed) fail('Reveal the answer before judging.');
  if (t.mode === 'compare') {
    if (verdict !== 'none' && !tw.queue.includes(verdict)) fail('Pick one of the two players, or nobody.');
    s.pending = null;
    if (verdict === 'none') note(s, `Game Master: no stronger answer in ${t.title} Nobody receives money.`);
    else {
      const w = s.players.find((x) => x.id === verdict);
      addLedger(s, w, t.prize, `${t.id} ${t.title}`);
      note(s, `Game Master: ${w.name} gave the stronger legally supported answer and receives ${fmt(t.prize)}.`);
    }
    return endTurn(s);
  }
  const who = s.players.find((x) => x.id === tw.queue[tw.i]);
  const correct = !!verdict;
  note(s, `Game Master: ${who.name}'s answer to ${t.title} is ${correct ? 'correct' : 'wrong'}.`);
  const saved = clone(tw);
  s.pending = null;
  if (correct) addLedger(s, who, t.correct, `${t.id} ${t.title} correct`);
  else if (!charge(s, who, t.wrong, `${t.id} ${t.title} wrong`, { then: 'twist', twist: saved }, rng)) {
    if (s.pending) return s;
  }
  return nextInTwist(s, saved, rng);
}

function nextInTwist(s, tw, rng) {
  const t = TWIST_CARDS[tw.twist];
  do tw.i += 1; while (tw.i < tw.queue.length && s.players.find((x) => x.id === tw.queue[tw.i]).bankrupt);
  if (tw.i >= tw.queue.length) return endTurn(s);
  tw.revealed = false;
  if (t.mode === 'everyone') tw.card = drawCard(s, t.question.difficulty, t.question.topic, rng);
  s.pending = tw;
  return s;
}

// After a challenge on a twist space, the Twist Card follows (unless the player went bankrupt).
function proceed(s, rng) {
  if (s.twistDue) {
    const t = s.twistDue; s.twistDue = null;
    const p = s.players.find((x) => x.id === t.player);
    if (!p.bankrupt) return startTwist(s, p, t.twist, rng);
  }
  return endTurn(s);
}

// ---------- challenge cards ----------

export function drawCard(s, difficulty, topic, rng = Math.random) {
  const fits = (c) => c.difficulty === difficulty && (topic === 'Any' || c.topic === topic);
  let pool = CARDS.filter((c) => fits(c) && !s.used.includes(c.id));
  if (!pool.length) {
    s.used = s.used.filter((id) => !fits(CARDS.find((c) => c.id === id)));
    pool = CARDS.filter(fits);
    note(s, `The ${difficulty}${topic === 'Any' ? '' : ' ' + topic} cards were reshuffled.`);
  }
  if (!pool.length) fail(`No ${difficulty} cards for ${topic}.`);
  const card = pool[Math.floor(rng() * pool.length)];
  s.used.push(card.id);
  return card.id;
}

function askCard(s, p, q, rng) {
  const card = drawCard(s, q.difficulty, q.topic, rng);
  s.pending = { kind: 'challenge', player: p.id, card, revealed: false, ...q };
  note(s, `${p.name} drew ${card} (${q.difficulty}).`);
  return s;
}

export const cardById = (id) => CARDS.find((c) => c.id === id);

export function revealAnswer(state) {
  const s = clone(state);
  if (!s.pending || !(s.pending.kind === 'challenge' || (s.pending.kind === 'twist' && s.pending.card))) fail('No card is waiting.');
  s.pending.revealed = true;
  return s;
}

// The Game Master's decision. Money is applied only here.
export function judge(state, correct, rng = Math.random) {
  const s = clone(state);
  const q = s.pending;
  if (!q || q.kind !== 'challenge') fail('No card is waiting.');
  if (!q.revealed) fail('Reveal the answer before judging.');
  const p = s.players.find((x) => x.id === q.player);
  const card = cardById(q.card);
  s.pending = null;
  note(s, `Game Master: ${p.name}'s answer to ${card.id} is ${correct ? 'correct' : 'wrong'}.`);

  if (q.context === 'space') {
    const m = CHALLENGE_MONEY[card.difficulty];
    if (q.twist) s.twistDue = { player: p.id, twist: q.twist, space: q.space };
    if (correct) {
      addLedger(s, p, m.correct, `${card.id} correct`);
    } else if (!charge(s, p, m.wrong, `${card.id} wrong`, null, rng)) { if (s.pending) return s; }
    return proceed(s, rng);
  }
  if (q.context === 'event') {
    if (correct) { note(s, `${p.name} avoids the ${q.event} penalty.`); return endTurn(s); }
    if (q.cargoDamage && p.insurance > 0) {
      p.insurance -= 1;
      note(s, `${p.name}'s Cargo Insurance cancels the ${fmt(q.wrong)} Cargo Damage penalty.`);
      return endTurn(s);
    }
    if (!charge(s, p, q.wrong, `${q.event} wrong`, null, rng) && s.pending) return s;
    return endTurn(s);
  }
  if (q.context === 'maintenance') {
    if (correct) addLedger(s, p, MAINTENANCE_PAYOUT, 'Vessel Maintenance: Ship Inspection passed');
    return endTurn(s);
  }
  if (q.context === 'port') {
    if (correct) addLedger(s, p, PORT.reward, 'Port Checkpoint question correct');
    return endTurn(s);
  }
  if (q.context === 'recovery') {
    p.recoveryUsed = true;
    if (correct) addLedger(s, p, RECOVERY.reward, 'Business Recovery');
    if (q.offer) return endTurn(s);
    if (p.capital >= q.owed) {
      addLedger(s, p, -q.owed, q.reason);
      note(s, `${p.name} paid the outstanding ${fmt(q.owed)}.`);
      if (q.then === 'port') return portQuestion(s, p, q.space, rng);
      if (q.then === 'twist') return nextInTwist(s, q.twist, rng);
      return proceed(s, rng);
    }
    goBankrupt(s, p, q);
    if (q.then === 'twist') return nextInTwist(s, q.twist, rng);
    s.twistDue = null;
    return endTurn(s);
  }
  return endTurn(s);
}

// Pay a penalty in full. Returns true if paid. If the player cannot pay, they enter
// financial distress: the recovery question if eligible, otherwise bankruptcy.
function charge(s, p, amount, reason, resume, rng) {
  if (p.capital >= amount) { addLedger(s, p, -amount, reason); return true; }
  note(s, `${p.name} cannot pay ${fmt(amount)} and is in financial distress.`);
  if (!p.recoveryUsed && p.capital < RECOVERY.threshold) {
    const card = drawCard(s, RECOVERY.difficulty, 'Any', rng);
    s.pending = { kind: 'challenge', context: 'recovery', player: p.id, card, revealed: false,
      difficulty: RECOVERY.difficulty, topic: 'Any', owed: amount, reason, ...(resume || {}) };
    note(s, `${p.name} takes the Business Recovery Opportunity with ${card}.`);
    return false;
  }
  goBankrupt(s, p, { owed: amount });
  return false;
}

function goBankrupt(s, p, q) {
  p.bankrupt = true;
  note(s, `${p.name} cannot pay ${fmt(q.owed)} and is bankrupt. The company leaves the game.`);
}

export function chooseBusiness(state, optionId, rng = Math.random) {
  const s = clone(state);
  if (!s.pending || s.pending.kind !== 'business') fail('No Business Opportunity is waiting.');
  const p = s.players.find((x) => x.id === s.pending.player);
  const opt = BUSINESS_OPTIONS.find((o) => o.id === optionId);
  if (!opt) fail('Unknown option.');
  if (opt.cost > p.capital) fail(`${p.name} cannot afford ${opt.label}.`);
  if (opt.cost) addLedger(s, p, -opt.cost, opt.label);
  if (opt.id === 'maintenance') p.maintenance += 1;
  if (opt.id === 'insurance') p.insurance += 1;
  note(s, `${p.name} chose ${opt.label}${opt.cost ? ` and paid ${fmt(opt.cost)}` : ''}.`);
  s.pending = null;
  if (opt.id === 'maintenance') {
    // Vessel Maintenance: a Ship Inspection question straight away (Faris, 20 Dec 2026).
    const ids = POOLS.shipInspection.cards;
    const card = ids[Math.floor(rng() * ids.length)];
    s.pending = { kind: 'challenge', context: 'maintenance', player: p.id, card, revealed: false, difficulty: cardById(card).difficulty };
    note(s, `${p.name} answers Ship Inspection question ${card}. Correct earns ${fmt(MAINTENANCE_PAYOUT)}.`);
    return s;
  }
  return endTurn(s);
}

const active = (p) => !p.finished && !p.bankrupt;

function endTurn(s) {
  s.twistDue = null;
  s.turnsThisRound += 1;
  const alive = s.players.filter((p) => !p.bankrupt);
  if (s.players.length > 1 && alive.length === 1) return finish(s, `Every other company is bankrupt. ${alive[0].name} is the last surviving company.`, 'bankrupt');
  if (!alive.length) return finish(s, 'Every company is bankrupt.', 'bankrupt');
  // Business Recovery Opportunity: offered as soon as a company's capital drops below
  // RM3,000, once per game (Faris, 20 Dec 2026). Checked when the action that caused it ends.
  const low = alive.find((p) => !p.recoveryUsed && p.capital < RECOVERY.threshold);
  if (low) {
    s.turnsThisRound -= 1; // the turn is not over yet; endTurn runs again after the question
    const card = drawCard(s, RECOVERY.difficulty, 'Any');
    s.pending = { kind: 'challenge', context: 'recovery', offer: true, player: low.id, card, revealed: false,
      difficulty: RECOVERY.difficulty, topic: 'Any' };
    note(s, `${low.name}'s capital is below ${fmt(RECOVERY.threshold)}. Business Recovery Opportunity with ${card}.`);
    return s;
  }
  if (!s.players.some(active)) return finish(s, 'All remaining players have finished.', 'finished');
  // Find the next active player; passing the end of the order starts a new round.
  // A player with a missed turn (Port Congestion) is skipped once.
  let i = s.turn;
  for (;;) {
    i += 1;
    if (i >= s.order.length) {
      i = 0;
      if (s.timeUp) return finish(s, 'Time is up and the final round is complete.', 'time');
      s.round += 1;
      s.turnsThisRound = 0;
    }
    const q = s.players.find((p) => p.id === s.order[i]);
    if (!active(q)) continue;
    if (q.missTurns > 0) { q.missTurns -= 1; s.turnsThisRound += 1; note(s, `${q.name} misses this turn (Port Congestion).`); continue; }
    break;
  }
  s.turn = i;
  return s;
}

// Called by the screen when the game clock runs out.
export function timeExpired(state) {
  const s = clone(state);
  if (s.phase !== 'play' || s.timeUp) return s;
  s.timeUp = true;
  note(s, 'Time is up. The current round will be completed so everyone has the same number of turns.');
  if (s.turnsThisRound === 0 && !s.pending) return finish(s, 'Time is up.', 'time');
  return s;
}

// Tie-breaker: tied players answer one Analysis card; the Game Master names the winner.
export function startTieBreak(state, rng = Math.random) {
  const s = clone(state);
  if (s.phase !== 'over' || !s.results.tieBreak) fail('There is no tie to break.');
  s.tieCard = drawCard(s, 'Analysis', 'Any', rng);
  s.tieRevealed = false;
  note(s, `Tie-breaker: ${s.tieCard} for ${s.results.tieBreak.map((id) => name(s, id)).join(' and ')}.`);
  return s;
}
export function revealTie(state) { const s = clone(state); s.tieRevealed = true; return s; }
export function settleTie(state, winnerId) {
  const s = clone(state);
  if (!s.tieCard || !s.tieRevealed) fail('Reveal the tie-breaker answer first.');
  if (!s.results.tieBreak.includes(winnerId)) fail('That player is not in the tie.');
  s.results.winner = winnerId;
  s.results.rows.sort((a, b) => (b.id === winnerId) - (a.id === winnerId));
  s.results.podium = s.results.rows.filter((r) => r.finished && !r.bankrupt).map((r) => r.id);
  s.results.tieBreak = null;
  s.tieCard = null;
  note(s, `${name(s, winnerId)} wins the tie-breaker.`);
  return s;
}

function finish(s, reason, kind) {
  s.phase = 'over';
  s.pending = null;
  s.endReason = reason;
  s.endKind = kind; // 'finished' (everyone reached FINISH), 'time' or 'bankrupt'
  s.results = standings(s);
  note(s, `Game over. ${reason}`);
  return s;
}

// Bankrupt players cannot win; finished players rank above unfinished ones.
// Finished players: by the order they reached FINISH (RULES.podiumBy 'finishOrder', 21 Dec 2026)
// or by capital ('capital'). Unfinished players: highest capital.
// Equal players are flagged for the Analysis tie-breaker.
export function standings(s) {
  const rows = s.players.map((p) => ({ id: p.id, name: p.name, token: p.token,
    capital: p.capital, finished: p.finished, bankrupt: p.bankrupt, pos: p.pos, finishOrder: p.finishOrder || null }));
  const rank = (r) => (r.bankrupt ? 0 : r.finished ? 2 : 1);
  const byOrder = RULES.podiumBy === 'finishOrder';
  rows.sort((a, b) => rank(b) - rank(a) || (byOrder && a.finished && b.finished ? a.finishOrder - b.finishOrder : b.capital - a.capital));
  const top = rows[0];
  const tiedTop = top && byOrder && top.finished ? [top]
    : rows.filter((r) => !r.bankrupt && rank(r) === rank(top) && r.capital === top.capital);
  // Podium: every finished player, best first, shown when everyone has reached FINISH.
  const podium = rows.filter((r) => r.finished && !r.bankrupt).map((r) => r.id);
  return { rows, podium, winner: top && !top.bankrupt && tiedTop.length === 1 ? top.id : null,
    tieBreak: tiedTop.length > 1 ? tiedTop.map((r) => r.id) : null };
}

// ---------- money and log ----------

function addLedger(s, p, amount, reason, silent) {
  if (!silent) p.capital += amount;
  s.ledger.push({ seq: ++s.seq, player: p.id, amount, reason, balance: p.capital, round: s.round || 1 });
}

function note(s, text) {
  s.log.push({ seq: ++s.seq, text });
}

const name = (s, id) => s.players.find((p) => p.id === id).name;
