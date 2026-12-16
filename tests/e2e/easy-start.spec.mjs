// Real DOM, actual route registry. No provider, external application or user data.
import {test,expect} from '@playwright/test';
const open=async(page,lang='ko')=>{
  await page.goto('/index.html?lang='+lang);
  await expect(page.locator('#civicLanding')).toHaveAttribute('data-cs-hydrated',/rendered|reused/);
  // A locale switch can replace the Korean shell while visa data is loading.
  await page.waitForFunction(() => window.VisableCivicSearch && typeof dataReady !== 'undefined' && dataReady);
  if (lang === 'ar') await expect(page.locator('html')).toHaveAttribute('dir','rtl');
  await expect(page.locator('#civicQuery')).not.toBeFocused();
  await page.fill('#civicQuery','F-6');
  await page.press('#civicQuery','Enter');
  const start=page.locator('#statusGuidance [data-guide-start]');
  await expect(start).toBeVisible();
  await start.click();
  await expect(page.locator('#esTitle')).toBeFocused();
};
const choose=async(page,...keys)=>{for(const key of keys)await page.locator('[data-choice="'+key+'"]').click()};
const press=(page,key)=>page.locator('[data-easy="'+key+'"]').click();
const code=async(page,value)=>{
  await page.fill('#es-current',value);
  await page.locator('#esForm button[type=submit]').click();
};
const result=page=>page.locator('#easyStart[data-step="result"]');
const summary=page=>page.locator('.es-given');
const search=async(page,value)=>{
  await page.goto('/index.html');
  await page.waitForSelector('#civicLanding[data-cs-hydrated="reused"]');
  await page.fill('#civicQuery',value);
  await page.press('#civicQuery','Enter');
};
test('A · no codes, offline after loading, address → actual preparation → return',async({page,context})=>{
  await open(page);
  await context.setOffline(true);
  await choose(page,'move');
  await expect(result(page)).toContainText('새 주소');
  await expect(page.locator('#es-current')).toHaveCount(0);
  await context.setOffline(false);
  await result(page).locator('.es-primary').click();
  await expect(page.locator('h1')).toContainText('체류지 변경 신고');
  await page.goBack();
  await expect(summary(page)).toContainText('주소');
  await page.goBack();
  await expect(page.locator('[data-choice="move"]')).toHaveAttribute('aria-pressed','true');
  await press(page,'back');
  // The guide was opened from F-6 results, so back must restore that search.
  await expect(page.locator('#easyStart')).toHaveCount(0);
  await expect(page.locator('#statusGuidance [data-guide-start]')).toBeVisible();
  await expect(page.locator('#statusGuidance')).toContainText('F-6');
});
test('B/E · parent stays unknown, exact variants stay distinct, no stale documents after edit',async({page})=>{
  await open(page);await choose(page,'stay','same');
  await code(page,'E-7-1234');
  await expect(page.locator('#es-current')).toBeFocused();
  await expect(page.locator('#esError')).toContainText('다시 확인');
  await code(page,'e7');
  await expect(summary(page)).toContainText('E-7 · 세부코드 미확인');
  await expect(result(page)).not.toContainText(/E-7-\d/);
  await result(page).locator('.es-primary').click();
  await expect(page.locator('body')).toContainText('E-7');
  await page.goBack();
  await press(page,'back');
  await expect(page.locator('#es-current')).toHaveValue('E-7');
  for(const sub of ['E-7-1','E-7-4']) {
    await code(page,sub);
    await expect(summary(page)).toContainText(sub);
    await expect(summary(page)).not.toContainText('세부코드 미확인');
    await expect(result(page).locator('.es-primary')).toHaveAttribute('href',new RegExp('current='+sub+'$'));
    await press(page,'edit');await choose(page,'stay','same');
    await expect(page.locator('#es-current')).toHaveValue(sub);
  }
  await press(page,'unknown');
  await expect(summary(page)).toContainText('체류자격 모름');
  await expect(summary(page)).not.toContainText('E-7');
  await expect(result(page).locator('.es-primary')).toHaveAttribute('href',/status=unknown/);
  await press(page,'edit');await choose(page,'move');
  await expect(result(page)).not.toContainText(/E-7|체류기간 연장|체류자격 모름/);
  await expect(result(page).locator('.es-primary')).toHaveAttribute('href',/procedure=address/);
});
test('C · everyday job switch asks about work, without deciding change of status',async({page})=>{
  await search(page,'직장을 바꾸려고 해요');
  await expect(page.locator('#esTitle')).toContainText('직장');
  await choose(page,'switch');await press(page,'unknown');
  await expect(summary(page)).toContainText('옮겨요');
  await expect(result(page).locator('blockquote')).toContainText('신고해야');
  await expect(result(page).locator('[href="tel:1345"]')).toBeVisible();
  await expect(page.locator('#easyStart [href*="procedure=change"]')).toHaveCount(0);
  expect(page.url()).not.toContain(encodeURIComponent('직장'));
});
test('D/I · unknown twice, provider and storage unavailable, help instead of a loop',async({page})=>{
  await page.addInitScript(()=>{Storage.prototype.setItem=()=>{throw new DOMException('blocked','QuotaExceededError')}});
  await page.route('**/api/**',r=>r.abort());
  await open(page);await choose(page,'stay','unsure');
  await expect(result(page).locator('blockquote')).toContainText('더 머물');
  await expect(result(page).locator('a[href="tel:1345"]')).toBeVisible();
  await press(page,'reset');await choose(page,'unsure');
  await expect(result(page)).toContainText('어떤 절차');
  await press(page,'ai');
  await expect(result(page).getByRole('alert')).toContainText('직접 질문');
  await expect(result(page).getByRole('alert').getByRole('link')).toHaveAttribute('href',/^ai\.html/);
});
test('F/H · helper + unknown survive language selection and one-time consent handoff',async({page})=>{
  await open(page);
  await page.check('#esOther');
  await choose(page,'work','here');
  await press(page,'unknown');
  await page.locator('#civicLanding [data-cs-lang-open]').click();
  await page.locator('#csLangDialog [data-lang="en"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  await expect(summary(page)).toContainText(/someone|another/i);
  await expect(summary(page)).toContainText(/unknown|don.t know/i);
  await press(page,'ai');
  await expect(page.locator('#wmGuideSummary')).toContainText(/unknown|don.t know/i);
  await expect(page.locator('#wmShareTask')).not.toBeChecked();
  expect(await page.evaluate(()=>sessionStorage.getItem('visable.search-handoff'))).toBeNull();
  await page.locator('#wmGuideEdit').click();
  await expect(summary(page)).toContainText(/unknown|don.t know/i);
});
test('G · direct result and guide round trip preserve a private question and target role',async({page})=>{
  const q='D-2-1에서 E-7-1로 변경';
  await search(page,q);
  await page.locator('#statusGuidance [data-guide-start]').click();
  await choose(page,'stay','change');
  await expect(page.locator('#es-current')).toHaveValue('D-2-1');
  await expect(page.locator('#es-target')).toHaveValue('E-7-1');
  await page.locator('#esForm button[type=submit]').click();
  await expect(summary(page)).toContainText('현재 체류자격 D-2-1');
  await expect(summary(page)).toContainText('희망 체류자격 E-7-1');
  expect(await page.evaluate(()=>JSON.stringify(history.state))).not.toContain(q);
  await press(page,'ai');
  await expect(page.locator('#aiQ')).toHaveValue(q);
  await expect(page.locator('#wmGuideSummary')).toContainText(/D-2-1.*E-7-1/s);
});
test('unmatched results offer local guidance and a real tool',async({page})=>{
  await search(page,'zzz not found 991');
  await page.locator('#statusGuidance [data-guide-start]').click();
  await choose(page,'papers','form');
  await result(page).locator('.es-primary').click();
  await expect(page).toHaveURL(/form-helper\.html/);
  await page.goBack();
  await expect(result(page)).toContainText('접수되지는');
  await press(page,'back');await press(page,'back');await press(page,'back');
  await expect(page.locator('#q')).toHaveValue('zzz not found 991');
});
test('RTL, main landmark, hit targets and reflow',async({page})=>{
  await open(page,'ar');
  await expect(page.locator('html')).toHaveAttribute('dir','rtl');
  const check=async()=>{
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
    await expect(page.getByRole('main')).toHaveCount(1);
    expect(await page.locator('#easyStart :is(button,a,summary):visible').evaluateAll(els=>els.filter(el=>el.offsetWidth<44||el.offsetHeight<44).map(el=>el.textContent))).toEqual([]);
  };
  await check();await choose(page,'stay','same');await check();await code(page,'F-6');await check();
});
test('a corrected search selection replaces the earlier code in the guide',async({page})=>{
  await search(page,'D-2 체류기간 연장');
  await page.locator('#statusGuidance [data-sg-action=edit]').first().click();
  await page.fill('#sgEditedCode','E-7');
  await page.press('#sgEditedCode','Enter');
  await expect(page.locator('#statusGuidance .sg-interp')).toContainText('E-7');
  await page.locator('#statusGuidance [data-guide-start]').click();
  await choose(page,'stay','same');
  await expect(page.locator('#es-current')).toHaveValue('E-7');
  await page.locator('#esForm button[type=submit]').click();
  await expect(summary(page)).toContainText('E-7 · 세부코드 미확인');
  await expect(summary(page)).not.toContainText('D-2');
});

test('unknown in a target picker cannot answer the question about current status',async({page})=>{
  await search(page,'체류자격 변경');
  await page.locator('#statusGuidance [data-sg-dim=__status][data-sg-value=unsure]').first().click();
  await page.locator('#statusGuidance [data-guide-start]').click();
  await choose(page,'stay','change');
  await expect(page.locator('#es-current')).toHaveValue('');
  await expect(page.locator('#es-target')).toHaveValue('');
  await code(page,'F-6');
  await expect(summary(page)).toContainText('현재 체류자격 F-6');
  await expect(summary(page)).not.toContainText('현재 체류자격 모름');
});

test('an unknown current status from extension search is not asked again',async({page})=>{
  await search(page,'체류기간 연장');
  await page.locator('#statusGuidance [data-sg-value=study]').click();
  await page.locator('#statusGuidance [data-sg-dim=__status2][data-sg-value=unsure]').click();
  await page.locator('#statusGuidance [data-guide-start]').click();
  await choose(page,'stay','same');
  await expect(summary(page)).toContainText('현재 체류자격 모름');
  await expect(page.locator('#es-current')).toHaveCount(0);
  await press(page,'edit');await choose(page,'stay','same');
  await code(page,'E-7-1');
  await expect(summary(page)).toContainText('E-7-1');
  await expect(summary(page)).not.toContainText('모름');
});
