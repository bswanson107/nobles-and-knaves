import { expect, test } from '@playwright/test';

test('shows the game introduction on the built landing page', async ({
  page,
}) => {
  await page.goto('./');
  await expect(page).toHaveTitle('Nobles & Knaves');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Nobles & Knaves' }),
  ).toBeVisible();
  await expect(
    page.getByText('A two-player deck-building poker game.', { exact: false }),
  ).toBeVisible();
});
