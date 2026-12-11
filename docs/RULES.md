# Pirate Poker — Rules v0.3

## Setup and objective
Two players use exactly one standard 52-card deck, without jokers. Redbeards own the 26 hearts and diamonds; Blackbeards own the 26 clubs and spades. Factions have identical mechanics. Each starts at zero victory points (VP). First to reach or exceed 3 VP wins, subject to simultaneous victory below. There is no round limit.

## Round sequence
1. Independently shuffle each player's entire owned deck and draw seven cards each. Blackbeards start round one; alternate the starting player each subsequent round.
2. Starting player discards and redraws, then the other player does so.
3. Repeat step 2 in the same order.
4. Reveal both seven-card hands simultaneously, determine mandatory five-card hands, compare showdown strength, and award both players their VP.
5. If the game ends, stop. Otherwise resolve stealing first, then trashing, if applicable.
6. Gather each player's remaining owned cards from all zones, including captured cards, and begin the next round with a fresh shuffle.

Each discard action selects zero to seven cards from the current hand, limited by the remaining draw pile. Draw exactly as many replacements from that pile. Discards are public and remain individually visible throughout the round; they cannot be redrawn until the next round. Passing is legal. No shared cards.

## Mandatory hand selection and showdown
Classify each five-card subset into exactly one category using ordinary poker patterns (with circular straights below). A straight flush is not also a flush for selection purposes; a full house is not classified as three of a kind. Evaluate all 21 subsets. Select the category highest in selection priority, then the strongest within-category hand using tiebreakers. Players cannot voluntarily select an inferior hand.

| Hand | Selection priority (1 best) | Showdown rank (1 best) | VP |
|---|---:|---:|---:|
| Four of a kind | 1 | 9 | 3 |
| Full house | 2 | 8 | 2 |
| Three of a kind | 3 | 7 | 1 |
| Straight flush | 4 | 1 | 0 |
| Flush | 5 | 2 | 0 |
| Straight | 6 | 3 | 0 |
| Two pair | 7 | 4 | 0 |
| One pair | 8 | 5 | 0 |
| High card | 9 | 6 | 0 |

Compare selected hands by showdown rank, then conventional poker tiebreakers. Suits have no ranking. Aces are high. For flush/high card compare descending ranks lexicographically; pair: pair rank then descending kickers; two pair: higher pair, lower pair, kicker; trips: trip rank then descending kickers; full house: trip then pair; quads: quad rank then kicker. Straight and straight flush use the following explicit order, strongest first:

1. 10 J Q K A
2. J Q K A 2
3. Q K A 2 3
4. K A 2 3 4
5. A 2 3 4 5
6. 9 10 J Q K
7. 8 9 10 J Q
8. 7 8 9 10 J
9. 6 7 8 9 10
10. 5 6 7 8 9
11. 4 5 6 7 8
12. 3 4 5 6 7
13. 2 3 4 5 6

All five ranks must be distinct for a straight. A flush requires all five cards of the same suit, not merely the same color. Royal flush is a straight flush. Equal category and equal tiebreak values constitute an exact tie. Equivalent subsets may use a stable card-ID ordering for display only; it must not affect comparison.

## Scoring and victory
Both players earn VP from their mandatory selected hand, independent of the round result. Add both awards before checking victory. If exactly one player reaches or exceeds 3 VP, that player wins. If both reach or exceed 3 VP on the same showdown, the stronger showdown hand wins regardless of cumulative VP totals. If their showdown hands tie exactly, the game ends in a draw. Example: a player with 0 VP plays quads and an opponent with 1 VP plays a full house; both reach 3 VP, and the full house wins the game. No deck modification occurs after terminal victory or draw.

## Deck modification
For a nonterminal showdown with a winner, the winner may steal one card from any of the loser's seven revealed cards, including the two unused cards. Transfer ownership permanently; captured cards can be recaptured in later rounds. The loser then may permanently trash one card from their remaining hand or discard pile, not from the draw pile. Both actions are optional. Neither action may reduce a player's total owned deck below seven cards. Check the minimum after each action; if the loser has eight cards and one is stolen, trashing is unavailable. Trashed cards never return. An exact showdown tie permits neither action, but both players still score.

## Information
Public: scores, deck sizes, visible discards, stolen and trashed cards, turn order and revealed showdown cards. Private: current unrevealed hands and draw order. Players can remember public history; no inspection of hidden piles is allowed. All seven cards are revealed at showdown.

## Reset and constraints
Reshuffle all currently owned cards independently each round, even if draw piles were not exhausted. Scores, ownership and permanent trash persist. No additional physical components required (scores may be remembered). Defaults: 26 starting cards per faction, seven-card hands, five-card showdown, two discard opportunities, one optional steal, one optional trash, seven-card minimum, 3 VP target.

## Unresolved physical rule
There is no approved stalemate resolution. Games can theoretically continue indefinitely. Simulation safeguards must not change physical rules or count truncation as a terminal draw.
