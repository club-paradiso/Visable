import { test, expect } from '@playwright/test';

async function search(page, value) {
  const input = page.locator('#mr-q');
  await input.fill(value);
  await input.press('Enter');
  return page.locator('a.res').first();
}
test('a skip link keeps the selected article and moves focus without replacing the chapter URL', async ({
  page,
}) => {
  await page.goto('/manual.html?lang=en#c-D-2.s.extend');
  await expect(page.locator('#s8 h2')).toBeFocused();
  const url = page.url();
  const skip = page.locator('.mr-skip');
  await skip.focus();
  await skip.press('Enter');
  await expect(page.locator('#mr-app')).toBeFocused();
  await expect(page.locator('#mr-app')).toHaveAttribute('data-chapter', 'D-2.s');
  await expect(page).toHaveURL(url);
  const result = await search(page, 'D-2 extension');
  await expect(result).toHaveAttribute('href', '#c-D-2.s.8');
  await skip.focus();
  await skip.press('Enter');
  await expect(page.locator('#mr-app')).toBeFocused();
  await expect(page).toHaveURL(/#results$/);
  await expect(result).toBeVisible();
});

test('localized status headings and examples keep the original and lead to a specific task', async ({
  page,
}) => {
  await page.goto('/manual.html?lang=de');
  const study = page.locator('details[data-group=study]');
  await expect(study.locator('summary')).toContainText('Studium');
  await study.locator('summary').click();
  const status = study.locator('a[href="#c-D-2"]');
  await expect(status.locator('.nm')).toHaveText('Studium');
  await expect(status.locator('.en')).toHaveText('유학');
  await expect(status.locator('p')).toContainText('Beispiel');
  const hit = await search(page, 'Studium Aufenthalt verlängern');
  await expect(hit).toHaveAttribute('href', '#c-D-2.s.8');
  await expect(hit.locator('.mr-translation')).toHaveText('Aufenthalt verlängern');
  await expect(hit.locator('b')).toHaveText('체류기간 늘리기');
  const card = page.locator('.mr-status-hits a').first();
  await expect(card).toHaveAttribute('href', '#c-D-2.s.8');
  await card.click();
  await expect(page.locator('#s8 h2')).toHaveText('Aufenthalt verlängern');
  await expect(page.locator('#s8 .orig')).toContainText('체류기간 연장허가');
  await expect(page.locator('#s8 .sec-body')).toHaveAttribute('lang', 'ko');
  await page.selectOption('#mr-lang', 'vi');
  await expect(page.locator('#s8 h2')).toHaveText('Gia hạn lưu trú');
  await expect(page.locator('.chead h1')).toHaveText('Du học');
  await page.locator('.mr-return').click();
  await expect(page.locator('#mr-q')).toHaveValue('Studium Aufenthalt verlängern');
  await expect(hit).toHaveAttribute('href', '#c-D-2.s.8');
  expect(
    await page.evaluate(() =>
      JSON.stringify([history.state, location.href, { ...localStorage }, { ...sessionStorage }]),
    ),
  ).not.toContain('Studium');
});

test('specialized part-time, e-visa and TB titles have separate results and exact sources', async ({
  page,
}) => {
  await page.goto('/manual.html?lang=en');
  await expect(page.locator('.intro h1')).toBeVisible();
  for (const [word, hash, title] of [
    ['D-2 시간제취업', '#c-D-2.s.4', '시간제취업 활동 허가'],
    ['D2 part-time work', '#c-D-2.s.4', '시간제취업 활동 허가'],
    ['D-2 자격외활동', '#c-D-2.s.3', '지금 자격으로 다른 활동 하기'],
    ['D-2 Electronic visa', '#c-D-2.v.5', '전자비자'],
    ['D-2 confirmation of visa issuance', '#c-D-2.v.4', '한국의 초청자가 먼저 신청하기'],
    ['F-3 Medical certificate for tuberculosis', '#c-F-3.v.1', '결핵진단서'],
    ['F-3 Tuberculosis certificate', '#c-F-3.s.2', '결핵증명서'],
    ['E-7 Change or add a workplace', '#c-E-7.s.4', '일하는 곳 바꾸기·추가하기'],
  ]) {
    const hit = await search(page, word);
    await expect(hit, word).toHaveAttribute('href', hash);
    await expect(hit.locator('b')).toHaveText(title);
  }
  const row = await search(page, 'D-2 part-time job');
  await expect(row).toHaveAttribute('href', '#c-D-2.s.4');
  await row.click();
  await expect(page.locator('#s4 h2')).toHaveText('Permission for part-time work');
  await expect(page.locator('#s4 .orig')).toContainText('시간제취업');
  await expect(page.locator('#s4 .orig')).toHaveAttribute('lang', 'ko');
});

test('a missing optional label file keeps Korean original navigation and recovery readable', async ({
  page,
}) => {
  await page.route('**/assets/js/manual-reader-families.js', (r) => r.abort());
  await page.route('**/data/manual-reader/chapters/s/D-2.json', (r) => r.abort(), { times: 1 });
  await page.goto('/manual.html?lang=fr#c-D-2.s.extend');
  const alert = page.locator('.mr-err');
  await expect(alert).toBeVisible();
  await expect(alert).not.toContainText(/undefined|[가-힣]/);
  await expect(alert.locator('a')).toHaveAttribute('href', /^https:\/\/(?:www\.)?hikorea\.go\.kr\//);
  await alert.locator('button').click();
  await expect(page.locator('#s8 h2')).toHaveText('Prolonger le séjour');
  await expect(page.locator('#s8 .sec-body')).toHaveAttribute('lang', 'ko');
  await expect(page.locator('#mr-toc a[data-i="4"]')).toContainText(
    'Autorisation de travail à temps partiel',
  );
});
