import { expect } from '@playwright/test';

// Only full-reader assertions need this user step. Answers to follow-up
// questions, explicit guide choices and public bookmarks already open in place.
export async function openGuidance(page) {
  const root = page.locator('#statusGuidance');
  await expect(root).toHaveAttribute('aria-busy', 'false', { timeout: 20_000 });
  if ((await root.getAttribute('data-sg-view')) === 'matches') {
    const choice = root.locator('#sgMatches button[data-result="guide"]');
    await expect(choice).toBeVisible();
    await expect(root.locator('.sg-docs,.sg-fee')).toHaveCount(0);
    await choice.click();
    await expect(root.locator('.sr-return')).toBeVisible();
    await expect(root).toHaveAttribute('data-sg-view', 'guide');
  }
  return root;
}
