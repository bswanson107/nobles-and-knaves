<svelte:head>
  <title>Nobles &amp; Knaves</title>
</svelte:head>

<main>
  <h1>Nobles &amp; Knaves</h1>
  <p>
    A two-player deck-building poker game. Capture cards in showdowns, refine
    your deck, and build scoring hands to win.
  </p>
</main>

<style>
  :global(body) {
    margin: 0;
    background: #f7f2e8;
    color: #221c1b;
  }

  main {
    max-width: 38rem;
    margin: 0 auto;
    padding: clamp(4rem, 15vh, 10rem) 1.5rem;
  }

  h1 {
    margin: 0 0 1rem;
    color: #791e2a;
    font-size: clamp(2.5rem, 7vw, 4rem);
    line-height: 1.05;
  }

  p {
    max-width: 42ch;
    font:
      1.125rem/1.6 system-ui,
      sans-serif;
  }
</style>
