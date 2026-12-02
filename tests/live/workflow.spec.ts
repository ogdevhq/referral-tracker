import { test, expect } from '@playwright/test';
import { card, scheduleAndComplete, switchTo, timeline } from '../e2e/steps';

const account = /Sign in as demo account/;

test('real accounts move a referral through PostgreSQL with an audit timeline', async ({ page }) => {
  // Each run creates its own referral, so the suite repeats against persisted data.
  const specialty = `E2E ${Date.now()}`;
  await page.goto('./');
  await expect(page.getByText('Connected application')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveText('Please sign in to a demo account');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.locator('.profile strong')).toHaveText('Jordan Lee');

  await page.getByRole('button', { name: /New referral/ }).click();
  await page.getByLabel('Specialty').fill(specialty);
  await page.getByRole('button', { name: 'Create referral' }).click();
  await card(page, specialty).click();
  await expect(timeline(page).getByRole('listitem')).toHaveCount(1);
  const id = (await card(page, specialty).locator('.id').innerText()).trim();

  await switchTo(page, account, 'alex', 'Alex Morgan');
  await card(page, specialty).click();
  await page.getByRole('button', { name: 'Provide info' }).click();
  await expect(timeline(page).getByRole('listitem').first()).toContainText('Awaiting documents → Ready to schedule');
  await expect(timeline(page).getByRole('listitem').first()).toContainText('Alex Morgan (patient)');

  await switchTo(page, account, 'coordinator', 'Jordan Lee');
  await card(page, specialty).click();
  await scheduleAndComplete(page);
  await page.getByRole('checkbox', { name: 'Status changes only' }).check();
  await expect(timeline(page).locator('.status-change')).toHaveText([
    'Scheduled → Completed',
    'Ready to schedule → Scheduled',
    'Awaiting documents → Ready to schedule',
  ]);

  // Persisted: a reload and fresh sign-in shows the same history.
  await page.reload();
  await card(page, specialty).click();
  await expect(timeline(page).locator('.timeline-event')).toHaveCount(4);

  // Server-side isolation: Sam never receives this referral.
  await switchTo(page, account, 'sam', 'Sam Rivera');
  await expect(page.locator('.referral-card')).not.toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(id);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.locator('.referral-card')).toHaveCount(0);
});
