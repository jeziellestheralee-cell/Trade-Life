// Trade Life rules engine. No screen code lives here.
// Every action takes a game state and returns a new state, so the same
// engine can later run behind online rooms without being rewritten.

import { RULES, BOARD, BUSINESS_OPTIONS, TOKENS, PORT, CHALLENGE_MONEY, MAINTENANCE_PAYOUT, RECOVERY } from './content.js';
import { CARDS } from './cards.js';

const clone = (s) => JSON.parse(JSON.stringify(s));
const fmt = (n) => 'RM' + Math.abs(n).toLocaleString('en-MY');

export class RuleError extends Error {}
const fail = (msg) => { throw new RuleError(msg); };

export function rollDie(rng = Math.random) {
  return 1 + Math.floor(rng() * RULES.dieSides);
}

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
    maintenance: 0,       // unpaid-out Vessel Maintenance investments
    insurance: 0,         // unused Cargo Insurance protections
    recoveryUsed: false,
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
  note(s, `${name(s, playerId)} rolled ${value} for the starting order.`);

  if (Object.keys(o.rolls).length < o.contenders.length) return s;
  const top = Math.max(...Object.values(o.rolls));
  const tied = o.contenders.filter((id) => o.rolls[id] === top);
  if (tied.length > 1) {
    note(s, `Tie on ${top}: ${tied.map((id) => name(s, id)).join(' and ')} roll again.`);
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

// ---------- turns ----------

export const currentPlayer = (s) =>
  s.phase === 'play' ? s.players.find((p) => p.id === s.order[s.turn]) : null;

export function takeTurn(state, value, rng = Math.random) {
  const s = clone(state);
  if (s.phase !== 'play') fail('The game is not in play.');
  if (s.pending) fail('Finish the current action first.');
  if (!Number.isInteger(value) || value < 1 || value > RULES.dieSides) fail('Bad dice value.');
  const p = currentPlayer(s);
  const from = p.pos;
  p.pos = Math.min(RULES.boardSize, p.pos + value); // stop at FINISH, no exact roll needed
  p.turns += 1;
  s.lastRoll = { player: p.id, value, from, to: p.pos };
  note(s, `${p.name} rolled ${value} and sailed from space ${from} to ${p.pos}.`);
  return landOn(s, p, rng);
}

function landOn(s, p, rng) {
  const space = BOARD[p.pos - 1];
  switch (space.type) {
    case 'finish':
      if (!p.finished) {
        p.finished = true;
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
    case 'event':
      // Event Cards are the next stage.
      note(s, `Space ${space.n} (${space.label}) will draw its card once Event and Twist Cards are added.`);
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
  if (!s.pending || s.pending.kind !== 'challenge') fail('No card is waiting.');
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
      if (q.shipInspection && p.maintenance > 0) {
        p.maintenance -= 1;
        addLedger(s, p, MAINTENANCE_PAYOUT, 'Vessel Maintenance payout');
        note(s, `${p.name}'s Vessel Maintenance investment paid ${fmt(MAINTENANCE_PAYOUT)}.`);
      }
    } else if (!charge(s, p, m.wrong, `${card.id} wrong`, null, rng)) return s.pending ? s : endTurn(s);
    return endTurn(s);
  }
  if (q.context === 'port') {
    if (correct) addLedger(s, p, PORT.reward, 'Port Checkpoint question correct');
    return endTurn(s);
  }
  if (q.context === 'recovery') {
    p.recoveryUsed = true;
    if (correct) addLedger(s, p, RECOVERY.reward, 'Business Recovery');
    if (p.capital >= q.owed) {
      addLedger(s, p, -q.owed, q.reason);
      note(s, `${p.name} paid the outstanding ${fmt(q.owed)}.`);
      if (q.then === 'port') return portQuestion(s, p, q.space, rng);
      return endTurn(s);
    }
    goBankrupt(s, p, q);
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

export function chooseBusiness(state, optionId) {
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
  return endTurn(s);
}

const active = (p) => !p.finished && !p.bankrupt;

const TWIST_NAMES = { landmark: 'Landmark Ruling', cargo: 'Cargo Claim', charter: 'Charter Party Dispute' };

function endTurn(s) {
  if (s.twistDue) {
    // Twist Card resolution is the next stage; the activation is recorded now.
    const t = s.twistDue; s.twistDue = null;
    const p = s.players.find((x) => x.id === t.player);
    if (!p.bankrupt) note(s, `${TWIST_NAMES[t.twist]} Twist Card activates for ${p.name}. Twist Card rules are added in the next stage.`);
  }
  s.turnsThisRound += 1;
  if (!s.players.some(active)) return finish(s, 'All remaining players have finished.');
  // Find the next active player; passing the end of the order starts a new round.
  let i = s.turn, wrapped = false;
  do {
    i += 1;
    if (i >= s.order.length) { i = 0; wrapped = true; }
  } while (!active(s.players.find((p) => p.id === s.order[i])));
  if (wrapped) {
    if (s.timeUp) return finish(s, 'Time is up and the final round is complete.');
    s.round += 1;
    s.turnsThisRound = 0;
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
  if (s.turnsThisRound === 0 && !s.pending) return finish(s, 'Time is up.');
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
  s.results.tieBreak = null;
  s.tieCard = null;
  note(s, `${name(s, winnerId)} wins the tie-breaker.`);
  return s;
}

function finish(s, reason) {
  s.phase = 'over';
  s.pending = null;
  s.endReason = reason;
  s.results = standings(s);
  note(s, `Game over. ${reason}`);
  return s;
}

// Bankrupt players cannot win; finished players rank above unfinished ones;
// then highest capital. Equal players are flagged for the Analysis tie-breaker.
export function standings(s) {
  const rows = s.players.map((p) => ({ id: p.id, name: p.name, token: p.token,
    capital: p.capital, finished: p.finished, bankrupt: p.bankrupt, pos: p.pos }));
  const rank = (r) => (r.bankrupt ? 0 : r.finished ? 2 : 1);
  rows.sort((a, b) => rank(b) - rank(a) || b.capital - a.capital);
  const top = rows[0];
  const tiedTop = rows.filter((r) => !r.bankrupt && rank(r) === rank(top) && r.capital === top.capital);
  return { rows, winner: top && !top.bankrupt && tiedTop.length === 1 ? top.id : null,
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
