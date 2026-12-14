import { test, expect } from '@playwright/test';

test('the document title keeps its width when a pointer moves focus onto the blank form control', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.route(/^https:|\/api\//, (r) => r.abort());
  await page.goto('/index.html?lang=en');
  await page.waitForFunction(() => !!window.VisableDocuments);
  await page.evaluate(() => window.VisableDocuments.open('doc_form_f04'));
  const library = page.locator('#documentLibrary');
  const title = library.locator('.dl-title').first();
  await expect(title).toBeFocused();
  const dims = await title.evaluate((h) => {
    const summary = h.closest('dialog').querySelector('.vs-blank summary');
    function sizes() {
      const st = getComputedStyle(h);
      return [
        h.getBoundingClientRect().width -
          parseFloat(st.paddingInlineStart) -
          parseFloat(st.borderInlineStartWidth),
        h.getBoundingClientRect().height,
        summary.getBoundingClientRect().top,
      ];
    }
    const focused = sizes();
    summary.focus({ preventScroll: true });
    const next = sizes();
    h.focus({ preventScroll: true });
    return { focused, next };
  });
  expect(dims.next).toEqual(dims.focused);
  await library.locator('.vs-blank summary').click();
  await expect(library.locator('.vs-blank a')).toHaveAttribute('href', 'assets/forms/pdf/F04.pdf');
});
