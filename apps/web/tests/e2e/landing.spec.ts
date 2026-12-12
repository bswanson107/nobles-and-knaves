import { expect, test } from '@playwright/test';

test('loads the Pirate Poker landing page, icon and ladder rules', async ({
  page,
}) => {
  await page.goto('./');
  await expect(page).toHaveTitle('Pirate Poker');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Pirate Poker' }),
  ).toBeVisible();
  const favicon = page.locator('link[rel="icon"]');
  await expect(favicon).toHaveAttribute('href', /pirate-poker\.png$/);
  const iconUrl = new URL((await favicon.getAttribute('href'))!, page.url());
  await expect(await page.request.get(iconUrl.href)).toBeOK();
  await page.getByText('How to play', { exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Hand rankings' }),
  ).toBeVisible();
  await expect(page.getByText('straight', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Play as Redbeards' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Play as Blackbeards' }),
  ).toBeVisible();
});
