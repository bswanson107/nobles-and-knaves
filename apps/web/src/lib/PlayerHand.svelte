<script lang="ts">
  import { tick } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import type { Card, CardId } from '@nobles-and-knaves/engine';
  import CardFace from './CardFace.svelte';
  import { cardDisplay } from './cards.js';

  type HandPointerEvent = Parameters<
    NonNullable<HTMLButtonAttributes['onpointerdown']>
  >[0];
  type HandKeyEvent = Parameters<
    NonNullable<HTMLButtonAttributes['onkeydown']>
  >[0];

  let {
    cards,
    selection,
    select,
    reorder,
    hidden,
    busy,
  }: {
    cards: readonly Card[];
    hidden: readonly CardId[];
    busy: boolean;
    selection: readonly CardId[];
    select: (card: Card) => void;
    reorder: (source: CardId, target: CardId) => void;
  } = $props();

  let drag = $state<{
    source: CardId;
    pointer: number;
    x: number;
    y: number;
  } | null>(null);
  let target = $state<CardId | null>(null);
  let moved = false;

  function begin(event: HandPointerEvent, source: CardId) {
    if (!event.isPrimary || event.button !== 0) return;
    moved = false;
    drag = {
      source,
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event: HandPointerEvent) {
    if (!drag || drag.pointer !== event.pointerId) return;
    if (
      !moved &&
      Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6
    )
      return;
    moved = true;
    const button = globalThis.document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest('[data-hand-card]');
    target =
      cards.find((card) => card.id === button?.getAttribute('data-hand-card'))
        ?.id ?? null;
  }

  function end(event: HandPointerEvent, drop: boolean) {
    if (!drag || drag.pointer !== event.pointerId) return;
    if (drop) {
      move(event);
      if (target && target !== drag.source) reorder(drag.source, target);
    }
    drag = null;
    target = null;
  }

  async function moveWithKeyboard(
    event: HandKeyEvent,
    card: Card,
    index: number,
  ) {
    if (
      !event.altKey ||
      (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')
    )
      return;
    event.preventDefault();
    const neighbor = cards[index + (event.key === 'ArrowLeft' ? -1 : 1)];
    if (!neighbor) return;
    const button = event.currentTarget;
    reorder(card.id, neighbor.id);
    await tick();
    button.focus();
  }
</script>

<div
  class="hand"
  role="group"
  aria-label="Your cards"
  aria-describedby="hand-reorder-instructions"
>
  {#each cards as card, index (card.id)}
    <button
      type="button"
      aria-label={cardDisplay(card).label}
      aria-pressed={selection.includes(card.id)}
      data-hand-card={card.id}
      disabled={busy}
      class:in-flight={hidden.includes(card.id)}
      class:drop-target={target === card.id && drag?.source !== card.id}
      class:dragging={drag?.source === card.id && target !== null}
      onpointerdown={(event) => begin(event, card.id)}
      onpointermove={move}
      onpointerup={(event) => end(event, true)}
      onpointercancel={(event) => end(event, false)}
      onlostpointercapture={(event) => end(event, false)}
      onkeydown={(event) => moveWithKeyboard(event, card, index)}
      onclick={(event) => {
        if (!moved || event.detail === 0) select(card);
      }}
    >
      <CardFace {card} />
    </button>
  {/each}
</div>

<style>
  .hand {
    display: flex;
    flex-wrap: wrap;
    gap: 0.38rem;
    margin: 0.5rem 0 0.8rem;
  }

  button {
    padding: 0;
    border: 0;
    border-radius: 0.4rem;
    background: transparent;
    cursor: grab;
    touch-action: pan-y pinch-zoom;
    user-select: none;
    transition:
      transform 140ms ease,
      box-shadow 140ms ease;
  }

  @media (max-width: 36rem) {
    .hand {
      --card-width: 100%;
      --card-suit-size: 1.65rem;
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 3.6rem));
      gap: 0.55rem;
    }

    button {
      min-height: 44px;
    }
  }

  @media (max-width: 36rem) and (max-height: 32rem) {
    .hand {
      grid-template-columns: repeat(4, minmax(0, 3rem));
      --card-suit-size: 1.15rem;
    }
  }

  @media (orientation: landscape) and (max-height: 32rem) and (pointer: coarse) {
    .hand {
      display: flex;
      --card-width: 2.75rem;
      --card-suit-size: 1.15rem;
    }
  }

  button:not(:disabled):active {
    transform: translateY(1px) scale(0.95);
  }

  button.in-flight {
    visibility: hidden;
  }

  @media (hover: hover) and (pointer: fine) {
    button:not(:disabled):not(.dragging):hover {
      transform: translateY(-4px);
      box-shadow: 0 5px 8px #0b141080;
    }

    button:not(:disabled):not(.dragging):active {
      transform: translateY(1px) scale(0.95);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    button {
      transition: none;
    }
    button:not(:disabled):not(.dragging):hover,
    button:not(:disabled):not(.dragging):active {
      transform: none;
    }
  }

  button:focus-visible {
    outline: 3px solid #bc7028;
    outline-offset: 3px;
  }
  button[aria-pressed='true'] {
    outline: 2px solid #efca78;
    outline-offset: 2px;
  }
  button.dragging {
    opacity: 0.65;
    cursor: grabbing;
  }
  button.drop-target {
    box-shadow:
      0 0 0 2px #182e28,
      0 0 0 5px #95d9bf;
  }
</style>
