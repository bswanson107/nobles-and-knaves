# Nobles & Knaves

A two-player deck-building poker game played with one standard 52-card deck. Nobles begin with red cards; Knaves begin with black cards. Win showdowns to capture cards, lose showdowns to refine your deck, and construct scoring hands to win the game.

The project is digital-first to enable reproducible automated balance testing before physical tabletop playtesting.

## Documentation
- [Rules v0.3](docs/RULES.md): authoritative gameplay specification.
- [Design](docs/DESIGN.md): design goals and balance hypotheses.
- [Architecture](docs/ARCHITECTURE.md): proposed implementation structure.
- [Agent instructions](AGENTS.md): repository-wide engineering requirements.

## Status
Documentation only. No application, dependencies, CI or deployment have been implemented yet.

## Roadmap
1. Scaffold pnpm TypeScript workspace, SvelteKit app and CI.
2. Implement card model, seeded shuffle and exhaustive hand evaluator.
3. Implement deterministic game engine and rule tests.
4. Implement baseline bots and reproducible simulation CLI.
5. Build human-versus-bot and local two-player browser gameplay.
6. Add simulation reports, strategy comparisons and parameter sweeps.
7. Conduct physical playtests and revise rules with owner approval.

## Planned commands
After scaffolding, document and verify `pnpm install`, `pnpm dev`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm simulate`. These commands are not available yet.

## Deployment
Target GitHub Actions for CI and simulation jobs, and Vercel for browser deployment. No paid infrastructure, backend or account system is required for the prototype.
