import { test, expect } from '@playwright/test';

const start = async (page, code = '2224', lang = 'ko') => {
  await page.goto(`/e7-guide.html?lang=${lang}#check?code=${code}`);
  await expect(page.locator('#cl-out .cl')).toContainText(code);
};
const choose = (page, name, value) =>
  page.locator('#cl-form [name="' + name + '"][value="' + value + '"]').check();
const rows = (page) => page.locator('#cl-out .job-doc');
const sheet = (page) => page.locator('#documentLibrary[open]');
const firstLink = (page) => rows(page).first().locator('.job-doc-link');

test('confirmation form 21 has no stay shortcut and an explicit form 34 keeps only the public task', async ({
  page,
}) => {
  await start(page);
  await page.locator('[data-target=list-documents]').click();
  await expect(page.locator('#list-documents')).toBeFocused();
  await firstLink(page).click();
  const dialog = sheet(page);
  await expect(dialog.locator('.dl-title')).toContainText('별지 제21호');
  await expect(dialog.locator('a[href$="#c-E-7.v"]')).toHaveCount(1);
  await expect(dialog.locator('a[href*="form-helper"], a[href$="#c-E-7.s"]')).toHaveCount(0);
  await expect(
    dialog.locator('a[href="https://www.immigration.go.kr/sites/immigration/file/e7guide.html"]'),
  ).toHaveAttribute('rel', 'noopener noreferrer');
  await page.keyboard.press('Escape');
  await expect(firstLink(page)).toBeFocused();
  await expect(page.locator('.cl :checked')).toHaveCount(0);

  await choose(page, 'apply', 'extend');
  await expect(rows(page).filter({ hasText: '통합신청서' })).toHaveCount(1);
  await firstLink(page).click();
  const form = dialog.locator('.dl-list button').filter({ hasText: '통합신청서' });
  await form.click();
  await expect(dialog.locator('a[data-dl-form]')).toHaveAttribute(
    'href',
    'form-helper.html?procedure=extension&lang=ko',
  );
  await expect(dialog.locator('a[data-dl-form]')).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(dialog.locator('a[href$="#c-E-7.s"]')).toBeVisible();
  await dialog.locator('header button').first().click();
  await expect(form).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(firstLink(page)).toBeFocused();
  await expect(page.locator('.job-record h3')).toContainText('0 / 9');
  await page.locator('[data-target=list-cautions]').click();
  await expect(page.locator('#list-cautions')).toBeFocused();
});

test('workplace notification has no fee, an exemption stays together and a permit is distinct', async ({
  page,
}) => {
  await start(page);
  await choose(page, 'apply', 'wc');
  await expect(rows(page).filter({ hasText: '수수료' })).toHaveCount(1);
  await expect(rows(page).filter({ hasText: '수수료' })).toContainText('수수료 없음');
  await firstLink(page).click();
  await expect(sheet(page).locator('.dl-list button')).toHaveCount(2);
  await expect(sheet(page).locator('.dl-list')).not.toContainText('수수료');
  await page.keyboard.press('Escape');
  const consent = rows(page).filter({ hasText: '원 근무처 장의 동의서' });
  await expect(consent.locator('input')).toHaveCount(1);
  await consent.locator('button').click();
  await expect(sheet(page).locator('.dl-source[open]')).toContainText('면제');
  await expect(sheet(page).locator('.dl-list button')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await start(page, '451');
  await choose(page, 'apply', 'wc');
  await expect(rows(page).filter({ hasText: '수수료' })).toHaveCount(1);
  await expect(rows(page)).not.toContainText(['수수료 없음']);
  await expect(rows(page).filter({ hasText: '중 1종' })).toHaveCount(1);
});

test('a shared guarantee and address reference count once, and skilled scopes keep their warnings', async ({
  page,
}) => {
  await start(page, '451');
  const guarantee = rows(page).filter({ hasText: '신원보증서' });
  await expect(guarantee).toHaveCount(1);
  await expect(guarantee).toContainText('최대 4년');
  await choose(page, 'apply', 'extend');
  await choose(page, 'who', 'f');
  await expect(rows(page).filter({ hasText: '체류지 입증서류' })).toHaveCount(1);
  await choose(page, 'type', 'e74');
  await choose(page, 'apply', 'wc');
  await expect(page.locator('.cl [role=note]')).toContainText('전환 시 참고');
  await choose(page, 'apply', 'extend');
  await expect(page.locator('.cl [role=note]')).toHaveCount(0);
  for (const [who, side] of [
    ['f', '외국인'],
    ['c', '기업'],
  ]) {
    await choose(page, 'who', who);
    await expect(rows(page)).toHaveCount(4);
    await expect(rows(page).filter({ hasText: '(' + side + ')' })).toHaveCount(4);
  }
});

test('local glossary titles, RTL and paper rendering leave progress tied to the original item', async ({
  page,
}) => {
  await start(page, '2224', 'en');
  await choose(page, 'apply', 'extend');
  const contract = rows(page).filter({ hasText: '고용계약서' });
  await expect(contract.locator('.job-word')).toContainText('Employment contract');
  await contract.locator('input').check();
  const save = page.locator('.job-record [data-record=tab]');
  await save.click();
  const revision = () =>
    page.evaluate(() => sessionStorage.getItem('visable.checklists.progress.v2.job-2224-extend-both'));
  const before = await revision();
  expect(JSON.parse(before).marks).toHaveLength(1);
  await page.selectOption('#language', 'ar');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(contract.locator('.job-word')).toHaveAttribute('lang', 'ar');
  await expect(contract.locator('input')).toBeChecked();
  await expect(page.locator('.job-record h3 bdi')).toHaveText('1 / 9');
  await expect(page.locator('.job-record h3 bdi')).toHaveAttribute('dir', 'ltr');
  await expect(save).toBeDisabled();
  await page.emulateMedia({ media: 'print' });
  await expect(contract.locator('button')).toBeHidden();
  await expect(contract.locator('.job-word')).toBeHidden();
  await expect(contract.locator('[data-source-label]')).toBeVisible();
  await expect(page.locator('.cl .sign')).toBeVisible();
  expect(await revision()).toEqual(before);
});

test('offline glossary leaves the exact line and pilot reference, with a working retry', async ({ page }) => {
  await start(page);
  await choose(page, 'apply', 'extend');
  const contract = rows(page).filter({ hasText: '고용계약서' });
  await page.route('**/doc_master.json*', (r) => r.abort());
  await contract.locator('button').click();
  const dialog = sheet(page);
  await expect(dialog.locator('[role=alert]')).toBeVisible();
  await expect(dialog.locator('.dl-title')).toContainText('근무장소');
  await expect(dialog.locator('.dl-source')).toContainText('2026-12-02');
  await expect(dialog.locator('a[href$="#c-E-7.s"]')).toBeVisible();
  await page.unroute('**/doc_master.json*');
  await dialog.locator('.dl-list button').click();
  await expect(dialog.locator('.dl-list button')).toHaveText('고용계약서');
});
