# Nobles & Knaves

A two-player deck-building poker game played with one standard 52-card deck. Nobles begin with red cards; Knaves begin with black cards. Win showdowns to capture cards, lose showdowns to refine your deck, and construct scoring hands to win the game.

The project is digital-first to enable reproducible automated balance testing before physical tabletop playtesting.

## Documentation

- [Rules v0.3](docs/RULES.md): authoritative gameplay specification.
- [Design](docs/DESIGN.md): design goals and balance hypotheses.
- [Architecture](docs/ARCHITECTURE.md): proposed implementation structure.
- [Agent instructions](AGENTS.md): repository-wide engineering requirements.

## Status

Milestone 3 adds the deterministic round engine, including discard and redraw turns, showdown scoring, stealing, trashing, and player views. The deployed site shows the landing page while bots and browser gameplay are built in later milestones.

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
| `apps/web`           | SvelteKit landing page and browser tests    |
| `apps/simulator`     | Headless Node.js CLI scaffold               |
| `packages/engine`    | Shared game rules, state and hand evaluator |
| `packages/bots`      | Reserved for bot strategies                 |
| `packages/analytics` | Reserved for simulation reporting           |
| `docs`               | Game rules, design, and architecture        |
| `.github/workflows`  | Pull request and main-branch verification   |

## Development

Use Node.js 24.22.3 (see `.nvmrc`) and pnpm 11.25.0 (see `packageManager` in `package.json`). Run these commands from the repository root.

| Command                                                                 | Purpose                                                                                             |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`                                        | Install the locked workspace dependencies                                                           |
| `pnpm dev`                                                              | Start the SvelteKit development server on port 3000                                                 |
| `pnpm lint`                                                             | Run ESLint                                                                                          |
| `pnpm format:check`                                                     | Check Prettier formatting                                                                           |
| `pnpm format`                                                           | Apply Prettier formatting                                                                           |
| `pnpm typecheck`                                                        | Check TypeScript and Svelte across the workspace                                                    |
| `pnpm test`                                                             | Run the Vitest suite                                                                                |
| `pnpm --filter @nobles-and-knaves/web exec playwright install chromium` | Install Chromium for Playwright (add `--with-deps` if system dependencies are missing)              |
| `pnpm test:e2e`                                                         | Build and serve the static site for the Playwright smoke test                                       |
| `pnpm build`                                                            | Build the static site to `apps/web/build` and compile the Node packages to their `dist` directories |
| `pnpm simulate`                                                         | Run the simulator placeholder from TypeScript with Node.js                                          |

If browser downloads are restricted, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to the path of an installed Chromium binary when running `pnpm test:e2e`.

## Development and playtesting workflow

1. Make the requested changes and run the relevant checks.
2. Commit the changes to `main` and push to GitHub.
3. Confirm that GitHub Actions deployed the commit to GitHub Pages.
4. The project owner tests the [deployed game](https://bswanson107.github.io/nobles-and-knaves/) and shares feedback.
5. Repeat the cycle for the next requested changes.

## GitHub Pages

In **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**.
The **Deploy to GitHub Pages** workflow publishes the static web app on each push
to `main`. You can also run it manually from the **Actions** tab.
