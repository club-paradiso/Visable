import { test, expect } from '@playwright/test';

const short = 'short-stay-checker.js',
  f4 = 'f4-route-guide.js',
  visit = 'hikorea-reservation-helper.js';
const guideNames = [short, f4, visit];
const directory = '/index.html?lang=ko#tools';
const tool = (page, id) => page.locator('#csTools [data-tool-id="' + id + '"]');
const modal = (page, id) => page.locator('#' + id);

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});
function logGuides(page) {
  const assets = [];
  page.on('request', (r) => {
    const file = new URL(r.url()).pathname.split('/').at(-1);
    if (guideNames.includes(file)) assets.push(file);
  });
  return assets;
}
async function block(page, asset) {
  let release, seen;
  const held = new Promise((r) => (release = r));
  const started = new Promise((r) => (seen = r));
  await page.route('**/' + asset + '*', async (route) => {
    seen();
    await held;
    await route.continue();
  });
  return { started, release };
}

test('the landing and an unrelated exact code need none of the three specialist scripts', async ({
  page,
}) => {
  const assets = logGuides(page);
  await page.goto('/index.html?lang=ko');
  await page.waitForFunction(() => typeof dataReady !== 'undefined' && dataReady);
  expect(assets).toEqual([]);
  await page.locator('#civicQuery').fill('D-2');
  await page.locator('#civicQuery').press('Enter');
  await expect(page.locator('#rlist article.vc').first()).toBeAttached();
  await expect(page.locator('#statusGuidance')).toBeVisible();
  expect(assets).toEqual([]);
});

for (const [id, hash, name, panel, content] of [
  ['short', 'short-stay', short, 'shortStayModalOverlay', '#shortStayChecker input[name=country]'],
  [
    'reservation',
    'prepare-visit',
    visit,
    'hikoreaGuideOverlay',
    '#hikoreaGuideBody [data-prh-action=start-finder]',
  ],
]) {
  test(
    id + ' opens while loading, remains closed after Back and uses the original script on Forward',
    async ({ page }) => {
      const assets = logGuides(page),
        gate = await block(page, name);
      const box = modal(page, panel);
      try {
        await page.goto(directory);
        const button = tool(page, id);
        await button.click();
        await gate.started;
        await expect(box.locator('[data-guide-progress]')).toBeVisible();
        await expect(box).toHaveClass(/active/);
        await page.goBack();
        await expect(box).toBeHidden();
        const done = page.waitForResponse('**/' + name);
        gate.release();
        await done;
        await page.waitForFunction(
          (id) =>
            id === 'short'
              ? window.ParadisoShortStay?.showForSearch !== undefined
              : window.ParadisoReservationHelper?.computeReservationPath !== undefined,
          id,
        );
        await expect(button).toBeFocused();
        await expect(box).toBeHidden();
        await page.goForward();
        await expect(page.locator(content).first()).toBeVisible();
        if (id === 'reservation') {
          await page.locator(content).first().click();
          await expect(box.locator('[data-prh-value=registration]')).toBeVisible();
        }
        await expect(box.locator('[data-guide-progress]')).toHaveCount(0);
        await expect(box.locator('[aria-busy=true]')).toHaveCount(0);
        expect(assets).toEqual([name]);
      } finally {
        gate.release();
      }
    },
  );
  test(id + ' can recover in a bookmarked panel after the script is unavailable', async ({ page }) => {
    const assets = logGuides(page);
    let fail = true;
    await page.route('**/' + name + '*', (r) => (fail ? r.abort() : r.continue()));
    await page.goto('/index.html?lang=ko#' + hash);
    const box = modal(page, panel),
      error = box.locator('[data-guide-progress]');
    await expect(error.locator('a[href="tel:1345"]')).toBeVisible();
    await expect(error.locator('a[href="https://www.hikorea.go.kr/"]')).toBeVisible();
    await expect(box.locator('[aria-busy=true]')).toHaveCount(0);
    await page.evaluate(() => window.applyLanguage('en'));
    await expect(error.getByRole('button')).toHaveText(/retry|try again/i);
    await page.evaluate(() => window.applyLanguage('ko'));
    fail = false;
    await error.getByRole('button', { name: '다시 시도' }).click();
    await expect(page.locator(content).first()).toBeVisible();
    await expect(error).toHaveCount(0);
    await expect(box.locator(':focus')).toHaveCount(1);
    if (id === 'reservation') {
      await page.locator(content).first().click();
      await expect(box.locator('[data-prh-value=registration]')).toBeVisible();
    }
    expect(assets).toEqual([name, name]);
    await page.keyboard.press('Escape');
    await expect(box).toBeHidden();
  });
}

test('a short-stay card gains its action on a B-2 search without opening a dialog', async ({ page }) => {
  const assets = logGuides(page);
  await page.goto('/index.html?lang=ko&q=B-2');
  const action = page.locator('[data-guide-slot="B-2"] .ssc-cta');
  await expect(action.first()).toBeAttached();
  await expect(page.locator('#shortStayModalOverlay')).toBeHidden();
  expect(assets).toEqual([short]);
});

for (const delayed of [f4, 'data/f4/diagnostic.json']) {
  test('a later D-2 query wins over an F-4 response delayed at ' + delayed, async ({ page }) => {
    const gate = await block(page, delayed);
    try {
      await page.goto('/index.html?lang=ko&q=F-4');
      await gate.started;
      await page.locator('#q').fill('D-2');
      await page.locator('#q').press('Enter');
      await expect(page.locator('#statusGuidance')).toContainText('D-2');
      const done = page.waitForResponse('**/' + delayed);
      gate.release();
      await done;
      await page.waitForFunction(
        (file) =>
          file.endsWith('.js')
            ? window.ParadisoF4Guide?.showForSearch !== undefined
            : !!window.ParadisoF4Guide?._state.data,
        delayed,
      );
      await expect(page.locator('#f4RouteGuide')).toBeHidden();
      await expect(page.locator('#f4gStickyCta:not([hidden]),#rlist [data-f4g-start]')).toHaveCount(0);
      await page.locator('#q').fill('F-4');
      await page.locator('#q').press('Enter');
      await expect(page.locator('[data-f4g-start]').first()).toBeAttached();
    } finally {
      gate.release();
    }
  });
}

for (const broken of [f4, 'data/f4/diagnostic.json']) {
  test('F-4 retains the official fallback and retries once after a failed ' + broken, async ({ page }) => {
    let failing = true,
      count = 0;
    await page.route('**/' + broken + '*', (r) => {
      count++;
      return failing ? r.abort() : r.continue();
    });
    await page.goto('/index.html?lang=ko&q=' + encodeURIComponent('F-4 연장'));
    await page.locator('#statusGuidance [data-sg-action="legacy-card"]').click();
    const section = page.locator('#f4RouteGuide');
    await expect(section.locator('[href="tel:1345"]')).toBeVisible();
    failing = false;
    await section.getByRole('button', { name: '다시 시도' }).click();
    await expect(page.locator('[data-f4g-start]').first()).toBeVisible();
    await expect(section.getByRole('button', { name: '다시 시도' })).toHaveCount(0);
    expect(count).toBe(2);
  });
}

test('a slow guide requested during startup cannot hold the whole page load open', async ({ page }) => {
  // Ensure the initial F-4 results arrive while the document is still
  // loading, even on a fast machine. The guide request stays blocked.
  const assets = logGuides(page);
  const image = await block(page, 'waymaker-wordmark.svg?startup-probe');
  const guide = await block(page, f4);
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const img = document.createElement('img');
      img.alt = '';
      img.hidden = true;
      img.src = '/assets/brand/waymaker-wordmark.svg?startup-probe';
      document.body.append(img);
    });
  });
  try {
    await page.goto('/index.html?lang=ko&q=F-4', { waitUntil: 'domcontentloaded' });
    await Promise.all([image.started, guide.started]);
    expect(await page.evaluate(() => document.readyState)).toBe('interactive');
    image.release();
    await page.waitForLoadState('load', { timeout: 8000 });
    await page.locator('#q').fill('D-2');
    await page.locator('#q').press('Enter');
    await expect(page.locator('#statusGuidance')).toContainText('D-2');
    await expect(page.locator('#f4RouteGuide')).toBeHidden();
    guide.release();
    await page.waitForFunction(() => !!window.ParadisoF4Guide?.showForSearch);
    expect(assets).toEqual([f4]);
    await expect(page.locator('#f4RouteGuide')).toBeHidden();
  } finally {
    image.release();
    guide.release();
  }
});

test('selecting a status as the reservation guide arrives keeps the last wizard open', async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 844 });
  await page.goto(directory);
  // A second entry from a detail page can see the real API after evaluation
  // but before the first, general-purpose load handler has resolved.
  await page.evaluate((file) => {
    document.addEventListener('load', (event) => {
      const el = event.target;
      if (el instanceof HTMLScriptElement && new URL(el.src, location.href).pathname.endsWith('/' + file)) {
        window.ParadisoReservationHelper.open({ visaCode: 'F-4-11' });
      }
    }, true);
  }, visit);
  await tool(page, 'reservation').click();
  const box = modal(page, 'hikoreaGuideOverlay');
  await expect(box.locator('[data-guide-progress]')).toHaveCount(0);
  await expect(box.locator('[data-prh-field="purpose"][data-prh-value="registration"]')).toBeVisible();
  await expect(box.locator('[aria-busy=true]')).toHaveCount(0);
});

test('a reservation already opened from a status supersedes an earlier directory tap while labels load', async ({
  page,
}) => {
  let release;
  const held = new Promise((resolve) => (release = resolve));
  await page.route('**/data/i18n/**', async (route) => {
    await held;
    await route.continue();
  });
  await page.addInitScript(() => {
    window.visitEvents = { actions: false, dialogs: 0 };
    document.addEventListener('visable:landing-actions-ready', () => (window.visitEvents.actions = true));
    document.addEventListener(
      'visable:open',
      (e) => {
        if (e.target.id === 'hikoreaGuideOverlay') window.visitEvents.dialogs++;
      },
      true,
    );
  });
  try {
    await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
    const directory = page.locator('#csTools');
    if (!(await directory.evaluate((el) => el.open))) await directory.locator('summary').click();
    await directory.locator('[data-action="open-hikorea-guide"]').click();
    expect(await page.evaluate(() => window.visitEvents)).toEqual({ actions: false, dialogs: 0 });
    await page.evaluate(() => window.ParadisoReservationHelper.open({ visaCode: 'F-4-11' }));
    const purposes = page.locator('#hikoreaGuideBody [data-prh-field="purpose"]');
    await expect(purposes.first()).toBeVisible();
    release();
    await page.waitForFunction(() => window.visitEvents.actions);
    await expect(purposes.first()).toBeVisible();
    expect(await page.evaluate(() => window.visitEvents.dialogs)).toBe(1);
  } finally {
    release();
  }
});
