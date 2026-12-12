<script lang="ts">
  import {
    createStandardDeck,
    isCapture,
    players,
    showdownOrder,
    suits,
  } from '@pirate-poker/engine';
  import type {
    Card,
    CardId,
    HandCategory,
    Player,
    Suit,
  } from '@pirate-poker/engine';
  import CardFace from './CardFace.svelte';
  import { faction } from './cards.js';

  let {
    owned,
    trash,
  }: {
    owned: Readonly<Record<Player, readonly Card[]>>;
    trash: readonly Card[];
  } = $props();
  let rankings: InstanceType<typeof globalThis.HTMLDialogElement>;
  let inventory: InstanceType<typeof globalThis.HTMLDialogElement>;
  const deck = new Map(createStandardDeck().map((card) => [card.id, card]));
  const examples: Record<HandCategory, readonly CardId[]> = {
    'straight-flush': [
      'hearts-10',
      'hearts-11',
      'hearts-12',
      'hearts-13',
      'hearts-14',
    ],
    'four-of-a-kind': [
      'clubs-9',
      'diamonds-9',
      'hearts-9',
      'spades-9',
      'clubs-14',
    ],
    'full-house': [
      'clubs-8',
      'hearts-8',
      'spades-8',
      'clubs-13',
      'diamonds-13',
    ],
    straight: ['hearts-5', 'spades-6', 'hearts-7', 'clubs-8', 'diamonds-9'],
    'three-of-a-kind': [
      'clubs-7',
      'diamonds-7',
      'spades-7',
      'hearts-11',
      'spades-14',
    ],
    'two-pair': [
      'hearts-6',
      'spades-6',
      'diamonds-12',
      'hearts-12',
      'clubs-14',
    ],
    'one-pair': ['clubs-5', 'spades-5', 'hearts-9', 'clubs-11', 'diamonds-13'],
    'high-card': ['clubs-2', 'diamonds-6', 'hearts-9', 'spades-11', 'clubs-14'],
  };
  const labels: Record<HandCategory, string> = {
    'straight-flush': 'Straight flush',
    'four-of-a-kind': 'Four of a kind',
    'full-house': 'Full house',
    straight: 'Straight',
    'three-of-a-kind': 'Three of a kind',
    'two-pair': 'Two pair',
    'one-pair': 'Pair',
    'high-card': 'High card',
  };
  const homeSuits: Record<Player, readonly Suit[]> = {
    nobles: ['hearts', 'diamonds'],
    knaves: ['clubs', 'spades'],
  };
  const aceLow = (card: Card) => (card.rank === 14 ? 1 : card.rank);
  const byRank = (a: Card, b: Card) => aceLow(a) - aceLow(b);
  const bySuitAndRank = (a: Card, b: Card) =>
    suits.indexOf(a.suit) - suits.indexOf(b.suit) || byRank(a, b);
</script>

{#snippet row(label: string, cards: readonly Card[])}
  <div class="inventory-row">
    <h4>{label}</h4>
    <div class="cards">
      {#each cards as card (card.id)}
        <CardFace {card} small />
      {:else}
        <span>None</span>
      {/each}
    </div>
  </div>
{/snippet}

<div class="tools">
  <button
    type="button"
    aria-haspopup="dialog"
    onclick={() => rankings.showModal()}
    >Hand Rankings <span aria-hidden="true">(i)</span></button
  >
  <button
    type="button"
    aria-haspopup="dialog"
    aria-label="Deck inventory"
    title="Deck inventory"
    onclick={() => inventory.showModal()}
    ><span class="deck-icon" aria-hidden="true">♠</span></button
  >
</div>

<dialog bind:this={rankings} aria-labelledby="ranking-title">
  <header>
    <h2 id="ranking-title">Hand Rankings</h2>
    <button type="button" onclick={() => rankings.close()}>Close</button>
  </header>
  <ol>
    {#each showdownOrder as category (category)}
      <li>
        <strong>{labels[category]}</strong>
        <div class="cards">
          {#each examples[category] as id (id)}
            <CardFace card={deck.get(id)!} small />
          {/each}
        </div>
      </li>
    {/each}
  </ol>
</dialog>

<dialog bind:this={inventory} aria-labelledby="inventory-title">
  <header>
    <h2 id="inventory-title">Deck inventory</h2>
    <button type="button" onclick={() => inventory.close()}>Close</button>
  </header>
  {#each players as player (player)}
    <section aria-label={faction[player]}>
      <h3>{faction[player]}</h3>
      {#each homeSuits[player] as suit (suit)}
        {@render row(
          suit,
          owned[player].filter((card) => card.suit === suit).sort(byRank),
        )}
      {/each}
      {@render row(
        'Captured',
        owned[player]
          .filter((card) => isCapture(card, player))
          .sort(bySuitAndRank),
      )}
    </section>
  {/each}
  <section aria-label="Trashed cards">
    {@render row('Trashed', [...trash].sort(bySuitAndRank))}
  </section>
</dialog>

<style>
  .tools,
  header,
  .cards {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }
  .tools {
    margin-block: 0.5rem;
  }
  header {
    justify-content: space-between;
  }
  button {
    min-height: 2.5rem;
    border: 1px solid #cdbda2;
    border-radius: 0.4rem;
    background: #fff9eb;
    color: #211c15;
    padding: 0.35rem 0.7rem;
    font: inherit;
    font-weight: 650;
    cursor: pointer;
  }
  .deck-icon {
    display: inline-grid;
    place-items: center;
    vertical-align: middle;
    width: 1.1rem;
    height: 1.45rem;
    border: 1px solid currentColor;
    border-radius: 0.2rem;
    box-shadow:
      0.14rem 0.14rem #fff9eb,
      0.2rem 0.2rem currentColor;
  }
  dialog {
    box-sizing: border-box;
    width: min(42rem, calc(100% - 1rem));
    max-height: 88dvh;
    border: 1px solid #cdbda2;
    background: #f7f2e8;
    color: #262321;
    border-radius: 0.7rem;
    padding: 0 0.7rem 0.8rem;
  }
  dialog::backdrop {
    background: #101a22bb;
  }
  header {
    position: sticky;
    top: 0;
    z-index: 1;
    background: #f7f2e8;
    padding-block: 0.65rem;
  }
  h2,
  h3,
  h4 {
    margin: 0;
    font-family: Georgia, serif;
  }
  h3 {
    margin-block: 0.55rem 0.2rem;
  }
  h4 {
    text-transform: capitalize;
  }
  ol {
    margin-block: 0.3rem;
    padding-inline-start: 1.65rem;
  }
  li,
  .inventory-row {
    margin-bottom: 0.45rem;
  }
  .cards :global(.card) {
    flex: none;
  }
  .cards {
    overflow-x: auto;
    padding-block: 0.1rem 0.25rem;
  }
</style>
