<script lang="ts">
  import { asset } from '$app/paths';
  import { strategies } from '@pirate-poker/bots';
  import {
    applyAction,
    captureTarget,
    createGame,
    evaluateHand,
    getPlayerView,
    isCapture,
    players,
    suits,
  } from '@pirate-poker/engine';
  import type {
    Card,
    CardId,
    GameAction,
    GameState,
    Player,
  } from '@pirate-poker/engine';
  import BoardReference from '$lib/BoardReference.svelte';
  import CardFace from '$lib/CardFace.svelte';
  import PlayerHand from '$lib/PlayerHand.svelte';
  import HowToPlay from '$lib/HowToPlay.svelte';
  import { cardDisplay, faction } from '$lib/cards.js';
  import { page as route } from '$app/state';

  let game = $state.raw<GameState>();
  let human = $state<Player>('nobles');
  let seed = $state(1);
  let botSeed = 1;
  let selection = $state<CardId[]>([]);
  let order = $state<CardId[]>([]);
  let view = $derived(game && getPlayerView(game, human));
  let hand = $derived(
    view?.hand
      .slice()
      .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)) ?? [],
  );
  let phase = $derived(view?.turn.phase);
  let selectedHand = $derived(
    phase === 'show' && selection.length === 5
      ? evaluateHand(hand.filter((card) => selection.includes(card.id)))
      : null,
  );
  let eligible = $derived(
    new Set(
      view?.actions.flatMap((action) =>
        'card' in action && action.card !== null ? [action.card] : [],
      ),
    ),
  );
  let roundEnd = $derived(
    view?.roundEnd ??
      view?.history.findLast((event) => event.type === 'round-end')?.end,
  );
  let history = $derived(view?.history.slice().reverse() ?? []);
  let lastRoundChanges = $derived.by(() => {
    const recent = history.slice(phase === 'swap' && !view?.standing ? 1 : 0);
    const endIndex = recent.findIndex((event) => event.type === 'round-end');
    return endIndex < 0
      ? []
      : recent
          .slice(0, endIndex)
          .reverse()
          .filter((event) => 'card' in event);
  });

  function start(player: Player) {
    const requested = Number(route.url.searchParams.get('seed'));
    seed =
      Number.isInteger(requested) && requested > 0 && requested <= 0xffff_ffff
        ? requested
        : globalThis.crypto.getRandomValues(new Uint32Array(1))[0] || 1;
    human = player;
    botSeed = (seed ^ 0x9e3779b9) >>> 0 || 1;
    order = [];
    advance(createGame({}, seed));
  }

  function advance(state: GameState) {
    while (state.turn.active !== null && state.turn.active !== human) {
      const actor = state.turn.active;
      const decision = strategies['heuristic-v1'](
        getPlayerView(state, actor),
        botSeed,
      );
      state = applyAction(state, decision.action);
      botSeed = decision.seed;
    }
    selection = [];
    if (game?.round !== state.round) order = [];
    const nextIds = state.zones[human].hand.map((card) => card.id);
    order = [
      ...order.filter((id) => nextIds.includes(id)),
      ...nextIds.filter((id) => !order.includes(id)),
    ];
    game = state;
  }

  function send(action: GameAction) {
    if (game) advance(applyAction(game, action));
  }

  function select(card: Card) {
    if (selection.includes(card.id)) {
      selection = selection.filter((id) => id !== card.id);
    } else if (
      view &&
      selection.length < (phase === 'show' ? 5 : view.players[human].drawCount)
    ) {
      selection = [...selection, card.id];
    }
  }

  function reorder(source: CardId, target: CardId) {
    const reordered = order.filter((id) => id !== source);
    reordered.splice(order.indexOf(target), 0, source);
    order = reordered;
  }

  function sort(mode: 'rank' | 'suit') {
    order = [...hand]
      .sort(
        (a, b) =>
          (mode === 'suit'
            ? suits.indexOf(a.suit) - suits.indexOf(b.suit)
            : 0) || b.rank - a.rank,
      )
      .map((card) => card.id);
  }

  function category(label: string) {
    return label.replaceAll('-', ' ');
  }
</script>

<svelte:head>
  <title>Pirate Poker</title>
  <link rel="icon" href={asset('/pirate-poker.png')} />
  <meta
    name="description"
    content="A deck-building poker duel between the Redbeards and Blackbeards."
  />
</svelte:head>

{#snippet cardRow(cards: readonly Card[], choose?: (card: Card) => void)}
  <div class="cards">
    {#each cards as card (card.id)}
      {#if choose}
        <button
          class="card-choice"
          disabled={!eligible.has(card.id)}
          aria-label={cardDisplay(card).label}
          onclick={() => choose(card)}
        >
          <CardFace {card} small />
          {#if !eligible.has(card.id)}<span class="card-lock" aria-hidden="true"
              >🔒</span
            >{/if}
        </button>
      {:else}
        <CardFace {card} small />
      {/if}
    {/each}
  </div>
{/snippet}

<main>
  <header>
    <h1><span aria-hidden="true">⚓︎</span> Pirate Poker</h1>
    {#if view}<button
        class="secondary"
        onclick={() => {
          game = undefined;
        }}>New game</button
      >{/if}
  </header>

  {#if !view}
    <section class="table intro">
      <h2>Choose your crew</h2>
      <p>Climb the showdown ladder. Show five captured cards to win.</p>
      <div class="actions">
        <button class="red" onclick={() => start('nobles')}
          >Play as Redbeards <span aria-hidden="true">♥</span></button
        >
        <button class="black" onclick={() => start('knaves')}
          >Play as Blackbeards <span aria-hidden="true">♠</span></button
        >
      </div>
    </section>
  {:else}
    <section class="seats" aria-label="Scoreboard">
      {#each players as player (player)}
        <div class:red-seat={player === 'nobles'}>
          <strong>{faction[player]}</strong>
          <small
            >{player === human ? 'You' : 'Bot'} · {view.players[player]
              .deckSize} cards</small
          >
          <span>{view.players[player].captures} captured</span>
        </div>
      {/each}
    </section>
    <BoardReference
      owned={{
        nobles: view.players.nobles.ownedCards,
        knaves: view.players.knaves.ownedCards,
      }}
      trash={view.trash}
    />
    <section class="table" aria-labelledby="round-title">
      <h2 id="round-title">Round {view.round}</h2>
      {#if view.result}
        <h3 role="status">{faction[view.result.winner]} win!</h3>
        <p>Five captured cards</p>
        {@render cardRow(view.result.cards)}
        <button onclick={() => start(human)}>Play again</button>
      {:else}
        {#if view.standing}
          <div class="standing">
            <h3>Hand to beat</h3>
            <p>
              {faction[view.standing.player]} ·
              <strong>{category(view.standing.hand.category)}</strong>
            </p>
            {@render cardRow(view.standing.cards)}
          </div>
        {/if}

        {#if roundEnd && (view.roundEnd || !view.standing)}
          <p class="round-end" role="status">
            {faction[roundEnd.loser]}
            {roundEnd.reason === 'fold'
              ? 'folded'
              : 'failed to beat the standing hand'}.
          </p>
        {/if}

        {#if lastRoundChanges.length && (view.roundEnd || !view.standing)}
          <ul class="changes">
            {#each lastRoundChanges as event (event)}
              <li>
                {faction[event.player]}
                {event.type === 'steal' ? 'stole' : 'trashed'}
                {cardDisplay(event.card).label}.
              </li>
            {/each}
          </ul>
        {/if}

        {#if phase === 'challenge' || phase === 'swap' || phase === 'show'}
          <div class="hand-heading">
            <h3>Your hand</h3>
            <small
              >{hand.filter((card) => isCapture(card, human))
                .length}/{captureTarget} captures · {view.players[human]
                .drawCount} left to draw</small
            >
          </div>
          <span class="visually-hidden" id="hand-reorder-instructions"
            >Drag cards to reorder them, or use Alt with the left or right arrow
            key.</span
          >
          <PlayerHand
            cards={hand}
            {selection}
            {select}
            {reorder}
            hidden={[]}
            busy={phase === 'challenge'}
            choosingSwaps={phase !== 'show'}
          />
          <div class="actions sorting">
            <button class="secondary" onclick={() => sort('rank')}
              >Sort by rank</button
            >
            <button class="secondary" onclick={() => sort('suit')}
              >Sort by suit</button
            >
          </div>
        {/if}

        {#if phase === 'challenge'}
          <div class="actions">
            <button onclick={() => send({ type: 'play', player: human })}
              >Play · risk 2 cards</button
            >
            <button
              class="secondary"
              onclick={() => send({ type: 'fold', player: human })}
              >Fold · lose 1 card</button
            >
          </div>
        {:else if phase === 'swap'}
          <p>Select cards to swap, or keep your current seven.</p>
          <button
            onclick={() =>
              send({ type: 'swap', player: human, cards: selection })}
          >
            {selection.length ? 'Swap ' + selection.length : 'Keep hand'}
          </button>
        {:else if phase === 'show'}
          <p>
            Choose any five cards to show. <strong
              >{selectedHand
                ? category(selectedHand.category)
                : selection.length + ' / 5 selected'}</strong
            >
          </p>
          <button
            disabled={selection.length !== 5}
            onclick={() =>
              send({ type: 'show', player: human, cards: selection })}
            >Show five cards</button
          >
        {:else if phase === 'steal'}
          <h3>
            Steal {Math.min(view.stealsRemaining, eligible.size)}
            {Math.min(view.stealsRemaining, eligible.size) === 1
              ? 'card'
              : 'cards'}
          </h3>
          <p>Steal a {human === 'nobles' ? 'black' : 'red'} card</p>
          {@render cardRow(view.roundEnd?.revealed ?? [], (card) =>
            send({ type: 'steal', player: human, card: card.id }),
          )}
        {:else if phase === 'trash'}
          <h3>Trash one card</h3>
          <p>Choose a card to trash permanently</p>
          {@render cardRow(
            [...view.hand, ...view.players[human].discard],
            (card) => send({ type: 'trash', player: human, card: card.id }),
          )}
          <button
            class="secondary"
            onclick={() => send({ type: 'trash', player: human, card: null })}
            >Skip trash</button
          >
        {/if}
      {/if}
    </section>

    <details class="reference">
      <summary>Public discards</summary>
      {#each players as player (player)}
        <h3>{faction[player]}</h3>
        {#if view.players[player].discard.length}
          {@render cardRow(view.players[player].discard)}
        {:else}<p>None</p>{/if}
      {/each}
    </details>
    <details class="reference">
      <summary>Round history</summary>
      <p>Game seed {seed}</p>
      <ol>
        {#each history as event (event)}
          <li>
            {#if event.type === 'round'}
              Round {event.round} · {faction[event.starter]} open.
            {:else if event.type === 'show'}
              {faction[event.shown.player]} showed {category(
                event.shown.hand.category,
              )}.
            {:else if event.type === 'round-end'}
              {faction[event.end.loser]}
              {event.end.reason === 'fold' ? 'folded' : 'lost the challenge'}. {faction[
                event.end.winner
              ]} won the round.
            {:else if event.type === 'swap'}
              {faction[event.player]} swapped {event.count}.
            {:else if event.type === 'capture-win'}
              {faction[event.player]} won with five captures.
            {:else}
              {faction[event.player]}
              {event.type === 'steal' ? 'stole' : 'trashed'}
              {cardDisplay(event.card).label}.
            {/if}
          </li>
        {/each}
      </ol>
    </details>
  {/if}

  <HowToPlay />
</main>

<style>
  :global(body) {
    margin: 0;
    background: #f7f2e8;
    color: #262321;
    font:
      1rem/1.45 system-ui,
      sans-serif;
  }
  main {
    max-width: 61rem;
    margin: auto;
    padding: clamp(0.55rem, 3vw, 2.5rem);
  }
  header,
  .hand-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  h1,
  h2,
  h3 {
    font-family: Georgia, serif;
    margin: 0;
    line-height: 1.12;
  }
  h1 {
    color: #791e2a;
    font-size: clamp(1.5rem, 5vw, 3.5rem);
  }
  h1 span {
    color: #594320;
  }
  h2 {
    font-size: clamp(1.3rem, 3vw, 2rem);
  }
  h3 {
    font-size: 1.15rem;
  }
  p {
    margin-block: 0.4rem 0.7rem;
  }
  .table {
    background: #172b36;
    color: #fff9eb;
    padding: clamp(0.65rem, 2.5vw, 1.5rem);
    margin-block: 0.6rem;
    border-radius: 0.7rem;
  }
  .intro {
    background: radial-gradient(ellipse at 86% 6%, #314c5d, #172b36 75%);
    padding-block: clamp(1rem, 5vw, 3.5rem);
  }
  .seats {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.45rem;
    margin-top: 0.6rem;
  }
  .seats div {
    display: grid;
    background: #fff9eb;
    border: 1px solid #cdbda2;
    border-inline-start: 0.28rem solid #232329;
    border-radius: 0.45rem;
    padding: 0.35rem 0.45rem;
  }
  .seats .red-seat {
    border-inline-start-color: #861f36;
  }
  .seats span {
    font-weight: 700;
  }
  .standing {
    margin-block: 0.55rem;
    padding: 0.55rem;
    background: #253f4e;
    border: 1px solid #738c9c;
    border-radius: 0.5rem;
  }
  .standing p {
    margin: 0.2rem 0 0.45rem;
  }
  .hand-heading {
    margin-block: 0.6rem 0.35rem;
    flex-wrap: wrap;
  }
  .cards,
  .actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .cards {
    margin-bottom: 0.45rem;
  }
  .actions {
    margin-block: 0.45rem;
  }
  button {
    border-radius: 0.4rem;
    padding: 0.5rem 0.65rem;
    min-height: 2.5rem;
    font: inherit;
    font-weight: 650;
    background: #eac981;
    color: #211c15;
    border: 1px solid transparent;
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.48;
    cursor: default;
  }
  button:focus-visible,
  summary:focus-visible {
    outline: 3px solid #cf831f;
    outline-offset: 2px;
  }
  .secondary {
    background: #fff9eb;
    border-color: #cdbda2;
  }
  .red,
  .black {
    color: #fff9eb;
    border-color: #cdbda2;
  }
  .red {
    background: #861f36;
  }
  .black {
    background: #232329;
  }
  .card-choice:disabled {
    filter: grayscale(1);
    opacity: 0.55;
  }
  .card-lock {
    position: absolute;
    bottom: 0.05rem;
    right: 0.15rem;
    font-size: 0.7rem;
  }
  .card-choice {
    position: relative;
    padding: 0;
    min-height: 0;
    background: transparent;
    border-color: #eac981;
  }
  .sorting button {
    min-height: 2rem;
    padding-block: 0.2rem;
    font-size: 0.85rem;
  }
  .reference {
    background: #fff9eb;
    border: 1px solid #cdbda2;
    border-radius: 0.6rem;
    margin-bottom: 0.4rem;
    padding: 0.55rem 0.8rem;
  }
  summary {
    cursor: pointer;
    font-weight: 700;
  }
  .reference h3 {
    margin: 0.5rem 0;
  }
  .changes {
    margin-block: 0.35rem;
    padding-inline-start: 1.1rem;
  }
  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .round-end {
    color: #f1d392;
  }
  :global([data-hand-slot]) {
    min-width: 0;
  }
</style>
