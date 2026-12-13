import { test, expect } from '@playwright/test';

for (const composing of [false, true]) {
  test(
    'a delayed startup translation preserves ' +
      (composing ? 'IME composition' : 'the focused first input') +
      ', caret and submission',
    async ({ page }) => {
      await page.route('https://**', (r) => r.abort());
      await page.route('**/api/**', (r) => r.abort());
      let release, started;
      const pending = new Promise((resolve) => {
        release = resolve;
      });
      const loading = new Promise((resolve) => {
        started = resolve;
      });
      await page.route('**/data/i18n/vi.json*', async (r) => {
        started();
        await pending;
        await r.continue();
      });
      try {
        await page.goto('/index.html?lang=vi', { waitUntil: 'domcontentloaded' });
        const input = page.locator('#civicQuery');
        await loading;
        await input.focus();
        const previous = await input.evaluate((el, composing) => {
          window.firstInput = el;
          if (composing) {
            el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' }));
            el.value = 'hộ chiếu';
            el.dispatchEvent(new InputEvent('input', { bubbles: true, data: 'hộ chiếu', isComposing: true }));
            el.setSelectionRange(3, 8, 'forward');
          }
          return el.placeholder;
        }, composing);
        release();
        await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
        await expect(input).not.toHaveAttribute('placeholder', previous);
        await expect(input).toBeFocused();
        expect(await input.evaluate((el) => el === window.firstInput)).toBe(true);
        if (composing) {
          expect(await input.evaluate((el) => [el.value, el.selectionStart, el.selectionEnd])).toEqual([
            'hộ chiếu',
            3,
            8,
          ]);
          await page.keyboard.press('Enter');
          await expect(page.locator('body')).not.toHaveClass(/\bsearched\b/);
          await input.evaluate(async (el) => {
            el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'chiếu' }));
            await new Promise((done) => setTimeout(done, 0));
            el.setSelectionRange(el.value.length, el.value.length);
          });
        }
        await page.keyboard.insertText(composing ? ' hết hạn' : 'hộ chiếu hết hạn');
        await page.keyboard.press('Enter');
        await expect(page.locator('#q')).toHaveValue('hộ chiếu hết hạn');
        await expect(page.locator('.sg-passport #sgAnswerTitle')).toHaveText(
          'Bạn đã nhận hộ chiếu mới chưa?',
        );
        await page.goBack();
        await expect(input).toBeVisible();
      } finally {
        release();
      }
    },
  );
}
