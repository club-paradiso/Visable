import {test, expect} from '@playwright/test';

test('comparison restores a selected procedure, codes and reader link focus', async ({page}) => {
  await page.goto('/prepare.html?procedure=extension&current=D-2-1&target=D-10-1');
  await page.locator('#conditions details > summary').first().click();
  await page.locator('#compare select').selectOption('registration');
  const reader = page.locator('#compare a[href*="D-2.s.reg"]');
  await expect(reader).toBeVisible();
  await expect(page.locator('#compare a[href*="D-2.s.extend"]')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await reader.click();
  await page.waitForURL(/manual\.html.*#c-D-2\.s\.reg/);
  await page.goBack();
  await expect(page.locator('#current')).toHaveValue('D-2-1');
  await expect(page.locator('#target')).toHaveValue('D-10-1');
  await expect(page.locator('#compare select')).toHaveValue('registration');
  await expect(reader).toBeFocused();
});

test('a reviewed item change reopens just that item on resume', async ({page}) => {
  await page.goto('/prepare.html?procedure=extension&current=D-2-2');
  await page.locator('#review').click();
  const passport = page.locator('[id="check-extension.passport"]');
  const arc = page.locator('[id="check-extension.arc"]');
  await passport.check();
  await arc.check();
  await page.evaluate(() => {
    const { task } = window.VisablePrep.get();
    task.items['extension.passport'].revision = '000000000000';
    if (!window.VisablePrep.put(task)) throw new Error('Unable to stage old source revision');
  });
  await page.reload();
  await expect(page.locator('#conditions .warning')).toContainText('여권');
  await expect(passport).not.toBeChecked();
  await expect(passport).toBeDisabled();
  await page.locator('#review').click();
  await expect(passport).toBeEnabled();
  await expect(arc).toBeChecked();
});

test('multiple tasks show their own progress and recheck an edition before resuming',async({page})=>{
  await page.goto('/prepare.html?lang=ko&procedure=extension&current=D-2-2');
  const primary=page.locator('button.task',{hasText:'체류기간 연장'});
  const secondary=page.locator('button.task',{hasText:'외국인등록'});
  const passport=page.locator('[id="check-extension.passport"]');
  await page.click('#review');
  await passport.check();
  const expected=await page.locator('#checklist progress').getAttribute('max');
  expect(Number(expected)).toBeGreaterThan(0);
  await page.click('#new');await page.click('#pick-registration');
  await page.selectOption('#current','D-2-1');
  await expect(primary).toContainText('1 / '+expected);
  await expect(primary).toContainText('확인 필요');
  await expect(secondary).toContainText('조건 확인');
  await page.click('#review');
  await expect(secondary).toContainText('0 / ');
  await page.selectOption('#language','en');
  await expect(page.locator('.task-progress')).toHaveCount(2);
  await expect(page.locator('.task[aria-current]')).toContainText('D-2-1');
  await page.selectOption('#language','ko');
  await primary.click();
  await expect(passport).toBeChecked();
  await page.evaluate(()=>{
    const {task}=VisablePrep.get();
    if(!VisablePrep.put({...task,version:'2020.01'}))throw Error('Cannot stage older edition');
    VisablePrep.select(VisablePrep.summary().at(-1).id);
  });
  await page.reload();
  await expect(primary).toContainText('확인 필요 · 조건 확인');
  await expect(primary).not.toContainText('1 / ');
  await primary.click();
  await expect(page.locator('#conditions .warning')).toContainText('2020.01');
  await expect(passport).toBeDisabled();
  await expect(page.locator('#checklist progress')).toHaveCount(0);
  await page.click('#review');
  await expect(passport).toBeChecked();
  await expect(passport).toBeEnabled();
  await expect(primary).toContainText('1 / '+expected);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('a failed move to this tab keeps the device task and its checked items after reload',async({page})=>{
  await page.goto('/prepare.html?lang=ko&procedure=extension&current=D-2-2');
  await page.click('#review');
  const passport=page.locator('[id="check-extension.passport"]');
  await passport.check();
  await page.click('.manage summary');
  await page.click('#storage');
  await expect(page.locator('#storage')).toHaveText('이 탭에서만 사용');
  const original=await page.evaluate(()=>{
    const key='visable.preparation.v1';
    const save=Storage.prototype.setItem;
    Storage.prototype.setItem=function(name,value){
      if(name===key+'.tab')throw new DOMException('test','QuotaExceededError');
      return save.call(this,name,value);
    };
    return localStorage.getItem(key);
  });
  await page.click('#storage');
  await expect(page.locator('#notice')).toBeFocused();
  await expect(page.locator('#notice')).toContainText('탭 저장');
  expect(await page.evaluate(()=>localStorage.getItem('visable.preparation.v1'))).toEqual(original);
  await page.reload();
  await expect(page.locator('.meta')).toContainText('기기에 저장됨');
  await expect(passport).toBeChecked();
});
