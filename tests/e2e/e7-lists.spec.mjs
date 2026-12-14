import { test, expect } from '@playwright/test';

test.use({ locale: 'ko-KR' });
const base = '/e7-guide.html?lang=ko#check?code=2224';
const recordKey = 'visable.checklists.progress.v2.job-2224-cert-both';
const action = (page, scope) => page.locator(`.job-record [data-record="${scope}"]`);
const documentAt = (page, n = 0) => page.locator('#cl-out .cl [data-document] input').nth(n);
const requirement = (page) => page.locator('#cl-out .cl .ci:not([data-document]) input').first();
const setChoice = (page, name, value) => page.locator(`#cl-form [name="${name}"][value="${value}"]`).check();
const raw = (page, scope = 'sessionStorage', key = recordKey) =>
  page.evaluate(([area, key]) => window[area].getItem(key), [scope, key]);
const open = async (page, path = base) => {
  await page.goto(path);
  await expect(action(page, 'tab')).toBeVisible();
};

test('only explicit document marks reach My Stay, returning privately to the right list', async ({
  page,
}) => {
  await open(page);
  await requirement(page).check();
  await documentAt(page).check();
  await expect(page.locator('.job-record h3')).toContainText('1 /');
  await expect(page.locator('.e7-cl-progress output')).toContainText('2 /');
  expect(await raw(page)).toBeNull();
  expect(await raw(page, 'localStorage')).toBeNull();
  await action(page, 'tab').click();
  const item = JSON.parse(await raw(page));
  expect(item).toMatchObject({
    id: 'job-2224-cert-both',
    code: 'E-7-1',
    v: 2,
    marks: [expect.stringMatching(/^[a-f0-9]{16}$/)],
  });
  expect(Object.keys(item).sort()).toEqual(['code', 'id', 'marks', 'revision', 'total', 'v']);
  expect(await raw(page, 'localStorage')).toBeNull();
  await page.locator('.job-record a').click();
  await expect(page.locator('#my-checklists')).toBeVisible();
  const resume = page.locator('#my-checklists a');
  await expect(resume).toContainText('E-7-1');
  await expect(resume).toContainText('2224');
  await expect(resume).toContainText('1 / ' + item.total);
  await expect(resume).toHaveAttribute('href', 'e7-guide.html?lang=ko#check');
  await resume.click();
  await expect(page).toHaveURL(/e7-guide\.html\?lang=ko#check$/);
  await expect(documentAt(page)).toBeChecked();
  await expect(requirement(page)).not.toBeChecked();
  await expect(page.locator('#cl-out .cl')).toContainText('2224');
  await page.reload();
  await expect(documentAt(page)).toBeChecked();
  expect(await raw(page, 'sessionStorage', 'visable.preparation.once.v1')).toBeNull();
  await action(page, 'device').click();
  expect(await raw(page)).toBeNull();
  expect(JSON.parse(await raw(page, 'localStorage'))).toEqual(item);
  await page.locator('.job-record a').click();
  await expect(resume).toContainText('기기에 저장됨');
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#my-checklists button').click();
  await expect(page.locator('#my-checklists')).toHaveCount(0);
  expect(await raw(page, 'localStorage')).toBeNull();
});

test('a skilled change, ordinary invitation and employer-only list keep independent document marks', async ({
  page,
}) => {
  await open(page);
  await documentAt(page).check();
  await setChoice(page, 'type', 'e74');
  await expect(page.locator('#cl-form [value=cert]')).toBeDisabled();
  await expect(page.locator('#cl-form [value=change]')).toBeChecked();
  await expect(documentAt(page)).not.toBeChecked();
  await documentAt(page, 1).check();
  await action(page, 'device').click();
  await setChoice(page, 'who', 'c');
  await expect(documentAt(page, 1)).not.toBeChecked();
  await setChoice(page, 'who', 'both');
  await expect(documentAt(page, 1)).toBeChecked();
  await setChoice(page, 'apply', 'extend');
  await expect(documentAt(page, 1)).not.toBeChecked();
  await setChoice(page, 'type', 'e7');
  await expect(page.locator('#cl-form [value=cert]')).toBeChecked();
  await expect(documentAt(page)).toBeChecked();
  await expect(documentAt(page, 1)).not.toBeChecked();
  await setChoice(page, 'type', 'e74');
  await expect(page.locator('#cl-form [value=extend]')).toBeChecked();
  await page.locator('.job-record a').click();
  await expect(page.locator('#my-checklists a')).toHaveCount(1);
  await page.locator('#my-checklists a').click();
  await expect(page.locator('#cl-form [value=change]')).toBeChecked();
  await expect(page.locator('#cl-form [value=e74]')).toBeChecked();
  await expect(documentAt(page, 1)).toBeChecked();
  await page.selectOption('#language', 'ja');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(documentAt(page, 1)).toBeChecked();
  await expect(action(page, 'device')).toBeDisabled();
  page.once('dialog', (dialog) => dialog.accept());
  await action(page, 'clear').click();
  await expect(documentAt(page, 1)).not.toBeChecked();
  expect(
    await raw(page, 'localStorage', 'visable.checklists.progress.v2.job-skilled-change-both'),
  ).toBeNull();
});

test('a stale tab and a changed checklist revision cannot silently replace device marks', async ({
  page,
  context,
}) => {
  await open(page);
  await documentAt(page).check();
  await action(page, 'device').click();
  const other = await context.newPage();
  await open(other);
  await expect(documentAt(other)).toBeChecked();
  await documentAt(page, 1).check();
  await action(page, 'device').click();
  const recent = await raw(page, 'localStorage');
  await documentAt(other, 2).check();
  await action(other, 'device').click();
  await expect(other.locator('.job-record [role=status]')).toContainText('다른 탭');
  expect(await raw(other, 'localStorage')).toEqual(recent);
  await other.close();
  const changed = JSON.stringify({ ...JSON.parse(recent), revision: '0000000000000000' });
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [recordKey, changed]);
  await page.reload();
  await expect(documentAt(page)).not.toBeChecked();
  await expect(action(page, 'tab')).toBeDisabled();
  await expect(action(page, 'device')).toBeDisabled();
  await expect(action(page, 'clear')).toBeEnabled();
  await expect(page.locator('.job-record [role=status]')).toContainText('이전 체크');
  expect(await raw(page, 'localStorage')).toEqual(changed);
});

test('a refused save still permits checking and printing without a false success', async ({ page }) => {
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k.startsWith('visable.checklists.')) throw new DOMException('denied', 'QuotaExceededError');
      return write.call(this, k, v);
    };
  });
  await open(page);
  await documentAt(page).check();
  await action(page, 'device').click();
  await expect(page.locator('.job-record [role=status]')).toContainText('저장할 수 없어요');
  await expect(documentAt(page)).toBeChecked();
  await expect(page.locator('[data-act=print]')).toBeEnabled();
  expect(await raw(page, 'localStorage')).toBeNull();
});

test('the saved marks restore even if the optional captions fail and retry preserves later edits', async ({
  page,
}) => {
  await open(page);
  await documentAt(page).check();
  await action(page, 'tab').click();
  let requests = 0;
  await page.route('**/assets/js/checklist-copy.js*', (r) => {
    requests++;
    return requests === 1 ? r.abort() : r.continue();
  });
  await page.reload();
  await expect(documentAt(page)).toBeChecked();
  await expect(page.locator('.job-record button')).toHaveCount(1);
  await documentAt(page, 1).check();
  await expect(page.locator('[data-act=print]')).toBeEnabled();
  await page.locator('.job-record button').click();
  await expect(action(page, 'tab')).toBeEnabled();
  await expect(page.locator('.job-record h3')).toContainText('2 /');
  await expect(documentAt(page, 1)).toBeChecked();
  await action(page, 'tab').click();
  expect(JSON.parse(await raw(page)).marks.length).toBe(2);
  expect(requests).toBe(2);
});

test('withheld tab transfers and malformed saved identifiers cannot choose a job from the URL', async ({
  page,
}) => {
  await page.goto('/e7-guide.html?lang=ko&via=missing&code=2224#check');
  await expect(page.locator('#cl-out [role=alert] a')).toHaveAttribute(
    'href',
    'prepare.html?lang=ko#my-checklists',
  );
  await expect(page.locator('.job-record')).toHaveCount(0);
  await expect(page).toHaveURL(/e7-guide\.html\?lang=ko#check$/);
  const result = await page.evaluate(() => {
    const progress = window.VisableChecklistProgress;
    const ids = [
      'job-2224-change-both',
      'job-skilled-cert-f',
      'job-2224-change-unknown',
      'job-2224-extension-f',
      'job-2224-cert-c?code=1',
      'job-1234567-cert-both',
      'job-2345-cert-f/../',
    ];
    return ids.map((key) => !!progress.guide(key));
  });
  expect(result).toEqual([true, false, false, false, false, false, false]);
});

test('the save shortcut returns from a long list and a different session never receives a tab draft', async ({
  page,
  context,
}) => {
  await open(page);
  await documentAt(page, 1).check();
  await page.locator('.job-jump').click();
  await expect(page.locator('.job-record')).toBeFocused();
  await expect(action(page, 'tab')).toBeInViewport();
  await action(page, 'tab').click();
  const second = await context.newPage();
  await open(second);
  await expect(documentAt(second, 1)).not.toBeChecked();
  await second.close();
  await expect(documentAt(page, 1)).toBeChecked();
});
