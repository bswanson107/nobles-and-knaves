# Agent instructions

## Authority and scope
Read docs/RULES.md, docs/DESIGN.md and docs/ARCHITECTURE.md before implementation. RULES.md is authoritative for gameplay. Architecture is an implementation proposal; design hypotheses are not rules. Ask the owner about conflicting or missing rules rather than silently inventing mechanics. Do not change approved rules or default balance parameters without explicit approval. Experimental configurations must be labeled and separate from defaults.

## Engineering requirements
- Use strict TypeScript, pnpm workspaces, SvelteKit, Vitest and Playwright. Prefer small, reviewable changes and minimal dependencies.
- Keep the engine independent of UI, filesystem, network, clocks and framework code. All game transitions must be deterministic given state, action and seeded RNG state.
- Keep one authoritative rules implementation. UI, bots and simulator must use it, not duplicate it.
- Expose sanitized player views to bots and human clients; never expose opponent hands or draw order before permitted revelation. Bots may reason from public history but may not inspect hidden state or RNG state.
- Validate actions in the engine. Illegal actions must not mutate state or consume randomness.
- Preserve card identity and conservation: each of 52 cards occupies exactly one valid zone, including permanent trash. Ownership changes only through stealing or trashing.
- Separate hand selection priority from showdown comparison. Enumerate all 21 five-card subsets of seven cards; use exact category classification and standard within-category kickers with the specified circular straight ordering.
- Make numerical balance settings configurable with validated defaults. Do not assume all arbitrary combinations of settings are valid.
- Use seeded randomness, stable iteration order, serializable state and reproducible action logs. No Math.random in engine or bots.
- Test every rule, edge case and invariant; include regression tests for bugs. Never weaken tests just to pass CI.
- Report stalled games, exact terminal draws and simulation round-limit truncations separately. A simulation limit is not a physical game rule.
- Do not add authentication, database, remote multiplayer, external AI calls, paid services or unnecessary infrastructure without approval.

## Workflow
Implement only the requested scope. Run relevant lint, typecheck, tests and builds; report exact commands, failures and anything not verified. Update documentation when interfaces or commands change. Keep secrets out of source and logs. Commit lockfile; use frozen installs in CI. Commit requested changes to main and push. Verify the automatic GitHub Pages deployment, then share the deployed link, checks and unresolved decisions with the owner. The owner tests the site and directs the next iteration.
