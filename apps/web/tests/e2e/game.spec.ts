import { expect, test } from '@playwright/test';
import {
  createStandardDeck,
  selectMandatoryHand,
} from '@nobles-and-knaves/engine';

test('plays a complete seeded match with redraw, steal, trash, and restart', async ({
  page,
}) => {
  await page.goto('./?seed=2');
  await expect(page).toHaveTitle('Nobles & Knaves');
  await page.getByRole('button', { name: 'Play as Nobles' }).click();

  const table = page.getByRole('region', { name: /^Round / });
  const cards = table.getByRole('button', {
    name: / of (clubs|diamonds|hearts|spades)$/,
  });
  await expect(table.getByRole('heading', { name: 'Your hand' })).toBeVisible();
  await expect(cards).toHaveCount(7);
  await expect(table.getByRole('heading', { name: 'Showdown' })).toHaveCount(0);

  await cards.first().click();
  await expect(cards.first()).toHaveAttribute('aria-pressed', 'true');
  await table.getByRole('button', { name: 'Redraw 1' }).click();

  let showdowns = 0;
  let stole = false;
  let trashed = false;
  for (let action = 0; action < 30; action++) {
    if (await table.getByRole('status').isVisible()) break;
    if (await table.getByRole('heading', { name: 'Showdown' }).isVisible()) {
      await expect(table.getByRole('img')).toHaveCount(14);
      await table.getByRole('button', { name: 'Continue' }).click();
      showdowns++;
    } else if (
      await table.getByRole('heading', { name: 'Steal a card' }).isVisible()
    ) {
      await expect(cards).toHaveCount(7);
      await cards.first().click();
      await table.getByRole('button', { name: 'Steal selected card' }).click();
      stole = true;
    } else if (
      await table.getByRole('heading', { name: 'Trash a card' }).isVisible()
    ) {
      await cards.first().click();
      await table.getByRole('button', { name: 'Trash selected card' }).click();
      trashed = true;
    } else {
      await table.getByRole('button', { name: 'Pass', exact: true }).click();
    }
  }
  expect(showdowns).toBeGreaterThan(0);
  expect(stole).toBe(true);
  expect(trashed).toBe(true);
  await expect(table.getByRole('status')).toHaveText('The bot wins');

  await page.getByText('Round history', { exact: true }).click();
  await expect(page.getByText(/Nobles stole/).first()).toBeVisible();
  await expect(page.getByText(/Nobles trashed/).first()).toBeVisible();
  await table.getByRole('button', { name: 'Play again' }).click();
  await expect(page.getByRole('region', { name: 'Round 1' })).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Scoreboard' }).getByText('0 VP'),
  ).toHaveCount(2);
});

test('starts a Knaves match on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./?seed=2');
  const rules = page.getByRole('button', { name: 'How to play' });
  await rules.click();
  const guide = page.getByRole('dialog', { name: 'How to play' });
  await expect(
    guide.getByRole('table', { name: 'Showdown hands' }),
  ).toBeVisible();
  const sections = guide.getByRole('region');
  await expect(sections.first()).toHaveAccessibleName('Showdown hands');
  await expect(sections.last()).toHaveAccessibleName('How a round works');
  const scrolled = await guide.locator('.dialog-body').evaluate((body) => {
    body.scrollTop = body.scrollHeight;
    return body.scrollTop;
  });
  expect(scrolled).toBeGreaterThan(0);
  await expect(guide.getByRole('button', { name: 'Close' })).toBeInViewport();
  await guide.getByRole('button', { name: 'Close' }).click();
  await expect(rules).toBeFocused();
  const landingOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth,
  );
  expect(landingOverflow).toBeLessThanOrEqual(320);
  await page.getByRole('button', { name: 'Play as Knaves' }).click();
  await expect(
    page
      .getByRole('region', { name: 'Round 1' })
      .getByRole('heading', { name: 'Your hand' }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Scoreboard' })
      .getByText('You · 26 cards'),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);

  const hand = page.getByRole('group', { name: 'Your cards' });
  const cards = hand.getByRole('button');
  await expect(cards).toHaveCount(7);
  await expect(cards.first().locator('.corner span')).toBeHidden();
  await expect(cards.first().locator('.suit')).toBeVisible();
  const cardBounds = await Promise.all(
    (await cards.all()).map((card) => card.boundingBox()),
  );
  expect(
    cardBounds.every((box) => box && box.width >= 24 && box.height >= 44),
  ).toBe(true);
  expect(cardBounds.every((box) => box?.y === cardBounds[0]?.y)).toBe(true);

  await page.getByRole('button', { name: 'New game' }).click();
  await expect(
    page.getByRole('heading', { name: 'Choose your faction' }),
  ).toBeVisible();
});

test('keeps the mobile match on one screen and opens reference dialogs', async ({
  browser,
}) => {
  const page = await browser.newPage({
    viewport: { width: 320, height: 480 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  });
  await page.goto('./?seed=2');
  await page.getByRole('button', { name: 'Play as Nobles' }).tap();
  await page.getByRole('button', { name: 'Sort', exact: true }).tap();
  const sort = page.getByRole('dialog', { name: 'Sort hand' });
  await sort.getByRole('button', { name: 'Best hand' }).tap();
  await expect(page.locator('[data-hand-card][aria-describedby]')).toHaveCount(
    5,
  );
  await expect(sort).toBeHidden();
  await page.reload();
  await page.getByRole('button', { name: 'Play as Nobles' }).tap();
  const history = page.getByRole('button', { name: 'History' });
  await history.tap();
  await expect(
    page.getByRole('dialog', { name: 'Round history' }),
  ).toContainText('No showdowns yet.');
  await page.getByRole('button', { name: 'Close' }).tap();
  await page.getByRole('button', { name: 'Discards', exact: true }).tap();
  await expect(
    page.getByRole('dialog', { name: 'Public discards' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).tap();

  const table = page.getByRole('region', { name: /^Round / });
  const cards = table.getByRole('button', {
    name: / of (clubs|diamonds|hearts|spades)$/,
  });
  const discarded = await cards.first().getAttribute('aria-label');
  await cards.first().tap();
  await table.getByRole('button', { name: 'Redraw 1' }).tap();
  const publicDiscards = page.getByRole('region', { name: 'Public discards' });
  await expect(publicDiscards.getByText('Nobles')).toBeVisible();
  await expect(publicDiscards.getByText('Knaves')).toBeVisible();
  await expect(
    publicDiscards.getByRole('img', { name: discarded! }),
  ).toBeVisible();
  let sawShowdown = false;
  let choseDiscard = false;
  for (let action = 0; action < 30; action++) {
    const dimensions = await page.evaluate(() => ({
      height: document.documentElement.scrollHeight,
      viewport: innerHeight,
      top: scrollY,
    }));
    expect(dimensions.height).toBeLessThanOrEqual(dimensions.viewport);
    expect(dimensions.top).toBe(0);
    if (choseDiscard || (await table.getByRole('status').isVisible())) break;
    if (await table.getByRole('heading', { name: 'Showdown' }).isVisible()) {
      if (!sawShowdown) {
        await table.getByRole('button', { name: 'View revealed cards' }).tap();
        const reveal = page.getByRole('dialog', { name: 'Showdown cards' });
        await expect(reveal.getByRole('img')).toHaveCount(14);
        await reveal.getByRole('button', { name: 'Close' }).tap();
        sawShowdown = true;
      }
      await table.getByRole('button', { name: 'Continue' }).tap();
    } else if (
      await table.getByRole('heading', { name: 'Steal a card' }).isVisible()
    ) {
      await cards.first().tap();
      await table.getByRole('button', { name: 'Steal selected card' }).tap();
    } else if (
      await table.getByRole('heading', { name: 'Trash a card' }).isVisible()
    ) {
      const discardTrigger = table.getByRole('button', {
        name: /Choose from discards/,
      });
      if (await discardTrigger.isVisible()) {
        await discardTrigger.tap();
        const picker = page.getByRole('dialog', {
          name: 'Choose a discard to trash',
        });
        await picker
          .getByRole('button', { name: / of (clubs|diamonds|hearts|spades)$/ })
          .first()
          .tap();
        await expect(picker).toBeHidden();
        choseDiscard = true;
      } else {
        await cards.first().tap();
      }
      await table.getByRole('button', { name: 'Trash selected card' }).tap();
    } else {
      await table.getByRole('button', { name: 'Pass', exact: true }).tap();
    }
  }
  expect(sawShowdown).toBe(true);
  expect(choseDiscard).toBe(true);
  await history.tap();
  await expect(
    page.getByRole('dialog', { name: 'Round history' }),
  ).toContainText(/Round 1/);
  await page.close();
});

test('sorts and rearranges a hand without losing selections or custom order', async ({
  page,
}) => {
  await page.goto('./?seed=2');
  await page.getByRole('button', { name: 'Play as Nobles' }).click();
  const hand = page.getByRole('group', { name: 'Your cards' });
  const cards = hand.getByRole('button');
  const ids = () =>
    cards.evaluateAll((buttons) =>
      buttons.map((button) => (button as HTMLButtonElement).dataset.handCard!),
    );
  const suits = ['clubs', 'diamonds', 'hearts', 'spades'];
  const suit = (id: string) => suits.indexOf(id.split('-')[0]!);
  const rank = (id: string) => Number(id.split('-')[1]);
  await expect(cards).toHaveCount(7);
  const dealt = await ids();
  const chosen = cards.first();
  const chosenName = (await chosen.getAttribute('aria-label'))!;
  await chosen.click();
  await page.getByRole('button', { name: 'Sort by suit' }).click();
  expect(await ids()).toEqual(
    [...dealt].sort((a, b) => suit(a) - suit(b) || rank(b) - rank(a)),
  );
  await expect(
    hand.getByRole('button', { name: chosenName, exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: 'Best hand' }).click();
  const best = selectMandatoryHand(
    createStandardDeck().filter((card) => dealt.includes(card.id)),
  );
  expect((await ids()).slice(0, 5).sort()).toEqual(
    [...best.selectedIds].sort(),
  );
  await expect(hand.locator('[data-hand-card][aria-describedby]')).toHaveCount(
    5,
  );

  await page.getByRole('button', { name: 'Sort by rank' }).click();
  const ranked = [...dealt].sort(
    (a, b) => rank(b) - rank(a) || suit(a) - suit(b),
  );
  expect(await ids()).toEqual(ranked);
  const first = (await cards.first().boundingBox())!;
  const last = (await cards.last().boundingBox())!;
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2);
  await page.mouse.down();
  await page.mouse.move(last.x + last.width / 2, last.y + last.height / 2, {
    steps: 12,
  });
  await page.mouse.up();
  const dragged = [...ranked.slice(1), ranked[0]!];
  expect(await ids()).toEqual(dragged);
  await expect(
    hand.getByRole('button', { name: chosenName, exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(hand.getByRole('button', { pressed: true })).toHaveCount(1);

  await cards.last().focus();
  await page.keyboard.press('Alt+ArrowLeft');
  const custom = [...dragged.slice(0, -2), dragged.at(-1)!, dragged.at(-2)!];
  expect(await ids()).toEqual(custom);
  const removed = (await hand
    .getByRole('button', { pressed: true })
    .getAttribute('data-hand-card'))!;
  await page.getByRole('button', { name: 'Redraw 1' }).click();
  await expect(cards).toHaveCount(7);
  expect((await ids()).slice(0, -1)).toEqual(
    custom.filter((id) => id !== removed),
  );
  await expect(hand.getByRole('button', { pressed: true })).toHaveCount(0);
});

test('reorders with a touch drag before release and keeps the page still', async ({
  browser,
}) => {
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 },
    hasTouch: true,
    isMobile: true,
  });
  await page.goto('./?seed=2');
  await page.getByRole('button', { name: 'Play as Knaves' }).tap();
  const cards = page
    .getByRole('group', { name: 'Your cards' })
    .getByRole('button');
  await expect(cards.first()).toBeVisible();
  const firstId = await cards.first().getAttribute('data-hand-card');
  const secondId = await cards.nth(1).getAttribute('data-hand-card');
  const first = (await cards.first().boundingBox())!;
  const second = (await cards.nth(1).boundingBox())!;
  const session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: first.x + first.width / 2, y: first.y + first.height / 2 },
    ],
  });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [
      { x: second.x + second.width / 2, y: second.y + second.height / 2 - 25 },
    ],
  });
  await expect(cards.first()).toHaveAttribute('data-hand-card', secondId!);
  await expect(cards.nth(1)).toHaveAttribute('data-hand-card', firstId!);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await expect(cards.first()).toHaveAttribute('data-hand-card', secondId!);
  await expect(cards.nth(1)).toHaveAttribute('data-hand-card', firstId!);
  await expect(
    page.getByRole('button', { name: 'Pass', exact: true }),
  ).toBeVisible();
  await page.close();
});

test('moves a discard to the pile, flips the replacement, and stages the showdown winner', async ({
  page,
}) => {
  await page.goto('./?seed=2');
  await page.getByRole('button', { name: 'Play as Nobles' }).click();
  const hand = page.getByRole('group', { name: 'Your cards' });
  await expect(hand.getByRole('button')).toHaveCount(7);
  const first = hand.getByRole('button').first();
  await first.hover();
  await expect(first).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, -4)');
  await page.mouse.down();
  await expect(first).toHaveCSS('transform', 'matrix(0.95, 0, 0, 0.95, 0, 1)');
  await page.mouse.up();
  await expect(first).toHaveAttribute('aria-pressed', 'true');

  // Register before the click so the test observes even very short flights.
  const flights = page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const sequence: string[] = [];
        const observer = new MutationObserver((records) => {
          for (const record of records) {
            for (const node of record.addedNodes) {
              if (
                node instanceof Element &&
                node.classList.contains('card-flight')
              ) {
                sequence.push(
                  node.querySelector('.card-flight-back') ? 'deal' : 'discard',
                );
              }
            }
          }
          if (sequence.length === 2) {
            observer.disconnect();
            resolve(sequence);
          }
        });
        observer.observe(document.body, { childList: true });
      }),
  );
  await page.getByRole('button', { name: 'Redraw 1' }).click();
  expect(await flights).toEqual(['discard', 'deal']);
  await expect(page.locator('.card-flight')).toHaveCount(0);
  await expect(page.getByText('Discard · 1')).toBeVisible();
  await page.getByRole('button', { name: 'Pass', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Showdown' })).toBeVisible();
  await expect(page.locator('.showdown-hand')).toHaveCount(2);
  const winner = page.locator('.showdown-hand.winner');
  await expect(winner).toHaveCSS('animation-delay', '0.36s');
  await expect(winner).toHaveCSS('opacity', '1');
});

test('reduced motion updates cards immediately and skips showdown staging', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?seed=2');
  await page.getByRole('button', { name: 'Play as Nobles' }).click();
  const hand = page.getByRole('group', { name: 'Your cards' });
  await expect(hand.getByRole('button')).toHaveCount(7);
  await hand.getByRole('button').first().click();
  await page.getByRole('button', { name: 'Redraw 1' }).click();
  await expect(page.getByText('Discard · 1')).toBeVisible();
  await expect(page.locator('.card-flight')).toHaveCount(0);
  await page.getByRole('button', { name: 'Pass', exact: true }).click();
  await expect(page.locator('.showdown-hand.winner')).toHaveCSS(
    'animation-name',
    'none',
  );
});
