// Tools directory ("전체 도구 보기") and the searched-state header geometry.
//
//  - The full catalogue is a native <details> that starts CLOSED on a fresh visit.
//    The search field and the core tools own the first screen.
//  - Its native summary toggles it (mouse, keyboard). The header instead displays
//    a working brightness control immediately after language settings.
//  - A direct #csTools link (cross-page deep link) expands it so linked content
//    stays reachable; a language re-render keeps an intentional expansion.
//  - On a result page the language control keeps its intrinsic width at every
//    tablet width (681–820px used to stretch it across the header column) and the
//    page never scrolls horizontally.
import { test, expect } from '@playwright/test';

const hydrated = (page) => page.waitForSelector('#civicLanding[data-cs-hydrated="reused"], #civicLanding[data-cs-hydrated="rendered"]', { timeout: 30_000 });

test.describe('tools directory is collapsed by default', () => {
  test('fresh visit: closed, summary toggles, and the active header contains a brightness button', async ({ page }) => {
    await page.goto('/');
    await hydrated(page);
    const dir = page.locator('#csTools');
    await expect(dir).toHaveCount(1);
    expect(await dir.evaluate((d) => d.tagName)).toBe('DETAILS');
    await expect(dir).toHaveJSProperty('open', false);
    // The first screen keeps the search form, the guide and the summary reachable.
    await expect(page.locator('#civicQuery')).toBeVisible();
    if (page.viewportSize().width <= 680) {
      await expect(page.locator('.cs-tools-core')).toBeHidden();
      await expect(page.locator('.cs-mobile-prep')).toBeVisible();
    } else await expect(page.locator('.cs-tools-core .cs-tool').first()).toBeVisible();
    await expect(dir.locator('summary')).toBeVisible();
    await expect(dir.locator('.cs-service').first()).toBeHidden();

    await dir.locator('summary').click();
    await expect(dir).toHaveJSProperty('open', true);
    await expect(dir.locator('.cs-service').first()).toBeVisible();
    await dir.locator('summary').click();
    await expect(dir).toHaveJSProperty('open', false);
    await expect(dir.locator('.cs-service').first()).toBeHidden();

    // The active header shows theme beside language, never an all-tools link.
    await expect(page.locator('.cs-nav [data-cs-open-tools]')).toHaveCount(0);
    const lang = page.locator('.cs-nav .cs-lang-home');
    const theme = page.locator('.cs-nav .cs-theme-toggle');
    await expect(theme).toBeVisible();
    await expect(theme).toHaveAttribute('data-vt-open', '');
    await expect(theme).toHaveAttribute('aria-controls', 'vtCivicPop');
    await expect(theme).toHaveAccessibleName('밝기');
    await expect(page.locator('.cs-directory .cs-tool-settings [data-action="toggle-theme"]')).toHaveCount(0);
    for (const [width, height] of [[320, 780], [390, 844], [768, 1024], [1024, 768]]) {
      await page.setViewportSize({ width, height });
      const geometry = await theme.evaluate((button) => {
        const r = button.getBoundingClientRect(), lang = button.previousElementSibling.getBoundingClientRect();
        return { left: r.left, right: r.right, width: r.width, height: r.height, afterLanguage: r.left >= lang.right, display: getComputedStyle(button).display, visibility: getComputedStyle(button).visibility };
      });
      expect(geometry.display, 'theme must render at ' + width).not.toBe('none');
      expect(geometry.visibility, 'theme must show at ' + width).toBe('visible');
      expect(geometry.width, 'theme touch width at ' + width).toBeGreaterThanOrEqual(44);
      expect(geometry.height, 'theme touch height at ' + width).toBeGreaterThanOrEqual(44);
      expect(geometry.afterLanguage, 'theme immediately follows language at ' + width).toBe(true);
      expect(geometry.right, 'theme remains inside viewport at ' + width).toBeLessThanOrEqual(width);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await lang.evaluate((el) => el.nextElementSibling?.classList.contains('cs-theme-toggle'))).toBe(true);
    const before = await page.locator('body').getAttribute('data-theme');
    await theme.click();
    const picker = page.locator('#vtCivicPop');
    await expect(picker).toBeVisible();
    await expect(theme).toHaveAttribute('aria-expanded', 'true');
    await expect(picker.locator('.vt-opt')).toHaveCount(0);
    await expect(picker.locator('[data-bright]')).toHaveCount(2);
    await expect(picker.locator('[aria-pressed="true"]')).toBeFocused();
    const other = before === 'dark' ? 'light' : 'dark';
    await picker.locator('.vt-seg [data-bright="' + other + '"]').click();
    await expect(page.locator('body')).not.toHaveAttribute('data-theme', before);
    await expect(page.locator('html')).toHaveAttribute('data-vt', 'default');
    await expect(picker).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(picker).toBeHidden();
    await expect(theme).toBeFocused();
    await expect(theme).toHaveAttribute('aria-expanded', 'false');
    await page.reload();
    await hydrated(page);
    await expect(page.locator('html')).toHaveAttribute('data-vt', 'default');
    await page.locator('.cs-nav [data-vt-open]').click();
    await expect(page.locator('#vtCivicPop .vt-opt')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('#vtCivicPop')).toBeHidden();

  });

  test('keyboard: Enter and Space on the summary expand and collapse', async ({ page }) => {
    await page.goto('/');
    await hydrated(page);
    const dir = page.locator('#csTools');
    await dir.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(dir).toHaveJSProperty('open', true);
    await expect(page.locator('.cs-nav [data-cs-open-tools]')).toHaveCount(0);
    await page.keyboard.press('Space');
    await expect(dir).toHaveJSProperty('open', false);
    await expect(page.locator('.cs-nav [data-cs-open-tools]')).toHaveCount(0);
  });

  test('direct #csTools navigation expands the directory', async ({ page }) => {
    await page.goto('/#csTools');
    await hydrated(page);
    const dir = page.locator('#csTools');
    await expect(dir).toHaveJSProperty('open', true);
    await expect(dir.locator('.cs-service').first()).toBeVisible();
    await expect(page.locator('.cs-nav [data-cs-open-tools]')).toHaveCount(0);
  });

  test('an intentional expansion survives a language change', async ({ page }) => {
    await page.goto('/');
    await hydrated(page);
    const dir = page.locator('#csTools');
    await dir.locator('summary').click();
    await expect(dir).toHaveJSProperty('open', true);
    await page.locator('#civicLanding [data-cs-lang-open]').click();
    await page.locator('#csLangDialog [data-action="apply-language"][data-lang="en"]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('#csTools')).toHaveJSProperty('open', true);
    await expect(page.locator('.cs-nav [data-cs-open-tools]')).toHaveCount(0);
    // and a fresh visit in that language still starts closed
    await page.goto('/');
    await hydrated(page);
    await expect(page.locator('#csTools')).toHaveJSProperty('open', false);
  });
});

test.describe('result page header geometry', () => {
  test('the language control stays compact and nothing overflows (phones, tablets, desktop)', async ({ page }) => {
    await page.goto('/?q=' + encodeURIComponent('F-4 체류기간 연장'));
    await page.waitForSelector('#statusGuidance[data-sg-kind]', { timeout: 30_000 });
    for (const [w, h] of [[320, 568], [360, 780], [390, 844], [430, 932], [680, 900], [681, 900], [768, 1024], [820, 1180], [1024, 768], [1180, 820], [1280, 900], [1440, 900]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(80);
      const geo = await page.evaluate(() => {
        const b = document.querySelector('#hero .cs-lang-searched');
        const r = b.getBoundingClientRect();
        const header = document.querySelector('#hero .header-inner').getBoundingClientRect();
        return { w: r.width, h: r.height, right: r.right, headerRight: header.right, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth };
      });
      expect(geo.w, `language control width at ${w}px`).toBeLessThanOrEqual(72);
      expect(geo.w, `touch target width at ${w}px`).toBeGreaterThanOrEqual(44);
      expect(geo.h, `touch target height at ${w}px`).toBeGreaterThanOrEqual(44);
      expect(geo.right, `language control inside the header at ${w}px`).toBeLessThanOrEqual(geo.headerRight + 1);
      expect(geo.scrollW, `no horizontal page overflow at ${w}px`).toBeLessThanOrEqual(geo.innerW);
    }
  });
});

test('searched header also opens the brightness controls', async ({ page }) => {
  await page.goto('/?q=' + encodeURIComponent('F-4 체류기간 연장'));
  await page.waitForSelector('#statusGuidance[data-sg-kind]', { timeout: 30_000 });
  const header = page.locator('#hero .cs-header-settings');
  await expect(header.locator('[data-vt-open]')).toBeVisible();
  await header.locator('[data-vt-open]').click();
  const picker = page.locator('#vtCivicPop');
  await expect(picker).toBeVisible();
  await expect(picker.locator('[data-vt-value]')).toHaveCount(0);
  await picker.locator('[data-bright="dark"]').click();
  await expect(page.locator('body')).toHaveAttribute('data-theme','dark');
  await expect(page.locator('html')).toHaveAttribute('data-vt','default');
  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await expect(header.locator('[data-vt-open]')).toBeFocused();
});

test('directory matches reordered words, supports keyboard entry and recovers from an empty group', async ({ page }) => {
  await page.goto('/#csTools');
  await hydrated(page);
  const dir = page.locator('#csTools');
  const input = dir.locator('[data-cs-tool-filter]');
  await input.fill('우편번호 주소');
  const address = dir.locator('a[href="address-helper.html"]');
  await expect(address).toBeVisible();
  await input.press('ArrowDown');
  await expect(address).toBeFocused();
  await dir.locator('[data-cs-tool-group="stay"]').click();
  await expect(dir.locator('.cs-tool-empty')).toBeVisible();
  await dir.locator('.cs-reset-tools').click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('');
  await expect(dir.locator('.cs-service:visible')).toHaveCount(17);
  await input.fill('Ｅ‑７‑４');
  await expect(dir.locator('a[href="e7-guide.html"]')).toBeVisible();
  await input.press('Escape');
  await expect(input).toHaveValue('');
});

test('old skin choices stay dormant on home, tools and Waymaker without being overwritten', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('visable:theme', 'neon');
    localStorage.setItem('paradiso:editorial-theme','archive_diary');
    localStorage.setItem('paradiso:brightness', 'dark');
    window.flashes = [];
    new MutationObserver(records => {
      for (const rec of records) {
        const value = rec.target.getAttribute(rec.attributeName);
        if ([value, rec.oldValue].some(v => ['neon', 'stamp', 'chrome', 'archive_diary'].includes(v))) window.flashes.push(value);
      }
    }).observe(document, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['data-theme', 'data-editorial-theme','data-vt'] });
  });
  for (const url of ['/', '/ai.html', '/prepare.html', '/form-helper.html', '/new-home.html', '/manual.html', '/nationality-interview-hub.html', '/preview.html']) {
    await page.goto(url);
    await expect(page.locator('.vt-picker, .vt-fab, [data-vt-value], [data-action="toggle-editorial-theme"]')).toHaveCount(0);
    if (url !== '/preview.html') {
      await expect(page.locator('html')).toHaveAttribute('data-vt', 'default');
      expect(await page.evaluate(() => {
        window.VisableTheme.set('stamp');
        window.toggleEditorialTheme?.();
        return [window.VisableTheme.themes, window.VisableTheme.get()];
      })).toEqual([['default'], 'default']);
    }
    expect(await page.evaluate(() => [window.flashes, localStorage.getItem('visable:theme'), localStorage.getItem('paradiso:editorial-theme'), localStorage.getItem('paradiso:brightness')])).toEqual([[], 'neon', 'archive_diary', 'dark']);
  }
});

test.describe('using the tools directory', () => {
  test('finds a match in another group without losing the query, then restores keyboard focus', async ({ page }) => {
    await page.goto('/#csTools');
    await hydrated(page);
    const dir = page.locator('#csTools');
    const rows = dir.locator('.cs-service:visible');
    const input = dir.locator('[data-cs-tool-filter]');
    const prep = dir.locator('[data-cs-tool-group="prepare"]');
    await expect(rows).toHaveCount(17);
    await prep.click();
    await expect(rows).toHaveCount(8);
    await input.fill('병원');
    await expect(rows).toHaveCount(0);
    await dir.locator('[data-cs-show-matches]').click();
    await expect(input).toHaveValue('병원');
    await expect(dir.locator('[data-action="open-med-finder"]')).toBeFocused();
    await input.fill('우편 번호');
    await prep.click();
    await expect(rows).toHaveCount(1);
    await expect(rows).toHaveAttribute('href', 'address-helper.html');
    await dir.locator('[data-cs-clear-filter]').click();
    await expect(prep).toHaveAttribute('aria-pressed', 'true');
    await expect(rows).toHaveCount(8);
    await expect(input).toBeFocused();
    await input.press('ArrowDown');
    await expect(rows.first()).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(input).toBeFocused();
    await dir.locator('[data-cs-collapse]').click();
    await expect(dir).toHaveJSProperty('open', false);
    await expect(dir.locator('summary')).toBeFocused();
  });

  test('one action clears the agency region, words and stale results', async ({ page }) => {
    await page.goto('/#csTools');
    await hydrated(page);
    await page.locator('#csTools [data-action="open-agent-finder"]').click();
    const region = page.locator('#agentFinderRegion');
    const keyword = page.locator('#agentFinderKeyword');
    await region.selectOption('제주특별자치도');
    await keyword.fill('제주');
    await expect(page.locator('#agentFinderList li').first()).toBeVisible();
    await page.locator('#agentFinderClear').click();
    await expect(region).toHaveValue('');
    await expect(keyword).toHaveValue('');
    await expect(keyword).toBeFocused();
    await expect(page.locator('#agentFinderList li')).toHaveCount(0);
    await expect(page.locator('#agentFinderPrompt')).toBeVisible();
    await expect(page.locator('#agentFinderClear')).toBeHidden();
  });

  test('the date preview tracks changes, save, edit and cancel in local calendar days', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2031-05-03T10:00:00Z'));
    await page.goto('/#csTools');
    await hydrated(page);
    await page.locator('#csTools [data-target="reminderSection"]').click();
    const date = page.locator('#reminderDate');
    const preview = page.locator('#reminderDatePreview');
    const today = await page.evaluate(() => {
      const d = new Date();
      return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    });
    await page.locator('#reminderType').selectOption('visa');
    await date.fill(today);
    await expect(preview).toHaveText('오늘이에요');
    const nextWeek = new Date(today);
    nextWeek.setUTCDate(nextWeek.getUTCDate() + 7);
    await date.fill(nextWeek.toISOString().slice(0, 10));
    await expect(preview).toHaveText('7일 남았어요');
    await page.locator('#reminderDialog .p-reminder-submit').click();
    await expect(preview).toBeEmpty();
    await page.locator('#reminderItems').getByRole('button', { name: '수정', exact: true }).click();
    await expect(preview).toHaveText('7일 남았어요');
    await page.locator('#reminderCancelEdit').click();
    await expect(preview).toBeEmpty();
  });
});

test('shared navigation keeps every action on screen and returns to the selected language', async ({ page }) => {
  await page.goto('/e7-guide.html?lang=en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  const nav = page.locator('[data-vs-service-nav]');
  const links = nav.locator('a');
  await expect(links).toHaveCount(4);
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 760 });
    for (const link of await links.all()) {
      const box = await link.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect((await link.getAttribute('aria-label')).toLowerCase()).toContain((await link.innerText()).toLowerCase());
    }
  }
  await nav.locator('[data-service="layout-grid"]').click();
  await hydrated(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#csTools')).toHaveJSProperty('open', true);
});
