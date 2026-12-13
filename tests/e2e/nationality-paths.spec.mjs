import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
const pathSource=JSON.parse(readFileSync(new URL('../../data/nationality_paths.json',import.meta.url),'utf8')).paths;

async function next(page,choice,name='pathfinder') {
  const body=page.locator('#'+name+'Body');
  const option=choice ? body.locator('input[value="'+choice+'"]') : body.locator('input[type="radio"]').first();
  await option.check();
  await page.locator('#'+name+'Foot button.primary').click();
}
async function open(page) {
  await page.goto('/new-home.html?lang=en');
  await page.locator('.nh-hero [data-action=open-pathfinder]').click();
}
test('application submitted is not approval, editing a reply invalidates the next branch', async({page})=>{
  await open(page);
  await next(page,'applied');
  await next(page,'waiting');
  await next(page,'progress');
  const wizard=page.locator('#pathfinderBody');
  await expect(wizard.locator('[data-path=after]')).toHaveCount(0);
  await expect(wizard.locator('.nh-src-chip[href*="hikorea.go.kr"]').first()).toBeVisible();
  const foot=page.locator('#pathfinderFoot');
  for(const step of ['examNotice','supplement','afterApproval']){
    await foot.locator('button').first().click();
    await expect(wizard.locator('input[value=progress]')).toBeChecked();
    await foot.locator('button').first().click();
    await next(page,step);
    await expect(foot.locator('.primary')).toBeDisabled();
    await next(page,'progress');
    await expect(wizard.locator('[data-path=after]')).toHaveCount(step==='afterApproval'?1:0);
    await expect(wizard.locator('a[href="nationality-interview-hub.html#interview"]')).toHaveCount(step==='examNotice'?1:0);
  }
  await expect(foot.locator('a')).toHaveAttribute('href','ai.html?domain=nationality');
  expect(await page.evaluate(()=>JSON.stringify([location.href,history.state,sessionStorage,localStorage]))).not.toMatch(/pf_start|pf_situation|examNotice|afterApproval/);
  await page.goBack();
  await expect(page.locator('#pathfinderModal')).toBeHidden();
  await expect(wizard.locator('input')).toHaveCount(0);
  await expect(page.locator('.nh-hero [data-action=open-pathfinder]')).toBeFocused();
});
test('the eight choices stay in the sheet and the review count is about reading',async({page})=>{
  await page.goto('/new-home.html');
  await page.locator('.nh-hero [data-action=open-readiness]').click();
  for(let step=1;step<=8;step++){
    await expect(page.locator('#readinessBody [role=progressbar]')).toHaveAttribute('aria-valuenow',String(step));
    await next(page,null,'readiness');
  }
  const route=page.locator('#readinessBody [data-path=general]');
  await route.locator('.nh-path-head').click();
  await expect(route.locator('output')).toContainText('0 / 5');
  await route.locator('input').first().check();
  await expect(route.locator('output')).toContainText('1 / 5');
  await page.locator('#readinessFoot button').first().click();
  await expect(page.locator('#readinessBody [role=progressbar]')).toHaveAttribute('aria-valuenow','8');
  await expect(page.locator('#readinessBody input').first()).toBeChecked();
  await page.locator('#readinessFoot .primary').click();
  await route.locator('.nh-path-head').click();
  await expect(route.locator('output')).toContainText('1 / 5');
  expect(await page.evaluate(()=>JSON.stringify([location.href,history.state,sessionStorage,localStorage]))).not.toMatch(/r_spouse|r_risk|r_residence|intact|absence|evidence.general/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#readinessBody').locator('input')).toHaveCount(0);
});
test('after approval marks start blank, survive a language switch, and can be cleared',async({page})=>{
  await page.goto('/new-home.html?lang=en#after');
  const items=page.locator('#afterList input');
  const status=page.locator('#nhAfterProgress output');
  await expect(items).toHaveCount(11);
  await expect(status).toHaveText('Reviewed 0 / 11');
  await items.last().check();
  await page.locator('#langBtn').click();
  await page.locator('#nhLangMenu [data-lang=vi]').click();
  await expect(page.locator('html')).toHaveAttribute('lang','vi');
  await expect(page.locator('#nhLangNote')).toContainText('tiếng Hàn');
  await expect(status).toHaveText('Đã đọc 1 / 11');
  await expect(items.last()).toBeChecked();
  await page.locator('#nhAfterProgress button').click();
  await expect(status).toHaveText('Đã đọc 0 / 11');
  await items.first().check();
  await page.reload();
  await expect(status).toHaveText('Đã đọc 0 / 11');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
});
test('all ten evidence groups are reachable from the hub without answering a questionnaire',async({page})=>{
  await page.goto('/new-home.html#hub');
  const dialogs=page.locator('.nh-hub-item');
  await expect(dialogs).toHaveCount(16);
  const paths=new Set();
  for (const selector of ['naturalization-general','naturalization-simplified','naturalization-special','restoration',
    'determination','dual','loss','renunciation','gazette']) {
    await page.locator('.nh-hub-item[data-id="'+selector+'"]').click();
    const cards=page.locator('#detailBody .nh-path-card');
    for (const card of await cards.all()) {
      await card.locator('.nh-path-head').click();
      const id=await card.getAttribute('data-path');
      paths.add(id);
      const language=await page.locator('html').getAttribute('lang');
      const source=pathSource.find(p=>p.id===id);
      const notes=card.locator('.nh-case-notes');
      await expect(notes).toBeVisible();
      await expect(notes.locator('li')).toHaveText(source.riskFlags[language]);
      await expect(notes.locator('input,button')).toHaveCount(0);
      await expect(card.locator('.nh-evidence input')).toHaveCount(source.requiredEvidenceGroups[language].length);
      await expect(card.locator('input').first()).toBeVisible();
      await expect(card.locator('.nh-src-chip').first()).toHaveAttribute('href',/^https:\/\//);
      await expect(card.locator('.nh-path-caution')).toBeVisible();
    }
    if (selector==='restoration') {
      await page.locator('#detailFoot [data-library]').click();
      await expect(page.locator('dialog.vs-library')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('dialog.vs-library')).toBeHidden();
      await expect(page.locator('#detailModal')).toBeVisible();
    }
    await page.keyboard.press('Escape');
    await expect(page.locator('#detailModal')).toBeHidden();
    await expect.poll(()=>page.evaluate(()=>!!history.state?.nhSheet)).toBe(false);
  }
  expect(paths.size).toBe(10);
});
test('past scheduled source flags are dated and never become eligibility rules',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-02T15:00:00Z'));
  await page.goto('/new-home.html?lang=en#sources');
  const record=page.locator('.nh-source-card').filter({has:page.locator('a[href*="lsiSeq=286415"]')});
  await expect(record.locator('.nh-source-flag')).toContainText('Check the current law');
  await expect(record.locator('q')).toContainText('Future effective date');
  await expect(record).toContainText('2026-06-28');
  await page.clock.setFixedTime(new Date('2026-12-02T14:59:59Z'));
  await page.reload();
  await expect(record.locator('.nh-source-flag')).toContainText('Future effective date');
});
test('a malformed source blocks the wizard and offers a clean retry',async({page})=>{
  await page.route('**/data/nationality_sources.json',r=>r.fulfill({json:{sources:[{sourceId:'bad',url:'about:blank'}]}}),{times:1});
  await page.goto('/new-home.html?lang=en');
  await expect(page.locator('#nhRetry')).toBeVisible();
  await expect(page.locator('[data-action=open-readiness]')).toHaveCount(0);
  await page.locator('#nhRetry').click();
  await expect(page.locator('.nh-hero [data-action=open-readiness]')).toBeEnabled();
});
