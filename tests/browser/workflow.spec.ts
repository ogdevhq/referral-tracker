import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { card, scheduleAndComplete, switchTo, timeline } from '../e2e/steps';

const perspective = /Explore a perspective/;

test('walkthrough: stalled referral to completion across both perspectives', async ({ page }) => {
  await page.goto('./');

  // 1. The stalled cardiology referral shows its quiet period and stage time.
  await card(page, 'RF-1042').click();
  await expect(card(page, 'RF-1042')).toContainText('Follow up');
  await expect(timeline(page).getByRole('listitem').first()).toHaveText(/No activity for 9 days\. Follow up\./);
  await expect(page.getByRole('definition').first()).toHaveText('9 days so far');

  // 2. Alex provides the letter from the patient perspective.
  await switchTo(page, perspective, 'alex', 'Alex Morgan');
  await expect(page.getByRole('heading', { name: 'Your referrals' })).toBeVisible();
  await expect(page.locator('.referral-card')).toHaveCount(2);
  await card(page, 'RF-1042').click();
  await page.getByRole('button', { name: 'Provide info' }).click();
  await expect(card(page, 'RF-1042').locator('.badge')).toHaveText('Ready to schedule');
  const newest = timeline(page).getByRole('listitem').first();
  await expect(newest).toContainText('Recorded synthetic document: Referral letter');
  await expect(newest).toContainText('Awaiting documents → Ready to schedule');
  await expect(newest).toContainText('Alex Morgan (patient)');
  await expect(timeline(page)).toContainText('9 days without activity');
  await expect(timeline(page)).not.toContainText('Follow up');
  // Patients cannot act as coordinators.
  await expect(page.getByRole('button', { name: 'Assign' })).toHaveCount(0);

  // 3. Jordan schedules and completes it.
  await switchTo(page, perspective, 'coordinator', 'Jordan Lee');
  await card(page, 'RF-1042').click();
  await scheduleAndComplete(page);
  await expect(timeline(page).getByRole('listitem').first()).toContainText('Scheduled → Completed');
  await expect(card(page, 'RF-1042')).not.toContainText('Follow up');

  // 4. The audit trail filters to status changes; updates reach the patient only.
  await page.getByRole('checkbox', { name: 'Status changes only' }).check();
  await expect(timeline(page).locator('.timeline-event')).toHaveCount(3);
  await expect(timeline(page)).not.toContainText('Requested Referral letter');
  await page.getByRole('checkbox', { name: 'Status changes only' }).uncheck();
  await expect(timeline(page).locator('.timeline-event')).toHaveCount(4);
  await expect(page.locator('.notification-panel')).toContainText('Referral completed');

  await switchTo(page, perspective, 'sam', 'Sam Rivera');
  await expect(page.locator('.referral-card')).toHaveCount(1);
  await expect(page.locator('body')).not.toContainText('RF-1042');
  await expect(page.locator('.notification-panel h2 span')).toHaveText('0');

  // 5. Create, request and reassign; then reset to replay.
  await switchTo(page, perspective, 'coordinator', 'Jordan Lee');
  await page.getByRole('button', { name: /New referral/ }).click();
  await page.getByLabel('Specialty').fill('Neurology');
  await page.getByRole('button', { name: 'Create referral' }).click();
  const created = card(page, 'Neurology');
  await expect(created).toHaveCount(1);
  await created.click();
  await expect(timeline(page).getByRole('listitem')).toHaveCount(1);
  await page.getByRole('textbox', { name: 'Request document information' }).fill('Imaging report');
  await page.getByRole('button', { name: 'Request', exact: true }).click();
  await page.getByRole('textbox', { name: 'Responsible coordinator' }).fill('Taylor Chen');
  await page.getByRole('button', { name: 'Assign' }).click();
  await expect(created).toContainText('Taylor Chen');
  await expect(timeline(page).getByRole('listitem')).toHaveText([/Assigned to Taylor Chen/, /Requested Imaging report/, /Requested Referral letter/]);
  // A document request after scheduling is not offered.
  await card(page, 'RF-1044').click();
  await expect(page.getByRole('textbox', { name: 'Request document information' })).toHaveCount(0);

  await page.evaluate(() => document.fonts.ready);
  expect((await new AxeBuilder({ page }).include('#activity').withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.getByRole('button', { name: /Reset demo/ }).click();
  await expect(card(page, 'Neurology')).toHaveCount(0);
  await card(page, 'RF-1042').click();
  await expect(card(page, 'RF-1042').locator('.badge')).toHaveText('Awaiting documents');
});

test('invalid schedules are refused without touching the audit trail', async ({ page }) => {
  await page.goto('./');
  await card(page, 'RF-1043').click();
  const before = await timeline(page).getByRole('listitem').count();
  await page.getByLabel('Appointment time').fill('2020-01-01T09:00');
  await page.getByRole('button', { name: 'Schedule', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Choose a future appointment date and time.');
  await expect(timeline(page).getByRole('listitem')).toHaveCount(before);
  await expect(card(page, 'RF-1043').locator('.badge')).toHaveText('Ready to schedule');
});
