import { expect, test } from '@playwright/test';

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
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('./?seed=2');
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
  ).toBeLessThanOrEqual(360);
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(
    page.getByRole('heading', { name: 'Choose your faction' }),
  ).toBeVisible();
});
