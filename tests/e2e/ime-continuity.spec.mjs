import { test, expect } from '@playwright/test';

async function open(page) {
  await page.route(/^https:|\/api\//, (r) => r.abort());
  await page.clock.setFixedTime(new Date('2026-12-14T04:00:00Z'));
  await page.goto('/index.html?lang=vi', { waitUntil: 'domcontentloaded' });
  const input = page.locator('#civicQuery');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await input.focus();
  return input;
}

async function compose(input, text = 'hộ chiếu') {
  await input.evaluate((el, value) => {
    el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    el.value = value;
    el.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        data: value,
        isComposing: true,
        inputType: 'insertCompositionText',
      }),
    );
    el.setSelectionRange(3, value.length);
  }, text);
}

test('a slow candidate selection does not submit until composition actually finishes', async ({ page }) => {
  const input = await open(page);
  await compose(input);
  await page.clock.setFixedTime(new Date('2026-12-14T04:00:08Z'));
  await page.keyboard.press('Enter');
  expect(await page.locator('body').evaluate((body) => body.classList.contains('searched'))).toBe(false);
  await expect(input).toHaveValue('hộ chiếu');
  await input.evaluate(async (el) => {
    el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'chiếu' }));
    await new Promise((r) => setTimeout(r, 0));
    el.setSelectionRange(el.value.length, el.value.length);
  });
  await page.keyboard.insertText(' hết hạn');
  await page.keyboard.press('Enter');
  await expect(page.locator('#q')).toHaveValue('hộ chiếu hết hạn');
});

test('a cancelled composition recovers when the user types ordinary text without an end event', async ({
  page,
}) => {
  const input = await open(page);
  await compose(input);
  await input.fill('D-2');
  await page.keyboard.press('Enter');
  await expect(page.locator('#q')).toHaveValue('D-2');
});

test('a queued compositionend from the prior syllable cannot release the new one', async ({ page }) => {
  const input = await open(page);
  await compose(input);
  await input.evaluate(async (el) => {
    el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'chiếu' }));
    el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    el.value += ' m';
    el.dispatchEvent(new InputEvent('input', { bubbles: true, data: 'm', isComposing: true }));
    await new Promise((r) => setTimeout(r, 0));
  });
  await page.keyboard.press('Enter');
  expect(await page.locator('body').evaluate((body) => body.classList.contains('searched'))).toBe(false);
  await input.blur();
  await input.focus();
  await input.fill('D-2-2');
  await page.keyboard.press('Enter');
  await expect(page.locator('#q')).toHaveValue('D-2-2');
});

test('when the browser omits compositionend only the committing Enter is consumed', async ({ page }) => {
  const input = await open(page);
  await compose(input, 'D-2-2');
  await page.keyboard.press('Enter');
  await input.evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(await page.locator('body').evaluate((body) => body.classList.contains('searched'))).toBe(false);
  await page.keyboard.press('Enter');
  await expect(page.locator('#q')).toHaveValue('D-2-2');
});
