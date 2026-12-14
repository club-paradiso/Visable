import { test, expect } from '@playwright/test';

const jobs = '#jcJobResults';
const sectors = '#jcIndResults';
const api = '**/api/employment/interpret';
const source = '**/data/jobcode_master.json';

async function open(page) {
  await page.goto('/index.html#job-codes');
  const input = page.locator('#jcSearchInput');
  await expect(input).toBeVisible();
  return async (value) => {
    await input.fill(value);
    await input.press('Enter');
    await expect(page.locator('#jcResults')).not.toHaveAttribute('aria-busy', 'true');
  };
}

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (route) => route.abort());
  await page.route('**/api/**', (route) => route.abort());
});

test('exact KSCO and KSIC have independent codes, children, leading zeros and no interpreter calls', async ({
  page,
}) => {
  let calls = 0;
  await page.route(api, (r) => {
    calls++;
    return r.abort();
  });
  const find = await open(page);
  await find('２２２４');
  await expect(page.locator(jobs + ' .jc2-card')).toHaveCount(1);
  await expect(page.locator(jobs)).toContainText('웹 개발자');
  await expect(page.locator(sectors + ' .jc2-card')).toHaveCount(1);
  await expect(page.locator(sectors + ' .jc2-card-name')).toContainText('기계장비');
  await expect(page.locator('#jcResults .jc2-conf')).toHaveCount(0);
  await expect(page.locator('#jcCopyBtn')).toBeDisabled();
  const positions = await page.evaluate(() =>
    ['.jc2-search-wrap', '.jc2-ai-btn', '#jcSearchStatus', '#jcResults'].map((selector) => {
      const rect = document.querySelector(selector).getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right };
    }),
  );
  // The result toolbar stacks on phones and uses a two-column grid at 700px.
  const [input, button, status, results] = positions;
  if (page.viewportSize().width >= 700) {
    expect(button.left).toBeGreaterThanOrEqual(input.right);
    expect(Math.abs(button.top + button.bottom - input.top - input.bottom)).toBeLessThanOrEqual(2);
  } else {
    expect(button.top).toBeGreaterThanOrEqual(input.bottom - 1);
  }
  expect(status.top).toBeGreaterThanOrEqual(Math.max(input.bottom, button.bottom) - 1);
  expect(results.top).toBeGreaterThanOrEqual(status.bottom - 1);
  await page.locator('.jc-code-children summary').click();
  await page.locator('.jc-code-children button').first().click();
  await expect(page.locator('#jcSearchInput')).toHaveValue('KSIC 22241');
  await expect(page.locator(sectors + ' .jc2-card')).toHaveAttribute('data-code', '22241');
  await expect(page.locator(jobs)).toBeHidden();
  await find('KSCO8 2224');
  await expect(page.locator(sectors)).toBeHidden();
  await expect(page.locator(jobs + ' .jc2-card')).toHaveAttribute('data-code', '2224');
  await find('KSIC11 56221');
  await expect(page.locator(sectors + ' .jc2-card')).toHaveAttribute('data-code', '56221');
  await find('KSIC 01');
  await expect(page.locator(sectors + ' .jc2-card')).toHaveAttribute('data-code', '01');
  await find('KSCO A011');
  await expect(page.locator(jobs + ' .jc2-card')).toHaveAttribute('data-code', 'A011');
  await find('KSIC C');
  await expect(page.locator(sectors + ' .jc2-card')).toHaveAttribute('data-code', 'C');
  await find('직종코드 56221');
  await expect(page.locator('#jcResults .jc2-card')).toHaveCount(0);
  await expect(page.locator('#jcSearchStatus')).toContainText('KSCO');
  await expect(page.locator('#jcE7Guide')).toHaveAttribute('href', /e7-guide.html/);
  expect(calls).toBe(0);
});

test('sparse company descriptions and personal data do not produce suggestions or network requests', async ({
  page,
}) => {
  let calls = 0;
  await page.route(api, (r) => {
    calls++;
    return r.abort();
  });
  const find = await open(page);
  for (const value of [
    '',
    '회사에서 일해요',
    'I work at a company',
    'user@example.invalid',
    '000000-0000000',
    '010 0000 0000',
  ]) {
    await find(value);
    await expect(page.locator('#jcSearchInput')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#jcSearchStatus')).toBeVisible();
    await expect(page.locator('#jcResults .jc2-card:visible')).toHaveCount(0);
  }
  await page.locator('#jcLocal').check();
  await find('병원에서 전산 시스템을 관리해요. 간호사는 아니에요');
  await expect(page.locator(jobs + ' .jc2-card').first()).toContainText('정보 시스템 운영자');
  await expect(page.locator('#jcCopyBtn')).toBeDisabled();
  await page.locator('#jcSearchInput').fill('용접');
  await expect(page.locator('#jcLocal')).toBeChecked();
  await page.evaluate(() => window.applyLanguage('en'));
  await expect(page.locator('#jcSearchInput')).toHaveValue('용접');
  await expect(page.locator('.jc-consent label')).toContainText('device');
  await find('용접');
  await expect(page.locator(sectors + ' .jc2-card')).toHaveCount(1);
  expect(calls).toBe(0);
  await page.locator('[data-action=close-jobcode-modal]').click();
  await expect(page.locator('#jcSearchInput')).toHaveValue('');
  await expect(page.locator('#jcResults .jc2-card')).toHaveCount(0);
  expect(
    await page.evaluate(() => JSON.stringify([location.href, localStorage, sessionStorage])),
  ).not.toMatch(/example.invalid|용접|간호사/);
});

test('code lookup retries a missing classification table without changing the query', async ({ page }) => {
  const fail = (r) => r.fulfill({ status: 503, body: 'internal test failure' });
  await page.route(source, fail);
  const find = await open(page);
  await expect(page.locator('#jcRetry')).toBeVisible();
  await find('KSIC 56221');
  await expect(page.locator('#jcRetry')).toBeVisible();
  await expect(page.locator('#jobCodeModalOverlay')).not.toContainText(/HTTP|internal test failure|\.json/);
  await page.unroute(source, fail);
  await page.locator('#jcRetry').click();
  await expect(page.locator(sectors + ' .jc2-card')).toContainText('커피 전문점');
  await expect(page.locator('#jcSearchInput')).toHaveValue('KSIC 56221');
  await expect(page.locator('#jcRetry')).toBeHidden();
});

test('editing a job cancels a pending response and keeps the new selection', async ({ page }) => {
  let release;
  const wait = new Promise((resolve) => {
    release = resolve;
  });
  let calls = 0;
  await page.route(api, async (r) => {
    calls++;
    await wait;
    await r.fulfill({ json: { status: 'ok', extraction: { role: '음료 제조' } } }).catch(() => {});
  });
  const find = await open(page);
  const input = page.locator('#jcSearchInput');
  await input.fill('카페에서 음료를 만들어요');
  await input.press('Enter');
  await expect.poll(() => calls).toBe(1);
  await input.press('Enter');
  await find('KSCO 2224');
  release();
  await page.locator(jobs + ' .jc2-select').click();
  await expect(page.locator('#jcSelOcc')).toContainText('웹 개발자');
  await expect(page.locator('#jcCopyBtn')).toBeDisabled();
  expect(calls).toBe(1);
});

test('literal titles stay on this device, before any optional question or inferred match', async ({ page }) => {
  let calls = 0;
  await page.route(api, (r) => {
    calls++;
    return r.abort();
  });
  const find = await open(page);
  await find('웹개발자');
  await expect(page.locator('#jcSearchStatus')).toContainText('명칭');
  const results = page.locator('#jcResults');
  await expect(results.locator('.jc2-card')).toHaveCount(1);
  await expect(page.locator(jobs + ' .jc2-card')).toHaveAttribute('data-code', '2224');
  await expect(results.locator('.jc2-conf')).toHaveCount(0);
  await expect(page.locator('#jcRefine')).toBeHidden();
  await expect(page.locator('#jcTitleQuestion summary')).toBeVisible();
  await page.locator('#jcTitleQuestion summary').click();
  await expect(page.locator('#jcRefine')).toBeVisible();
  await page.locator('[data-jc-dunno]').click();
  await expect(page.locator('#jcTitleQuestion')).toBeHidden();
  await expect(page.locator('#jcCopyBtn')).toBeDisabled();
  await find('간호사');
  await expect(page.locator(jobs + ' .jc2-card')).toHaveAttribute('data-code', '2440');
  await find('WEB DEVELOPERS');
  await expect(page.locator(jobs + ' .jc2-card')).toHaveAttribute('data-code', '2224');
  await find('직원훈련기관');
  await expect(page.locator(sectors + ' .jc2-card')).toHaveAttribute('data-code', '85650');
  await expect(page.locator(jobs + ' .jc2-card')).toHaveCount(0);
  await find('제조업');
  await expect(page.locator(sectors + ' .jc2-card')).toHaveAttribute('data-code', 'C');
  await expect(page.locator(sectors + ' .jc-code-children')).toBeVisible();
  await find('부동산업');
  await expect(page.locator(sectors + ' .jc2-card')).toHaveAttribute('data-code', '68');
  await find('가수 및 성악가');
  await expect(page.locator('[data-jc-special=arts_entertainment]')).toBeVisible();
  await expect(page.locator('#jcCopyBtn')).toBeDisabled();
  expect(calls).toBe(0);
  // Editing the title into a sentence must restore the normal follow-up.
  await page.locator('#jcSearchInput').fill('웹 개발자로 일해요');
  await page.locator('#jcLocal').check();
  await find('웹 개발자로 일해요');
  await expect(page.locator('#jcTitleQuestion')).toBeHidden();
  await expect(page.locator('#jcRefine')).toBeVisible();
});

test('two independent searches share only a choice explicitly kept in this open tool', async ({ page }) => {
  const sent = [];
  await page.route(api, (r) => {
    sent.push(r.request().postDataJSON());
    return r.abort();
  });
  const find = await open(page);
  const input = page.locator('#jcSearchInput');
  const keep = page.locator('#jcKeep');
  const reset = page.locator('#jcRestart');
  const copy = page.locator('#jcCopyBtn');
  const pair = page.locator('#jcPair');
  // A new search normally clears a previous choice.
  await find('KSCO 2224');
  await page.locator(jobs + ' .jc2-select').click();
  await expect(keep).toBeFocused();
  await find('KSIC 56221');
  await expect(pair).toBeHidden();
  await expect(copy).toBeDisabled();
  await page.locator(sectors + ' .jc2-select').click();
  await expect(keep).toBeFocused();
  await keep.press('Enter');
  await expect(input).toHaveValue('');
  await expect(input).toBeFocused();
  await expect(keep).toBeHidden();
  await expect(pair).toContainText('56221');
  await expect(page.locator('#jcFilterOcc')).toHaveAttribute('aria-selected', 'true');
  await page.evaluate(() => window.applyLanguage('en'));
  await expect(page.locator('#jcPairPrompt')).toBeVisible();
  await expect(page.locator('#jcPairPrompt')).toContainText(/occupation code/);
  await expect(input).toHaveAccessibleDescription(/occupation code/);
  await expect(reset).toContainText('start over');
  await find('I make drinks');
  await expect.poll(() => sent.length).toBe(1);
  expect(JSON.stringify(sent)).not.toMatch(/56221|커피/);
  await expect(copy).toBeDisabled();
  await find('KSCO 2224');
  await page.locator(jobs + ' .jc2-select').click();
  await expect(page.locator('#jcSelOcc')).toContainText('2224');
  await expect(page.locator('#jcSelInd')).toContainText('56221');
  await expect(copy).toBeEnabled();
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (s) => { window.copiedJobCodes = s; } } });
  });
  await copy.click();
  await expect.poll(() => page.evaluate(() => window.copiedJobCodes)).toContain('2224 웹 개발자');
  expect(await page.evaluate(() => window.copiedJobCodes)).toContain('56221 커피 전문점');
  await reset.click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('');
  await expect(pair).toBeHidden();
  await expect(copy).toBeDisabled();
  await find('웹 개발자');
  await page.locator(jobs + ' .jc2-select').click();
  await keep.click();
  await expect(page.locator('#jcFilterInd')).toHaveAttribute('aria-selected', 'true');
  await find('커피 전문점');
  await page.locator(sectors + ' .jc2-select').click();
  await expect(copy).toBeEnabled();
  // The operating system might return a denial after the tool is closed.
  await page.evaluate(() => {
    window.jobFallbacks = 0;
    document.execCommand = () => { window.jobFallbacks++; return false; };
    window.prompt = () => { window.jobFallbacks++; return null; };
    navigator.clipboard.writeText = () => new Promise((resolve, reject) => {
      window.denyJobCopy = () => reject(new Error('denied'));
    });
  });
  await copy.click();
  await page.locator('[data-action=close-jobcode-modal]').click();
  await page.evaluate(() => window.denyJobCopy());
  expect(await page.evaluate(() => window.jobFallbacks)).toBe(0);
  await expect(pair).toBeHidden();
  await expect(page.locator('#jcPairName')).toBeEmpty();
  await expect(input).toHaveValue('');
  expect(await page.evaluate(() => JSON.stringify([location.href, localStorage, sessionStorage])))
    .not.toMatch(/56221|커피 전문점|I make drinks|웹 개발자/);
});

// Works with direct ES modules and with Vite's hashed lazy chunks.
const analyzer = /\/employment_code_analyzer(?:-[a-zA-Z0-9_-]+)?\.m?js(?:\?.*)?$/;
const checklist = /\/employment_checklist(?:-[a-zA-Z0-9_-]+)?\.m?js(?:\?.*)?$/;

test('the directory does not download the job modules and early input waits for a single local title check', async ({
  page,
}) => {
  const requests = [];
  const calls = [];
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  page.on('request', (r) => {
    if (analyzer.test(r.url()) || checklist.test(r.url()) || r.url().endsWith('/jobcode_master.json')) {
      requests.push(r.url());
    }
  });
  await page.route(api, (r) => {
    calls.push(r.request().url());
    return r.abort();
  });
  await page.route(analyzer, async (route) => {
    await held;
    await route.continue();
  });
  try {
    await page.goto('/index.html?lang=ko#tools');
    const jobsTool = page.locator('#csTools [data-tool-id="jobs"]:visible').first();
    await expect(jobsTool).toBeVisible();
    expect(requests).toEqual([]);
    expect(await page.evaluate(() => !!(window.EmploymentCodeAnalyzer || window.EmploymentChecklist))).toBe(false);
    await jobsTool.click();
    const input = page.locator('#jcSearchInput');
    await input.fill('간호사');
    await input.press('Enter');
    const results = page.locator('#jcResults');
    await expect(results).toHaveAttribute('aria-busy', 'true');
    await expect.poll(() => requests.length).toEqual(3);
    await input.fill('웹 개발자');
    await input.press('Enter');
    await expect(results).toHaveAttribute('aria-busy', 'true');
    await expect(results.locator('.jc2-card')).toHaveCount(0);
    expect(calls).toEqual([]);
  } finally {
    release();
  }
  await expect(page.locator(jobs + ' .jc2-card')).toHaveAttribute('data-code', '2224');
  await expect(page.locator('#jcSearchInput')).toHaveValue('웹 개발자');
  await expect(page.locator('#jcChecklist li')).toHaveCount(4);
  expect(requests.filter((url) => analyzer.test(url))).toHaveLength(1);
  expect(requests.filter((url) => checklist.test(url))).toHaveLength(1);
  expect(requests.filter((url) => url.endsWith('/jobcode_master.json'))).toHaveLength(1);
  expect(calls).toEqual([]);
});

test('a missing analyzer keeps literal codes usable and retries a title without an API request', async ({
  page,
}) => {
  const calls = [];
  await page.route(api, (r) => {
    calls.push(r.request().url());
    return r.abort();
  });
  const fail = (r) => r.fulfill({ status: 503, body: 'internal module failure' });
  await page.route(analyzer, fail);
  const find = await open(page);
  const retry = page.locator('#jcRetry');
  await expect(retry).toBeVisible();
  await expect(page.locator('#jcSearchStatus')).toContainText('분류 코드');
  await find('KSCO 2224');
  await expect(page.locator(jobs + ' .jc2-card')).toHaveAttribute('data-code', '2224');
  await expect(retry).toBeHidden();
  await find('간호사');
  await expect(retry).toBeVisible();
  await expect(page.locator(jobs + ' .jc2-card')).toHaveCount(0);
  await expect(page.locator('#jobCodeModalOverlay')).not.toContainText(/HTTP|internal module failure|\.mjs/);
  await page.unroute(analyzer, fail);
  await retry.click();
  await expect(page.locator(jobs + ' .jc2-card')).toHaveAttribute('data-code', '2440');
  await expect(page.locator('#jcSearchInput')).toHaveValue('간호사');
  await expect(page.locator('#jcChecklist li')).toHaveCount(4);
  await expect(retry).toBeHidden();
  expect(calls).toEqual([]);
});
