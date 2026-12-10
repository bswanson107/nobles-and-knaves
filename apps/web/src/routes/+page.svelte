<script lang="ts">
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
  import CardFace from '$lib/CardFace.svelte';
  import PlayerHand from '$lib/PlayerHand.svelte';
  import { cardDisplay, faction } from '$lib/cards.js';

  let game = $state.raw<GameState | null>(null);
  let human = $state<Player>('nobles');
  let seed = $state(0);
  let selection = $state<CardId[]>([]);
  let reviewing = $state(false);
  let handOrder = $state<'dealt' | 'suit' | 'rank' | 'custom'>('dealt');
  let customOrder = $state<CardId[]>([]);
  let view = $derived(game && getPlayerView(game, human));
  let orderedHand = $derived.by(() => {
    const hand = view?.hand ?? [];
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
  }

  function apply(action: GameAction) {
    if (!game) return;
    const previousShowdown = game.showdown;
    const previousRound = game.round;
    game = applyAction(game, action);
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

  function submit() {
    if (!validSelection) return;
    apply(validSelection);
    advanceBot();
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
  <div class="cards">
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
          Capture cards in showdowns, refine your deck, and build scoring hands
          to win. You’ll play against the heuristic bot.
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

    <section class="table" aria-labelledby="round-title">
      <div class="table-heading">
        <h2 id="round-title">
          Round {reviewing && view.showdown ? view.showdown.round : view.round}
        </h2>
        {#if !reviewing && phase === 'discard'}<span
            >Redraw {discardNumber} of {view.config.discardTurns}</span
          >{/if}
      </div>

      {#if view.result || (reviewing && view.showdown)}
        {#if view.result}
          <h3 class="result" role="status">
            {view.result.winner === null
              ? 'Game ends in a draw'
              : view.result.winner === human
                ? 'You win!'
                : 'The bot wins'}
          </h3>
        {/if}
        {#if view.showdown}
          {@render showdownPanel(view.showdown)}
        {/if}
        {#if view.result}
          <button onclick={() => start(human)}>Play again</button>
        {:else}
          <button onclick={continueRound}>Continue</button>
        {/if}
      {:else if phase === 'discard'}
        <h3>Your hand</h3>
        <p>
          Select cards to replace, or pass. Your draw pile has {view.players[
            human
          ].drawCount} cards left.
        </p>
        <div class="hand-tools" role="group" aria-label="Sort hand">
          <button
            class="secondary"
            aria-pressed={handOrder === 'suit'}
            onclick={() => {
              handOrder = 'suit';
            }}>Sort by suit</button
          >
          <button
            class="secondary"
            aria-pressed={handOrder === 'rank'}
            onclick={() => {
              handOrder = 'rank';
            }}>Sort by rank</button
          >
        </div>
        <p id="hand-reorder-instructions" class="hand-hint">
          Drag cards to reorder, or use Alt + Left/Right on a focused card.
        </p>
        <PlayerHand cards={orderedHand} {selection} {select} {reorder} />
        <button onclick={submit} disabled={!validSelection}
          >{selection.length ? `Redraw ${selection.length}` : 'Pass'}</button
        >
      {:else if phase === 'steal' && view.showdown}
        <h3>Steal a card</h3>
        <p>Choose any of the bot’s seven revealed cards, or pass.</p>
        {@render cardRow(view.showdown.revealed[rival], true)}
        <button onclick={submit} disabled={!validSelection}
          >{selection.length ? 'Steal selected card' : 'Pass'}</button
        >
      {:else if phase === 'trash'}
        <h3>Trash a card</h3>
        <p>Remove one card from your hand or discards permanently, or pass.</p>
        {@render cardRow(orderedHand, true)}
        {#if view.players[human].discard.length}
          <h4>Your discards</h4>
          {@render cardRow(view.players[human].discard, true)}
        {/if}
        <button onclick={submit} disabled={!validSelection}
          >{selection.length ? 'Trash selected card' : 'Pass'}</button
        >
      {/if}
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

  <details class="rules">
    <summary>How to play</summary>
    <p>
      Each faction starts with 26 cards. Both players draw seven cards per round
      and take turns replacing cards twice. Then both hands are revealed.
    </p>
    <p>
      Your five-card hand is selected automatically. Four of a kind earns 3 VP,
      a full house earns 2, and three of a kind earns 1. Scoring hands take
      priority during selection and lose to any non-scoring hand at showdown.
    </p>
    <p>
      The first to 3 VP wins. If both reach 3 VP in the same round, the stronger
      showdown hand wins, or the game ends in a draw if the hands are tied. If
      the game continues, the showdown winner may steal, and the loser may
      trash, subject to a seven-card deck minimum.
    </p>
  </details>
</main>

{#snippet showdownPanel(
  showdown: NonNullable<NonNullable<typeof view>['showdown']>,
)}
  <h3>Showdown</h3>
  <p>
    {showdown.winner
      ? faction[showdown.winner] + ' win the showdown.'
      : 'The showdown is tied.'} Gold borders mark the mandatory five cards.
  </p>
  <div class="revealed">
    {#each players as player (player)}
      <div>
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
  .history,
  .rules {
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
  .rules,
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
  @media (max-width: 32rem) {
    .emblem {
      display: none;
    }
    .seat {
      gap: 0.3rem;
    }
  }
</style>
