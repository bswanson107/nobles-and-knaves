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
  await page.getByRole('button', { name: 'Skip trash' }).click();
  await expect(page.getByRole('heading', { name: 'Round 2' })).toBeVisible();
});

test('committing exposes one swap and failing the challenge transfers two cards', async ({
  page,
}) => {
  await page.goto('./?seed=42');
  await page.getByRole('button', { name: 'Play as Redbeards' }).click();
  await page.getByRole('button', { name: 'Play · risk 2 cards' }).click();
  const hand = page.getByRole('group', { name: 'Your cards' });
  await hand.getByRole('button').first().click();
  await page.getByRole('button', { name: 'Swap 1' }).click();
  for (let i = 0; i < 5; i++) await hand.getByRole('button').nth(i).click();
  await page.getByRole('button', { name: 'Show five cards' }).click();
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
  await page.goto('./?seed=98');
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
      await table.locator('button.card-choice').first().click();
    }
  }
  await expect(victory).toBeVisible();
  await expect(table.getByRole('img', { name: /hearts|diamonds/ })).toHaveCount(
    5,
  );
  await table.getByRole('button', { name: 'Play again' }).click();
  await expect(page.getByRole('heading', { name: 'Round 1' })).toBeVisible();
});
