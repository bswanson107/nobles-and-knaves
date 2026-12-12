# Pirate Poker technical architecture

The TypeScript engine owns the five-card evaluator, deterministic shuffle, legal actions, and game transitions. SvelteKit and the simulator consume the engine and run the same bots. The Redbeards and Blackbeards use the stable faction IDs `nobles` and `knaves` respectively.

## Round transitions

The opener swaps and shows. The challenger can fold or commit to a swap and show. The engine checks instant victory after every swap and, when the player selects their five, compares only those cards with the standing hand. A stronger challenge changes the leader. A fold or failed challenge triggers theft followed by optional trash. A subsequent round reshuffles all owned cards independently.

All cards occupy exactly one ownership zone or the permanent trash. Taken cards move into a holding zone until the next shuffle. Original allegiance derives from immutable suit color. The player view exposes only that player’s hand and legal actions, together with public information. Neither browser rendering nor bots depend on hidden opponent cards or draw order.

## Reproducibility and deployment

The engine uses a seeded shuffle and the bots use separate deterministic random streams. The simulator can pair deal seeds with swapped bot assignments and report captures, folds, changes of lead, and rounds to win after reaching five captures. Round-limit truncations are separate from wins.

GitHub Actions runs frozen dependency installation, lint, format, typecheck, unit tests, builds and Playwright. Pushes to main publish the static web build to GitHub Pages.
