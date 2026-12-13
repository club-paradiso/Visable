import { test, expect } from '@playwright/test';

const portal = 'https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=';
const registry = [
  'https://efamily.scourt.go.kr/index.jsp',
  'https://efamily.scourt.go.kr/cs/CsBltnWrtGuide.do?bltnbordId=0000009&guideCd=0000009001&guideYn=Y',
];

test('issue instructions point to the requested certificate and never send the query to an issuer', async ({
  page,
}) => {
  const requests = [];
  await page.route('**/api/**', (r) => r.abort());
  await page.route('https://**', (r) => {
    if (/^https:\/\/(?:www\.gov\.kr|efamily\.scourt\.go\.kr)\//.test(r.request().url())) {
      requests.push(r.request().url());
    }
    return r.abort();
  });
  await page.goto('/index.html?lang=ko#document-library');
  const sheet = page.locator('#documentLibrary');
  for (const [name, urls] of [
    ['주민등록등본', [portal + '13100000015']],
    ['소득금액증명원', [portal + '12100000021']],
    ['납세증명서', [portal + '12100000011', portal + '13100000056']],
    ['기본증명서', registry],
    ['혼인관계증명서', registry],
    ['가족관계증명서', registry],
    ['가족관계증명서(상세, 한국인 명의)', registry],
    ['사업자등록증', []],
    ['소득입증서류', []],
  ]) {
    await sheet.getByRole('searchbox').fill(name);
    await sheet.locator('.dl-list button').first().click();
    await expect(sheet.locator('.dl-title')).toHaveText(name);
    const detail = sheet.locator('.dl-issue');
    if (urls.length) {
      await expect(detail.locator('a').first()).toBeHidden();
      await detail.locator('summary').click();
      await expect(detail.locator('time')).toHaveText('2026-12-13');
      expect(await detail.locator('a').evaluateAll((items) => items.map((a) => a.href))).toEqual(urls);
      for (const link of await detail.locator('a').all()) {
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
        await expect(link).toHaveAttribute('target', '_blank');
      }
      await expect(detail).toContainText(urls === registry ? '한국 가족관계등록부' : '온라인 대리 신청');
    } else await expect(detail).toHaveCount(0);
    await sheet.locator('header button').first().click();
  }
  expect(requests).toEqual([]);
});

for (const lang of ['ar', 'de']) {
  test(lang + ' distinguishes national and local tax links at 320px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.route('https://**', (r) => r.abort());
    await page.route('**/api/**', (r) => r.abort());
    await page.goto('/index.html?lang=' + lang + '#document-library');
    const sheet = page.locator('#documentLibrary');
    await sheet.getByRole('searchbox').fill('납세증명서');
    await sheet.locator('.dl-list button').first().click();
    await sheet.locator('.dl-issue summary').click();
    const links = sheet.locator('.dl-portal a');
    await expect(links.nth(0)).toContainText(lang === 'ar' ? 'الوطنية' : 'Nationale');
    await expect(links.nth(1)).toContainText(lang === 'ar' ? 'المحلية' : 'Lokale');
    expect(await sheet.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(1);
    await page.keyboard.press('Escape');
    await expect(sheet).not.toBeVisible();
  });
}
