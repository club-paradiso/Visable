import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const url = '/e7-guide.html?lang=ko#check?code=2842';
const choice = (page, name, value) =>
  page.locator('#cl-form [name="' + name + '"][value="' + value + '"]').check();
const rows = (page) => page.locator('#cl-out .cl .job-doc');
const begin = async (page) => {
  await page.goto(url);
  await expect(page.locator('#cl-out .cl')).toContainText('해외 영업원');
  await choice(page, 'apply', 'wc');
};
test('sales occupation alone never establishes an after-the-fact report, fee or guarantee', async ({
  page,
}) => {
  await page.goto('/e7-guide.html?lang=ko#occ?code=2842');
  const detail = page.locator('#occ-detail');
  await expect(detail.locator('.sales-note')).toContainText('사전 허가');
  await expect(detail).not.toContainText('15일 이내 신고');
  await expect(detail).not.toContainText('신원보증서 제출 직종');
  await detail.locator('[data-to=check]').click();
  await expect(page.locator('#cl-out .cl')).not.toContainText('이 직종은 제출 대상');
  await expect(page.locator('#cl-out .cl')).toContainText('해외 온라인상품 판매원은 C-3 참조');
  await choice(page, 'apply', 'wc');
  await expect(page.locator('#cl-sales')).toBeVisible();
  await expect(page.locator('#cl-out .sales-note')).toContainText('직종코드만으로');
  await expect(page.locator('#cl-out .sales-note a[href$=".s.work"]')).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
  await expect(page.locator('#cl-out')).not.toContainText('수수료');
  await expect(page.locator('[data-act=print]')).toBeDisabled();
  await expect(page.locator('[data-act=print]')).toBeHidden();
  await expect(page.locator('.job-record')).toHaveCount(0);
  await choice(page, 'workMode', 'online');
  await expect(page.locator('#cl-out .cl')).toContainText('허가 12만원');
  await expect(page.locator('#cl-out .cl')).not.toContainText('15일 이내 신고');
  await expect(rows(page).filter({ hasText: '중 1종' })).toHaveCount(1);
  await expect(rows(page).filter({ hasText: '무역실적 증빙' })).toHaveCount(1);
  await expect(page.locator('[data-act=print]')).toBeEnabled();
  await choice(page, 'workMode', 'general');
  await expect(rows(page).filter({ hasText: '수수료 없음' })).toHaveCount(1);
  await expect(rows(page).filter({ hasText: '무역실적 증빙' })).toHaveCount(0);
  await expect(rows(page).filter({ hasText: '허가 직종' })).toHaveCount(0);
  await expect(page.locator('#cl-out .cl')).not.toContainText('허가 12만원');
  await choice(page, 'workMode', 'unknown');
  await expect(rows(page)).toHaveCount(0);
});

test('report and permission resume independently in My Stay without transmitting the selection', async ({
  page,
}) => {
  await begin(page);
  const save = page.locator('.job-record [data-record=tab]');
  const first = rows(page).first().locator('input');
  await choice(page, 'workMode', 'general');
  await first.check();
  await save.click();
  await choice(page, 'workMode', 'online');
  await expect(first).not.toBeChecked();
  await rows(page).nth(1).locator('input').check();
  await save.click();
  await page.locator('.job-record a').click();
  const links = page.locator('#my-checklists a');
  await expect(links).toHaveCount(2);
  const report = links.filter({ hasText: '신고' }),
    permit = links.filter({ hasText: '사전 허가' });
  for (const a of [report, permit]) await expect(a).toHaveAttribute('href', 'e7-guide.html?lang=ko#check');
  await permit.click();
  await expect(page).toHaveURL(/lang=ko#check$/);
  await expect(page.locator('#cl-sales [value=online]')).toBeChecked();
  await expect(first).not.toBeChecked();
  await expect(rows(page).nth(1).locator('input')).toBeChecked();
  await page.reload();
  await expect(rows(page).nth(1).locator('input')).toBeChecked();
  await page.selectOption('#language', 'en');
  await expect(page.locator('#cl-out .meta')).toContainText('Prior permission');
  await expect(rows(page).nth(1).locator('input')).toBeChecked();
  await expect(page.locator('#cl-form [name=workMode][value=online]')).toBeChecked();
  await page.locator('.job-record a').click();
  const other = links.filter({ hasText: 'Report' });
  await expect(other).toHaveAttribute('href', 'e7-guide.html?lang=en#check');
  await other.click();
  await expect(page.locator('#cl-sales [value=general]')).toBeChecked();
  await expect(first).toBeChecked();
  await expect(rows(page).nth(1).locator('input')).not.toBeChecked();
  const parsed = await page.evaluate(() => {
    const { guide } = window.VisableChecklistProgress;
    return [
      'job-2842-wcpermit-f',
      'job-2842-wcreport-c',
      'job-2842-wc-c',
      'job-2224-wcpermit-f',
      'job-skilled-wcreport-both',
      'job-2842-wcabc-f',
    ].map((key) => guide(key));
  });
  expect(parsed.map((x) => x?.kind || x?.apply || 'invalid')).toEqual([
    'permit',
    'report',
    'wc',
    'invalid',
    'invalid',
    'invalid',
  ]);
});

test('the general worker assessment preserves each of the 14 occupation-specific caveats above its calculations', async ({
  page,
}) => {
  const data = JSON.parse(readFileSync('data/e7-guide/moj_e7guide.json'));
  const jobs = data.ALL_OCC.filter((o) => o.qual.type === 'general' && o.qual.text);
  expect(jobs).toHaveLength(14);
  await page.goto('/e7-guide.html?lang=en#foreigner');
  const form = page.locator('#f-form');
  for (const job of jobs) {
    await page.goto('/e7-guide.html?lang=en#foreigner?code=' + job.code);
    await expect(page.locator('[data-picker=foreigner] [data-chosen]')).toContainText(job.name);
    for (const [key, value] of [
      ['deg', 'bach'],
      ['where', 'kr'],
      ['rel', 'yes'],
    ])
      await form.locator(`[name="${key}"][value="${value}"]`).check({ force: true });
    await form.locator('[name=status]').selectOption('abroad');
    await form.locator('[name=wage]').fill('7000');
    await form.locator('[name=exp]').fill('5');
    await form.locator('button[type=submit]').click();
    await expect(page.locator('#f-result .verdict')).toContainText(job.qual.text);
    await expect(page.locator('#f-result .verdict.ok')).toHaveCount(0);
    await expect(page.locator('#f-result ul.items').first()).toContainText('임금');
  }
});
