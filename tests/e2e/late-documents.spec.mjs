import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
  await page.addInitScript(() => {
    window.results = 0;
    document.addEventListener('paradiso:results-rendered', () => window.results++);
  });
});

async function hold(page, file) {
  let resume;
  const gate = new Promise((resolve) => (resume = resolve));
  await page.route('**/data/' + file, async (r) => {
    await gate;
    await r.continue();
  });
  return resume;
}

test('a late help record never detaches the manual opener or repaints the answer', async ({ page }) => {
  const help = await hold(page, 'document_help.json');
  const guides = await hold(page, 'doc_guide.json');
  try {
    await page.goto('/index.html?lang=ko&q=' + encodeURIComponent('F-4 체류자격 부여'));
    const button = page.locator('.sg-answer .sg-btn-source');
    await button.click();
    const dialog = page.locator('#civicPageDialog');
    await expect(dialog).toBeVisible();
    const helpResponse = page.waitForResponse('**/data/document_help.json');
    help();
    await helpResponse;
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
    guides();
    await page.waitForFunction(() => !!docGuideData);
    await expect(button).toBeFocused();
    expect(await page.evaluate(() => window.results)).toBe(1);
  } finally {
    help();
    guides();
  }
});

for (const first of ['doc_guide.json', 'document_help.json']) {
  test(first + ' arriving first gives existing and newly mounted cards identical actions', async ({ page }) => {
    const release = {
      'doc_guide.json': await hold(page, 'doc_guide.json'),
      'document_help.json': await hold(page, 'document_help.json'),
    };
    try {
      await page.goto('/index.html?lang=ko&q=D-2');
      const rows = page.locator('#rlist .doc-chk-item');
      await expect(rows.first()).toBeAttached();
      // Isolate the legacy renderer with two real keys. This checks the
      // placement of the expandable drawer and the source panel, not a
      // claim that these items are required for any specific application.
      await page.evaluate(() => {
        window.mountSample = () => renderDocTags(['doc_passport', 'doc_app_form'], [], false);
        const probe = document.createElement('aside');
        probe.id = 'pendingDocs';
        probe.innerHTML = window.mountSample();
        document.body.append(probe);
      });
      const panel = page.locator('#pendingDocs');
      await expect(panel.locator('template[data-pending-help]')).toHaveCount(2);
      expect(await page.locator('#rlist .procedure-fee-box').count()).toBeGreaterThan(0);
      const selection = await rows.first().elementHandle();
      const received = page.waitForResponse('**/data/' + first);
      release[first]();
      await received;
      for (const resume of Object.values(release)) resume();
      await expect(page.locator('template[data-pending-help]')).toHaveCount(0);
      expect(await selection.evaluate((item) => item.isConnected)).toBe(true);
      expect(await page.evaluate(() => window.results)).toBe(1);
      expect(await page.locator('#rlist .document-help-trigger').count()).toBeGreaterThan(0);
      await expect(panel.locator('.document-help-trigger')).toHaveCount(1);
      await expect(panel.locator('.doc-guide-toggle')).toHaveCount(1);
      const [delayed, fresh] = await panel.evaluate(async (current) => {
        // Both versions must go through the same live document-library
        // and accessibility observers before comparing their full DOM.
        const next = document.createElement('aside');
        next.innerHTML = window.mountSample();
        current.after(next);
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const pair = [current.innerHTML, next.innerHTML];
        next.remove();
        return pair;
      });
      expect(delayed).toBe(fresh);
      await panel.locator('.doc-guide-toggle').click();
      await expect(panel.locator('.doc-guide-drawer')).toBeVisible();
      const feeRows = await page.locator('#rlist .procedure-fee-box').evaluateAll((boxes) =>
        boxes.every((box) => {
          const notes = box.querySelectorAll('.procedure-fee-exemption');
          return notes.length === 1 && notes[0].textContent.includes(docGuideData.doc_fee.conditional);
        }),
      );
      expect(feeRows).toBe(true);
    } finally {
      for (const resume of Object.values(release)) resume();
    }
  });
}

test('failed document supplements leave the status and existing requirements usable', async ({ page }) => {
  await page.route('**/data/doc_guide.json', (r) => r.abort());
  await page.route('**/data/document_help.json', (r) => r.abort());
  await page.goto('/index.html?q=D-2');
  await expect(page.locator('#sgQuestionTitle')).toContainText('D-2');
  await expect(page.locator('#rlist .doc-chk-item').first()).toBeAttached();
  await expect(page.locator('template[data-pending-help]')).toHaveCount(0);
  await expect(page.locator('#rlist .procedure-fee-exemption')).toHaveCount(0);
  await expect(page.locator('#rlist .document-help-trigger')).toHaveCount(0);
});
