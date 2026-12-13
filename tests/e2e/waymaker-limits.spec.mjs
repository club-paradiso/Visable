import { test, expect } from '@playwright/test';

test('a long or blank question cannot open consent, and an edit clears only the matching warning', async ({
  page,
}) => {
  const calls = [];
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/ask', (r) => {
    calls.push(r.request());
    return r.abort();
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/ai.html?lang=ko');
  const input = page.locator('#aiQ');
  const send = page.locator('#sendBtn');
  const issue = page.locator('#wmComposerIssue');
  await input.fill('  ');
  await expect(send).toBeDisabled();
  await page.setViewportSize({ width: 320, height: 300 });
  await input.fill('문'.repeat(501));
  await expect(send).toBeDisabled();
  await expect(issue).toContainText('500자');
  await expect(input).toBeInViewport({ ratio: 0.99 });
  await expect(issue).toBeInViewport({ ratio: 0.99 });
  await expect(send).toBeInViewport({ ratio: 0.99 });
  await expect
    .poll(() => input.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
    .toBeLessThanOrEqual(1);
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(input).toHaveAttribute('aria-describedby', /wmPrivacy.*charCount.*wmComposerIssue/);
  await input.press('Enter');
  await expect(page.locator('#consentModal')).toBeHidden();
  // Do not jump to the end during a correction near the start.
  await input.evaluate((node) => {
    node.setSelectionRange(3, 3);
    node.scrollTop = 0;
    node.dispatchEvent(new Event('input'));
  });
  await page.setViewportSize({ width: 320, height: 330 });
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  expect(await input.evaluate((node) => [node.selectionStart, node.scrollTop])).toEqual([3, 0]);
  await input.fill('문'.repeat(500));
  await expect(input).not.toHaveAttribute('aria-invalid', 'true');
  await expect(issue).toHaveText('');
  await expect(send).toBeEnabled();
  await input.fill('SYNTHETIC_TOKEN@example.invalid');
  await send.click();
  await expect(page.locator('#aiQIdentifierWarning')).toBeVisible();
  await input.fill('문'.repeat(502));
  await expect(page.locator('#aiQIdentifierWarning')).toHaveCount(0);
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(issue).toContainText('500자');
  expect(calls).toHaveLength(0);
});
test('a reached quota leaves local guidance usable, including after a change in another tab', async ({
  page,
  context,
}) => {
  await page.route('https://**', (r) => r.abort());
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/ai.html?lang=vi');
  const other = await context.newPage();
  await other.route('https://**', (r) => r.abort());
  await other.goto('/ai.html?lang=en');
  const quota = (count) =>
    other.evaluate(
      (count) =>
        localStorage.setItem(
          'paradiso_ai_quota',
          JSON.stringify({ date: new Date().toISOString().split('T')[0], count }),
        ),
      count,
    );
  const input = page.locator('#aiQ');
  const send = page.locator('#sendBtn');
  const issue = page.locator('#wmComposerIssue');
  await input.fill('Tôi muốn gia hạn visa D-2-2');
  await expect(send).toBeEnabled();
  await quota(30);
  await expect(send).toBeDisabled();
  await expect(issue).toContainText('hạn mức');
  await expect(issue).toBeVisible();
  await input.press('Enter');
  await expect(page.locator('#consentModal')).toBeHidden();
  await page.click('#wmLocal summary');
  await expect(page.locator('#wmLocal a.wm-use-status')).toHaveCount(2);
  await quota(29);
  await expect(issue).toHaveText('');
  await expect(send).toBeEnabled();
  await expect(input).toHaveValue('Tôi muốn gia hạn visa D-2-2');
  await other.close();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});
