import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
const edition = JSON.parse(readFileSync('data/e7-guide/moj_e7guide.json'));
const questions = (page) => page.locator('#faq-list [data-question]:visible');
const show = async (page, lang = 'ko') => {
  await page.goto('/e7-guide.html?lang=' + lang + '#help');
  await expect(questions(page)).toHaveCount(6);
};

test('the FAQ searches local titles, English, and Korean source questions without replacing the answer', async ({
  page,
}) => {
  await show(page, 'en');
  const q = page.locator('[data-faq]');
  await q.fill('experience');
  await expect(questions(page)).toHaveCount(1);
  await expect(questions(page)).toHaveAttribute('data-question', '3');
  await questions(page).locator('summary').click();
  await expect(questions(page).locator('[lang=ko] p')).toHaveText(edition.FAQ[3].a);
  await page.locator('#language').selectOption('vi');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(q).toHaveValue('experience');
  await expect(questions(page).locator('summary')).toContainText('kinh nghiệm');
  await expect(questions(page).locator('[lang=ko] p')).toBeVisible();
  await q.fill('kinh nghiem');
  await page.locator('#language').selectOption('ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(questions(page)).toHaveAttribute('data-question', '3');
  await expect(questions(page).locator('[lang=ko] p')).toHaveText(edition.FAQ[3].a);
  await q.fill('경력은 어떻게 계산');
  await expect(questions(page)).toHaveAttribute('data-question', '3');
  expect(page.url()).not.toContain('experience');
});
test('keyboard expansion, category, empty results, safe reset and all 36 question texts', async ({
  page,
}) => {
  await show(page);
  const more = page.locator('[data-act=faqmore]');
  for (let i = 6; i < 36; i += 6) {
    await more.focus();
    await page.keyboard.press('Enter');
    await expect(questions(page)).toHaveCount(i + 6);
    await expect(questions(page).nth(i).locator('summary')).toBeFocused();
  }
  await expect(more).toBeHidden();
  expect(await questions(page).locator('summary').allTextContents()).toEqual(edition.FAQ.map((f) => f.q));
  await page.locator('[data-c="기업"]').click();
  await expect(questions(page)).toHaveCount(4);
  await page.locator('[data-faq]').fill('<img src=x onerror=alert(1)>');
  await expect(questions(page)).toHaveCount(0);
  await expect(page.locator('.faq-count')).toContainText('일치하는 질문');
  await expect(page.locator('.faq-main img')).toHaveCount(0);
  await page.locator('[data-act=faqclear]').click();
  await expect(page.locator('[data-faq]')).toBeFocused();
  await expect(questions(page)).toHaveCount(6);
  await expect(page.locator('[data-act=faqcat][data-c=""]')).toHaveAttribute('aria-pressed', 'true');
});
test('reference includes the skilled entries, occupations with conditional recommendations, and links to the stay chapter', async ({
  page,
}) => {
  await show(page);
  const work = page.locator('[data-section=faqWork]');
  const rec = page.locator('[data-section=faqRec]');
  await work.locator('summary').click();
  await expect(work.locator('li a')).toHaveCount(22);
  await expect(work.locator('a[href="#e74"]')).toHaveCount(3);
  await expect(work.locator('a[href="#occ?code=2842"]')).toHaveText(/중 해외 온라인상품/);
  await rec.locator('summary').click();
  await expect(rec.locator('ul').first().locator('li')).toHaveCount(18);
  await expect(rec.locator('ul').last().locator('li')).toHaveCount(15);
  await expect(rec.locator('ul').last()).toContainText(edition.ALL_OCC.find((o) => o.code === '282').rec.org);
  await work.locator('a[href$="#c-E-7.s.work"]').click();
  await expect(page).toHaveURL(/manual\.html\?lang=ko#c-E-7\.s\.work$/);
  await expect(page.locator('#secs .sec.hit')).toContainText('해외 온라인상품판매원');
});
test('initial won conversions and edited calculations do not change reference amounts', async ({ page }) => {
  await show(page, 'es');
  const ref = page.locator('[data-section=faqRates]');
  await ref.locator('summary').click();
  await expect(ref.locator('table')).toContainText(edition.INFO.amounts[0][1]);
  await page.locator('#settings summary').click();
  const form = page.locator('#st-form');
  await expect(form.locator('output:visible')).toHaveCount(5);
  await expect(form.locator('label').first()).toContainText('INB');
  await form.locator('[name=wageE71]').fill('3265');
  await form.locator('button[type=submit]').click();
  await expect(form.locator('[name=wageE71]')).toHaveValue('3265');
  await expect(ref.locator('table')).toBeVisible();
  await expect(ref.locator('table')).toContainText(edition.INFO.amounts[0][1]);
  await expect(ref.locator('[lang=es]')).toContainText('importes originales');
});
