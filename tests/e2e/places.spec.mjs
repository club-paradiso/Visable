import { test, expect } from '@playwright/test';
import { districtHint, districtMatches, telephone } from '../../assets/js/area-lookup.js';
import { JUR_DB } from '../../src/features/jurisdiction-data.js';

test.beforeEach(async ({page})=>{
  await page.route('https://**',route=>route.abort());
  await page.route('**/api/**',route=>route.abort());
});

test('every district has a searchable Latin alias and ambiguous regions remain choices',()=>{
  for(const [province,table] of Object.entries(JUR_DB)) {
    for(const district of Object.keys(table)) {
      const hint=districtHint(district);
      expect(hint).toMatch(/^[A-Za-z]+-(si|gun|gu)$/);
      expect(districtMatches(JUR_DB,hint)).toContainEqual(expect.objectContaining({province,district}));
    }
  }
  expect(districtMatches(JUR_DB,'강서구')).toHaveLength(2);
  expect(districtMatches(JUR_DB,'Gangseo-gu')).toHaveLength(2);
  expect(districtMatches(JUR_DB,'Seoul Mapo-gu')).toMatchObject([{province:'서울특별시',district:'마포구'}]);
  expect(telephone('000-0000-0000~8')).toEqual('00000000000');
  expect(telephone('0000-0000 / 0000-0000')).toBe('');
  expect(telephone('123')).toBe('');
});

test('office search needs a deliberate choice, resets on edit and opens the visit guide',async({page})=>{
  await page.goto('/index.html?lang=en#prepare-office');
  const area=page.locator('#jurArea');
  const choices=page.locator('#jurAreas button');
  const name=page.locator('#jurOfficeName');
  await area.fill('Gangseo-gu');
  await expect(choices).toHaveCount(2);
  await expect(name).toBeHidden();
  await area.press('Enter');
  await expect(choices.first()).toBeFocused();
  await choices.filter({hasText:'Busan'}).click();
  await expect(name).toContainText('부산');
  await expect(page.locator('#jurServiceLocations .jur-service-location')).toHaveCount(2);
  await expect(area).toHaveValue('');
  await area.fill('no-such-area');
  await expect(name).toBeHidden();
  await expect(page.locator('#jurAreaCount')).toContainText('No match');
  await area.fill('Mapo-gu');
  await choices.first().click();
  await expect(name).toBeVisible();
  await page.click('#jurVisit');
  await expect(page.locator('#jurisdictionModalOverlay')).toBeHidden();
  await expect(page.locator('#hikoreaGuideOverlay')).toBeVisible();
  expect(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage,location.href]))).not.toMatch(/Mapo-gu|Gangseo-gu|no-such-area/);
});

test('agent region, area shortcut and keyword agree, search stays local and clear restores the prompt',async({page})=>{
  await page.goto('/index.html#agencies');
  const query=page.locator('#agentFinderKeyword');
  await query.fill('gangnam-gu seoul');
  await expect(page.locator('#agentFinderList li')).toHaveCount(12);
  await expect(page.locator('#agentFinderList li').first()).toContainText('강남구');
  await query.press('Enter');
  await expect(page.locator('#agentFinderList h3').first()).toBeFocused();
  await page.click('#agentFinderShowMore');
  await expect(page.locator('#agentFinderList h3').nth(12)).toBeFocused();
  await page.selectOption('#agentFinderRegion','제주특별자치도');
  await expect(page.locator('#agentFinderEmpty')).toBeVisible();
  await page.click('.vs-region-picker summary');
  await expect(page.locator('#jejuRegionFilter [data-region="제주특별자치도"]')).toHaveAttribute('aria-pressed','true');
  await page.click('#agentFinderClear');
  await expect(query).toHaveValue('');
  await expect(page.locator('#agentFinderPrompt')).toBeVisible();
  await expect(page.locator('#agentFinderList li')).toHaveCount(0);
  expect(page.url()).not.toContain('gangnam');
});

test('the medical register recovers from invalid data, offers all regions and never invents test availability',async({page})=>{
  await page.route('**/designated_medical_institutions_*.json',route=>route.fulfill({json:{regions:[],institutions:[{}]}}),{times:1});
  await page.goto('/index.html?lang=en#designated-hospitals');
  await expect(page.locator('#medFinderError')).toBeVisible();
  await page.click('#medFinderRetry');
  await expect(page.locator('#medFinderRegion option')).toHaveCount(17);
  await page.selectOption('#medFinderRegion','경북');
  const count=page.locator('#medFinderCount');
  await expect(page.locator('#medFinderList li')).toHaveCount(20);
  const total=await count.innerText();
  await page.selectOption('#medPurpose','e2');
  await expect(page.locator('#medFinderE2UpdateText')).toBeVisible();
  await expect(page.locator('#medReminder')).toContainText('does not list');
  await expect(page.locator('#medFinderList li').first()).toContainText('KET');
  await expect(count).toHaveText(total);
  await page.selectOption('#medPurpose','health');
  await expect(page.locator('#medFinderList li').first()).not.toContainText('KET');
  await expect(count).toHaveText(total);
  await page.click('#medFinderClear');
  await page.fill('#medFinderKeyword','jeju');
  const first=page.locator('#medFinderList li').first();
  await expect(first).toContainText('제주');
  await expect(first.locator('a[href^="tel:"]')).toHaveAttribute('href',/^tel:[0-9]{8,12}$/);
  await first.locator('summary').click();
  await expect(first.locator('details')).toContainText('2026-11-02');
  await page.fill('#medFinderKeyword','not a real place');
  await expect(page.locator('#medFinderEmpty')).toBeVisible();
  expect(new URL(page.url()).searchParams.get('q')).toBeNull();
});

test('agency register keeps filtering and keyboard suggestions in sync across locale changes and views',async({page})=>{
  await page.goto('/agency-directory/index.html?lang=en');
  await expect(page.locator('#su')).toHaveText('3,964');
  await expect(page.locator('#sr')).toHaveText('3,967');
  await expect(page.locator('.vs-service-nav [aria-current]')).toHaveAttribute('href','../index.html?lang=en#tools');
  const input=page.locator('#q');
  await page.selectOption('#prov','서울특별시');
  await input.fill('mapo-gu');
  await expect(input).toHaveAttribute('aria-expanded','true');
  await expect(page.locator('#agency-option-0')).toContainText('마포구');
  await input.press('ArrowDown');
  await expect(input).toHaveAttribute('aria-activedescendant','agency-option-0');
  await input.press('Escape');
  await expect(input).toHaveAttribute('aria-expanded','false');
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(page.locator('#list')).toBeFocused();
  const choice=await input.inputValue();
  await page.selectOption('#locale','ar');
  await expect(page.locator('html')).toHaveAttribute('dir','rtl');
  await expect(input).toHaveValue(choice);
  await expect(page.locator('#list')).toContainText(choice);
  await expect(page.locator('#prov')).toHaveValue('서울특별시');
  expect(new URL(page.url()).searchParams.has('q')).toBe(false);
  await page.click('#reset');
  await page.click('.directory-sort summary');
  await page.selectOption('#sort','addr');
  await page.click('#dup');
  await expect(page.locator('#dup')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#meta')).toContainText('3,967');
  await page.click('#gridv');
  await expect(page.locator('#gridv')).toHaveAttribute('aria-pressed','true');
  await page.click('#more');
  await expect(page.locator('.card h3').nth(40)).toBeFocused();
  await input.fill('<script>alert(1)</script>');
  await expect(page.locator('#empty')).toBeVisible();
  await expect(page.locator('#active script')).toHaveCount(0);
  await expect(page.locator('#csv')).toBeDisabled();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});

test('a browser without gzip streams can retry the same registry edition and still use field mode',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(window,'DecompressionStream',{value:undefined}));
  await page.route('**/agent_registry_*.json',route=>route.fulfill({status:503}),{times:1});
  await page.goto('/agency-directory/index.html?mode=field&lang=en&q=legacy-text&c=not-a-district');
  expect(page.url()).not.toContain('legacy-text');
  await expect(page.locator('#loading button')).toBeVisible();
  await expect(page.locator('#q')).toBeDisabled();
  await page.click('#loading button');
  await expect(page.locator('#q')).toBeEnabled();
  await expect(page.locator('#sr')).toHaveText('3,967');
  await expect(page.locator('#su')).toHaveText('3,964');
  await expect(page.locator('#csv')).toBeHidden();
  await expect(page.locator('#q')).toHaveValue('legacy-text');
  await page.fill('#q','Jeju');
  await expect(page.locator('#list h3').first()).toBeVisible();
  expect(page.url()).not.toContain('not-a-district');
});
