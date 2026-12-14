import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const data = JSON.parse(readFileSync('data/e7-guide/moj_e7guide.json'));
const select = (page, name, value) => page.locator(`#cl-form [name="${name}"][value="${value}"]`).check();
const record = (page, mode) => page.locator(`.job-record [data-record="${mode}"]`);
const names = (page) => page.locator('#cl-out [data-document] [data-source-label]');
const key = 'job-skilled-wc-both';
const open = async (page) => {
  await page.goto('/e7-guide.html?lang=ko#check');
  await select(page, 'type', 'e74');
};

test('skilled workplace permission keeps its conditions and documents separate from conversion', async ({
  page,
}) => {
  await open(page);
  await select(page, 'apply', 'wc');
  const list = page.locator('.cl');
  await expect(names(page)).toHaveText(data.COMMON.docsWcPermit);
  await expect(list).not.toContainText('출생연도 끝자리');
  await expect(list).not.toContainText('점수 자체 계산');
  await expect(list.locator('a[href$=".s.work"]')).toBeVisible();
  await expect(list).toContainText('원 고용주의 이적동의서');
  await expect(list).toContainText('계약기간 만료까지 근무한 경우는 제외');
  await expect(list).toContainText('본사·지사');
  await page.locator('.cl [data-document] input').first().check();
  await record(page, 'tab').click();
  const stored = await page.evaluate(
    (id) => JSON.parse(sessionStorage.getItem('visable.checklists.progress.v2.' + id)),
    key,
  );
  expect(stored.total).toBe(4);
  expect(stored.marks).toHaveLength(1);
  await page.locator('[data-act=list-conversion]').click();
  await expect(page.locator('#cl-form [value=change]')).toBeFocused();
  await expect(names(page)).toHaveText([...data.E74.docsBasic, ...data.E74.docsExtra]);
  await expect(list).toContainText('출생연도 끝자리');
  await expect(list.locator('[data-document] input:checked')).toHaveCount(0);
  await select(page, 'apply', 'wc');
  await expect(list.locator('[data-document] input:checked')).toHaveCount(1);
  await page.selectOption('#language', 'ru');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(names(page)).toHaveText(data.COMMON.docsWcPermit);
  await expect(list.locator('[data-document] input:checked')).toHaveCount(1);
});

test('extension contrasts both references without counting comparisons as extra paperwork', async ({
  page,
}) => {
  await open(page);
  await select(page, 'apply', 'extend');
  const list = page.locator('.cl');
  await expect(names(page)).toHaveText(data.E74.docsExtend);
  await expect(list).not.toContainText('출생연도 끝자리');
  await expect(list).not.toContainText('점수 자체 계산');
  await expect(list).toContainText('세금 체납 이력은 확인하지 않습니다');
  await expect(page.locator('.job-record h3')).toContainText('0 / 8');
  await select(page, 'who', 'f');
  const worker = list.locator('[data-annex=worker]');
  await expect(list.locator('[data-annex=employer]')).toHaveCount(0);
  await worker.locator('summary').click();
  await expect(worker.locator('ul')).toContainText('최근 2년간 평균소득 확인용');
  await expect(worker.locator('ul')).toContainText('첫 연장');
  await expect(worker.locator('ul')).toContainText('TOPIK');
  await expect(names(page)).toHaveCount(4);
  await page.selectOption('#language', 'ar');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(worker.locator('ul')).toBeVisible();
  await select(page, 'who', 'c');
  const employer = list.locator('[data-annex=employer]');
  await expect(worker).toHaveCount(0);
  await employer.locator('summary').click();
  await expect(employer.locator('ul')).toContainText('등록');
  await expect(employer.locator('ul')).toContainText('추천자 신분증 사본');
  await expect(employer.locator('ul')).toContainText('건설업에 한함');
  await expect(names(page)).toHaveCount(4);
});

test('old skilled workplace marks stay on device and cannot check new permission rows by position', async ({
  page,
}) => {
  await open(page);
  const before = await page.evaluate(
    ({ id, source, old }) => {
      const store = window.VisableChecklistProgress;
      const labels = old.map((text, i) => i + '|' + text);
      const item = { id, status_code: 'E-7-4', source_section: source, required_text: labels };
      return store.save(store.read(id), item, labels, new Set(labels.slice(0, 2)), true).record;
    },
    {
      id: key,
      source: data._provenance.snapshot_sha256,
      old: [...data.E74.docsBasic, ...data.E74.docsExtra],
    },
  );
  expect(before.marks).toHaveLength(2);
  await select(page, 'apply', 'wc');
  await expect(names(page)).toHaveText(data.COMMON.docsWcPermit);
  await expect(page.locator('.cl [data-document] input:checked')).toHaveCount(0);
  await expect(page.locator('.job-record [role=status]')).toContainText('이전 체크');
  await expect(record(page, 'device')).toBeDisabled();
  await expect(record(page, 'clear')).toBeEnabled();
  expect(await page.evaluate((id) => window.VisableChecklistProgress.read(id).record, key)).toEqual(before);
});

test('printing includes the annex exceptions and restores each prior disclosure', async ({ page }) => {
  await open(page);
  await select(page, 'apply', 'extend');
  const panels = page.locator('[data-annex] details');
  await panels.first().locator('summary').click();
  const state = () => panels.evaluateAll((items) => items.map((item) => item.open));
  expect(await state()).toEqual([true, false]);
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({ media: 'print' });
  expect(await state()).toEqual([true, true]);
  await expect(page.locator('[data-annex=employer] ul')).toBeVisible();
  await expect(page.locator('.skill-sides')).toHaveCSS('display', 'grid');
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  expect(await state()).toEqual([true, false]);
  await expect(page.locator('.skill-sides')).toHaveCSS('display', 'block');
});
