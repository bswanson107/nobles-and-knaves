<script lang="ts">
  import { tick } from 'svelte';
  import { asset } from '$app/paths';
  import { strategies } from '@pirate-poker/bots';
  import {
    applyAction,
    createStandardDeck,
    createGame,
    getPlayerView,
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
  const sortOptions = [
    { value: 'rank', label: 'Rank' },
    { value: 'suit', label: 'Suit' },
  ] as const;
  let handOrder = $state<'dealt' | 'suit' | 'rank' | 'custom'>('dealt');
  let customOrder = $state<CardId[]>([]);
  let view = $derived(game && getPlayerView(game, human));
  const panelTitles = {
    rules: 'How to play',
    history: 'Round history',
    discards: 'Public discards',
    showdown: 'Showdown cards',
    trash: 'Choose a discard to trash',
    sort: 'Sort hand',
    cards: 'All cards',
  };
  let panel = $state<keyof typeof panelTitles>('rules');
  let dialog: InstanceType<typeof globalThis.HTMLDialogElement>;
  let panelBody: InstanceType<typeof globalThis.HTMLDivElement>;

  async function openPanel(next: keyof typeof panelTitles) {
    panel = next;
    await tick();
    dialog.showModal();
    panelBody.scrollTop = 0;
  }

  const hand = $derived(stagedHand ?? view?.hand ?? []);

  let orderedHand = $derived.by(() => {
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
  <title>Pirate Poker</title>
  <link rel="icon" href={asset('/pirate-poker.png')} />
  <meta
    name="description"
    content="Play Pirate Poker, a deck-building duel between the Redbeards and Blackbeards."
  />
</svelte:head>

{#snippet cardRow(
  cards: readonly Card[],
  interactive = false,
  selected: readonly CardId[] = [],
  closeOnSelect = false,
)}
  <div
    class="cards"
    class:full-hand={cards.length > 0 &&
      cards.length <= 7 &&
      (interactive || selected.length > 0)}
  >
    {#each cards as card (card.id)}
      {#if interactive && eligible.has(card.id)}
        <button
          class="card-button"
          aria-label={cardDisplay(card).label}
          aria-pressed={selection.includes(card.id)}
          onclick={() => {
            select(card);
            if (closeOnSelect) dialog.close();
          }}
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

<main class:playing={!!view}>
  <header class="masthead">
    <div>
      <h1>
        <span class="wordmark-icon" aria-hidden="true">⚓︎</span> Pirate Poker
      </h1>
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
        <h2 id="choose">Choose your crew</h2>
        <p>
          Reach 3 victory points to beat the computer. {faction.nobles} start with
          hearts and diamonds. {faction.knaves} start with clubs and spades.
        </p>
        <div class="actions">
          <button onclick={() => start('nobles')} class="red-crew"
            >Play as {faction.nobles} <span aria-hidden="true">♥</span></button
          >
          <button class="black-crew" onclick={() => start('knaves')}
            >Play as {faction.knaves} <span aria-hidden="true">♠</span></button
          >
        </div>
      </div>
      <div class="emblem" aria-hidden="true">
        <span class="red-crew">♥</span><span class="black-crew">♠</span>
      </div>
    </section>
  {:else}
    <section class="scoreboard" aria-label="Scoreboard">
      {#each players as player (player)}
        <div class="seat" class:red-seat={player === 'nobles'}>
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

    <nav class="mobile-only game-nav" aria-label="Game reference">
      <button
        class="secondary"
        aria-haspopup="dialog"
        onclick={() => openPanel('rules')}>Rules</button
      >
      <button
        class="secondary"
        aria-haspopup="dialog"
        onclick={() => openPanel('history')}>History</button
      >
      <button
        class="secondary"
        aria-haspopup="dialog"
        onclick={() => openPanel('discards')}>Discards</button
      >
      <button
        class="secondary"
        aria-haspopup="dialog"
        onclick={() => openPanel('cards')}>Cards</button
      >
      {#if !reviewing && phase === 'discard'}
        <button
          class="secondary compact-sort"
          aria-haspopup="dialog"
          disabled={busy}
          onclick={() => openPanel('sort')}>Sort</button
        >
      {/if}
    </nav>

    <div class="play-area">
      <section class="table" bind:this={table} aria-labelledby="round-title">
        <div class="table-heading">
          <h2 id="round-title">
            Round {reviewing && view.showdown
              ? view.showdown.round
              : view.round}
          </h2>
          {#if !reviewing && phase === 'discard'}<span
              >Redraw {discardNumber} of {view.config.discardTurns}</span
            >{/if}
        </div>

        {#key `${view.round}:${reviewing ? 'showdown' : phase}`}
          <div class="phase-content">
            {#if view.result || (reviewing && view.showdown)}
              {#if view.showdown}
                <div class="desktop-only">
                  {@render showdownPanel(view.showdown)}
                </div>
                <div class="mobile-only showdown-summary">
                  <h3>Showdown</h3>
                  {#each players as player (player)}
                    <p>
                      <strong>{faction[player]}</strong>
                      · {category(view.showdown.selected[player].category)}
                      · +{view.showdown.selected[player].vp} VP
                    </p>
                  {/each}
                  <p>
                    {view.showdown.winner
                      ? faction[view.showdown.winner] + ' win the showdown.'
                      : 'The showdown is tied.'}
                  </p>
                </div>
              {/if}
              {#if view.result}
                <h3 class="result" role="status">
                  {view.result.winner === null
                    ? 'Game ends in a draw'
                    : faction[view.result.winner] + ' win!'}
                </h3>
              {/if}
              <div class="showdown-actions">
                {#if view.showdown}
                  <button
                    class="mobile-only secondary"
                    aria-haspopup="dialog"
                    onclick={() => openPanel('showdown')}
                    >View revealed cards</button
                  >
                {/if}
                {#if view.result}
                  <button onclick={() => start(human)}>Play again</button>
                {:else}
                  <button onclick={continueRound}>Continue</button>
                {/if}
              </div>
            {:else if phase === 'discard'}
              <h3>Your hand</h3>
              <p class="desktop-only">Select cards to replace, or pass.</p>
              <div class="piles">
                <div>
                  <span
                    bind:this={drawPile}
                    class="pile-back"
                    aria-hidden="true">⚓︎</span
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
              {@render sortControls()}
              <p id="hand-reorder-instructions" class="hand-hint">
                <span class="pointer-hint"
                  >Drag cards to reorder, or use Alt + Left/Right on a focused
                  card.</span
                >
                <span class="touch-hint">Drag cards to reorder them.</span>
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
              <p class="deck-action-hint">Pick a card to steal, or pass.</p>
              {@render cardRow(view.showdown.revealed[rival], true)}
              <button onclick={submit} disabled={!validSelection || busy}
                >{selection.length ? 'Steal selected card' : 'Pass'}</button
              >
            {:else if phase === 'trash'}
              <h3>Trash a card</h3>
              <p class="deck-action-hint">
                Permanently remove a card, or pass.
              </p>
              {@render cardRow(orderedHand, true)}
              <div class="trash-actions">
                {#if view.players[human].discard.length}
                  <div class="desktop-only">
                    <h4>Your discards</h4>
                    {@render cardRow(view.players[human].discard, true)}
                  </div>
                  {@const chosen = view.players[human].discard.find((card) =>
                    selection.includes(card.id),
                  )}
                  <button
                    class="mobile-only secondary"
                    aria-haspopup="dialog"
                    onclick={() => openPanel('trash')}
                  >
                    {chosen
                      ? `Discard: ${cardDisplay(chosen).label}`
                      : `Choose from discards (${view.players[human].discard.length})`}
                  </button>
                {/if}
                <button onclick={submit} disabled={!validSelection || busy}
                  >{selection.length ? 'Trash selected card' : 'Pass'}</button
                >
              </div>
            {/if}
          </div>
        {/key}
      </section>

      <section
        class="mobile-only discard-preview"
        aria-labelledby="discard-preview-title"
      >
        <h3 id="discard-preview-title">Public discards</h3>
        {#each players as player (player)}
          {@const discards = view.players[player].discard}
          <div class="discard-line">
            <strong>{faction[player]}</strong>
            {#each discards as card, index (card.id)}
              {@const face = cardDisplay(card)}
              <span
                class="discard-chip"
                class:red-chip={face.red}
                class:older-discard={index < discards.length - 7}
                role="img"
                aria-label={face.label}
              >
                <span aria-hidden="true">{face.rank}{face.suit}</span>
              </span>
            {:else}
              <span class="no-discards">None</span>
            {/each}
            {#if discards.length > 7}
              <span
                class="discard-overflow"
                aria-label={`${discards.length - 7} more in Discards`}
                >+{discards.length - 7}</span
              >
            {/if}
          </div>
        {/each}
      </section>
    </div>

    <div class="desktop-only">
      {#if !reviewing && !view.result}
        <section class="public" aria-labelledby="discards-title">
          <h3 id="discards-title">Public discards</h3>
          {@render publicDiscards(view)}
        </section>
      {/if}
      <details class="history">
        <summary>Round history</summary>
        {@render roundHistory(view)}
      </details>
    </div>
  {/if}

  {#if !view}
    <nav class="mobile-only game-nav" aria-label="Game reference">
      <button
        class="secondary"
        aria-haspopup="dialog"
        onclick={() => openPanel('rules')}>How to play</button
      >
    </nav>
  {/if}

  <div class="desktop-only">
    {#key !view}
      <HowToPlay expanded={!view} />
    {/key}
  </div>
</main>

<dialog bind:this={dialog} aria-labelledby="panel-title">
  <header class="dialog-heading">
    <h2 id="panel-title">{panelTitles[panel]}</h2>
    <form method="dialog">
      <button class="secondary">Close</button>
    </form>
  </header>
  <div class="dialog-body" bind:this={panelBody}>
    {#if panel === 'rules'}
      <HowToPlay inModal />
    {:else if view}
      {#if panel === 'history'}
        {@render roundHistory(view)}
      {:else if panel === 'discards'}
        {@render publicDiscards(view)}
      {:else if panel === 'showdown' && view.showdown}
        {@render showdownPanel(view.showdown)}
      {:else if panel === 'cards'}
        {@render allCards()}
      {:else if panel === 'sort'}
        {@render sortControls(true)}
      {:else if panel === 'trash'}
        {@render cardRow(view.players[human].discard, true, [], true)}
      {/if}
    {/if}
  </div>
</dialog>

{#snippet sortControls(inDialog = false)}
  <div
    class="hand-tools"
    class:inline-sort={!inDialog}
    role="group"
    aria-label="Sort hand"
  >
    <span class="sort-label">Sort:</span>
    {#each sortOptions as option (option.value)}
      <button
        class="secondary"
        disabled={busy}
        aria-pressed={handOrder === option.value}
        onclick={() => {
          handOrder = option.value;
          if (inDialog) dialog.close();
        }}>{option.label}</button
      >
    {/each}
  </div>
{/snippet}

{#snippet publicDiscards(current: NonNullable<typeof view>)}
  {#each players as player (player)}
    <div>
      <h4>{faction[player]}</h4>
      {#if current.players[player].discard.length}
        {@render cardRow(current.players[player].discard)}
      {:else}<p>None</p>{/if}
    </div>
  {/each}
{/snippet}

{#snippet allCards()}
  {@const deck = createStandardDeck()}
  {@const currentGame = game}
  {#each players as player (player)}
    {@const zones = currentGame?.zones[player]}
    <section class="card-owner">
      <h3>
        {faction[player]} · {zones
          ? zones.hand.length +
            zones.draw.length +
            zones.discard.length +
            zones.captured.length
          : 26}
      </h3>
      {@render cardRow(
        zones
          ? [...zones.hand, ...zones.draw, ...zones.discard, ...zones.captured]
          : deck.filter(
              (card) => card.suit === 'hearts' || card.suit === 'diamonds',
            ),
      )}
    </section>
  {/each}
  {#if currentGame?.trash.length}
    <section class="card-owner">
      <h3>Trashed · {currentGame.trash.length}</h3>
      {@render cardRow(currentGame.trash)}
    </section>
  {/if}
{/snippet}

{#snippet roundHistory(current: NonNullable<typeof view>)}
  <ol class="history-list">
    {#each current.history as event (event)}
      {#if event.type === 'showdown'}
        <li>
          Round {event.showdown.round}: {event.showdown.winner
            ? faction[event.showdown.winner] + ' won the showdown'
            : 'showdown tied'}. {faction.nobles}
          {event.scores.nobles} VP · {faction.knaves}
          {event.scores.knaves} VP.
        </li>
      {:else if (event.type === 'steal' || event.type === 'trash') && event.card}
        <li>
          {`${faction[event.player]} ${event.type === 'steal' ? 'stole' : 'trashed'} ${cardDisplay(event.card).label}.`}
        </li>
      {/if}
    {/each}
  </ol>
  <p class="empty-history">No showdowns yet.</p>
  <p>Game seed: {seed}</p>
{/snippet}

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

  .sort-label {
    align-self: center;
    font-weight: 700;
  }

  .card-owner + .card-owner {
    margin-top: 1rem;
  }

  .card-owner .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(2.3rem, 1fr));
  }

  @media (max-width: 36rem), (max-height: 32rem) and (pointer: coarse) {
    :global(.card-flight-front) {
      --card-rank-size: 0.8rem;
      --card-suit-size: 1rem;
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
      #334957 0 4px,
      #22333f 4px 8px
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
    border: 1px solid #738c9c;
    border-radius: 0.6rem;
    animation: showdown-hand 280ms 360ms ease-out both;
  }

  .showdown-hand.winner {
    border-color: #efca78;
    background: #2c4655;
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
      border-color: #738c9c;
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
  .wordmark-icon {
    color: #594320;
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
    background: #172b36;
    color: #fff9eb;
    padding: clamp(0.95rem, 4vw, 2rem);
  }
  .intro {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    background: radial-gradient(ellipse at 85% 0%, #314c5d, #172b36 70%);
    border: 1px solid #536c7a;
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
  .emblem span {
    display: grid;
    place-items: center;
    width: 1.3em;
    height: 1.65em;
    border: 1px solid #d7b475;
    border-radius: 0.1em;
    transform: rotate(-8deg);
  }
  .emblem .black-crew {
    transform: rotate(8deg);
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
  .red-crew {
    background: #861f36;
    color: #fff9eb;
    border-color: #dc8a91;
  }
  .black-crew {
    background: #232329;
    color: #fff9eb;
    border-color: #c8bdad;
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
    border-inline-start: 0.24rem solid #232329;
    padding: 0.5rem 0.75rem;
  }
  .seat.red-seat {
    border-inline-start-color: #861f36;
  }
  .seat.red-seat strong {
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
  .history-list:empty,
  .history-list:not(:empty) + .empty-history {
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

  .mobile-only,
  .compact-sort {
    display: none;
  }

  dialog {
    box-sizing: border-box;
    width: min(calc(100% - 1rem), 34rem);
    max-height: calc(100dvh - 1rem);
    max-height: calc(
      100dvh - max(0.5rem, env(safe-area-inset-top)) -
        max(0.5rem, env(safe-area-inset-bottom))
    );
    padding: 0;
    border: 1px solid #d6c7b4;
    border-radius: 0.75rem;
    background: #fff9eb;
    color: #262321;
    overflow: hidden;
  }

  dialog[open] {
    display: flex;
    flex-direction: column;
  }

  dialog::backdrop {
    background: #0d1924bb;
  }

  .dialog-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.65rem 0.8rem;
    border-bottom: 1px solid #d6c7b4;
  }

  .dialog-heading h2 {
    font-size: 1.35rem;
  }

  .dialog-body {
    min-height: 0;
    padding: 0.85rem;
    overflow: auto;
    overscroll-behavior: contain;
  }

  .dialog-body .showdown-hand {
    background: #172b36;
    color: #fff9eb;
    animation: none;
  }

  .dialog-body .showdown-title {
    display: none;
  }

  .dialog-body .showdown-verdict {
    animation: none;
  }

  @media (max-width: 36rem), (max-height: 32rem) and (pointer: coarse) {
    .desktop-only {
      display: none;
    }

    .mobile-only {
      display: block;
    }

    main {
      padding: max(0.4rem, env(safe-area-inset-top))
        max(0.55rem, env(safe-area-inset-right))
        max(0.4rem, env(safe-area-inset-bottom))
        max(0.55rem, env(safe-area-inset-left));
    }

    .masthead p {
      margin: 0.25rem 0;
    }

    .intro {
      padding: 0.9rem;
      margin-top: 0.5rem;
    }

    .emblem {
      display: none;
    }

    .masthead h1 {
      font-size: clamp(1.2rem, 5vw, 1.65rem);
    }

    .masthead {
      gap: 0.4rem;
    }

    .masthead button {
      white-space: nowrap;
    }

    .scoreboard,
    .game-nav,
    .table {
      margin-top: 0.35rem;
    }

    .game-nav {
      display: flex;
      gap: 0.4rem;
    }

    .game-nav button {
      flex: 1;
      padding-inline: 0.3rem;
    }

    .scoreboard > p,
    .hand-hint {
      display: none;
    }

    .seat {
      padding: 0.22rem 0.5rem;
      line-height: 1.15;
    }

    :global(html) {
      overscroll-behavior: none;
    }

    .table {
      padding: 0.5rem 0.65rem;
      touch-action: none;
    }

    .full-hand {
      --card-width: 100%;
      --card-rank-size: 0.8rem;
      --card-suit-size: 1rem;
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 4.35rem));
      gap: clamp(0.2rem, 1vw, 0.38rem);
    }

    .discard-preview {
      margin-top: 0.35rem;
      padding: 0.3rem 0.5rem;
      border: 1px solid #d6c7b4;
      border-radius: 0.5rem;
      background: #fff9eb;
    }

    .discard-preview h3 {
      margin-bottom: 0.2rem;
      font-size: 0.95rem;
    }

    .discard-line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.15rem;
      min-height: 1.2rem;
      font-size: 0.75rem;
    }

    .discard-line strong {
      width: 3.2rem;
    }

    .discard-chip {
      padding-inline: 0.12rem;
      border: 1px solid #d6c7b4;
      border-radius: 0.2rem;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }

    .discard-overflow {
      display: none;
    }

    .red-chip {
      color: #922a38;
    }

    .no-discards {
      color: #62554b;
    }

    .table-heading {
      margin-bottom: 0.35rem;
    }

    .table-heading h2,
    .table h3 {
      font-size: 1.15rem;
    }

    .piles {
      margin: 0.25rem 0;
    }

    .pile-back,
    .pile-discard {
      height: 1.3rem;
    }

    .phase-content > p {
      margin: 0.3rem 0;
    }

    .phase-content > button {
      width: 100%;
    }

    .showdown-summary {
      margin-bottom: 0.5rem;
    }

    .showdown-summary p {
      margin: 0.25rem 0;
    }

    .showdown-actions,
    .trash-actions {
      display: flex;
      gap: 0.4rem;
    }

    .showdown-actions button,
    .trash-actions button {
      flex: 1;
      padding-inline: 0.35rem;
    }

    .dialog-heading button {
      min-height: 44px;
    }
  }

  @media (max-width: 36rem) {
    .intro > div:first-child {
      width: 100%;
    }

    .actions {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.55rem;
    }

    .hand-tools {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0.35rem;
    }

    .hand-tools button {
      padding-inline: 0.25rem;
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

    summary {
      align-content: center;
      min-height: 44px;
    }
  }
  @media (max-width: 36rem) and (max-height: 32rem),
    (max-height: 32rem) and (pointer: coarse) {
    .inline-sort,
    .deck-action-hint,
    .older-discard {
      display: none;
    }

    .compact-sort {
      display: block;
    }

    .discard-overflow {
      display: inline;
    }
  }

  @media (max-width: 36rem) and (max-height: 32rem) {
    .result {
      margin-bottom: 0.4rem;
    }
  }

  @media (orientation: landscape) and (max-height: 32rem) and (pointer: coarse) {
    main.playing {
      display: grid;
      grid-template-columns: minmax(9rem, 0.42fr) minmax(0, 1fr);
      grid-template-areas: 'header table' 'score table' 'nav table';
      grid-template-rows: auto auto 1fr;
      gap: 0.35rem 0.6rem;
      align-items: start;
    }

    .masthead {
      grid-area: header;
      flex-wrap: wrap;
    }

    .scoreboard {
      grid-area: score;
      grid-template-columns: 1fr;
      margin: 0;
    }

    .game-nav {
      grid-area: nav;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      margin: 0;
    }

    .play-area {
      grid-area: table;
    }

    .table {
      margin: 0;
    }
  }
</style>
