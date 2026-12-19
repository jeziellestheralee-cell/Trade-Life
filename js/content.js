// Trade Life: game content and rule values.
// Every number here comes from the group's confirmed rules (19 Dec 2026)
// and the official rulebook. Change values here, not in the engine.

export const RULES = {
  minPlayers: 2,
  maxPlayers: 6,
  startCapital: 10000,     // RM, every player
  boardSize: 30,           // spaces, START (1) to FINISH (30)
  finishReward: 3000,      // RM, paid once on reaching FINISH
  dieSides: 6,             // one six-sided die
  timeLimits: [30, 35, 40, 45], // minutes; recommended 30–45
};

// Business Opportunity options (spaces 3 and 14)
export const BUSINESS_OPTIONS = [
  { id: 'maintenance', label: 'Vessel Maintenance', cost: 1000,
    text: 'Pay RM1,000. Receive RM2,000 after correctly answering a future Ship Inspection question.' },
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
};

// Port Checkpoint (spaces 9 and 23)
export const PORT = { fee: 500, difficulty: 'Recall', topic: 'Any', reward: 1000 };

// Challenge results by difficulty
export const CHALLENGE_MONEY = {
  Recall:      { correct: 500,  wrong: 500 },
  Application: { correct: 1500, wrong: 1000 },
  Analysis:    { correct: 2500, wrong: 2000 },
};

export const MAINTENANCE_PAYOUT = 2000; // paid when the Ship Inspection question (space 5) is answered correctly
export const RECOVERY = { threshold: 3000, reward: 2000, difficulty: 'Analysis' };

// The 30-space board, confirmed by Faris on 19 Dec 2026.
// Twist spaces (11, 16, 18): the player answers the normal Analysis challenge first,
// then the Twist Card activates. Landing only; passing does nothing.
const ch = (label, difficulty, topic, extra = {}) => ({ type: 'challenge', label, difficulty, topic, ...extra });
const ev = (label) => ({ type: 'event', label });
const SPACES = {
  1:  { type: 'start', label: 'START' },
  2:  ch('Charter Party', 'Recall', 'Charter Party'),
  3:  { type: 'business', label: 'Business Opportunity' },
  4:  ch('Shipping Challenge', 'Application', 'Any'),
  5:  ch('Ship Inspection', 'Recall', 'Implied Duties', { shipInspection: true }),
  6:  ev('Port Congestion'),
  7:  ch('Charter Party', 'Application', 'Charter Party'),
  8:  ch('Legal Duty', 'Application', 'Implied Duties'),
  9:  { type: 'port', label: 'Port Checkpoint' },
  10: ch('Limitation Clause', 'Recall', 'Limitation Clause'),
  11: { type: 'twist', twist: 'landmark', label: 'Landmark Ruling', difficulty: 'Analysis', topic: 'Any' },
  12: ev('Storm'),
  13: ch('Legal Duty', 'Analysis', 'Implied Duties'),
  14: { type: 'business', label: 'Business Opportunity' },
  15: ch('Cargo Inspection', 'Application', 'Implied Duties'),
  16: { type: 'twist', twist: 'cargo', label: 'Cargo Claim', difficulty: 'Analysis', topic: 'Limitation Clause' },
  17: ev('Cargo Damage'),
  18: { type: 'twist', twist: 'charter', label: 'Charter Party Dispute', difficulty: 'Analysis', topic: 'Charter Party' },
  19: ch('Shipping Challenge', 'Recall', 'Any'),
  20: ch('Limitation Clause', 'Application', 'Limitation Clause'),
  21: ev('Shipping Risk'),
  22: ch('Legal Duty', 'Recall', 'Implied Duties'),
  23: { type: 'port', label: 'Port Checkpoint' },
  24: { type: 'legal', label: 'Legal Dispute', difficulty: 'Analysis', topic: 'Any' },
  25: ev('Payment Dispute'),
  26: ch('Limitation Clause', 'Analysis', 'Limitation Clause'),
  27: ch('Final Shipping Challenge', 'Application', 'Any'),
  28: ch('Final Legal Inspection', 'Analysis', 'Any'),
  29: { type: 'prep', label: 'Final Delivery Preparation' },
  30: { type: 'finish', label: 'FINISH' },
};

export const BOARD = Array.from({ length: RULES.boardSize }, (_, i) => ({ n: i + 1, ...SPACES[i + 1] }));

// Company tokens: one per player, each unique.
export const TOKENS = [
  { id: 'container', name: 'Container ship', colour: '#e8453c' },
  { id: 'tanker',    name: 'Oil tanker',     colour: '#f2b632' },
  { id: 'bulk',      name: 'Bulk carrier',   colour: '#2fb57a' },
  { id: 'reefer',    name: 'Reefer ship',    colour: '#8f5bd6' },
  { id: 'ferry',     name: 'Ro-ro ferry',    colour: '#ff8a1f' },
  { id: 'tug',       name: 'Harbour tug',    colour: '#e2e8f0' },
];
