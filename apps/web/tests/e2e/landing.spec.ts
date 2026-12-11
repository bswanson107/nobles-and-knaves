import { expect, test } from '@playwright/test';

test('shows the game introduction on the built landing page', async ({
  page,
}) => {
  await page.goto('./');
  await expect(page).toHaveTitle('Pirate Poker');
  const favicon = page.locator('link[rel="icon"]');
  await expect(favicon).toHaveAttribute('href', /pirate-poker\.png$/);
  const iconUrl = new URL((await favicon.getAttribute('href'))!, page.url());
  await expect(await page.request.get(iconUrl.href)).toBeOK();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Pirate Poker' }),
  ).toBeVisible();
  await expect(
    page.getByText('A two-player deck-building poker game.', { exact: false }),
  ).toBeVisible();
});

test('opens the rules on arrival and keeps them available during play', async ({
  page,
}) => {
  await page.goto('./');
  const guide = page.getByRole('table', { name: 'Showdown hands' });
  await expect(guide).toBeVisible();
  await expect(guide.getByRole('rowheader')).toHaveText([
    /Straight flush/,
    /^Flush/,
    /^Straight\s*Five/,
    /Two pair/,
    /One pair/,
    /High card/,
    /Three of a kind/,
    /Full house/,
    /Four of a kind/,
  ]);
  await expect(guide.getByRole('cell')).toHaveText([
    '0 VP',
    '0 VP',
    '0 VP',
    '0 VP',
    '0 VP',
    '0 VP',
    '1 VP',
    '2 VP',
    '3 VP',
  ]);
  await page.getByRole('button', { name: 'Play as Blackbeards' }).click();
  await expect(guide).toBeHidden();
  await page.getByRole('heading', { name: 'How to play' }).click();
  await expect(guide).toBeVisible();
});
