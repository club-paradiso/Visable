import { test, expect } from '@playwright/test';

test.beforeEach(async ({page}) => {
  await page.route('https://**', route=>route.abort());
  await page.route('**/api/**', route=>route.abort());
});

async function search(page,query) {
  await page.goto('/index.html?lang=ko');
  await page.fill('#civicQuery',query);
  await page.press('#civicQuery','Enter');
  const guide=page.locator('#statusGuidance[data-sg-kind]');
  await expect(guide).toBeVisible();
  return guide;
}
async function fits(page) {
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
}

test('a status left unknown is distinct from a blank task and never produces a personal list',async({page})=>{
  const sg=await search(page,'체류기간 연장');
  await sg.locator('[data-sg-value=study]').click();
  await sg.locator('[data-sg-dim=__status2][data-sg-value=unsure]').click();
  await expect(sg.locator('.sg-question,.sg-doc-group-required')).toHaveCount(0);
  await expect(sg.locator('.sg-scope-help')).toContainText('필요한 서류는 무엇인가요');
  await fits(page);
  await sg.locator('.sg-scope-help a[href^="prepare.html"]').click();
  await expect(page.locator('#current')).toHaveValue('unknown');
  await expect(page.locator('#target')).toHaveValue('');
  await expect(page.locator('#checklist input')).toHaveCount(0);
  await expect(page.locator('#conditions .scope-note')).toContainText('1345');
  await page.selectOption('#language','ar');
  await expect(page.locator('#conditions .scope-note')).toContainText('المستندات');
  await page.reload();
  await expect(page.locator('#current')).toHaveValue('unknown');
  await fits(page);
  await page.click('#new');
  await page.click('#pick-extension');
  await expect(page.locator('#current')).toHaveValue('');
  await page.locator('button.task').last().click();
  await expect(page.locator('#current')).toHaveValue('unknown');
  await page.selectOption('#current','E-7');
  await expect(page.locator('#current')).toHaveValue('E-7');
  await expect(page.locator('#checklist input')).not.toHaveCount(0);
  await page.selectOption('#current','F-6');
  await expect(page.locator('#checklist input')).toHaveCount(0);
  await expect(page.locator('#conditions .conditions')).not.toContainText('General E-7 guidance');
  await expect(page.locator('#sources')).not.toContainText('E-7');
});

test('parent code displays distinct scenarios, including siblings of special parent rows',async({page})=>{
  await page.goto('/immigration-checklists.html?procedure=extension&code=E-7');
  const choices=page.locator('#scenario-selection-grid .scenario-choice-card');
  await expect(page.locator('#guided-step-3')).toBeVisible();
  await expect(page.locator('#guided-step-4')).toBeHidden();
  await expect(page.locator('#scenario-selection-grid')).toContainText('E-7-1');
  await expect(page.locator('#scenario-selection-grid')).toContainText('E-7-4');
  await expect(page.locator('#scenario-selection-grid')).toContainText('외국법자문');
  await expect(choices.locator('p')).toHaveCount(0);
  await fits(page);
  await page.click('#scenario-unsure');
  await expect(page.locator('#checklist-continue')).toHaveAttribute('href',/current=E-7&/);
  await page.selectOption('#lang-select','en');
  await expect(page.locator('#checklist-continue')).toHaveAttribute('href',/current=E-7&lang=en/);
  await page.click('#switch-to-picker-btn');
  await expect(page.locator('#status-picker-input')).toHaveValue('E-7');
  await fits(page);
  await page.fill('#status-picker-input','D-1');
  await expect(page.locator('#status-candidate-grid')).not.toContainText('D-10');
  await page.fill('#status-picker-input','F-6');
  await page.locator('#status-candidate-grid button').first().click();
  await expect(page.locator('#step-3-code-pill')).toHaveText('F-6');
  await expect(page.locator('#scenario-selection-grid')).not.toContainText('E-7');
  await choices.filter({hasText:'F-6-2'}).first().click();
  await expect(page.locator('#summary-code-tag')).toContainText('F-6-2');
  await page.click('#step-4-back');
  await expect(page.locator('#baseline-docs-list input')).toHaveCount(0);
  await expect(page.locator('#step-3-code-pill')).toHaveText('F-6');
});

test('correcting an earlier answer clears the phase, candidate and old documents',async({page})=>{
  const sg=await search(page,'F-6 연장');
  await sg.locator('[data-sg-value=spouse]').click();
  await sg.locator('[data-sg-value=normal]').click();
  await expect(sg.locator('#sgAnswerTitle')).toContainText('F-6-1');
  await sg.locator('[data-sg-action=reopen][data-sg-dim=subtype]').click();
  await sg.locator('[data-sg-value=childcare]').click();
  await expect(sg.locator('.sg-question[data-sg-dim=f62_phase]')).toBeVisible();
  await expect(sg.locator('.sg-doc-group-required')).toHaveCount(0);
  await sg.locator('[data-sg-value=normal]').click();
  await expect(sg.locator('#sgAnswerTitle')).toContainText('F-6-2');
  await sg.locator('[data-sg-action=reopen][data-sg-dim=subtype]').click();
  await sg.locator('[data-sg-value=spouse]').click();
  await expect(sg.locator('.sg-question[data-sg-dim=f61_phase]')).toBeVisible();
  await expect(sg.locator('.sg-doc-group-required')).toHaveCount(0);
});

test('natural-language aliases remain possible matches and free text is not a storage key', async({page})=>{
  const sg=await search(page,'어학연수 연장 SYNTHETIC_SCOPE');
  await expect(sg.locator('.sg-question')).toContainText('후보');
  await expect(sg.locator('.sg-doc-group-required')).toHaveCount(0);
  await sg.locator('[data-sg-value=unsure]').first().click();
  await expect(sg.locator('.sg-scope-help')).toBeVisible();
  await expect(sg.locator('.sg-question')).toHaveCount(0);
  expect(await page.evaluate(()=>Object.keys(sessionStorage).join(';'))).not.toContain('SYNTHETIC_SCOPE');
  await page.reload();
  await expect(sg.locator('.sg-scope-help')).toBeVisible();
  await sg.locator('[data-sg-action=ask-status]').click();
  await expect(sg.locator('.sg-question')).toBeVisible();
});

test('a keyboard user can switch to help, recover the picker and open later results',async({page})=>{
  await page.goto('/immigration-checklists.html?procedure=extension');
  const tabs=page.locator('#subtab-know');
  await tabs.press('ArrowRight');
  await expect(page.locator('#subtab-dont-know')).toBeFocused();
  await expect(page.locator('#checklist-continue')).toHaveAttribute('href', /status=unknown/);
  await page.locator('#subtab-dont-know').press('Home');
  await expect(tabs).toBeFocused();
  const list=page.locator('#status-candidate-grid');
  const before=await list.locator('.candidate-item-btn').count();
  await list.getByRole('button',{name:/더 보기/}).press('Enter');
  const firstNew=list.locator('.candidate-item-btn').nth(before);
  await expect(firstNew).toBeFocused();
  const code=await firstNew.locator('.code-pill').textContent();
  await firstNew.press('Enter');
  await expect(page.locator('#step-3-code-pill:visible, #summary-code-tag:visible')).toContainText(code);
  await fits(page);
});
