import { test, expect } from '@playwright/test';

async function beforeBoot(page, exercise, { missing = '', language = 'vi' } = {}) {
  let hold,
    started,
    released = false,
    pageRequests = 0;
  const serving = new Promise((resolve) => {
    started = resolve;
  });
  const paused = new Promise((resolve) => {
    hold = resolve;
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.name));
  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.protocol === 'https:' || url.pathname.startsWith('/api/')) return route.abort();
    if (request.isNavigationRequest() && ++pageRequests > 1) return route.abort();
    if (url.pathname.endsWith('/civic-search.js')) {
      started();
      await paused;
    }
    if (missing && url.pathname.endsWith('/' + missing + '.js')) return route.abort();
    return route.continue();
  });
  const release = () => {
    if (released) return;
    released = true;
    hold();
  };
  try {
    await page.goto('/index.html?lang=' + language, { waitUntil: 'commit' });
    await serving;
    await expect(page.locator('#civicLanding')).toHaveAttribute('data-cs-hydrated', 'static');
    const input = page.locator('#civicQuery');
    const form = page.locator('#civicSearchForm');
    await exercise(input, form);
    release();
    await page.waitForLoadState('domcontentloaded');
    await expect(form).not.toHaveAttribute('aria-busy', 'true');
    expect(await form.evaluate((node) => typeof node.takeEarlySearch)).toBe('undefined');
    expect(pageRequests).toBe(1);
    expect(errors).toEqual([]);
  } finally {
    release();
  }
}

test('a repeated early submit resumes one ordinary code search after a deferred script arrives', async ({
  page,
}) => {
  await beforeBoot(page, async (input, form) => {
    await input.fill('D-2');
    await page.keyboard.press('Enter');
    await expect(form).toHaveAttribute('aria-busy', 'true');
    await form.locator('[type=submit]').click();
    await expect(form).toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('body')).not.toHaveClass(/searched/);
  });
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.locator('#q')).toHaveValue('D-2');
  await expect(page.locator('#sgQuestionTitle')).toContainText('D-2');
  await page.goBack();
  await expect(page.locator('#civicQuery')).toBeVisible();
});

test('more typing cancels the early submission and translated controls retain the new edit', async ({
  page,
}) => {
  await beforeBoot(
    page,
    async (input, form) => {
      await input.fill('D-2');
      await page.keyboard.press('Enter');
      await input.fill('E-7');
      await expect(form).not.toHaveAttribute('aria-busy', 'true');
      await input.blur();
    },
    { language: 'ar' },
  );
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('#civicQuery')).toHaveValue('E-7');
  await expect(page.locator('body')).not.toHaveClass(/searched/);
  await page.locator('#civicQuery').press('Enter');
  await expect(page.locator('#sgQuestionTitle')).toContainText('E-7');
});

test('the search controller inherits a composition which began on the bare shell', async ({ page }) => {
  await beforeBoot(page, async (input) => {
    await input.focus();
    await input.evaluate((el) => {
      el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      el.value = 'D-2';
      el.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true, data: '2' }));
    });
  });
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await page.keyboard.press('Enter');
  expect(await page.locator('body').evaluate((b) => b.classList.contains('searched'))).toBe(false);
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)));
  await page.keyboard.press('Enter');
  await expect(page.locator('#sgQuestionTitle')).toContainText('D-2');
});

test('early submissions still use identifier checks without writing query text into the page address', async ({
  page,
}) => {
  const marker = 'SYNTHETIC_TOKEN@example.invalid';
  const sent = [];
  page.on('request', (r) => {
    if ((r.url() + r.postData() + JSON.stringify(r.headers())).includes('SYNTHETIC_TOKEN')) sent.push(true);
  });
  await beforeBoot(
    page,
    async (input, form) => {
      await input.fill(marker);
      await page.keyboard.press('Enter');
      await expect(form).toHaveAttribute('aria-busy', 'true');
    },
    { language: 'en' },
  );
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#civicSearchForm .identifier-warning')).toBeVisible();
  await expect(page.locator('#civicSearchForm .identifier-warning')).toContainText('Remove ID numbers');
  await expect(page.locator('body')).not.toHaveClass(/searched/);
  await expect(page.locator('#q')).toHaveValue('');
  expect(
    await page.evaluate(() => JSON.stringify([location.href, history.state, sessionStorage, localStorage])),
  ).not.toContain(marker);
  expect(sent).toEqual([]);
});

test('a missing identifier check prevents replaying free text while a known public code stays usable', async ({
  page,
}) => {
  for (const value of ['I need help with my documents', 'F-6']) {
    await beforeBoot(
      page,
      async (input) => {
        await input.fill(value);
        await page.keyboard.press('Enter');
      },
      { language: 'en', missing: 'identifier-guard' },
    );
    if (value === 'F-6') await expect(page.locator('#sgQuestionTitle')).toContainText(value);
    else {
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.locator('#csHomeFeedback')).toContainText('The privacy check could not load.');
      await expect(page.locator('#csHomeFeedback')).toBeVisible();
      await page.locator('#civicQuery').fill('D-2');
      await expect(page.locator('#csHomeFeedback')).toHaveCount(0);
      await expect(page.locator('body')).not.toHaveClass(/searched/);
      await expect(page.locator('#q')).toHaveValue('');
    }
    await page.unrouteAll({ behavior: 'wait' });
  }
});

test('a missing controller leaves the early search on the existing accessible retry path', async ({
  page,
}) => {
  await beforeBoot(
    page,
    async (input) => {
      await input.fill('D-2');
      await page.keyboard.press('Enter');
    },
    { missing: 'civic-search' },
  );
  await expect(page.locator('#civicQuery')).not.toBeEditable();
  await expect(page.locator('#civicLanding .cs-boot-reload')).toBeVisible();
});
