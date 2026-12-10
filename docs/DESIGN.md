# Game design

## Vision
A compact, replayable tabletop duel using only a standard deck. The red Nobles and black Knaves evoke a historical class struggle without asymmetric mechanics. Digital development exists to validate balance and support human playtesting, not replace the physical game.

## Core incentives
Conquest: strong non-scoring hands win rounds and permit capturing cards. Capturing an opposing rank unlocks trips/full houses and potentially quads. Refinement: losses allow optional trashing and may shrink the deck through capture, increasing draw consistency. Scoring: mandatory scoring hands earn VP but rank below non-scoring hands, exposing valuable cards to theft. A player can win the game while losing most showdowns.

## Design hypotheses (not established results)
- Deck growth can dilute useful combinations; thinning can compensate for losing, but may also become dominant.
- One trash per loss is the initial baseline, replacing the earlier two-trash proposal.
- Mandatory selection prevents intentionally choosing inferior subsets at showdown, but intentional weakening during discard remains legal.
- Scoring can expose captured ranks to recapture, creating tension between scoring now and pursuing quads later.
- Quads require both opposing copies of a rank if both original copies are retained. Their instant scoring potential is tempered by low showdown rank and simultaneous victory rules.
- Alternating initiative may reduce information advantage; measure it rather than assume fairness.
- Seven-card decks can guarantee repeatable scoring or create deadlocks. Do not assume all such states are terminal.

## Playtesting metrics
Track terminal wins by faction, starting seat and strategy; exact draws, proven stalls and truncations separately; rounds per game (distribution and percentiles); scoring paths and hand categories; steals, recaptures, trashes and passes; deck size over time; first scoring round; comeback rates by score and prior round losses; runtime and reproducibility. Report sample size, seeds, rules configuration, bot versions and uncertainty. Compare paired seeds with swapped strategy assignments. Avoid interpreting random-bot results as optimal play.

## Experiment plan
Begin with random legal and simple heuristic bots. Compare conquest-first, scoring-first and thinning-oriented strategies, then add bounded search or Monte Carlo sampling from information available to players. Sweep trash limits, score targets and minimum deck sizes only as explicitly labeled experimental variants. Keep the approved baseline unchanged. Record hypotheses and results in versioned reports.

## Human testing
Test early for clarity, pace, meaningful choices, perceived fairness and enjoyment. Simulations cannot establish whether a game is fun. No fixed duration target or physical stalemate rule has been approved. Prioritize easy setup, straightforward rules and strategic depth without extra components.
