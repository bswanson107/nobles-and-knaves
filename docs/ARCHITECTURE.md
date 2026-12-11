# Pirate Poker technical architecture

## Proposed workspace
```text
apps/web/          SvelteKit browser UI
apps/simulator/    Node.js CLI and batch runner
packages/engine/   Pure TypeScript rules, state, evaluator, RNG
packages/bots/     Strategies consuming sanitized views
packages/analytics/ Aggregation and report generation
docs/              Rules and design documentation
.github/workflows/ CI and manual simulation workflows
```
Use pnpm workspaces, strict TypeScript, ESLint, Prettier, Vitest and Playwright. Choose compatible supported Node and pnpm versions during scaffolding and pin them. Keep dependencies minimal. Browser-only gameplay; no backend, database, accounts or online multiplayer initially. Use a static-compatible SvelteKit deployment where practical.

## Dependency direction
Engine has no dependency on apps, bots or analytics. Bots depend on engine public types and permitted utilities. Simulator orchestrates engine and bots and passes completed records to analytics. Web uses the same engine and bots. Analytics consumes records, not mutable engine internals.

## Engine contracts (illustrative, refine during implementation)
- Card: immutable unique ID, rank, suit. Color derives from suit, never ownership.
- GameConfig: approved defaults, validated experimental overrides. Keep the standard 52-card universe fixed for v0.3.
- GameState: round, starting and active player, phase, scores, each player's draw/hand/discard zones, global trash, RNG state, showdown result and terminal status. Ownership derives from zones or is validated against them.
- Action: discard selected IDs (empty allowed), steal selected ID or pass, trash selected ID or pass. Automatic phases handle shuffle, draw, showdown, scoring and reset deterministically.
- createGame(config, seed), legalActions(state), applyAction(state, action), getPlayerView(state, playerId). Avoid materializing huge action spaces for future configurations; default discard subsets are at most 128.
- evaluateHand(fiveCards), selectMandatoryHand(sevenCards), compareShowdownHands(a,b). Keep selection and comparison distinct. Return category, VP, tiebreak vector and selected IDs.
- Use immutable or copy-on-write transitions, serializable data, seeded PRNG with explicit state and unbiased Fisher-Yates shuffle. The shuffle uses Xorshift32 with a nonzero unsigned 32-bit seed and returns its final state. Fisher–Yates uses rejection sampling for bounded choices. Separate bot randomness from game randomness.
- Emit deterministic events for draws (private), discards, showdown, score changes, captures, trash, round start and terminal result. Redact private events from player views. Full replay logs are privileged and may contain hidden data.

## State machine
Preparation -> discard 1 (starter, opponent) -> discard 2 (starter, opponent) -> showdown -> score both -> terminal OR steal/pass -> trash/pass -> next round. Skip unavailable modification actions and skip both on ties. Validate actor, phase, ownership, card uniqueness, draw capacity and minimum deck size. Illegal actions leave state and RNG unchanged. Check conservation and hand sizes at appropriate phase boundaries.

## Testing
Exhaustive category examples and all 13 circular straights/straight flushes; invalid wraps; same-color non-flush; kicker comparisons; exact ties; mandatory scoring over stronger non-scoring subsets; quads over full house for selection but not showdown; both scoring simultaneously including overshoot and exact draw. Test discard limits, pass, turn alternation, no discard recycling, capture of unused cards, recapture, steal-before-trash, minimum size boundaries, permanent trash, full reshuffle, no post-terminal actions, hidden view redaction, deterministic replay and conservation across randomized legal games. Add browser tests for a complete human-vs-bot game and hot-seat privacy.

## Bots and simulation
The Redbeards and Blackbeards use the stable faction IDs `nobles` and `knaves` respectively in engine state and simulation output.

Bots receive only player view, legal action information and independent seeded randomness. Start with random legal and deterministic heuristic policies. Do not call LLMs per action. Use bounded decision budgets and explicit strategy versions. CLI should support game count, base seed, bot matchup, configuration overrides and round cap. Derive per-game seeds independently of worker scheduling; use paired swapped-seat comparisons. Produce JSON summary, CSV game-level results and optionally detailed replay logs for selected seeds. Include config, commit/version, seed, bot versions, duration and outcome labels. Distinguish terminal win, terminal draw, proven stall, round-cap truncation and execution error. Only label a stall when no possible legal continuation can change the outcome; repeated random states alone are insufficient. A configurable simulation cap (proposed initial 500 rounds) prevents infinite jobs without changing game rules. Benchmark before adding parallel workers or optimizing evaluator.

## Web UI
Provide rules reference, hand and public discard display, selection and redraw controls, mandatory showdown explanation, score, deck sizes, steal/trash controls, round history and restart. Human-vs-bot first; local hot-seat with explicit handoff and hidden hands next. Never expose hidden state in rendered UI; local browser users can technically inspect memory, so this is not a secure online multiplayer architecture. Use accessible controls and responsive layouts.

## CI/CD
GitHub Actions on PRs and main: frozen pnpm install, lint, typecheck, unit tests, build; add Playwright smoke tests once UI exists. Manual workflow for bounded simulation runs with validated inputs and downloadable artifacts. Set job timeouts and avoid unbounded artifact sizes. Each push to main deploys the static apps/web build to GitHub Pages. The project owner tests the deployed site and directs the next iteration. No secrets needed for core engine. Deployment configuration and service limits must be verified during setup.

## Initial milestone
Scaffold workspace and placeholder page only, establish scripts and CI, verify checks, update README with actual commands. The scaffolding milestone is complete. See the README roadmap for the implementation order. Proposed interfaces, simulation cap and package layout are engineering defaults, not additional game rules.
