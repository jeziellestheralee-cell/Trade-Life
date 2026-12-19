# Trade Life: confirmed rules from Faris (19 Dec 2026)

Sources of truth: the group design document "GROUP 4 – GAME OF LIFE" and the "GAME OF LIFE RULES BOOK AND ANSWER SHEET" (official rulebook), plus the answers below. Do not invent questions, answers, penalties or authorities; ask when something is missing.

Answers to the review questions: answers are checked by a Game Master (option a); players play online, each on their own device (option b); used cards are reshuffled when a deck runs out.

## 1. Board
- Name: Trade Life. 30 spaces including START (1) and FINISH (30).
- A winding, one-direction path like the original Game of Life, not a Monopoly square. No branches.
- Colours: navy blue, ocean blue, gold, white. Original maritime artwork (ships, ports, containers, routes). Should look like a board game, not a dashboard.

## Board table (final, 19 Dec 2026)
| Space | Name | Type | Difficulty | Topic |
|---:|---|---|---|---|
| 1 | START | Start | — | — |
| 2 | Charter Party | Challenge | Recall | Charter Party |
| 3 | Business Opportunity | Business Opportunity | — | — |
| 4 | Shipping Challenge | Challenge | Application | Any |
| 5 | Ship Inspection | Challenge | Recall | Implied Duties |
| 6 | Port Congestion | Event | — | — |
| 7 | Charter Party | Challenge | Application | Charter Party |
| 8 | Legal Duty | Challenge | Application | Implied Duties |
| 9 | Port Checkpoint | Port Checkpoint | Recall | Any |
| 10 | Limitation Clause | Challenge | Recall | Limitation Clause |
| 11 | Landmark Ruling | Challenge, then Twist Card | Analysis | Any |
| 12 | Storm | Event | — | — |
| 13 | Legal Duty | Challenge | Analysis | Implied Duties |
| 14 | Business Opportunity | Business Opportunity | — | — |
| 15 | Cargo Inspection | Challenge | Application | Implied Duties |
| 16 | Cargo Claim | Challenge, then Twist Card | Analysis | Limitation Clause |
| 17 | Cargo Damage | Event | — | — |
| 18 | Charter Party Dispute | Challenge, then Twist Card | Analysis | Charter Party |
| 19 | Shipping Challenge | Challenge | Recall | Any |
| 20 | Limitation Clause | Challenge | Application | Limitation Clause |
| 21 | Shipping Risk | Event | — | — |
| 22 | Legal Duty | Challenge | Recall | Implied Duties |
| 23 | Port Checkpoint | Port Checkpoint | Recall | Any |
| 24 | Legal Dispute | Legal Dispute | Analysis | Any |
| 25 | Payment Dispute | Event | — | — |
| 26 | Limitation Clause | Challenge | Analysis | Limitation Clause |
| 27 | Final Shipping Challenge | Challenge | Application | Any |
| 28 | Final Legal Inspection | Challenge | Analysis | Any |
| 29 | Final Delivery Preparation | Preparation (no question, no money) | — | — |
| 30 | FINISH | Finish (+RM3,000 once) | — | — |

Twist spaces (11, 16, 18), landing only: answer the normal Analysis question, Game Master judges, apply the normal Analysis money, then activate the Twist Card and resolve it under its own rules (judged separately), then end the turn. Passing does nothing. Each Twist Card activates at most once per turn. Editable in js/content.js.

## Legal authorities (19 Dec 2026)
- BP v Chevron: pending verification; not used for charter party types unless citation and relevance are verified.
- The five PDF cases are a reference list only; no case is assigned to a card automatically.
- Cards without a verified case show the legal principle, with the case authority marked pending verification.

## 2. Setup
- 2–6 players; each enters a name and picks a unique token; RM10,000 each.
- Roll for starting order; if players tie for the highest roll, only they roll again. Turns follow the established order.

## 3. Dice and movement
- One six-sided die. Complete the action of the space landed on.
- No exact roll needed for FINISH; rolls past 30 stop at 30. FINISH pays RM3,000 once. Finished players take no normal turns.
- Moving back because of an Event Card does not activate the new space.

## 4. Challenge cards
- Recall, Application, Analysis. Each card has one topic: Charter Party, Implied Duties, Limitation Clause. 40 cards.
- Each card: unique ID, question, answer, explanation, legal authority.
- Draw randomly matching the space's difficulty and topic; "Any Topic" spaces draw from all three topics.
- Used cards go to a discard pile; reshuffle the discards when a deck runs out.

## 5. Rewards and penalties
| Difficulty | Correct | Wrong |
|---|---|---|
| Recall | +RM500 | −RM500 |
| Application | +RM1,500 | −RM1,000 |
| Analysis | +RM2,500 | −RM2,000 |
- The Game Master judges; the site lets the Game Master reveal the answer and authority; never auto-judge by length, keywords or speed; apply money only after the Game Master confirms.

## 6. Business Opportunity (spaces 3 and 14) — must choose one
- A Vessel Maintenance: pay RM1,000; receive RM2,000 after correctly answering a future Ship Inspection question.
- B Cargo Insurance: pay RM1,500; cancel one future Cargo Damage penalty.
- C Save Capital: nothing.
- Track maintenance investments and unused insurance.

## 7. Port Checkpoints (spaces 9 and 23)
- Pay RM500 fee, answer one Recall question; correct +RM1,000, wrong nothing. No normal Recall reward or penalty on top.

## 8. Event Cards (card sheet from Faris, 19 Dec 2026)
- Every event space (6, 12, 17, 21, 25) draws a random card from the red deck of 10 (decided 19 Dec). Used cards are discarded; the deck reshuffles when empty. Setting: EVENT_DRAW in js/content.js.
- An Event Card that names a difficulty (E04 Application, E07 Recall, E08 Analysis) draws only questions of that difficulty (confirmed 19 Dec). E10 draws from the whole Application deck, any topic.
- Only the event's money applies, not the question card's normal reward or penalty. Moving back does not activate the new space. The turn ends after the event.

| Card | Front | Effect |
|---|---|---|
| E01 | STORM AT SEA! Bad weather affects your voyage. | Pay RM1,000 or move back 2 spaces (player chooses). |
| E02 | PORT CONGESTION! Your vessel is stuck waiting at the port. | Miss one turn. |
| E03 | SUCCESSFUL INSPECTION! Your vessel passes its inspection. | Receive RM1,500. |
| E04 | CARGO DAMAGE! Your cargo is damaged during transportation. | Answer an Application Card (pool A05, A13). Wrong: pay RM2,000. Cargo Insurance cancels this penalty once. |
| E05 | ENGINE FAILURE! Your vessel develops a serious technical problem. | Answer a seaworthiness question (pool A04, A06, AN03). Wrong: pay RM2,000. |
| E06 | SUCCESSFUL NEGOTIATION! You secure a favourable shipping agreement. | Receive RM2,000. |
| E07 | PAYMENT DISPUTE! The charterer refuses to pay the agreed hire or freight. | Answer a Recall Card (pool R10, R11). Wrong: pay RM1,000. |
| E08 | UNJUSTIFIED DEVIATION! Your ship takes an unauthorised route. | Answer an Analysis Card (pool AN06, the only Analysis card on deviation). Wrong: pay RM2,500. |
| E09 | LEGAL PROTECTION! Your company relies on a limitation clause. | Answer a limitation clause question (pool R12, A10, A11, AN07). Correct: avoid a RM2,000 loss. |
| E10 | DELAYED DELIVERY! Your shipment arrives later than expected. | Pay RM1,000, or answer an Application Card (any topic) correctly to avoid payment; wrong pays RM1,000. |

## 9. Twist Cards (card sheet from Faris, 19 Dec 2026)
- Landmark Ruling at space 11, Cargo Claim at 16, Charter Party Dispute at 18; after the normal Analysis challenge; landing only.
- T01 LANDMARK RULING!: every player still in the game (bankrupt excluded), starting with the landing player, answers their own card from the full Recall Implied Duties deck. Finished players answer too but do not move. Correct +RM1,000, wrong -RM500. (Confirmed 19 Dec.)
- T02 CARGO CLAIM!: landing player chooses one opponent; both answer the same question from the Analysis Limitation Clause deck (confirmed 19 Dec); the Game Master gives RM2,000 to the stronger legally supported answer; equally correct (or neither) means nobody is paid.
- T03 CHARTER PARTY DISPUTE!: landing player selects one opponent; both explain the difference between two types of charter parties (the card's own wording is shown; no written answer key). The Game Master judges with a marking guide: identifies two types, explains their differences, gives a relevant example (confirmed 19 Dec). Each judged separately: correct +RM1,500, incorrect -RM1,000.
- A twist penalty that a player cannot pay uses the normal distress rule; the twist then continues.

## 10. Distress and bankruptcy
- Capital never goes below zero; penalties are paid in full.
- Cannot afford a penalty → financial distress. One recovery per player per game: answer one Analysis question; correct +RM2,000; wrong gives nothing and no extra penalty. Then pay the outstanding penalty; if still unable, bankrupt and eliminated.
- Players below RM3,000 are eligible for recovery if it is unused.
- Fairness rule: one wrong answer should not eliminate a player; bankruptcy comes from accumulated losses or a major unpaid penalty.
- The last surviving player wins at once if all other players go bankrupt.

## 11. Winning
- Ends when all remaining players have finished, or at the time limit (recommended 30–45 minutes). At the time limit, finish the current round so everyone has equal turns.
- Bankrupt players cannot win. Finished players rank above unfinished; among finished, highest capital wins. If nobody finished, highest capital wins. Ties: an Analysis question tie-breaker.

## 12. Build stages
1. Visual design: home, maritime board, 30 numbered spaces, tokens, setup.
2. Basic gameplay: dice, movement, turns, starting order, FINISH.
3. Financial system: capital, rewards and penalties, dashboard, Business Opportunities, Port Checkpoints.
4. Challenge cards: question database, random selection, difficulty and topic filtering, answer reveal, authorities, Game Master judging.
5. Advanced: events, twists, insurance, recovery, bankruptcy.
6. Completion: timer, final round, winner, leaderboard, restart.

Keep game logic separate from the visual design.
