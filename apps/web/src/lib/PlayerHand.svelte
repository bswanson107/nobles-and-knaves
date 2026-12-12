<script lang="ts">
  import { flip } from 'svelte/animate';
  import { allowsMotion } from './card-motion.js';
  import { tick } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import type { Card, CardId } from '@pirate-poker/engine';
  import CardFace from './CardFace.svelte';
  import { cardDisplay } from './cards.js';

  type HandPointerEvent = Omit<
    Parameters<NonNullable<HTMLButtonAttributes['onpointerdown']>>[0],
    'currentTarget'
  >;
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
    choosingSwaps,
  }: {
    cards: readonly Card[];
    hidden: readonly CardId[];
    busy: boolean;
    choosingSwaps: boolean;
    selection: readonly CardId[];
    select: (card: Card) => void;
    reorder: (source: CardId, target: CardId) => void;
  } = $props();

  let hand: InstanceType<typeof globalThis.HTMLDivElement>;
  let drag = $state<{
    card: Card;
    pointer: number;
    x: number;
    y: number;
    left: number;
    maxLeft: number;
    width: number;
    slots: number[];
    initialCenter: number;
    target: number;
    offsetX: number;
    offsetY: number;
    active: boolean;
  } | null>(null);
  let moved = false;

  const visibleCards = $derived.by(() => {
    if (!drag?.active) return cards;
    const { card, target } = drag;
    const ordered = cards.filter((candidate) => candidate.id !== card.id);
    ordered.splice(target, 0, card);
    return ordered;
  });

  function begin(event: HandPointerEvent, card: Card, index: number) {
    if (!event.isPrimary || event.button !== 0 || drag) return;
    moved = false;
    const row = hand.getBoundingClientRect();
    const slots = [...hand.querySelectorAll('[data-hand-slot]')].map((slot) =>
      slot.getBoundingClientRect(),
    );
    const slot = slots[index]!;
    const width =
      hand.querySelectorAll('[data-hand-card]')[index]?.clientWidth ??
      slot.width;
    drag = {
      card,
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: slot.left - row.left,
      maxLeft: row.width - width,
      width,
      slots: slots.map((box) => box.left + box.width / 2),
      initialCenter: slot.left + slot.width / 2,
      target: index,
      offsetX: 0,
      offsetY: 0,
      active: false,
    };
  }

  function move(event: HandPointerEvent) {
    if (!drag || drag.pointer !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.active) {
      if (Math.hypot(dx, dy) < 5) return;
      hand.setPointerCapture(event.pointerId);
      drag.active = true;
      moved = true;
    }

    const center = drag.initialCenter + dx;
    const next = drag.slots.findIndex(
      (slot, index, slots) =>
        index < slots.length - 1 && center < (slot + slots[index + 1]!) / 2,
    );
    drag.target = next < 0 ? drag.slots.length - 1 : next;
    drag.offsetX = Math.max(-drag.left, Math.min(dx, drag.maxLeft - drag.left));
    drag.offsetY = Math.max(-10, Math.min(10, dy));
  }

  function end(event: HandPointerEvent, drop: boolean) {
    if (!drag || drag.pointer !== event.pointerId) return;
    if (drop && drag.active) {
      const target = cards[drag.target];
      if (target) reorder(drag.card.id, target.id);
    }
    drag = null;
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
  class:reordering={drag?.active}
  bind:this={hand}
  role="group"
  aria-label="Your cards"
  aria-describedby="hand-reorder-instructions"
  onpointermove={move}
  onpointerup={(event) => end(event, true)}
  onpointerleave={(event) => {
    if (!drag?.active) end(event, false);
  }}
  onpointercancel={(event) => end(event, false)}
  onlostpointercapture={(event) => {
    if (event.target === hand) end(event, false);
  }}
>
  {#each visibleCards as card, index (card.id)}
    <div
      data-hand-slot
      class:last={index === visibleCards.length - 1}
      style:z-index={index}
      animate:flip={{
        duration: () => (drag?.active && allowsMotion() ? 120 : 0),
      }}
    >
      <button
        type="button"
        aria-label={cardDisplay(card).label}
        aria-pressed={selection.includes(card.id)}
        data-hand-card={card.id}
        style:--fan={index - (visibleCards.length - 1) / 2}
        style:--fan-depth={Math.abs(index - (visibleCards.length - 1) / 2)}
        disabled={busy}
        class:in-flight={hidden.includes(card.id)}
        class:dragging={drag?.active && drag.card.id === card.id}
        onpointerdown={(event) => begin(event, card, index)}
        oncontextmenu={(event) => event.preventDefault()}
        onkeydown={(event) => moveWithKeyboard(event, card, index)}
        onclick={(event) => {
          if (!moved || event.detail === 0) select(card);
        }}
      >
        <CardFace {card} />
        {#if choosingSwaps}
          <span class="swap-marker" aria-hidden="true">
            {#if selection.includes(card.id)}<span class="discard">×</span
              >{:else}<span class="lock"></span>{/if}
          </span>
        {/if}
      </button>
    </div>
  {/each}
  {#if drag?.active}
    <div
      class="drag-card"
      aria-hidden="true"
      style:width={drag.width + 'px'}
      style:transform={'translate(' +
        (drag.left + drag.offsetX) +
        'px, ' +
        drag.offsetY +
        'px)'}
    >
      <CardFace card={drag.card} />
    </div>
  {/if}
</div>

<style>
  .hand {
    --card-width: 100%;
    position: relative;
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr)) minmax(0, 1.38fr);
    width: min(100%, 23.25rem);
    --card-background: linear-gradient(145deg, #fffdf5, #fbf1dd);
    --card-border: #a89a84;
    margin: 0.5rem 0 0.8rem;
    padding-block: clamp(1.15rem, 4vw, 2rem) 1.1rem;
    touch-action: none;
    user-select: none;
    -webkit-touch-callout: none;
  }

  button {
    position: relative;
    display: block;
    width: 138%;
    padding: 0;
    border: 0;
    border-radius: 0.4rem;
    background: transparent;
    cursor: grab;
    rotate: calc(var(--fan) * 2deg);
    transform-origin: center bottom;
    translate: 0 calc(var(--fan-depth) * 2px);
    transition:
      transform 140ms ease,
      translate 140ms ease,
      box-shadow 140ms ease;
  }

  [data-hand-slot].last button {
    width: 100%;
  }

  .swap-marker {
    position: absolute;
    top: calc(100% + 0.16rem);
    left: 0.4rem;
    display: grid;
    width: 0.9rem;
    height: 0.9rem;
    place-items: center;
    border-radius: 0.2rem;
    background: #fff9eb;
    color: #252527;
  }

  .discard {
    color: #a71e34;
    font:
      800 0.95rem/0.8 system-ui,
      sans-serif;
  }

  .lock {
    position: relative;
    width: 0.47rem;
    height: 0.36rem;
    margin-top: 0.19rem;
    border-radius: 0.07rem;
    background: currentColor;
  }

  .lock::before {
    position: absolute;
    bottom: 100%;
    left: 50%;
    width: 0.28rem;
    height: 0.24rem;
    box-sizing: border-box;
    border: 1px solid currentColor;
    border-bottom: 0;
    border-radius: 0.2rem 0.2rem 0 0;
    translate: -50% 0;
    content: '';
  }

  @media (max-width: 36rem), (max-height: 32rem) and (pointer: coarse) {
    .hand {
      --card-rank-size: 0.8rem;
      --card-suit-size: 1rem;
    }
  }

  button:not(:disabled):active {
    transform: translateY(1px) scale(0.95);
  }

  button.in-flight {
    visibility: hidden;
  }

  @media (hover: hover) and (pointer: fine) {
    .hand:not(.reordering) button:not(:disabled):hover {
      transform: translateY(-4px);
      box-shadow: 0 5px 8px #0b141080;
    }

    .hand:not(.reordering) button:not(:disabled):active {
      transform: translateY(1px) scale(0.95);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    button {
      transition: none;
    }
    .hand:not(.reordering) button:not(:disabled):hover,
    .hand:not(.reordering) button:not(:disabled):active {
      transform: none;
    }
  }

  button:focus-visible {
    outline: 3px solid #bc7028;
    outline-offset: 3px;
  }
  button[aria-pressed='true'] {
    translate: 0 -16%;
  }
  button.dragging {
    opacity: 0.25;
  }

  .drag-card {
    position: absolute;
    top: clamp(1.15rem, 4vw, 2rem);
    left: 0;
    z-index: 8;
    pointer-events: none;
    border-radius: 0.4rem;
    box-shadow: 0 5px 12px #0b141090;
  }
</style>
