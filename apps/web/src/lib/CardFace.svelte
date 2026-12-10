<script lang="ts">
  import type { Card } from '@nobles-and-knaves/engine';
  import { cardDisplay } from './cards.js';

  let { card, small = false }: { card: Card; small?: boolean } = $props();
  const face = $derived(cardDisplay(card));
</script>

<span
  class="card"
  class:red={face.red}
  class:small
  role="img"
  aria-label={face.label}
>
  <span class="corner" aria-hidden="true"
    >{face.rank}<span>{face.suit}</span></span
  >
  <span class="suit" aria-hidden="true">{face.suit}</span>
</span>

<style>
  .card {
    box-sizing: border-box;
    display: grid;
    width: var(--card-width, clamp(2.75rem, 8.2vw, 4.35rem));
    aspect-ratio: 0.7;
    border: 1px solid #cdbfa9;
    border-radius: 0.4rem;
    background: #fff9eb;
    color: #262321;
    position: relative;
    text-align: left;
    font:
      700 var(--card-rank-size, 1rem)/1 Georgia,
      serif;
  }

  .red {
    color: #922a38;
  }
  .corner {
    position: absolute;
    top: 0.29rem;
    left: 0.3rem;
    display: grid;
    justify-items: center;
  }

  .corner span {
    font-size: 0.82em;
  }
  .suit {
    place-self: center;
    margin-top: 0.5rem;
    font-size: clamp(1.2rem, 4.4vw, 2.4rem);
  }

  .small {
    width: var(--card-width, 2.3rem);
    font-size: var(--card-rank-size, 0.8rem);
  }
  .small .suit {
    font-size: 1.1rem;
  }
  @media (max-width: 36rem), (hover: none) and (pointer: coarse) {
    .corner {
      top: 0.22rem;
    }

    .corner span {
      display: none;
    }

    .suit {
      margin-top: 0;
      font-size: var(--card-suit-size, 1.15rem);
    }

    .small .suit {
      font-size: var(--card-suit-size, 1rem);
    }
  }
</style>
