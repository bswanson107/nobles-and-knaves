<script lang="ts">
  import { captureTarget, showdownOrder } from '@pirate-poker/engine';
</script>

<details>
  <summary>How to play</summary>
  <p>
    Win by showing {captureTarget} captured cards in one hand. Redbeards start with
    hearts and diamonds. Blackbeards start with clubs and spades and open the first
    round.
  </p>
  <ol>
    <li>
      Each crew draws seven. The opener swaps any number of cards the draw pile
      can replace, then chooses five to show.
    </li>
    <li>
      The other crew may fold or play. Playing gives you one swap before you
      choose five. Beat the standing hand to take the lead and send the decision
      back to the other crew.
    </li>
    <li>
      Fold and the winner steals one card. Fail to beat the standing hand and
      the winner steals two. The app ends a challenge as soon as your swapped
      hand has no winning five-card combination. The loser may then trash one
      card.
    </li>
    <li>
      Steal original-color cards from the loser’s final hand. Trash one of your
      original-color cards from hand or discards. Each crew keeps at least seven
      cards.
    </li>
    <li>
      After any swap, show five captured cards to win immediately. Captured
      cards stay with their new crew.
    </li>
  </ol>
  <p>
    Reshuffle all owned cards and alternate the opener for the next round.
    During a round, discarded cards stay out of the draw pile.
  </p>
  <h3>Hand rankings</h3>
  <ol>
    {#each showdownOrder as category (category)}
      <li>{category.replaceAll('-', ' ')}</li>
    {/each}
  </ol>
  <p>
    Use standard poker tiebreakers. The ace can be low in A–2–3–4–5 or high in
    10–J–Q–K–A. Five cards of one suit only earn a suit-based rank when they
    form a straight flush.
  </p>
</details>

<style>
  details {
    border: 1px solid #cdbda2;
    border-radius: 0.6rem;
    padding: 0.75rem 1rem;
    background: #fff9eb;
  }
  summary {
    font-weight: 700;
    cursor: pointer;
  }
  ol {
    padding-inline-start: 1.35rem;
  }
  li {
    margin-block: 0.25rem;
  }
</style>
