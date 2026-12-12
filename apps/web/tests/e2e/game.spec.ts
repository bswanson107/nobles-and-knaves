import { expect, test } from '@playwright/test';

test('opens as Blackbeards and manually chooses five of seven on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./?seed=2');
  await page.getByRole('button', { name: 'Play as Blackbeards' }).click();
  const table = page.getByRole('region', { name: 'Round 1' });
  const cards = table
    .getByRole('group', { name: 'Your cards' })
    .getByRole('button');
  await expect(cards).toHaveCount(7);
  await expect(cards.first()).toHaveAccessibleName(/clubs|spades/);
  await table.getByRole('button', { name: 'Keep hand' }).click();
  const show = table.getByRole('button', { name: 'Show five cards' });
  await expect(show).toBeDisabled();
  for (let i = 0; i < 5; i++) await cards.nth(i).click();
  await expect(show).toBeEnabled();
  await show.click();
  await page.getByText('Round history', { exact: true }).click();
  await expect(page.getByText(/Blackbeards showed/).first()).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(
    page.getByRole('heading', { name: 'Choose your crew' }),
  ).toBeVisible();
});

test('folding against the bot transfers one card and offers trash', async ({
  page,
}) => {
  await page.goto('./?seed=42');
  await page.getByRole('button', { name: 'Play as Redbeards' }).click();
  await expect(
    page.getByRole('heading', { name: 'Hand to beat' }),
  ).toBeVisible();
  const standing = page
    .getByRole('region', { name: 'Round 1' })
    .locator('.standing');
  await expect(standing.getByRole('img')).toHaveCount(5);
  await page.getByRole('button', { name: 'Fold · lose 1 card' }).click();
  await expect(
    page.getByRole('heading', { name: 'Trash one card' }),
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Scoreboard' }).getByText('1 captured'),
  ).toBeVisible();
  await expect(
    page.getByText('Choose a card to trash permanently'),
  ).toBeVisible();
  await page.locator('button.card-choice:enabled').first().click();
  await expect(page.getByRole('heading', { name: 'Round 2' })).toBeVisible();
  await page.getByRole('button', { name: 'Deck inventory' }).click();
  const inventory = page.getByRole('dialog', { name: 'Deck inventory' });
  await expect(inventory.getByRole('img')).toHaveCount(52);
  await expect(
    inventory.getByRole('region', { name: 'Redbeards' }).getByRole('img'),
  ).toHaveCount(24);
  await expect(
    inventory.getByRole('region', { name: 'Blackbeards' }).getByRole('img'),
  ).toHaveCount(27);
  await expect(
    inventory.getByRole('region', { name: 'Trashed cards' }).getByRole('img'),
  ).toHaveCount(1);
});

test('an unbeatable challenge ends after the swap and transfers two cards', async ({
  page,
}) => {
  await page.goto('./?seed=1');
  await page.getByRole('button', { name: 'Play as Redbeards' }).click();
  await page.getByRole('button', { name: 'Play · risk 2 cards' }).click();
  const hand = page.getByRole('group', { name: 'Your cards' });
  const first = hand.getByRole('button').first();
  const second = hand.getByRole('button').nth(1);
  await expect(hand.locator('.lock')).toHaveCount(7);
  const left = (await first.boundingBox())!;
  const right = (await second.boundingBox())!;
  expect(left.x + left.width).toBeGreaterThan(right.x);
  await first.click();
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect(first.locator('.discard')).toHaveText('×');
  await expect(first.locator('.lock')).toHaveCount(0);
  await first.click();
  await expect(first.locator('.lock')).toHaveCount(1);
  await first.click();
  await page.getByRole('button', { name: 'Swap 1' }).click();
  await expect(
    page.getByRole('button', { name: 'Show five cards' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Trash one card' }),
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Scoreboard' }).getByText('2 captured'),
  ).toBeVisible();
});

test('finishes a seeded game when the bot shows five captures', async ({
  page,
}) => {
  await page.goto('./?seed=1');
  await page.getByRole('button', { name: 'Play as Redbeards' }).click();
  const table = page.getByRole('region', { name: /^Round \d+$/ });
  const cards = table
    .getByRole('group', { name: 'Your cards' })
    .getByRole('button');
  const victory = table
    .getByRole('status')
    .filter({ hasText: 'Blackbeards win!' });
  for (let action = 0; action < 24 && !(await victory.isVisible()); action++) {
    if (await table.getByRole('button', { name: 'Keep hand' }).isVisible()) {
      await table.getByRole('button', { name: 'Keep hand' }).click();
    } else if (
      await table.getByRole('button', { name: 'Show five cards' }).isVisible()
    ) {
      for (let i = 0; i < 5; i++) await cards.nth(i).click();
      await table.getByRole('button', { name: 'Show five cards' }).click();
    } else if (
      await table.getByRole('button', { name: 'Skip trash' }).isVisible()
    ) {
      await table.getByRole('button', { name: 'Skip trash' }).click();
    } else if (
      await table
        .getByRole('button', { name: 'Fold · lose 1 card' })
        .isVisible()
    ) {
      await table.getByRole('button', { name: 'Fold · lose 1 card' }).click();
    } else {
      await table.locator('button.card-choice:enabled').first().click();
    }
  }
  await expect(victory).toBeVisible();
  await expect(table.getByRole('img', { name: /hearts|diamonds/ })).toHaveCount(
    5,
  );
  await table.getByRole('button', { name: 'Play again' }).click();
  await expect(page.getByRole('heading', { name: 'Round 1' })).toBeVisible();
});

test('board references show eight ranked examples and all 52 cards in suit order', async ({
  page,
}) => {
  await page.goto('./?seed=1');
  await page.getByRole('button', { name: 'Play as Blackbeards' }).click();
  await page.getByRole('button', { name: 'Hand Rankings' }).click();
  const rankings = page.getByRole('dialog', { name: 'Hand Rankings' });
  await expect(rankings.getByRole('listitem')).toHaveCount(8);
  await expect(rankings.getByRole('listitem').first()).toContainText(
    'Straight flush',
  );
  await expect(rankings.getByRole('img')).toHaveCount(40);
  await rankings.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Deck inventory' }).click();
  const inventory = page.getByRole('dialog', { name: 'Deck inventory' });
  await expect(inventory.getByRole('img')).toHaveCount(52);
  const redbeards = inventory.getByRole('region', { name: 'Redbeards' });
  await expect(redbeards.getByRole('img').first()).toHaveAccessibleName(
    '2 of hearts',
  );
  await expect(redbeards.getByRole('img').nth(12)).toHaveAccessibleName(
    'Ace of hearts',
  );
  await expect(
    inventory.getByRole('region', { name: 'Trashed cards' }),
  ).toContainText('None');
});
