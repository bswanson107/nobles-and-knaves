<script lang="ts">
  import { handPoints, showdownOrder } from '@nobles-and-knaves/engine';
  import type { HandCategory } from '@nobles-and-knaves/engine';

  let {
    expanded = false,
    inModal = false,
  }: { expanded?: boolean; inModal?: boolean } = $props();
  const id = $props.id();

  const patterns: Record<HandCategory, [name: string, description: string]> = {
    'straight-flush': [
      'Straight flush',
      'Five ranks in sequence, all the same suit',
    ],
    flush: ['Flush', 'Five cards of the same suit'],
    straight: ['Straight', 'Five ranks in sequence'],
    'two-pair': ['Two pair', 'Two different pairs'],
    'one-pair': ['One pair', 'Two cards of the same rank'],
    'high-card': ['High card', 'Highest card when no other pattern fits'],
    'three-of-a-kind': ['Three of a kind', 'Three cards of the same rank'],
    'full-house': ['Full house', 'Three of one rank and two of another'],
    'four-of-a-kind': ['Four of a kind', 'Four cards of the same rank'],
  };
</script>

{#snippet objective()}
  <p class="goal">
    <strong>First to 3 victory points (VP) wins.</strong>
    Win showdowns to steal cards, then use matching ranks to score points.
  </p>
{/snippet}

{#snippet roundRules()}
  <section aria-labelledby={id + '-round'}>
    <h3 id={id + '-round'}>How a round works</h3>
    <ol class="steps">
      <li>
        <strong>Draw and swap.</strong> You each draw seven cards from your own deck.
        On each of your two turns, select cards to replace and click Redraw, or Pass
        to keep them all.
      </li>
      <li>
        <strong>Reveal and score.</strong> At showdown, both players reveal their
        cards. The game automatically picks the five-card hand worth the most points.
        If several hands earn the same points, it picks the strongest of those hands.
        Both players earn their hand’s points.
      </li>
      <li>
        <strong>Change your deck.</strong> If the game continues, the showdown winner
        may steal one of the loser’s revealed cards. The loser may then permanently
        remove one card from their hand or discards. Each deck must keep at least
        seven cards. Shuffle your updated deck for the next round.
      </li>
    </ol>
    <p class="example">
      <strong>Example.</strong> A flush beats a full house at showdown. The flush
      earns 0 VP and the full house still earns 2 VP.
    </p>
    <p>
      If both players reach 3 VP in the same round, the stronger showdown hand
      wins the game. If their hands tie, the game is a draw.
    </p>
  </section>
{/snippet}

{#snippet rankings()}
  <section aria-labelledby={id + '-hands'}>
    <h3 id={id + '-hands'}>Showdown hands</h3>
    <table aria-labelledby={id + '-hands'}>
      <caption>Strongest at the top, weakest at the bottom</caption>
      <thead>
        <tr><th scope="col">Hand</th><th scope="col">Points</th></tr>
      </thead>
      <tbody>
        {#each showdownOrder as category (category)}
          <tr class:scoring={handPoints[category] > 0}>
            <th scope="row">
              {patterns[category][0]}
              <small>{patterns[category][1]}</small>
            </th>
            <td>{handPoints[category]} VP</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="hand-note">
      Straights can wrap past ace, as in Q–K–A–2–3. A flush needs one suit.
      Suits have equal strength.
    </p>
  </section>
{/snippet}

{#if inModal}
  <div class="modal-guide">
    {@render rankings()}
    {@render objective()}
    {@render roundRules()}
  </div>
{:else}
  <details open={expanded}>
    <summary><h2>How to play</h2></summary>
    {@render objective()}
    <div class="guide">
      {@render roundRules()}
      {@render rankings()}
    </div>
  </details>
{/if}

<style>
  details {
    margin-top: 1rem;
    padding: clamp(1rem, 3vw, 1.6rem);
    border: 1px solid #d6c7b4;
    border-radius: 0.72rem;
    background: #fff9eb;
  }

  summary {
    align-content: center;
    min-height: 44px;
    cursor: pointer;
  }

  h2,
  h3 {
    font-family: Georgia, serif;
    line-height: 1.12;
    margin: 0;
  }

  h2 {
    display: inline;
    font-size: clamp(1.55rem, 4vw, 2.35rem);
  }

  h3 {
    font-size: 1.35rem;
  }

  .goal {
    margin: 0.8rem 0 1.25rem;
  }

  .guide {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
    gap: clamp(1.25rem, 4vw, 2.5rem);
    line-height: 1.48;
  }

  .modal-guide {
    line-height: 1.48;
  }

  .modal-guide .goal {
    margin-top: 1.25rem;
  }

  .steps {
    padding-inline-start: 1.55rem;
  }

  .steps li + li {
    margin-top: 0.75rem;
  }

  .steps li::marker {
    color: #791e2a;
    font-weight: 700;
  }

  .example {
    background: #f6ead3;
    border-inline-start: 3px solid #a57339;
    padding: 0.7rem 0.85rem;
  }

  table {
    border-collapse: collapse;
    width: 100%;
  }

  caption {
    text-align: start;
    margin: 0.35rem 0 0.55rem;
  }

  th,
  td {
    padding: 0.4rem 0.6rem;
    border-bottom: 1px solid #e2d7c8;
    text-align: start;
  }

  thead {
    background: #182e28;
    color: #fff9eb;
  }

  td,
  thead th:last-child {
    text-align: end;
    white-space: nowrap;
  }

  td {
    font-variant-numeric: tabular-nums;
  }

  small {
    display: block;
    font-weight: 400;
  }

  .scoring {
    background: #f6ead3;
  }

  .scoring td {
    color: #791e2a;
    font-weight: 700;
  }

  .hand-note {
    font-size: 0.875rem;
    margin-bottom: 0;
  }
</style>
