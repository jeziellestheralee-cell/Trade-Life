# Trade Life: The Shipping Journey

A browser version of Group 4's board game on Carriage of Goods by Sea (the common law approach). Two to six shipping companies spin a 1–10 wheel and sail a 100-space route, answer challenge cards judged by a Game Master, and manage their capital.

- `js/engine.js`: game rules (no screen code)
- `js/content.js`: board spaces, money values, Event Cards and Twist Cards
- `js/cards.js`: the 40 challenge cards (explanations proposed, case authorities pending verification)
- `js/route.js`: the shape of the winding route (waypoints)
- `js/ui.js`, `index.html`, `css/style.css`: the screens
- `CONFIRMED_RULES.md`: the group's confirmed rules

Run the tests with `node --test tests/`.

## Online rooms

The Game Master opens the site, taps **Host an online game** and reads out the 5-character room code. Players open the same site on their own devices, tap **Join a game** and enter the code. The Game Master's screen runs the rules (`js/engine.js`); player devices connect to it peer-to-peer through the free PeerJS broker (`js/net.js`). Keep the Game Master's tab open for the whole game.
