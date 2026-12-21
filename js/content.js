// Trade Life: game content and rule values.
// Every number here comes from the group's confirmed rules (19 Dec 2026)
// and the official rulebook. Change values here, not in the engine.

export const RULES = {
  minPlayers: 2,
  maxPlayers: 6,
  startCapital: 10000,     // RM, every player
  boardSize: 70,           // spaces, START (1) to FINISH (70) (Faris, 21 Dec 2026)
  finishReward: 3000,      // RM, paid once on reaching FINISH
  spinMax: 10,             // spinning wheel numbered 1 to 10
  timeLimits: [20, 25, 30, 35, 40, 45], // minutes (20 and 25 added 21 Dec 2026)
  podiumBy: 'capital', // finished players ranked by capital (Faris confirmed 21 Dec 2026); 'finishOrder' would rank by arrival
};

// Business Opportunity options
export const BUSINESS_OPTIONS = [
  { id: 'maintenance', label: 'Vessel Maintenance', cost: 1000,
    text: 'Pay RM1,000, then answer a Ship Inspection question now. Correct: receive RM2,000. Wrong: nothing more.' },
  { id: 'insurance', label: 'Cargo Insurance', cost: 1500,
    text: 'Pay RM1,500. Cancel one future Cargo Damage penalty.' },
  { id: 'save', label: 'Save Capital', cost: 0,
    text: 'No payment or reward.' },
];

// Space types.
export const SPACE_TYPES = {
  start:     { name: 'START' },
  finish:    { name: 'FINISH' },
  challenge: { name: 'Challenge' },
  legal:     { name: 'Legal Dispute' },
  event:     { name: 'Event' },
  business:  { name: 'Business Opportunity' },
  port:      { name: 'Port Checkpoint' },
  twist:     { name: 'Twist Card' },
  prep:      { name: 'Preparation' },
  sea:       { name: 'Open Sea' },
};

// Port Checkpoint (stops 9 and 23 = board spaces 25 and 73)
export const PORT = { fee: 500, difficulty: 'Recall', topic: 'Any', reward: 1000 };

// Challenge results by difficulty
export const CHALLENGE_MONEY = {
  Recall:      { correct: 500,  wrong: 500 },
  Application: { correct: 1500, wrong: 1000 },
  Analysis:    { correct: 2500, wrong: 2000 },
};

export const MAINTENANCE_PAYOUT = 2000; // Vessel Maintenance: paid for a correct Ship Inspection question asked right after buying
export const RECOVERY = { threshold: 3000, reward: 2000, difficulty: 'Analysis' };

// The route: START, then the 28 activity spaces in the order Faris confirmed on 19 Dec 2026
// (numbered 2 to 29 below), then FINISH. On the 70-space board (21 Dec 2026) the activity
// spaces sit 1 to 3 spaces apart; every space in between is plain open sea (nothing happens).
// Twist spaces: the player answers the normal Analysis challenge first,
// then the Twist Card activates. Landing only; passing does nothing.
const ch = (label, difficulty, topic, extra = {}) => ({ type: 'challenge', label, difficulty, topic, ...extra });
const ev = (label, event) => ({ type: 'event', label, event });
const SPACES_BY_STOP = {
  1:  { type: 'start', label: 'START' },
  2:  ch('Charter Party', 'Recall', 'Charter Party'),
  3:  { type: 'business', label: 'Business Opportunity' },
  4:  ch('Shipping Challenge', 'Application', 'Any'),
  5:  ch('Ship Inspection', 'Recall', 'Implied Duties', { shipInspection: true }),
  6:  ev('Port Congestion', 'E02'),
  7:  ch('Charter Party', 'Application', 'Charter Party'),
  8:  ch('Legal Duty', 'Application', 'Implied Duties'),
  9:  { type: 'port', label: 'Port Checkpoint' },
  10: ch('Limitation Clause', 'Recall', 'Limitation Clause'),
  11: { type: 'twist', twist: 'landmark', label: 'Landmark Ruling', difficulty: 'Analysis', topic: 'Any' },
  12: ev('Storm', 'E01'),
  13: ch('Legal Duty', 'Analysis', 'Implied Duties'),
  14: { type: 'business', label: 'Business Opportunity' },
  15: ch('Cargo Inspection', 'Application', 'Implied Duties'),
  16: { type: 'twist', twist: 'cargo', label: 'Cargo Claim', difficulty: 'Analysis', topic: 'Limitation Clause' },
  17: ev('Cargo Damage', 'E04'),
  18: { type: 'twist', twist: 'charter', label: 'Charter Party Dispute', difficulty: 'Analysis', topic: 'Charter Party' },
  19: ch('Shipping Challenge', 'Recall', 'Any'),
  20: ch('Limitation Clause', 'Application', 'Limitation Clause'),
  21: ev('Shipping Risk'),
  22: ch('Legal Duty', 'Recall', 'Implied Duties'),
  23: { type: 'port', label: 'Port Checkpoint' },
  24: { type: 'legal', label: 'Legal Dispute', difficulty: 'Analysis', topic: 'Any' },
  25: ev('Payment Dispute', 'E07'),
  26: ch('Limitation Clause', 'Analysis', 'Limitation Clause'),
  27: ch('Final Shipping Challenge', 'Application', 'Any'),
  28: ch('Final Legal Inspection', 'Analysis', 'Any'),
  29: { type: 'prep', label: 'Final Delivery Preparation' },
  30: { type: 'finish', label: 'FINISH' },
};

// Distance from each stop to the next (29 gaps, each 1 to 3, adding up to 69).
// 21 Dec 2026 (Faris): 70 spaces, activity spaces 1 to 3 apart, fixed layout.
export const GAPS = [3, 3, 1, 3, 2, 3, 2, 1, 3, 2, 3, 3, 1, 3, 3, 2, 3, 1, 3, 2, 3, 2, 3, 2, 3, 1, 3, 3, 2];

// STOP[k] is the board space of stop k (k = 1 START ... 30 FINISH).
export const STOP = [null, 1];
for (const g of GAPS) STOP.push(STOP[STOP.length - 1] + g);
const AT = {};
for (let k = 1; k <= 30; k++) AT[STOP[k]] = { stop: k, ...SPACES_BY_STOP[k] };

export const BOARD = Array.from({ length: RULES.boardSize }, (_, i) => ({ n: i + 1, ...(AT[i + 1] || { type: 'sea', label: 'Open Sea' }) }));

// Company tokens: one per player, each unique.
export const TOKENS = [
  { id: 'container', name: 'Container ship', colour: '#e8453c' },
  { id: 'tanker',    name: 'Oil tanker',     colour: '#f2b632' },
  { id: 'bulk',      name: 'Bulk carrier',   colour: '#2fb57a' },
  { id: 'reefer',    name: 'Reefer ship',    colour: '#8f5bd6' },
  { id: 'ferry',     name: 'Ro-ro ferry',    colour: '#ff8a1f' },
  { id: 'tug',       name: 'Harbour tug',    colour: '#e2e8f0' },
];

// ---------- Event Cards (10 red cards), from the group's card sheet, 19 Dec 2026 ----------
// How an event space picks its card: 'random' draws from the whole red deck;
// 'named' gives the card that matches the space name (6 E02, 12 E01, 17 E04, 25 E07)
// and draws at random on space 21 Shipping Risk.
export const EVENT_DRAW = 'random';

// Each choice is one thing the player may do. pay: RM charged. receive: RM paid.
// back: spaces moved back (the new space is not activated). missTurns: turns skipped.
// question: answer a card (pool = eligible question IDs, or a difficulty and topic);
// wrong: RM charged for a wrong answer; a correct answer avoids it. Only the event's money applies.
// cargoDamage: Cargo Insurance cancels this penalty.
export const EVENT_CARDS = [
  { id: 'E01', title: 'STORM AT SEA!', text: 'Bad weather affects your voyage.', effect: 'Pay RM1,000 or move back 2 spaces.',
    choices: [{ id: 'pay', label: 'Pay RM1,000', pay: 1000 }, { id: 'back', label: 'Move back 2 spaces', back: 2 }] },
  { id: 'E02', title: 'PORT CONGESTION!', text: 'Your vessel is stuck waiting at the port.', effect: 'Miss one turn.',
    choices: [{ id: 'ok', label: 'Miss one turn', missTurns: 1 }] },
  { id: 'E03', title: 'SUCCESSFUL INSPECTION!', text: 'Your vessel passes its inspection.', effect: 'Receive RM1,500.',
    choices: [{ id: 'ok', label: 'Receive RM1,500', receive: 1500 }] },
  { id: 'E04', title: 'CARGO DAMAGE!', text: 'Your cargo is damaged during transportation.', effect: 'Answer an Application Card. Wrong: pay RM2,000.',
    choices: [{ id: 'ok', label: 'Draw the question', question: { pool: 'E04', difficulty: 'Application' }, wrong: 2000, cargoDamage: true }] },
  { id: 'E05', title: 'ENGINE FAILURE!', text: 'Your vessel develops a serious technical problem.', effect: 'Answer a seaworthiness question. Wrong: pay RM2,000.',
    choices: [{ id: 'ok', label: 'Draw the question', question: { pool: 'E05' }, wrong: 2000 }] },
  { id: 'E06', title: 'SUCCESSFUL NEGOTIATION!', text: 'You secure a favourable shipping agreement.', effect: 'Receive RM2,000.',
    choices: [{ id: 'ok', label: 'Receive RM2,000', receive: 2000 }] },
  { id: 'E07', title: 'PAYMENT DISPUTE!', text: 'The charterer refuses to pay the agreed hire or freight.', effect: 'Answer a Recall Card. Wrong: pay RM1,000.',
    choices: [{ id: 'ok', label: 'Draw the question', question: { pool: 'E07', difficulty: 'Recall' }, wrong: 1000 }] },
  { id: 'E08', title: 'UNJUSTIFIED DEVIATION!', text: 'Your ship takes an unauthorised route.', effect: 'Answer an Analysis Card. Wrong: pay RM2,500.',
    choices: [{ id: 'ok', label: 'Draw the question', question: { pool: 'E08', difficulty: 'Analysis' }, wrong: 2500 }] },
  { id: 'E09', title: 'LEGAL PROTECTION!', text: 'Your company relies on a limitation clause.', effect: 'Answer a limitation clause question. Correct: avoid a RM2,000 loss.',
    choices: [{ id: 'ok', label: 'Draw the question', question: { pool: 'E09' }, wrong: 2000 }] },
  { id: 'E10', title: 'DELAYED DELIVERY!', text: 'Your shipment arrives later than expected.', effect: 'Pay RM1,000 or answer an Application Card correctly to avoid payment.',
    choices: [{ id: 'pay', label: 'Pay RM1,000', pay: 1000 },
      { id: 'answer', label: 'Answer an Application Card', question: { difficulty: 'Application', topic: 'Any' }, wrong: 1000 }] },
];

// ---------- Twist Cards (3 dark cards), from the group's card sheet, 19 Dec 2026 ----------
// mode 'everyone': every player still in the game answers their own question, judged one by one.
// mode 'compare': the landing player and a chosen opponent answer the same question; the Game Master
//   names the stronger legally supported answer (prize), or nobody if equal.
// mode 'each': the landing player and a chosen opponent each answer the prompt; judged separately.
export const TWIST_CARDS = {
  landmark: { id: 'T01', title: 'LANDMARK RULING!', text: 'A major court decision has changed the situation of all shipping companies.',
    rules: ['Every player must answer one Recall question about implied duties.', 'Correct answer: receive RM1,000.', 'Wrong answer: pay RM500.'],
    learning: 'Common law develops through judicial decisions.',
    mode: 'everyone', question: { difficulty: 'Recall', topic: 'Implied Duties' }, correct: 1000, wrong: 500 },
  cargo: { id: 'T02', title: 'CARGO CLAIM!', text: 'A cargo owner files a legal claim against your shipping company.',
    rules: ['Choose one opponent to challenge you.', 'Both players answer the same Analysis question about liability.',
      'The player with the stronger legally supported answer receives RM2,000.', 'If both answers are equally correct, neither receives money.'],
    learning: 'Liability and limitation clauses.',
    mode: 'compare', question: { difficulty: 'Analysis', topic: 'Limitation Clause' }, prize: 2000 },
  charter: { id: 'T03', title: 'CHARTER PARTY DISPUTE!', text: 'Your company has a dispute over the type of charter party.',
    rules: ['Select one opponent.', 'Both players explain the difference between two types of charter parties.',
      'Correct explanation: receive RM1,500.', 'Incorrect explanation: pay RM1,000.'],
    learning: 'Voyage, time and bareboat charters.',
    mode: 'each', prompt: 'Explain the difference between two types of charter parties.', correct: 1500, wrong: 1000,
    // No written answer key: the Game Master judges with this marking guide (Faris, 19 Dec 2026).
    guide: ['Identifies two types of charter party.', 'Explains the differences between them.', 'Gives a relevant example.'] },
};
