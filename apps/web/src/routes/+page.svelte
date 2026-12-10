<script lang="ts">
  import { tick } from 'svelte';
  import { strategies } from '@nobles-and-knaves/bots';
  import {
    applyAction,
    createGame,
    getPlayerView,
    players,
    suits,
  } from '@nobles-and-knaves/engine';
  import type {
    Card,
    CardId,
    GameAction,
    GameState,
    Player,
  } from '@nobles-and-knaves/engine';
  import HowToPlay from '$lib/HowToPlay.svelte';
  import CardFace from '$lib/CardFace.svelte';
  import PlayerHand from '$lib/PlayerHand.svelte';
  import { cardDisplay, faction } from '$lib/cards.js';
  import { allowsMotion, flyCard } from '$lib/card-motion.js';

  let game = $state.raw<GameState | null>(null);
  let human = $state<Player>('nobles');
  let seed = $state(0);
  let selection = $state<CardId[]>([]);
  let reviewing = $state(false);
  let stagedHand = $state.raw<readonly Card[] | null>(null);
  let hiddenCards = $state<CardId[]>([]);
  let busy = $state(false);
  let table = $state<InstanceType<typeof globalThis.HTMLElement>>();
  let drawPile = $state<InstanceType<typeof globalThis.HTMLElement>>();
  let discardPile = $state<InstanceType<typeof globalThis.HTMLElement>>();
  let handOrder = $state<'dealt' | 'suit' | 'rank' | 'custom'>('dealt');
  let customOrder = $state<CardId[]>([]);
  let view = $derived(game && getPlayerView(game, human));
  let orderedHand = $derived.by(() => {
    const hand = stagedHand ?? view?.hand ?? [];
    const bySuit = (a: Card, b: Card) =>
      suits.indexOf(a.suit) - suits.indexOf(b.suit);
    const byRank = (a: Card, b: Card) => b.rank - a.rank;
    if (handOrder === 'suit')
      return [...hand].sort((a, b) => bySuit(a, b) || byRank(a, b));
    if (handOrder === 'rank')
      return [...hand].sort((a, b) => byRank(a, b) || bySuit(a, b));
    if (handOrder === 'custom') {
      const positions = new Map(customOrder.map((id, index) => [id, index]));
      return [...hand].sort(
        (a, b) =>
          (positions.get(a.id) ?? customOrder.length) -
          (positions.get(b.id) ?? customOrder.length),
      );
    }
    return hand;
  });

  function reorder(source: CardId, target: CardId) {
    const ids = orderedHand.map((card) => card.id);
    const from = ids.indexOf(source);
    const to = ids.indexOf(target);
    if (from < 0 || to < 0 || from === to) return;
    ids.splice(from, 1);
    ids.splice(to, 0, source);
    customOrder = ids;
    handOrder = 'custom';
  }

  let rival: Player = $derived(human === 'nobles' ? 'knaves' : 'nobles');
  let phase = $derived(view?.turn.phase);
  let eligible = $derived(
    new Set(
      view?.actions.flatMap((action) =>
        action.type === 'discard'
          ? action.cards
          : action.card
            ? [action.card]
            : [],
      ),
    ),
  );
  let validSelection = $derived(
    view?.actions.find((action) =>
      action.type === 'discard'
        ? action.cards.length === selection.length &&
          action.cards.every((id) => selection.includes(id))
        : action.card === (selection[0] ?? null),
    ),
  );
  let discardNumber = $derived(
    view?.turn.phase === 'discard'
      ? Math.floor(view.turn.turnsTaken / 2) + 1
      : 0,
  );

  function chosenSeed(): number {
    const requested = Number(
      new globalThis.URLSearchParams(globalThis.location.search).get('seed'),
    );
    if (
      Number.isInteger(requested) &&
      requested >= 1 &&
      requested <= 0xffff_ffff
    )
      return requested;
    return globalThis.crypto.getRandomValues(new Uint32Array(1))[0] || 1;
  }

  function start(player: Player) {
    human = player;
    seed = chosenSeed();
    selection = [];
    reviewing = false;
    customOrder = [];
    game = createGame({}, seed);
    advanceBot();
    void dealOpeningHand();
  }

  function apply(action: GameAction, next?: GameState) {
    if (!game) return;
    const previousShowdown = game.showdown;
    const previousRound = game.round;
    game = next ?? applyAction(game, action);
    if (handOrder === 'custom') {
      customOrder =
        game.round === previousRound ? orderedHand.map((card) => card.id) : [];
    }
    selection = [];
    reviewing = game.showdown !== previousShowdown;
  }

  function advanceBot() {
    while (
      game &&
      !reviewing &&
      game.turn.active &&
      game.turn.active !== human
    ) {
      const botView = getPlayerView(game, game.turn.active);
      // The heuristic is deterministic and currently does not consume a random stream.
      const { action } = strategies['heuristic-v1'](botView, 1);
      apply(action);
    }
  }

  function continueRound() {
    reviewing = false;
    advanceBot();
    void dealOpeningHand();
  }

  function select(card: Card) {
    if (!eligible.has(card.id) || !view) return;
    if (selection.includes(card.id)) {
      selection = selection.filter((id) => id !== card.id);
    } else if (phase !== 'discard') {
      selection = [card.id];
    } else if (
      view.actions.some(
        (action) =>
          action.type === 'discard' &&
          action.cards.includes(card.id) &&
          selection.every((id) => action.cards.includes(id)),
      )
    ) {
      selection = [...selection, card.id];
    }
  }

  function handCard(id: CardId) {
    return table?.querySelector(`[data-hand-card="${id}"]`)?.firstElementChild;
  }

  async function dealCards(ids: CardId[]) {
    hiddenCards = ids;
    await tick();
    if (!drawPile) return;
    const from = drawPile.getBoundingClientRect();
    await Promise.allSettled(
      ids.map((id, index) => {
        const face = handCard(id);
        return (
          face &&
          flyCard(face, from, face.getBoundingClientRect(), 'deal', index)
        );
      }),
    );
  }

  async function dealOpeningHand() {
    if (!view || reviewing || view.turn.phase !== 'discard' || !allowsMotion())
      return;
    busy = true;
    try {
      await dealCards(view.hand.map((card) => card.id));
    } finally {
      hiddenCards = [];
      busy = false;
    }
  }

  async function submit() {
    const action = validSelection;
    if (!game || !action || busy) return;
    const round = game.round;
    if (
      action.type === 'discard' &&
      action.cards.length &&
      discardPile &&
      allowsMotion()
    ) {
      const next = applyAction(game, action);
      const hand =
        next.showdown === game.showdown
          ? next.zones[human].hand
          : next.showdown!.revealed[human];
      const previousIds = new Set(
        game.zones[human].hand.map((card) => card.id),
      );
      busy = true;
      hiddenCards = [...action.cards];
      try {
        const to = discardPile.getBoundingClientRect();
        await Promise.allSettled(
          action.cards.map((id, index) => {
            const face = handCard(id);
            return (
              face &&
              flyCard(face, face.getBoundingClientRect(), to, 'discard', index)
            );
          }),
        );
        stagedHand = hand;
        await dealCards(
          hand
            .filter((card) => !previousIds.has(card.id))
            .map((card) => card.id),
        );
      } finally {
        stagedHand = null;
        hiddenCards = [];
        apply(action, next);
        busy = false;
      }
    } else {
      apply(action);
    }
    advanceBot();
    if (game && game.round !== round && !reviewing) void dealOpeningHand();
  }

  const category = (name: string) => name.replaceAll('-', ' ');
</script>

<svelte:head>
  <title>Nobles &amp; Knaves</title>
  <meta
    name="description"
    content="Play a two-player deck-building poker duel against a bot."
  />
</svelte:head>

{#snippet cardRow(
  cards: readonly Card[],
  interactive = false,
  selected: readonly CardId[] = [],
)}
  <div
    class="cards"
    class:full-hand={cards.length === 7 && (interactive || selected.length > 0)}
  >
    {#each cards as card (card.id)}
      {#if interactive && eligible.has(card.id)}
        <button
          class="card-button"
          aria-label={cardDisplay(card).label}
          aria-pressed={selection.includes(card.id)}
          onclick={() => select(card)}
        >
          <CardFace {card} />
        </button>
      {:else}
        <span class:highlight={selected.includes(card.id)}
          ><CardFace {card} small={selected.length > 0} /></span
        >
      {/if}
    {/each}
  </div>
{/snippet}

<main>
  <header class="masthead">
    <div>
      <h1>Nobles &amp; Knaves</h1>
      {#if !view}<p>A two-player deck-building poker game.</p>{/if}
    </div>
    {#if view}<button
        class="secondary"
        disabled={busy}
        onclick={() => {
          game = null;
        }}>New game</button
      >{/if}
  </header>

  {#if !view}
    <section class="intro" aria-labelledby="choose">
      <div>
        <h2 id="choose">Choose your faction</h2>
        <p>
          Play against the computer. Nobles start with hearts and diamonds.
          Knaves start with clubs and spades.
        </p>
        <div class="actions">
          <button onclick={() => start('nobles')}
            >Play as Nobles <span aria-hidden="true">♥</span></button
          >
          <button class="secondary" onclick={() => start('knaves')}
            >Play as Knaves <span aria-hidden="true">♠</span></button
          >
        </div>
      </div>
      <div class="emblem" aria-hidden="true"><span>♥</span><span>♠</span></div>
    </section>
  {:else}
    <section class="scoreboard" aria-label="Scoreboard">
      {#each players as player (player)}
        <div class="seat" class:nobles={player === 'nobles'}>
          <div>
            <strong>{faction[player]}</strong><small
              >{player === human ? 'You' : 'Bot'} · {view.players[player]
                .deckSize} cards</small
            >
          </div>
          <span class="score">{view.scores[player]} <small>VP</small></span>
        </div>
      {/each}
      <p>First to {view.config.targetVp} VP</p>
    </section>

    <section class="table" bind:this={table} aria-labelledby="round-title">
      <div class="table-heading">
        <h2 id="round-title">
          Round {reviewing && view.showdown ? view.showdown.round : view.round}
        </h2>
        {#if !reviewing && phase === 'discard'}<span
            >Redraw {discardNumber} of {view.config.discardTurns}</span
          >{/if}
      </div>

      {#key `${view.round}:${reviewing ? 'showdown' : phase}`}
        <div class="phase-content">
          {#if view.result || (reviewing && view.showdown)}
            {#if view.showdown}
              {@render showdownPanel(view.showdown)}
            {/if}
            {#if view.result}
              <h3 class="result" role="status">
                {view.result.winner === null
                  ? 'Game ends in a draw'
                  : view.result.winner === human
                    ? 'You win!'
                    : 'The bot wins'}
              </h3>
            {/if}
            {#if view.result}
              <button onclick={() => start(human)}>Play again</button>
            {:else}
              <button onclick={continueRound}>Continue</button>
            {/if}
          {:else if phase === 'discard'}
            <h3>Your hand</h3>
            <p>Select cards to replace, or pass.</p>
            <div class="piles">
              <div>
                <span bind:this={drawPile} class="pile-back" aria-hidden="true"
                  >♦</span
                >
                Draw · {view.players[human].drawCount}
              </div>
              <div>
                <span
                  bind:this={discardPile}
                  class="pile-discard"
                  aria-hidden="true">♠</span
                >
                Discard · {view.players[human].discard.length}
              </div>
            </div>
            <div class="hand-tools" role="group" aria-label="Sort hand">
              <button
                class="secondary"
                disabled={busy}
                aria-pressed={handOrder === 'suit'}
                onclick={() => {
                  handOrder = 'suit';
                }}>Sort by suit</button
              >
              <button
                class="secondary"
                disabled={busy}
                aria-pressed={handOrder === 'rank'}
                onclick={() => {
                  handOrder = 'rank';
                }}>Sort by rank</button
              >
            </div>
            <p id="hand-reorder-instructions" class="hand-hint">
              <span class="pointer-hint"
                >Drag cards to reorder, or use Alt + Left/Right on a focused
                card.</span
              >
              <span class="touch-hint"
                >Swipe sideways on a card to start moving it.</span
              >
            </p>
            <PlayerHand
              cards={orderedHand}
              {selection}
              {select}
              {reorder}
              hidden={hiddenCards}
              {busy}
            />
            <button onclick={submit} disabled={!validSelection || busy}
              >{selection.length
                ? `Redraw ${selection.length}`
                : 'Pass'}</button
            >
          {:else if phase === 'steal' && view.showdown}
            <h3>Steal a card</h3>
            <p>Choose any of the bot’s seven revealed cards, or pass.</p>
            {@render cardRow(view.showdown.revealed[rival], true)}
            <button onclick={submit} disabled={!validSelection || busy}
              >{selection.length ? 'Steal selected card' : 'Pass'}</button
            >
          {:else if phase === 'trash'}
            <h3>Trash a card</h3>
            <p>
              Remove one card from your hand or discards permanently, or pass.
            </p>
            {@render cardRow(orderedHand, true)}
            {#if view.players[human].discard.length}
              <h4>Your discards</h4>
              {@render cardRow(view.players[human].discard, true)}
            {/if}
            <button onclick={submit} disabled={!validSelection || busy}
              >{selection.length ? 'Trash selected card' : 'Pass'}</button
            >
          {/if}
        </div>
      {/key}
    </section>

    {#if !reviewing && !view.result}
      <section class="public" aria-labelledby="discards-title">
        <h3 id="discards-title">Public discards</h3>
        {#each players as player (player)}
          <div>
            <h4>{faction[player]}</h4>
            {#if view.players[player].discard.length}
              {@render cardRow(view.players[player].discard)}
            {:else}<p>None</p>{/if}
          </div>
        {/each}
      </section>
    {/if}

    <details class="history">
      <summary>Round history</summary>
      <ol>
        {#each view.history as event (event)}
          {#if event.type === 'showdown'}
            <li>
              Round {event.showdown.round}: {event.showdown.winner
                ? faction[event.showdown.winner] + ' won the showdown'
                : 'showdown tied'}. Nobles {event.scores.nobles} VP · Knaves {event
                .scores.knaves} VP.
            </li>
          {:else if (event.type === 'steal' || event.type === 'trash') && event.card}
            <li>
              {`${faction[event.player]} ${event.type === 'steal' ? 'stole' : 'trashed'} ${cardDisplay(event.card).label}.`}
            </li>
          {/if}
        {/each}
      </ol>
      <p>Game seed: {seed}</p>
    </details>
  {/if}

  {#key !view}
    <HowToPlay expanded={!view} />
  {/key}
</main>

{#snippet showdownPanel(
  showdown: NonNullable<NonNullable<typeof view>['showdown']>,
)}
  <h3 class="showdown-title">Showdown</h3>
  <p class="showdown-verdict">
    {showdown.winner
      ? faction[showdown.winner] + ' win the showdown.'
      : 'The showdown is tied.'} Gold borders show which five cards the game picked
    for each player.
  </p>
  <div class="revealed">
    {#each players as player (player)}
      <div class="showdown-hand" class:winner={showdown.winner === player}>
        <h4>
          {faction[player]} · {category(showdown.selected[player].category)} · +{showdown
            .selected[player].vp} VP
        </h4>
        {@render cardRow(
          showdown.revealed[player],
          false,
          showdown.selected[player].selectedIds,
        )}
      </div>
    {/each}
  </div>
{/snippet}

<style>
  :global(.card-flight) {
    position: fixed;
    z-index: 20;
    pointer-events: none;
    transform-style: preserve-3d;
  }

  :global(.card-flight-front),
  :global(.card-flight-back) {
    position: absolute;
    inset: 0;
    backface-visibility: hidden;
  }

  :global(.card-flight-front) {
    --card-width: 100%;
  }

  @media (max-width: 36rem) {
    :global(.card-flight-front) {
      --card-suit-size: 1.65rem;
    }
  }

  :global(.card-flight-back),
  .pile-back,
  .pile-discard {
    display: grid;
    place-items: center;
    border: 1px solid #d7b475;
    border-radius: 0.28rem;
    background: repeating-linear-gradient(
      45deg,
      #284b40 0 4px,
      #203c35 4px 8px
    );
    color: #f1d392;
    font-family: Georgia, serif;
  }

  :global(.card-flight-back) {
    transform: rotateY(180deg);
    font-size: 1.5rem;
  }

  .piles {
    display: flex;
    gap: 1rem;
    flex-wrap: wrap;
    margin: 0.65rem 0;
    color: #f0e2c8;
    font-size: 0.82rem;
  }

  .piles > div {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .pile-back,
  .pile-discard {
    width: 1.4rem;
    height: 1.9rem;
  }
  .pile-discard {
    background: #f7f2e8;
    color: #791e2a;
  }

  .phase-content {
    animation: fade-in 160ms ease-out both;
  }
  .showdown-title {
    animation: showdown-title 210ms ease-out both;
  }
  .showdown-verdict,
  .result {
    animation: phase-enter 180ms 440ms ease-out both;
  }

  .showdown-hand {
    padding: 0.55rem;
    border: 1px solid #719081;
    border-radius: 0.6rem;
    animation: showdown-hand 280ms 360ms ease-out both;
  }

  .showdown-hand.winner {
    border-color: #efca78;
    background: #29463a;
    box-shadow: 0 0 16px #efca7833;
    animation-name: showdown-winner;
  }

  @keyframes fade-in {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  @keyframes phase-enter {
    from {
      opacity: 0;
      transform: translateY(5px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes showdown-title {
    from {
      opacity: 0;
      transform: translateY(5px) scale(0.97);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  @keyframes showdown-hand {
    from {
      opacity: 0.48;
    }
    to {
      opacity: 0.78;
    }
  }

  @keyframes showdown-winner {
    from {
      opacity: 0.48;
      border-color: #719081;
      background: transparent;
      box-shadow: none;
    }
    to {
      opacity: 1;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .phase-content,
    .showdown-title,
    .showdown-verdict,
    .showdown-hand,
    .showdown-hand.winner,
    .result {
      animation: none;
    }
  }
  :global(body) {
    margin: 0;
    background: #f7f2e8;
    color: #262321;
    font:
      1rem/1.5 system-ui,
      sans-serif;
  }
  main {
    max-width: 65rem;
    margin: auto;
    padding: clamp(1rem, 4vw, 3rem);
  }
  .masthead,
  .table-heading,
  .actions,
  .seat {
    display: flex;
    gap: 1rem;
    align-items: center;
  }
  .masthead,
  .table-heading,
  .seat {
    justify-content: space-between;
  }
  h1,
  h2,
  h3 {
    font-family: Georgia, serif;
    line-height: 1.08;
    margin: 0;
  }
  h1 {
    color: #791e2a;
    font-size: clamp(1.85rem, 6vw, 3.65rem);
  }
  h2 {
    font-size: clamp(1.55rem, 4vw, 2.35rem);
  }
  h3 {
    font-size: 1.35rem;
  }
  h4 {
    margin: 0.65rem 0 0.35rem;
  }
  p {
    margin: 0.45rem 0 0.85rem;
  }
  .intro,
  .table,
  .public,
  .history {
    border-radius: 0.72rem;
    margin-top: 1rem;
  }
  .intro,
  .table {
    background: #182e28;
    color: #fff9eb;
    padding: clamp(0.95rem, 4vw, 2rem);
  }
  .intro {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
  }
  .intro p {
    max-width: 42ch;
  }
  .emblem {
    display: flex;
    color: #f1d392;
    font:
      clamp(1.4rem, 7vw, 5rem)/1 Georgia,
      serif;
    gap: 0.15em;
  }
  .actions {
    flex-wrap: wrap;
    margin-top: 1rem;
  }
  button {
    border: 1px solid transparent;
    background: #eac981;
    color: #211c15;
    font:
      650 0.94rem/1.15 system-ui,
      sans-serif;
    border-radius: 0.38rem;
    padding: 0.65rem 0.85rem;
    min-height: 2.6rem;
    cursor: pointer;
  }
  button.secondary {
    background: #fff9eb;
    border-color: #cbbaa4;
  }
  button:focus-visible,
  summary:focus-visible {
    outline: 3px solid #bc7028;
    outline-offset: 3px;
  }
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  button[aria-pressed='true'],
  .highlight {
    outline: 2px solid #efca78;
    outline-offset: 2px;
  }
  .scoreboard {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.55rem;
    margin-top: 1rem;
  }
  .scoreboard p {
    grid-column: 1 / -1;
    margin: 0;
    text-align: center;
    font-size: 0.85rem;
  }
  .seat {
    background: #fff9eb;
    border: 1px solid #d6c7b4;
    border-radius: 0.55rem;
    padding: 0.5rem 0.75rem;
  }
  .seat.nobles strong {
    color: #791e2a;
  }
  .seat small {
    display: block;
    white-space: nowrap;
  }
  .score {
    font:
      700 1.4rem/1 Georgia,
      serif;
    text-align: right;
  }
  .score small {
    font:
      0.7rem/1 system-ui,
      sans-serif;
  }
  .table-heading {
    margin-bottom: 1rem;
  }
  .table-heading span {
    color: #f1d392;
    font-size: 0.88rem;
  }
  .cards {
    display: flex;
    flex-wrap: wrap;
    gap: 0.38rem;
    margin: 0.5rem 0 0.8rem;
  }
  .hand-tools {
    display: flex;
    gap: 0.55rem;
    flex-wrap: wrap;
  }

  .hand-tools button {
    font-size: 0.82rem;
    min-height: 2.2rem;
  }

  .hand-hint {
    color: #f0e2c8;
    font-size: 0.82rem;
  }

  @media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
    .card-button {
      transition: transform 140ms ease;
    }
    .card-button:hover {
      transform: translateY(-4px);
    }
    .card-button:active {
      transform: translateY(1px) scale(0.95);
    }
  }

  .card-button {
    padding: 0;
    border: 0;
    background: transparent;
    border-radius: 0.4rem;
  }
  .highlight {
    border-radius: 0.35rem;
  }
  .revealed,
  .public {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
    gap: 0.75rem;
  }
  .public h3 {
    grid-column: 1 / -1;
  }
  .public,
  .history {
    border: 1px solid #d6c7b4;
    background: #fff9eb;
    padding: 0.8rem 1rem;
  }
  summary {
    cursor: pointer;
    font-weight: 650;
  }
  .history ol:empty {
    display: none;
  }
  .result {
    color: #f1d392;
    margin-bottom: 0.8rem;
  }
  .touch-hint {
    display: none;
  }

  @media (pointer: coarse) {
    button,
    .hand-tools button,
    summary {
      min-height: 44px;
    }

    summary {
      align-content: center;
    }

    .pointer-hint {
      display: none;
    }

    .touch-hint {
      display: inline;
    }
  }

  @media (max-width: 36rem) {
    .masthead {
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    .emblem {
      display: none;
    }

    .intro > div:first-child {
      width: 100%;
    }

    .actions,
    .hand-tools {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.55rem;
    }

    button,
    .hand-tools button {
      min-height: 44px;
    }

    .actions button {
      padding-inline: 0.4rem;
    }

    .seat {
      gap: 0.3rem;
      padding-inline: 0.55rem;
    }

    .seat small {
      white-space: normal;
    }

    .phase-content > button {
      width: 100%;
    }

    .full-hand {
      --card-width: 100%;
      --card-suit-size: 1.65rem;
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 3.6rem));
      gap: 0.55rem;
    }

    summary {
      align-content: center;
      min-height: 44px;
    }
  }
</style>
