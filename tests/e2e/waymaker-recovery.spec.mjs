// The real deterministic projection with a disabled summary provider, and
// failures with no usable answer. Do not send anything to an external service.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const sample = (id) => read('tests/fixtures/waymaker/' + id + '_documents_ko_fast_provider_failed.json');
const catalog = read('data/manual-reader/catalog.json');
const errors = new WeakMap();
test.beforeEach(async ({ page }) => {
  errors.set(page, []);
  page.on('pageerror', (e) => errors.get(page).push(e.message));
  await page.route('https://**', (r) => r.abort());
});
test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});
async function setup(page, response, lang = 'ko') {
  const calls = [];
  await page.route('**/api/ask', (r) => {
    calls.push(r.request().postDataJSON());
    if (typeof response === 'function') return response(r, calls.length);
    return r.fulfill(
      response || {
        status: 503,
        json: { detail: { llm_unavailable: true, error: 'answer_generation_unavailable' } },
      },
    );
  });
  await page.goto('/ai.html?lang=' + lang);
  return calls;
}
async function send(page, q) {
  if (q) await page.fill('#aiQ', q);
  await page.click('#sendBtn');
  const agree = page.locator('#consentModal .btn-agree');
  if (await agree.isVisible()) await agree.click();
  await expect(page.locator('.answer-card').last()).toBeVisible();
  await expect(page.locator('#aiQ')).toBeEnabled();
}
test('E-7 preserves a single alternative group, occupational condition and the older PDF edition', async ({
  page,
}) => {
  const calls = await setup(page, { json: sample('e7') });
  await send(page, 'E-7 연장시 필수 서류');
  const card = page.locator('.pa-answer-card');
  await expect(card.locator('.pa-doc-help')).toHaveCount(10);
  const pdf = card.locator('a[href*=".pdf"]');
  const previous = catalog.sources.s.previous;
  await expect(pdf).toHaveAttribute('href', previous.pdf + '#page=228');
  await expect(pdf).toContainText(previous.version);
  await expect(card.locator('a[href*="manual.html"]')).toHaveAttribute(
    'href',
    /manual\.html\?lang=ko#c-E-7\.s\.extend/,
  );
  const sheet = page.locator('#documentLibrary');
  const alt = card.locator('.pa-doc-help').filter({ hasText: '사업자등록증 사본 또는 법인등기부등본' });
  await expect(alt).toHaveCount(1);
  await alt.click();
  await expect(sheet.locator('.dl-list button')).toHaveText(['사업자등록증', '법인등기사항증명서']);
  await expect(sheet.locator('input[type="checkbox"]')).toHaveCount(0);
  await expect(sheet.locator('a[href*=".pdf"]')).toHaveAttribute('href', previous.pdf + '#page=228');
  await page.keyboard.press('Escape');
  await expect(alt).toBeFocused();
  await card.locator('[data-bucket="conditional"] .pa-doc-help').click();
  await expect(sheet).toContainText('해당 직종에 한해');
  await expect(sheet).toContainText('해당하는 경우 제출');
  await page.keyboard.press('Escape');
  await card.locator('[data-bucket="common"] .pa-doc-help').first().click();
  const form = sheet.locator('[data-dl-form]');
  await expect(form).toHaveAttribute('href', /form-helper\.html\?procedure=extension&lang=ko$/);
  await form.click();
  await expect(page.locator('main')).toContainText('출입국관리법 시행규칙 별지 제34호서식');
  await page.click('#fhStart');
  await expect(page.locator('input[name="f_app_type"][value="sojourn_extension"]')).toBeChecked();
  expect(calls).toHaveLength(1);
});
test('D-2 does not turn an unspecified application into a particular form and preserves exact labels', async ({
  page,
}) => {
  await setup(page, { json: sample('d2') });
  await send(page, 'D-2 연장시 필수 서류');
  const card = page.locator('.pa-answer-card');
  const sheet = page.locator('#documentLibrary');
  await expect(card.locator('.pa-doc-help')).toHaveCount(8);
  await card.locator('.pa-doc-help').first().click();
  await expect(sheet).toContainText('신청서');
  await expect(sheet.locator('[data-dl-form]')).toHaveCount(0);
  await expect(sheet.locator('a[href*=".pdf"]')).toHaveAttribute(
    'href',
    catalog.sources.s.previous.pdf + '#page=44',
  );
  await page.keyboard.press('Escape');
  await card.locator('.pa-doc-help').filter({ hasText: '여권' }).click();
  await expect(sheet.locator('.dl-title')).toHaveText('여권');
  await expect(sheet.locator('.dl-rule')).toContainText('D-2 · 체류기간 연장허가');
  await expect(sheet.locator('.dl-rule')).toContainText('기본 서류');
});
test('unverified rows and invalid citations do not grant a new document or PDF action', async ({ page }) => {
  const answer = sample('d2');
  answer.structured_answer.required_documents.missing_or_unverified = [{ label: '여권' }];
  answer.structured_answer.source.page_range = '44"><img src=x>';
  await setup(page, { json: answer });
  await send(page, 'D-2 연장시 필수 서류');
  const missing = page.locator('[data-bucket="missing_or_unverified"]');
  await expect(missing).toContainText('여권');
  await expect(missing.locator('button')).toHaveCount(0);
  await expect(page.locator('.pa-source-card a[href*=".pdf"],.pa-source-card img')).toHaveCount(0);
  expect(
    await page.evaluate(() => {
      const ref = { verified: true, title: '외국인체류 안내매뉴얼', edition: '2026.11', page_range: '44' };
      return [
        { verified: false },
        { verified: 'false' },
        { page_range: 814 },
        { page_range: '2-1' },
        { edition: '2026.12' },
        { title: '사증' },
      ].map((b) => window.VisableManualReaderRoute.citedStayPdf({ ...ref, ...b }));
    }),
  ).toEqual(Array(6).fill(null));
});
test('a failed answer never shows a confirmation and offers one question without another request', async ({
  page,
}) => {
  const calls = await setup(page);
  const q = '한국에 더 오래 머물고 싶어요.';
  await send(page, q);
  const failure = page.locator('.wm-unavailable');
  await expect(failure).toHaveCount(1);
  await expect(failure).not.toContainText(/공식 자료 기반|근거 확인|이 답변|공식 매뉴얼 근거|답변 복사/);
  await expect(failure.locator('.wm-suggestions p')).toHaveText('지금과 같은 일을 하며 더 머무르나요?');
  await failure.locator('[data-wm-route="extension"]').click();
  await expect(failure.locator('a[href*="prepare.html"]')).toContainText('체류기간 연장');
  await failure.locator('[data-wm-route="stay"]').click();
  await failure.locator('[data-wm-route="status_change"]').click();
  await expect(failure.locator('a[href*="prepare.html"]')).toContainText('체류자격 변경');
  await failure.locator('.wm-edit-draft').click();
  await expect(page.locator('#aiQ')).toBeFocused();
  await expect(page.locator('#aiQ')).toHaveValue(q);
  expect(calls).toHaveLength(1);
});
test('card loss, a general card question and moving route separately without storing the question', async ({
  page,
}) => {
  const calls = await setup(page);
  const q = '외국인등록증을 잃어버렸어요';
  const inputs = page.locator('#aiQ');
  await inputs.fill('외국인등록증 주소 변경');
  await expect(page.locator('#wmContextGoal')).toHaveText('체류지 변경 신고');
  await inputs.fill('외국인등록증');
  await expect(page.locator('#wmContextMissing')).toHaveText('외국인등록증으로 어떤 일을 하시나요?');
  await send(page, q);
  await expect(page.locator('#wmContextGoal')).toHaveText('외국인등록증 재발급');
  const go = page.locator('.wm-unavailable a[href*="prepare.html"]');
  await expect(go).toContainText('외국인등록증 재발급');
  await expect(go).toHaveAttribute('href', 'prepare.html?lang=ko');
  await go.click();
  await expect(page.locator('#conditions')).toContainText('분실');
  await expect(page.locator('#checklist [id="check-card_reissue.app_form_34"]')).toHaveCount(1);
  expect(page.url()).not.toMatch(/reissue|procedure|current|question/);
  expect(await page.evaluate(() => JSON.stringify([sessionStorage, localStorage]))).not.toContain(q);
  expect(calls).toHaveLength(1);
});
test('only explicit draft choices persist, a retry does not resend the failed turn', async ({ page }) => {
  const calls = await setup(page, (route, n) =>
    n === 1 ? route.abort() : route.fulfill({ json: { answer: 'OK' } }),
  );
  await page.click('[data-wm-choice="work"]');
  await page.click('[data-wm-choice="abroad"]');
  await send(page);
  const help = page.locator('.wm-continue');
  await expect(help).toContainText('입국 전에');
  await expect(help).not.toContainText('지금 어디에');
  await expect(help.locator('a[href*="nav=1"]')).toHaveCount(1);
  expect(calls).toHaveLength(1);
  await page.fill('#aiQ', '다른 질문');
  await page.click('#sendBtn');
  await expect(page.locator('.answer-card:not(.error-card)')).toHaveCount(1);
  await expect(page.locator('.wm-edit-draft,.wm-kept-draft')).toHaveCount(0);
  expect(calls).toHaveLength(2);
  expect(JSON.stringify(calls[1])).not.toContain('입국 전');
});
test('a failed request never echoes error details or passes a proposed URL through', async ({ page }) => {
  const calls = await setup(
    page,
    {
      status: 422,
      json: { detail: { message: 'test-private-diagnostic', actions: [{ href: 'javascript:void(0)' }] } },
    },
    'vi',
  );
  const q = 'Tôi muốn gia hạn visa D-2-2, cần những giấy tờ gì?';
  await send(page, q);
  const card = page.locator('.wm-unavailable');
  await expect(card).toContainText('Chưa nhận được câu trả lời');
  await expect(card).not.toContainText('test-private-diagnostic');
  await expect(card.locator('a[href^="javascript:"]')).toHaveCount(0);
  const paths = card.locator('a[href*="prepare.html"]');
  await expect(paths).toHaveCount(2);
  const go = paths.filter({ hasText: 'làm tư cách lưu trú hiện tại' });
  const skip = paths.filter({ hasText: 'Tiếp tục mà không cần mã' });
  await expect(skip).toHaveAttribute('href', 'prepare.html?lang=vi');
  await expect(go).toContainText('D-2-2');
  await expect(go).toHaveAttribute('href', 'prepare.html?lang=vi');
  await go.click();
  await expect(page.locator('#current')).toHaveValue('D-2-2');
  expect(page.url()).not.toMatch(/D-2|current|question/);
  expect(calls).toHaveLength(1);
});
test('the composer fits at 320px and uncollapsed examples and radio controls work with the keyboard', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const calls = await setup(page, undefined, 'tl');
  const sendButton = page.locator('#sendBtn');
  await expect(sendButton).toHaveText('Ipadala');
  const box = await sendButton.boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(568);
  await expect(page.locator('#wmPrepare')).toHaveText('Pagtira ko');
  const basic = page.locator('[data-mode="basic"]');
  const fast = page.locator('[data-mode="fast"]');
  await basic.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(fast).toBeFocused();
  await expect(fast).toHaveAttribute('aria-checked', 'true');
  await expect(basic).toHaveAttribute('tabindex', '-1');
  await page.keyboard.press('End');
  await expect(basic).toBeFocused();
  await expect(basic).toHaveAttribute('aria-checked', 'true');
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.reload();
  const heading = page.locator('#aiBrandTagline');
  await expect(heading).toBeInViewport();
  expect(
    await heading.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.closest('h1').contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }),
  ).toBeTruthy();
  await page.locator('.wm-examples summary').click();
  await page.locator('.wm-examples button').first().click();
  await expect(page.locator('#aiQ')).toHaveValue(/D-2/);
  expect(calls).toHaveLength(0);
});
test('the summary is labeled separately and a late answer waits for a reader who scrolled', async ({
  page,
}) => {
  let release;
  const paused = new Promise((resolve) => {
    release = resolve;
  });
  const calls = await setup(page, async (route) => {
    await paused;
    return route.fulfill({ json: read('tests/fixtures/waymaker/d2_documents_ko_fast.json') });
  });
  try {
    await page.fill('#aiQ', 'D-2 연장시 필수 서류');
    await page.click('#sendBtn');
    await page.click('#consentModal .btn-agree');
    await expect(page.locator('#wmCancel')).toBeVisible();
    await page.keyboard.press('PageUp');
    const empty = page.locator('#aiQ');
    await expect(empty).toBeDisabled();
  } finally {
    release();
  }
  await expect(page.locator('.pa-ai-summary')).toHaveText('AI 요약');
  await expect(page.locator('#wmReadLatest')).toBeVisible();
  await expect(page.locator('#aiQ')).not.toBeFocused();
  await page.locator('#wmReadLatest').click();
  await expect(page.locator('#wmReadLatest')).toBeHidden();
  await expect(page.locator('.answer-card')).toBeInViewport();
  expect(calls).toHaveLength(1);
});

test('a code in the question is not silently used as the current status for a checklist', async ({
  page,
}) => {
  const calls = await setup(page);
  const question = '친구의 D-2-2 체류기간 연장에 관해 알고 싶습니다.';
  await send(page, question);
  const help = page.locator('.wm-unavailable .wm-suggestions');
  const paths = help.locator('a[href^="prepare.html"]');
  await expect(paths).toHaveCount(2);
  await expect(paths.first()).toContainText('D-2-2');
  await expect(paths.first()).toContainText('현재');
  for (const path of await paths.all()) await expect(path).toHaveAttribute('href', 'prepare.html?lang=ko');
  await paths.last().click();
  await expect(page.locator('#current')).toHaveValue('');
  await expect(page.locator('#target')).toHaveValue('');
  await expect(page.locator('#checklist input')).toHaveCount(0);
  expect(page.url()).not.toMatch(/D-2|extension|current|question/);
  expect(await page.evaluate(() => JSON.stringify([sessionStorage, localStorage]))).not.toContain(question);
  expect(calls).toHaveLength(1);
});

test('only using the described status transfers it. Unknown and ambiguous mentions do not produce a choice', async ({
  page,
}) => {
  const calls = await setup(page);
  const question = 'D-2-2 체류기간 연장';
  const unknown = await page.evaluate(() => {
    const panel = document.createElement('div');
    for (const text of ['D-2-99 체류기간 연장', 'D-2-2 E-7-1 체류기간 연장', 'D-2-2에서 E-7-1로 변경']) {
      WaymakerOptions.show(panel, text, 'ko');
    }
    return panel.querySelectorAll('.wm-use-status').length;
  });
  expect(unknown).toBe(0);
  await send(page, question);
  const use = page.locator('.wm-unavailable .wm-use-status').first();
  await expect(use).toHaveAttribute('href', 'prepare.html?lang=ko');
  await use.click();
  await expect(page.locator('#current')).toHaveValue('D-2-2');
  await expect(page.locator('#target')).toHaveValue('');
  expect(page.url()).not.toMatch(/D-2|extension|current|question/);
  expect(calls).toHaveLength(1);
});

test('related links on a successful answer also let a reader decline a mentioned code', async ({ page }) => {
  const calls = await setup(page, { json: { answer: 'OK' } });
  await send(page, '친구의 D-2-2 체류기간 연장');
  const links = page.locator('.wm-task-links');
  const skip = links.getByRole('link', { name: '코드 없이 계속' });
  await expect(skip).toHaveAttribute('href', 'prepare.html?lang=ko');
  await expect(links.getByRole('link', { name: /준비 목록.*현재 체류자격.*D-2-2/ })).toBeVisible();
  await skip.click();
  await expect(page.locator('#current')).toHaveValue('');
  expect(calls).toHaveLength(1);
});
