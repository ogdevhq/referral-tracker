import { expect, type Page } from '@playwright/test';

/** Shared walkthrough steps, used against the browser simulation and the Compose app. */
export const tomorrow = () => {
  const d = new Date(Date.now() + 86400000);
  d.setSeconds(0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export async function switchTo(page: Page, label: RegExp, user: string, name: string) {
  await page.getByRole('combobox', { name: label }).selectOption(user);
  await expect(page.locator('.profile strong')).toHaveText(name);
}

export function card(page: Page, text: string) {
  return page.locator('.referral-card', { hasText: text });
}

export function timeline(page: Page) {
  return page.getByRole('list', { name: /Audit timeline for/ });
}

/** Coordinator schedules the selected ready referral and completes it. */
export async function scheduleAndComplete(page: Page) {
  await page.getByLabel('Appointment time').fill(tomorrow());
  await page.getByRole('button', { name: 'Schedule', exact: true }).click();
  await expect(page.locator('.referral-card.selected .badge')).toHaveText('Scheduled');
  await page.getByRole('button', { name: 'Mark completed' }).click();
  await expect(page.locator('.referral-card.selected .badge')).toHaveText('Completed');
}
