// Consistency & Trust regressions (2026-12-15): the four reported mobile
// defects, checked by geometry — not DOM presence. A result row that clips
// its own text or overlaps its neighbour fails even if it exists.
import { test, expect } from '@playwright/test';

test.describe('consistency & trust mobile regressions', () => {
  test.skip(({ viewport }) => !viewport || viewport.width > 500, 'mobile projects only');

  test('[B] E-7 개발자 results do not clip or overlap, developers rank first', async ({ page }) => {
    await page.goto('/e7-guide.html');
    const input = page.locator('input[type="search"], input[type="text"]').first();
    await input.fill('개발자');
    const rows = page.locator('.olist button');
    await expect(rows.first()).toBeVisible();
    const m = await page.evaluate(() => {
      const btns = [...document.querySelectorAll('.olist button')];
      const rects = btns.map((el) => el.getBoundingClientRect());
      return {
        names: btns.slice(0, 4).map((el) => el.textContent),
        clipped: btns.filter((el) => el.scrollHeight > el.clientHeight + 1).length,
        overlaps: rects.filter((r, i) => i > 0 && r.top < rects[i - 1].bottom - 0.5).length,
        hOverflow: document.documentElement.scrollWidth > window.innerWidth
      };
    });
    expect(m.clipped).toBe(0);
    expect(m.overlaps).toBe(0);
    expect(m.hOverflow).toBe(false);
    expect(m.names[0]).toContain('소프트웨어 개발자');
    expect(m.names.join(' ')).toContain('웹 개발자');
  });

  test('[A] jobcode search is first-screen, 16px input, 44px close', async ({ page }) => {
    await page.goto('/index.html');
    await page.evaluate(() => {
      const els = [...document.querySelectorAll('[data-action="open-jobcode-modal"]')];
      (els.find((e) => e.offsetParent) || els[0]).click();
    });
    const input = page.locator('#jcSearchInput');
    await expect(input).toBeVisible();
    const m = await page.evaluate(() => {
      const inp = document.querySelector('#jcSearchInput');
      const close = document.querySelector('#jobCodeModalOverlay .modal-close').getBoundingClientRect();
      return {
        top: inp.getBoundingClientRect().top,
        font: getComputedStyle(inp).fontSize,
        aiH: document.querySelector('.jc2-ai-btn').getBoundingClientRect().height,
        closeW: close.width, closeH: close.height,
        hOverflow: document.documentElement.scrollWidth > window.innerWidth
      };
    });
    expect(m.top).toBeLessThan(page.viewportSize().height * 0.62);
    expect(m.font).toBe('16px');
    expect(m.aiH).toBeGreaterThanOrEqual(48);
    expect(m.aiH).toBeLessThanOrEqual(56);
    expect(m.closeW).toBeGreaterThanOrEqual(44);
    expect(m.closeH).toBeGreaterThanOrEqual(44);
    expect(m.hOverflow).toBe(false);
  });

  test('[C] medical finder search-first, current source, compound queries', async ({ page }) => {
    await page.goto('/index.html');
    await page.evaluate(() => {
      const els = [...document.querySelectorAll('[data-action="open-med-finder"]')];
      (els.find((e) => e.offsetParent) || els[0]).click();
    });
    const input = page.locator('#medFinderKeyword');
    await expect(input).toBeVisible();
    const top = await page.evaluate(() => document.querySelector('#medFinderKeyword').getBoundingClientRect().top);
    expect(top).toBeLessThan(page.viewportSize().height * 0.5);
    await expect(page.locator('#medFinderSourceNote')).toContainText('2026.11.30');
    await expect(page.locator('#medFinderChips .p-med-finder__chip')).toHaveCount(16);
    const cases = [
      ['광주 병원', '총 32개'],
      ['전남 목포 건강검진', '6개'],
      ['경기도 광주시', '4개'],
      ['제주', '14개']
    ];
    for (const [q, expected] of cases) {
      await input.fill(q);
      await expect(page.locator('#medFinderCount')).toContainText(expected);
    }
  });

  test('[D] address helper: one title, photo and typing in first screen', async ({ page }) => {
    await page.goto('/address-helper.html');
    await expect(page.locator('h1')).toHaveCount(1);
    const m = await page.evaluate(() => ({
      uploadTop: document.querySelector('.upload').getBoundingClientRect().top,
      keywordTop: document.querySelector('#keyword').getBoundingClientRect().top,
      logoOk: (() => { const img = document.querySelector('.logo img'); return img && img.complete && img.naturalWidth > 0; })(),
      hOverflow: document.documentElement.scrollWidth > window.innerWidth
    }));
    expect(m.uploadTop).toBeLessThan(page.viewportSize().height * 0.62);
    expect(m.keywordTop).toBeLessThan(page.viewportSize().height);
    expect(m.logoOk).toBe(true);
    expect(m.hOverflow).toBe(false);
    await expect(page.locator('body')).not.toContainText('API key');
    await expect(page.locator('body')).not.toContainText('API 승인키');
  });
});
