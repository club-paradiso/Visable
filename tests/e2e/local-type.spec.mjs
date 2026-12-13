import { test, expect } from '@playwright/test';

test('reading or entering text never requests a font subset from another origin', async ({
  page,
  baseURL,
}) => {
  const assets = [];
  const origin = new URL(baseURL).origin;
  await page.route('**/*', (route) => {
    const request = route.request(),
      uri = new URL(request.url());
    if (uri.origin === origin && !uri.pathname.startsWith('/api/')) return route.continue();
    if (
      uri.origin !== origin &&
      /^https?:$/.test(uri.protocol) &&
      (['font', 'stylesheet'].includes(request.resourceType()) || /\.(?:woff2?|ttf|otf)$/i.test(uri.pathname))
    )
      assets.push([uri.hostname, request.resourceType()]);
    return route.abort();
  });
  for (const route of [
    '/',
    '/ai.html',
    '/new-home.html',
    '/manual.html',
    '/nationality-interview-hub.html',
    '/form-helper.html?from=prepare&procedure=residence_report',
  ]) {
    await page.goto(route);
    if (route === '/') await page.fill('#civicQuery', '체류 안내 • residence • 申请');
    if (route === '/ai.html') await page.fill('#aiQ', '준비 서류 • 办理居留');
    if (route.startsWith('/form-helper')) {
      await page.locator('#fhStart').click();
      await expect(page.locator('#fhEdit .fh-open-docs')).toBeVisible();
    }
    await page.evaluate(() => document.fonts.ready.then(() => null));
    expect.soft(assets.splice(0), route).toEqual([]);
  }
});
