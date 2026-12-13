// Real-browser tests for the Waymaker Quick Answer
// (assets/js/waymaker-quick-answer.js on top of status-guidance.js).
//
//   * a question-form query gets a deterministic Quick Answer above the full
//     guidance; a terse query does not;
//   * the full guidance is collapsed behind "전체 안내 보기" and expands;
//   * "근거 보기" opens the evidence section;
//   * the AI endpoint is optional: aborted / 404 / NOT_CONFIGURED stay silent,
//     a validated rewrite replaces the summary, a hallucinated rewrite is
//     rejected and the deterministic sentence stays;
//   * fee questions answer in fee mode without calling any model;
//   * the follow-up hands the context to ai.html and prefills the question.
import { openGuidance } from './helpers/open-guidance.mjs';
import { test, expect } from '@playwright/test';

const FAITHFUL = '외국인등록증 재발급은 통합신청서에 사진 1장을 붙여 내고, 수수료 ₩35,000은 현금 또는 현금 납입 증표로 냅니다. 잃어버린 경우가 아니면 기존 등록증도 함께 냅니다.';
const HALLUCINATED = '외국인등록증 재발급 수수료는 면제이고 여권 사본 2부와 아포스티유 출생증명서가 필요합니다.';

async function boot(page, url = '/index.html', apiHandler = null) {
  await page.route('**/api/**', (route) => route.abort());
  if (apiHandler) await page.route('**/api/waymaker/quick-answer', apiHandler);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  await page.goto(url);
  await page.waitForFunction(() => {
    try { return typeof VISA_DATA !== 'undefined' && VISA_DATA.length > 10 && !!document.querySelector('#civicQuery'); } catch (e) { return false; }
  }, null, { timeout: 30_000 });
  return errors;
}

async function search(page, query) {
  const searched = await page.evaluate(() => document.body.classList.contains('searched'));
  const sel = searched ? '#q' : '#civicQuery';
  await page.fill(sel, query);
  await page.press(sel, 'Enter');
  const sg = page.locator('#statusGuidance[data-sg-kind]');
  await expect(sg).toBeVisible({ timeout: 20_000 });
  // A later search must not be read off the previous result: wait for this query's own render.
  await expect(page.locator('#sgHeading')).toContainText(query, { timeout: 20_000 });
  return sg;
}
// Search and wait for the optional AI call to come back, so assertions about its outcome
// run after it instead of after a guessed delay.
async function requestWording(sg) {
  const details = sg.locator('#sgWording');
  if (!(await details.evaluate((el) => el.open))) await details.locator('summary').click();
  await expect(details.locator('#sgQuickExplain')).toBeVisible();
  await sg.locator('#sgQuickRequest').click();
}
async function searchAwaitingAi(page, query) {
  const ai = page.waitForResponse((r) => r.url().includes('/api/waymaker/quick-answer'), { timeout: 20_000 });
  const sg = await search(page, query);
  await requestWording(sg);
  await ai;
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  return sg;
}

const json = (status, body) => (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

test.describe('deterministic Quick Answer', () => {
  test('a question gets a Quick Answer first; the full guidance is collapsed and expands', async ({ page }) => {
    const errors = await boot(page);
    const sg = await search(page, '외국인등록증 재발급하려면 뭐 필요해?');
    const quick = sg.locator('.sg-quick');
    await expect(quick).toBeVisible();
    await expect(quick).toHaveAttribute('data-sg-quick-mode', 'answer');
    await expect(quick.locator('#sgQuickTitle')).toContainText('외국인등록증 재발급');
    const summary = quick.locator('#sgQuickSummary');
    await expect(summary).toHaveAttribute('data-sg-ai', 'deterministic');
    await expect(summary).not.toHaveText('');
    await expect(quick.locator('.sg-quick-grid')).toContainText('₩35,000');
    // quick answer sits above the full answer, which is collapsed
    const order = await page.evaluate(() => {
      const q = document.querySelector('.sg-quick'); const a = document.querySelector('#sgFull');
      return q && a ? Boolean(q.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING) : null;
    });
    expect(order).toBe(true);
    const full = sg.locator('#sgFull');
    await expect(full).toBeHidden();
    const toggle = quick.locator('[data-sg-action="toggle-full"]');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(sg.locator('#sgFull')).toBeVisible();
    await expect(sg.locator('#sgFull .sg-doc-group-required')).toBeVisible();
    await expect(sg.locator('.sg-quick [data-sg-action="toggle-full"]')).toHaveAttribute('aria-expanded', 'true');
    // no AI note when the endpoint is unreachable
    await page.waitForTimeout(400);
    await expect(sg.locator('#sgQuickNote')).toBeHidden();
    expect(errors.filter((e) => /waymaker-quick-answer|status-guidance/.test(e))).toEqual([]);
  });

  test('"근거 보기" opens the collapsed evidence section', async ({ page }) => {
    await boot(page);
    const sg = await search(page, '외국인등록증 재발급하려면 뭐 필요해?');
    await expect(sg.locator('#sgEvidence')).not.toHaveAttribute('open', /.*/);
    await sg.locator('.sg-quick [data-sg-action="show-evidence"]').click();
    await expect(sg.locator('#sgEvidence')).toHaveAttribute('open', /.*/);
    await expect(sg.locator('#sgEvidence .sg-ev').first()).toBeVisible();
  });

  test('a terse query opens full guidance from the selected result, without a Quick Answer block', async ({ page }) => {
    await boot(page);
    const sg = await search(page, '외국인등록증 재발급');
    await expect(sg.locator('#sgMatches')).toBeVisible();
    await expect(sg.locator('.sg-quick')).toHaveCount(0);
    await openGuidance(page);
    await expect(sg.locator('.sg-quick')).toHaveCount(0);
    await expect(sg.locator('.sg-doc-group-required')).toBeVisible();
  });

  test('a fee question answers in fee mode with the amount and instrument, never calling a model', async ({ page }) => {
    let called = 0;
    await boot(page, '/index.html', (route) => { called += 1; return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, summary: FAITHFUL }) }); });
    const sg = await search(page, 'F-6-1 연장 수수료 얼마야?');
    await expect(sg).toHaveAttribute('data-sg-kind', 'question');
    await page.locator('#statusGuidance [data-sg-action="answer"][data-sg-value="normal"]').first().click();
    await expect(sg).toHaveAttribute('data-sg-kind', 'resolved');
    const quick = sg.locator('.sg-quick');
    await expect(quick).toHaveAttribute('data-sg-quick-mode', 'fee');
    await expect(quick.locator('.sg-quick-grid')).toContainText('₩30,000');
    await page.waitForTimeout(500);
    expect(called).toBe(0);
    await expect(quick.locator('#sgQuickSummary')).toHaveAttribute('data-sg-ai', 'deterministic');
  });
});

test.describe('optional AI wording is validated, never trusted', () => {
  test('a faithful rewrite replaces the summary and is marked enhanced', async ({ page }) => {
    const requests = [];
    await boot(page, '/index.html', (route) => {
      requests.push(route.request().postDataJSON());
      return json(200, { ok: true, status: 'OK', summary: FAITHFUL })(route);
    });
    const query = '외국인등록증 재발급하려면 뭐 필요해?';
    const sg = await search(page, query);
    const summary = sg.locator('#sgQuickSummary');
    const original = await summary.textContent();
    await expect(summary).toHaveAttribute('data-sg-ai', 'deterministic');
    await sg.locator('#sgWording summary').click();
    await expect(sg.locator('#sgQuickExplain')).toContainText('외부 AI');
    expect(requests).toHaveLength(0);
    await requestWording(sg);
    await expect(summary).toHaveAttribute('data-sg-ai', 'enhanced', { timeout: 10_000 });
    expect(requests).toHaveLength(1);
    expect(requests[0].consent).toBe(true);
    expect(requests[0].model).not.toHaveProperty('query');
    expect(JSON.stringify(requests)).not.toContain(query);
    await expect(sg.locator('#sgQuickLabel')).toContainText('AI');
    await expect(summary).toHaveText(FAITHFUL);
    await expect(sg.locator('.sg-quick-grid')).toContainText('₩35,000');
    await sg.locator('#sgQuickRequest').click();
    await expect(summary).toHaveText(original);
    await expect(summary).toHaveAttribute('data-sg-ai', 'deterministic');
    await expect(sg.locator('#sgQuickLabel')).toBeHidden();
    expect(requests).toHaveLength(1);
  });

  test('cancelling preserves the source answer and enables a fresh one-use request', async ({ page }) => {
    let release, attempts = 0;
    const gate = new Promise((resolve) => { release = resolve; });
    await boot(page, '/index.html', async (route) => {
      if (++attempts === 1) await gate;
      await json(200, { ok: true, status: 'OK', summary: FAITHFUL })(route);
    });
    const sg = await search(page, '외국인등록증 재발급하려면 뭐 필요해?');
    const summary = sg.locator('#sgQuickSummary');
    const original = await summary.textContent();
    await requestWording(sg);
    await expect.poll(() => attempts).toBe(1);
    await expect(sg.locator('#sgQuickRequest')).toHaveText(/취소/);
    await sg.locator('#sgQuickRequest').click();
    release();
    await expect(summary).toHaveAttribute('aria-busy', 'false');
    await expect(summary).toHaveText(original);
    await requestWording(sg);
    await expect.poll(() => attempts).toBe(2);
    await expect(summary).toHaveAttribute('data-sg-ai', 'enhanced', { timeout: 10_000 });
    await expect(summary).toHaveText(FAITHFUL);
    await expect(sg.locator('.sg-quick-grid')).toContainText('₩35,000');
  });

  test('a hallucinated rewrite is rejected: the deterministic sentence stays', async ({ page }) => {
    await boot(page, '/index.html', json(200, { ok: true, status: 'OK', summary: HALLUCINATED }));
    const ai = page.waitForResponse((r) => r.url().includes('/api/waymaker/quick-answer'), { timeout: 20_000 });
    const sg = await search(page, '외국인등록증 재발급하려면 뭐 필요해?');
    const summary = sg.locator('#sgQuickSummary');
    const before = await summary.textContent();
    await requestWording(sg);
    await ai;
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(summary).toHaveAttribute('data-sg-ai', 'deterministic');
    await expect(summary).toHaveText(before);
    await expect(summary).not.toContainText('아포스티유');
    await expect(summary).not.toContainText('면제');
    // the rejection is reported honestly, without hiding the verified guidance
    await expect(sg.locator('#sgQuickNote')).toBeVisible();
    await expect(sg.locator('.sg-quick-grid')).toContainText('₩35,000');
  });

  test('NOT_CONFIGURED and 404 stay silent; a provider failure shows the honest note', async ({ page }) => {
    await boot(page, '/index.html', json(503, { ok: false, status: 'NOT_CONFIGURED' }));
    const sg = await searchAwaitingAi(page, '외국인등록증 재발급하려면 뭐 필요해?');
    await expect(sg.locator('#sgQuickNote')).toBeHidden();
    await expect(sg.locator('#sgQuickSummary')).toHaveAttribute('data-sg-ai', 'deterministic');

    await page.unroute('**/api/waymaker/quick-answer');
    await page.route('**/api/waymaker/quick-answer', json(404, { error: 'not found' }));
    await searchAwaitingAi(page, '체류지 변경 신고하려면 어떻게 해?');
    await expect(sg.locator('#sgQuickNote')).toBeHidden();
    await expect(sg.locator('#sgQuickLabel')).toContainText('사용할 수 없');

    await page.unroute('**/api/waymaker/quick-answer');
    await page.route('**/api/waymaker/quick-answer', json(502, { ok: false, status: 'PROVIDER_FAILED' }));
    await searchAwaitingAi(page, '외국인등록증 재발급하려면?');
    await expect(sg.locator('#sgQuickNote')).toBeVisible({ timeout: 10_000 });
    await expect(sg.locator('#sgQuickSummary')).toHaveAttribute('data-sg-ai', 'deterministic');
  });
});

test.describe('follow-up handoff', () => {
  test('the follow-up link stores the handoff packet and prefills the Waymaker question', async ({ page }) => {
    await page.addInitScript(() => {
      if (location.pathname.endsWith('ai.html')) {
        window.packetBeforeRead = JSON.parse(sessionStorage.getItem('visable.waymaker.handoff') || 'null');
      }
    });
    await boot(page);
    const sg = await search(page, '외국인등록증 재발급하려면 뭐 필요해?');
    const link = sg.locator('.sg-quick [data-sg-action="followup"]');
    await expect(link).toHaveAttribute('href', /ai\.html\?/);
    await link.click();
    await page.waitForURL(/ai\.html\?handoff=quick-answer/, { timeout: 15_000 });
    const packet = await page.evaluate(() => window.packetBeforeRead);
    expect(page.url()).not.toMatch(/visa_code|selected_procedure|card_reissue/);
    expect(packet && packet.query).toBe('외국인등록증 재발급하려면 뭐 필요해?');
    expect(packet.procedure).toBe('card_reissue');
    expect(JSON.stringify(packet)).not.toMatch(/passport_no|arc_no|resident_registration/);
    const input = page.locator('#aiQ');
    await expect(input).toHaveValue('외국인등록증 재발급하려면 뭐 필요해?', { timeout: 15_000 });
    expect(await page.evaluate(() => sessionStorage.getItem('visable.waymaker.handoff'))).toBeNull();
    await expect(input).not.toBeFocused();
    await expect(page.locator('#wmShareTask')).not.toBeChecked();
    await page.locator('#wmQuickTitle').click();
    const preview = await page.locator('#wmQuickFacts').innerText();
    expect(preview).toContain('₩35,000');
    expect(preview).not.toContain(packet.query);
    const turns = [];
    await page.route('**/api/ask', async (route) => {
      turns.push(route.request().postDataJSON());
      await route.fulfill({ json: { answer: 'Please verify at 1345.' } });
    });
    await input.fill('다른 질문으로 변경합니다.');
    await page.click('#sendBtn');
    await expect(page.locator('#consentModal')).toBeVisible();
    expect(turns).toHaveLength(0);
    await page.click('#consentModal .btn-agree');
    await expect(page.locator('.answer-body')).toHaveCount(1);
    expect(turns[0].question).toBe('다른 질문으로 변경합니다.');
    expect(JSON.stringify(turns[0])).not.toContain(packet.query);
    expect(turns[0].context).not.toContain('₩35,000');
    await page.check('#wmShareTask');
    await input.fill('이 안내의 근거를 확인해 주세요.');
    await page.click('#sendBtn');
    await expect(page.locator('.answer-body')).toHaveCount(2);
    expect(turns[1].context).toContain(preview);
    expect(JSON.stringify(turns[1])).not.toContain(packet.query);
    await expect(page.locator('#wmShareTask')).not.toBeChecked();
    await input.fill('새로운 질문을 시작합니다.');
    await page.click('#sendBtn');
    await expect(page.locator('.answer-body')).toHaveCount(3);
    expect(turns[2].history).toEqual([]);
    expect(turns[2].context).not.toContain('₩35,000');
    await page.reload();
    await expect(page.locator('#wmQuickGuide')).toBeHidden();
    await expect(input).toHaveValue('');
  });
});

test('a stale or identifying quick-answer packet is consumed without a prefill or attachment', async ({ page }) => {
  await page.goto('/ai.html');
  for (const [age, query] of [[61000, 'stale handoff'], [0, 'user@example.invalid']]) {
    await page.evaluate(({ age, query }) => {
      sessionStorage.setItem('visable.waymaker.handoff', JSON.stringify({
        at: new Date(Date.now() - age).toISOString(), source: 'quick-answer', version: 1, query, lang: 'ko',
        documents: { required: [], conditional: [] }, forms: [], fees: [], exemptions: [], localPractice: [],
        sources: [], uncertainties: [],
      }));
    }, { age, query });
    await page.goto('/ai.html?handoff=quick-answer&lang=ko');
    await expect(page.locator('#aiQ')).toHaveValue('');
    await expect(page.locator('#wmQuickGuide')).toBeHidden();
    expect(await page.evaluate(() => sessionStorage.getItem('visable.waymaker.handoff'))).toBeNull();
  }
});
