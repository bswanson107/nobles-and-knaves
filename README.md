# Pirate Poker

A two-player deck-building poker game played with one standard 52-card deck. Redbeards begin with red cards; Blackbeards begin with black cards. Climb the showdown ladder to capture cards and win by showing five captures.

The project is digital-first to enable reproducible automated balance testing before physical tabletop playtesting.

## Documentation

- [Rules v0.4](docs/RULES.md): authoritative gameplay specification.
- [Design](docs/DESIGN.md): design goals and balance hypotheses.
- [Architecture](docs/ARCHITECTURE.md): proposed implementation structure.
- [Agent instructions](AGENTS.md): repository-wide engineering requirements.

## Status

Browser playtesting is available. Choose Redbeards or Blackbeards, play against the heuristic bot, and review the round history after each showdown. The game runs entirely in the browser.

## Roadmap

1. Scaffold pnpm TypeScript workspace, SvelteKit app and CI.
2. Implement card model, seeded shuffle and exhaustive hand evaluator.
3. Implement deterministic game engine and rule tests.
4. Implement baseline bots and reproducible simulation CLI.
5. Build human-versus-bot and local two-player browser gameplay.
6. Add simulation reports, strategy comparisons and parameter sweeps.
7. Conduct physical playtests and revise rules with owner approval.

## Repository structure

| Path                 | Purpose                                     |
| -------------------- | ------------------------------------------- |
| `apps/web`           | SvelteKit game and browser tests            |
| `apps/simulator`     | Headless seeded simulation CLI              |
| `packages/engine`    | Shared game rules, state and hand evaluator |
| `packages/bots`      | Random and heuristic bot strategies         |
| `packages/analytics` | Reserved for simulation reporting           |
| `docs`               | Game rules, design, and architecture        |
| `.github/workflows`  | Pull request and main-branch verification   |

## Development

Use Node.js 24.22.3 (see `.nvmrc`) and pnpm 11.25.0 (see `packageManager` in `package.json`). Run these commands from the repository root.

| Command                                                            | Purpose                                                                                             |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`                                   | Install the locked workspace dependencies                                                           |
| `pnpm dev`                                                         | Start the SvelteKit development server on port 3000                                                 |
| `pnpm lint`                                                        | Run ESLint                                                                                          |
| `pnpm format:check`                                                | Check Prettier formatting                                                                           |
| `pnpm format`                                                      | Apply Prettier formatting                                                                           |
| `pnpm typecheck`                                                   | Check TypeScript and Svelte across the workspace                                                    |
| `pnpm test`                                                        | Run the Vitest suite                                                                                |
| `pnpm --filter @pirate-poker/web exec playwright install chromium` | Install Chromium for Playwright (add `--with-deps` if system dependencies are missing)              |
| `pnpm test:e2e`                                                    | Build and serve the static site for Playwright gameplay tests                                       |
| `pnpm build`                                                       | Build the static site to `apps/web/build` and compile the Node packages to their `dist` directories |
| `pnpm simulate`                                                    | Build and run the seeded simulation CLI                                                             |

If browser downloads are restricted, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to the path of an installed Chromium binary when running `pnpm test:e2e`.

## Run simulations

```sh
pnpm simulate --games 20 --seed 42 --paired --csv results.csv
```

The CLI prints JSON and optionally writes a per-game CSV. Paired runs use the same
deal seed for two games and swap the bots' factions. The default matchup is
`heuristic-v1` (Redbeards) versus `random-v1` (Blackbeards). The heuristic keeps promising
cards based on its visible hand and makes simple rank-based theft and trash choices.
The 500-round cap is a simulation limit. Reports count capped games separately
from terminal draws and faction wins. Use `--redbeards` and `--blackbeards` to choose strategies. The original
`--nobles` and `--knaves` flags are accepted as aliases, and JSON and CSV retain
the original faction IDs in their capture totals. Reports include folds, first-response folds, lead changes, and rounds from the fifth capture to victory. See `pnpm simulate --help` for matchup,
cap, and experimental deck-size options.

## Development and playtesting workflow

1. Make the requested changes and run the relevant checks.
2. Commit the changes to `main` and push to GitHub.
3. Confirm that GitHub Actions deployed the commit to GitHub Pages.
4. The project owner tests the [deployed game](https://bswanson107.github.io/pirate-poker/) and shares feedback.
5. Repeat the cycle for the next requested changes.

## GitHub Pages

In **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**.
The **Deploy to GitHub Pages** workflow publishes the static web app on each push
to `main`. You can also run it manually from the **Actions** tab.
