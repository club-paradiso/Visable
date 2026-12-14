import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const source = (name) =>
  JSON.parse(readFileSync(new URL('../../data/nationality_' + name + '.json', import.meta.url), 'utf8'));
const content = source('content');
const general = source('paths').paths.find((path) => path.id === 'general');
const errors = new WeakMap();

test.beforeEach(async ({ page }) => {
  errors.set(page, []);
  page.on('pageerror', (e) => errors.get(page).push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route(/^https:/, (r) => r.abort());
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));

async function path(page) {
  await page.locator('.nh-hub-item[data-id=naturalization-general]').click();
  const card = page.locator('#detailBody .nh-path-card[data-path=general]');
  await card.locator('.nh-path-head').click();
  return card;
}

test('comparing the Korean path keeps checks, warnings and original evidence separate', async ({ page }) => {
  await page.goto('/new-home.html?lang=en#hub');
  const card = await path(page);
  await expect(card.locator('.nh-case-notes li')).toHaveText(general.riskFlags.en);
  const boxes = card.locator('input');
  await boxes.first().check();
  const original = card.locator('.nh-original');
  const control = original.locator('summary');
  await expect(control).toHaveAccessibleName('Read the Korean guide');
  await expect(original.locator('div[lang=ko]')).toHaveCount(0);
  await control.focus();
  await page.keyboard.press('Enter');
  const sourceText = original.locator('div[lang=ko]');
  await expect(sourceText).toBeVisible();
  for (const line of [
    general.summaryKo,
    general.whoKo,
    general.cautionKo,
    ...general.keyChecks.ko,
    ...general.riskFlags.ko,
    ...general.requiredEvidenceGroups.ko,
    ...general.nextSteps.ko,
  ]) {
    await expect(sourceText).toContainText(line);
  }
  await control.click();
  await expect(sourceText).toBeHidden();
  await control.click();
  await expect(original.locator('div[lang=ko]')).toHaveCount(1);
  await expect(boxes).toHaveCount(general.requiredEvidenceGroups.ko.length);
  await expect(boxes.first()).toBeChecked();
  await expect(card.locator('output')).toHaveText('Reviewed 1 / ' + general.requiredEvidenceGroups.ko.length);
  await page.keyboard.press('Escape');
  await expect(page.locator('.nh-hub-item[data-id=naturalization-general]')).toBeFocused();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  ).toBeLessThanOrEqual(1);
});

test('a missing or malformed optional translation falls back to the source and leaves a usable questionnaire', async ({
  page,
}) => {
  for (const response of [
    { status: 503, body: '' },
    { json: { language: 'fr', version: 1, labels: { 다음: 'wrong language' } } },
    {
      json: {
        language: 'vi',
        version: 1,
        labels: { [content.hero.title.ko]: '<img src=x onerror=alert(1)>' },
      },
    },
  ]) {
    await page.route('**/data/i18n/nationality/vi.json', (r) => r.fulfill(response), { times: 1 });
    await page.goto('/new-home.html?lang=vi');
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
    await expect(page.locator('main')).toHaveAttribute('lang', 'ko');
    await expect(page.locator('[data-c="hero.title"]')).toHaveText(content.hero.title.ko);
    await expect(page.locator('#nhLangNote')).toContainText('tiếng Hàn');
    await page.locator('.nh-hero [data-action=open-readiness]').click();
    await expect(page.locator('#readinessModal legend')).toBeFocused();
    await page.locator('#readinessModal input').first().check();
    await page.locator('#readinessFoot button.primary').click();
    await expect(page.locator('#readinessBody [role=progressbar]')).toHaveAttribute('aria-valuenow', '2');
    await page.keyboard.press('Escape');
  }
});

test('browser Back on a deep link restores the exact launcher after fragment navigation', async ({
  page,
}) => {
  await page.goto('/new-home.html?lang=en#hub');
  const trigger = page.locator('.nh-hub-item[data-id=renunciation]');
  await trigger.click();
  await expect(page.locator('#detailModal')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#detailModal')).toBeHidden();
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await expect(trigger).toBeFocused();
  expect(new URL(page.url()).hash).toBe('#hub');
});

test('the section jump shows the current place and clears the sticky bar exactly once', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/new-home.html?lang=ko#after');
  const jump = page.locator('#nhJump');
  const current = jump.locator('option:checked');
  await expect(jump).toBeVisible();
  await expect(current).toHaveText(content.nav.after.ko);
  for (const [key, language] of [
    ['after', 'ko'],
    ['hub', 'ko'],
    ['kiip', 'ko'],
    ['after', 'ko'],
  ]) {
    await jump.selectOption(key);
    const section = page.locator('#' + key);
    await expect(section).toBeFocused();
    await expect(current).toHaveText(content.nav[key][language]);
    const rect = await section.locator('h2').boundingBox();
    const menu = await page.locator('.nh-section-nav').boundingBox();
    expect(rect.y).toBeGreaterThanOrEqual(menu.y + menu.height);
    expect(rect.y).toBeLessThanOrEqual(menu.y + menu.height + 48);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
});

test('every hub entry opens its assigned guide and only its own law articles', async ({ page }) => {
  const statute = JSON.parse(
    readFileSync(new URL('../../data/nationality-act-286415.json', import.meta.url), 'utf8'),
  );
  const seen = new Set();
  const loads = [];
  page.on('request', (r) => {
    if (r.url().includes('nationality-act-')) loads.push(r.url());
  });
  const sections = {
    'naturalization-general': ['5', '6', '7'],
    'naturalization-simplified': ['3', '4', '6'],
    'naturalization-special': ['7'],
    talent: ['7'],
    restoration: ['9', '17'],
    determination: ['20'],
    acquisition: ['3', '4', '6'],
    choice: ['12', '13'],
    loss: ['15', '16'],
    renunciation: ['14', '14-2'],
    retention: ['15'],
    dual: ['11-2', '12', '13'],
    pledge: ['10'],
    'eligibility-review': ['4', '5', '6', '7'],
    'progress-inquiry': [],
    gazette: ['4', '9', '17'],
  };
  await page.goto('/new-home.html?lang=ko#hub');
  await expect(page.locator('.nh-hub-item')).toHaveCount(content.hub.items.length);
  const detail = page.locator('#detailBody');
  expect(loads).toEqual([]);
  for (const { id, pathId } of content.hub.items) {
    const launcher = page.locator('.nh-hub-item[data-id="' + id + '"]');
    await launcher.click();
    await expect(detail).toBeVisible();
    const pathIds = await detail
      .locator('[data-path]')
      .evaluateAll((items) => items.map((item) => item.dataset.path));
    if (pathId) expect(pathIds, id).toContain(pathId);
    expect(new Set(pathIds).size).toBe(pathIds.length);
    const law = detail.locator(':scope > .nh-detail-row .nh-act');
    await expect(detail.locator('.nh-act')).toHaveCount(
      id === 'naturalization-simplified' ? 2 : id === 'progress-inquiry' ? 0 : 1,
    );
    if (id === 'naturalization-simplified') {
      const family = detail.locator('[data-path=family]');
      await family.locator('.nh-path-head').click();
      const rule = family.locator('.nh-act');
      await expect(rule).toContainText('당시 적용 법령');
      await expect(rule.locator(':scope > button')).toHaveText(['제2조', '제6조', '제7조', '제20조']);
      await rule.getByRole('button', { name: '제2조', exact: true }).click();
      await expect(rule.locator('.nh-provision')).toHaveText(statute.articles['제2조'].body);
      seen.add('제2조');
    }
    const articles = sections[id];
    expect(articles, id).toBeDefined();
    await expect(law).toHaveCount(articles.length ? 1 : 0);
    if (articles.length) {
      const hrefs = await law.locator('a').evaluateAll((anchors) => anchors.map((a) => decodeURI(a.href)));
      expect(hrefs).toEqual(['https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=286415']);
      const keys = articles.map(
        (value) => '제' + (value.includes('-') ? value.replace('-', '조의') : value + '조'),
      );
      const buttons = law.locator(':scope > button');
      await expect(buttons).toHaveText(keys);
      for (const [index, key] of keys.entries()) {
        if (seen.has(key)) continue;
        const button = buttons.nth(index);
        await button.click();
        const text = law.locator('.nh-provision');
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        await expect(text).toHaveAttribute('lang', 'ko');
        await expect(text).toHaveAttribute('translate', 'no');
        const entry = statute.articles[key];
        expect(await text.textContent()).toBe(
          entry.body.startsWith(key + '(') ? entry.body : key + ' ' + entry.title + '\n' + entry.body,
        );
        expect(await law.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
        await button.click();
        await expect(text).toHaveCount(0);
        seen.add(key);
      }
      await expect(law.locator('time')).toHaveAttribute('datetime', '2026-12-03');
      expect(await law.locator('a:not([target="_blank"][rel~="noreferrer"][rel~="noopener"])').count()).toBe(
        0,
      );
    }
    if (id === 'acquisition')
      await expect(law).toContainText('혼인만으로 대한민국 국적을 자동 취득하지 않습니다');
    if (id === 'retention')
      await expect(law).toContainText('제15조 제2항의 경우에는 외국 국적 취득 시부터 6개월');
    if (id === 'choice' || id === 'dual') {
      const card = detail.locator('[data-path=dual]');
      await card.locator('.nh-path-head').click();
      const box = card.locator('input[data-read]').first();
      if (id === 'choice') await box.check();
      else await expect(box).toBeChecked();
    }
    await page.keyboard.press('Escape');
    await expect(launcher).toBeFocused();
  }
  expect([...seen].sort()).toEqual(Object.keys(statute.articles).sort());
  expect(loads).toEqual([new URL('/data/nationality-act-286415.json', page.url()).href]);
});

test('acquisition, pledge exemptions and the Gazette keep separate sources without becoming checkboxes', async ({
  page,
}) => {
  await page.goto('/new-home.html?lang=en#after');
  const list = page.locator('#afterList');
  await expect(list.locator('.nh-act')).toHaveCount(2);
  const note = list.locator('.nh-act').first();
  await expect(note).toContainText('oath and receiving the certificate after approval');
  await expect(note).toContainText('exceptions to the oath');
  await expect(note.locator('button[lang=ko]').first()).toHaveText('\u00a7 4 · 제4조');
  const pledge = list.locator('.nh-act').last();
  await expect(pledge).toContainText('within 1 year of acquisition');
  await expect(pledge).toContainText('Article 10(2)');
  await expect(pledge).toContainText('loss of Korean nationality');
  await expect(list.locator('input')).toHaveCount(content.afterApproval.groups.length);
  await expect(list.locator('input:checked, .nh-act input')).toHaveCount(0);
});

test('a delayed language choice keeps the current answer private and survives Back', async ({ page }) => {
  let release;
  const ready = new Promise((resolve) => {
    release = resolve;
  });
  const captured = [];
  await page.route('**/data/i18n/nationality/vi.json', async (r) => {
    await ready;
    return r.fulfill({ status: 503, body: '' });
  });
  await page.goto('/new-home.html?lang=en#dashboard');
  const original = new URL(page.url());
  const trigger = page.locator('.nh-hero [data-action=open-readiness]');
  await expect(trigger).toBeEnabled();
  const snap = () =>
    page.evaluate(() => JSON.stringify([history.state, location.href, localStorage, sessionStorage]));
  page.on('request', (request) => captured.push([request.method(), request.url(), request.postData()]));
  await page.locator('#langBtn').click();
  await page.locator('#nhLangMenu [data-lang=vi]').click();
  await trigger.click();
  const next = page.locator('#readinessFoot button.primary');
  const choice = (value) => page.locator('#readinessBody input[value="' + value + '"]');
  for (const value of ['unsure', 'unsure', 'gap', 'changed', 'selfPast', 'examOnly']) {
    await choice(value).check();
    await next.click();
  }
  const risk = choice('complexFamily');
  await expect(choice('na')).toBeVisible();
  await risk.check();
  await risk.focus();
  release();
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.locator('#readinessModal')).toHaveAttribute('lang', 'ko');
  await expect(risk).toBeChecked();
  await expect(risk).toBeFocused();
  await expect(next).toBeEnabled();
  await next.click();
  await choice('docs').check();
  await next.click();
  await expect(page.locator('#readinessBody [data-nh-result]')).toBeVisible();
  const sensitive = /r_spouse|r_risk|r_residence|r_family|complexFamily|selfPast|examOnly|changed|gap/;
  expect(await snap()).not.toMatch(sensitive);
  expect(JSON.stringify(captured)).not.toMatch(sensitive);
  expect(captured.filter(([method]) => method !== 'GET')).toEqual([]);
  await page.goBack();
  await expect(trigger).toBeFocused();
  await expect(page.locator('#readinessBody *')).toHaveCount(0);
  expect(await snap()).not.toMatch(sensitive);
  original.searchParams.set('lang', 'vi');
  expect(page.url()).toBe(original.href);
  await trigger.click();
  await expect(page.locator('#readinessBody input:checked')).toHaveCount(0);
  await expect(next).toBeDisabled();
});

test('late fallback retains an expanded path, its focused item and launcher', async ({ page }) => {
  let release;
  const ready = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/data/i18n/nationality/ar.json', async (r) => {
    await ready;
    await r.abort();
  });
  await page.goto('/new-home.html?lang=en#hub');
  const launcher = page.locator('.nh-hub-item[data-id=naturalization-general]');
  await expect(launcher).toBeVisible();
  await page.locator('#langBtn').click();
  await page.locator('#nhLangMenu [data-lang=ar]').click();
  const card = await path(page);
  const first = card.locator('input').first();
  await first.check();
  await first.focus();
  release();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(card.locator('.nh-path-head')).toHaveAttribute('aria-expanded', 'true');
  await expect(first).toBeChecked();
  await expect(first).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(launcher).toBeFocused();
  await expect(page).toHaveURL(/new-home\.html\?lang=ar#hub$/);
});

async function answer(page, flow, options) {
  await page.locator('.nh-hero [data-action=open-' + flow + ']').click();
  for (const value of options) {
    await page.locator('#' + flow + 'Body input[value="' + value + '"]').check();
    await page.locator('#' + flow + 'Foot .primary').click();
  }
  const task = page.locator('#' + flow + 'Body [data-nh-result] > .nh-action:first-child');
  await expect(task.locator('h3')).toBeFocused();
  return task;
}

test('all six next steps lead with relevant handoffs and preserve the public source menu', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/new-home.html?lang=en#dashboard');
  const sources = source('sources').sources;
  const topics = {
    req: 'hikorea-nationality',
    docs: 'minwon-moj',
    booking: 'hikorea-visit',
    exam: 'socinet',
    progress: 'moj-status-inquiry',
    after: 'gwanbo',
  };
  for (const [choice, sourceId] of Object.entries(topics)) {
    const section = await answer(page, 'pathfinder', ['become', 'unsure', choice]);
    const canonical = sources.find((s) => s.sourceId === sourceId);
    await expect(section.locator('.nh-src-chip').first()).toHaveAttribute('href', canonical.url);
    if (choice !== 'exam' && choice !== 'after') await expect(section).toContainText(canonical.navHintEn);
    if (choice === 'exam') {
      await expect(section.getByRole('link', { name: 'Interview practice' })).toHaveAttribute(
        'href',
        'nationality-interview-hub.html#interview',
      );
    } else if (choice === 'docs') {
      const trigger = section.locator('button[data-library]');
      await trigger.click();
      await expect(page.locator('dialog.vs-library')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
    } else if (choice === 'booking') {
      const how = section.getByRole('link', { name: 'How to book a visit' });
      const rect = await how.boundingBox();
      const footer = await page.locator('#pathfinderFoot').boundingBox();
      expect(rect.height).toBeGreaterThanOrEqual(44);
      expect(rect.y + rect.height).toBeLessThanOrEqual(footer.y);
      await expect(how).toHaveAttribute('href', 'index.html?lang=en#prepare-visit');
    } else if (choice === 'after') {
      // Looking for a topic never asserts that the user obtained approval.
      await expect(page.locator('#pathfinderBody [data-path=after]')).toHaveCount(0);
      await section.locator('a[href="#after"]').click();
      await expect(page.locator('#after')).toBeFocused();
      expect(new URL(page.url()).hash).toBe('#after');
      await expect(page.locator('#afterList input:checked')).toHaveCount(0);
      await page.goBack();
      await expect(page).toHaveURL(/#dashboard$/);
      continue;
    }
    await page.keyboard.press('Escape');
    await expect(page.locator('.nh-hero [data-action=open-pathfinder]')).toBeFocused();
  }
});
test('booking help opens the real guide without transferring questionnaire answers', async ({ page }) => {
  await page.goto('/new-home.html?lang=ko#dashboard');
  const task = await answer(page, 'pathfinder', ['become', 'noF5', 'booking']);
  await task.getByRole('link', { name: '방문예약 방법 보기' }).click();
  await expect(page).toHaveURL(/index\.html\?lang=ko#prepare-visit$/);
  await expect(page.locator('#hikoreaGuideBody [data-prh-action=start-finder]')).toBeVisible();
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, history.state])),
  ).not.toMatch(/noF5|pf_situation|pf_start/);
});
test('the readiness result can open My Stay without transferring personal answers', async ({ page }) => {
  await page.goto('/new-home.html?lang=ko');
  const task = await answer(page, 'readiness', [
    'in',
    'f6',
    'gap',
    'changed',
    'selfPast',
    'examOnly',
    'complexFamily',
    'docs',
  ]);
  await task.getByRole('link', { name: '내 체류에서 귀화 준비' }).click();
  await expect(page).toHaveURL(/prepare\.html\?lang=ko$/);
  await expect(page.getByRole('heading', { name: '귀화 준비', exact: true })).toBeVisible();
  await expect(page.locator('#checklist')).toBeVisible();
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, location.href, history.state])),
  ).not.toMatch(/complexFamily|examOnly|selfPast|r_spouse|r_risk/);
});

test('uncertain responses never choose a path or prefill Waymaker', async ({ page }) => {
  await page.goto('/new-home.html?lang=en#dashboard');
  await page.locator('.nh-hero [data-action=open-readiness]').click();
  for (const value of ['unsure', 'unsure', 'unsure', 'na', 'unsure', 'unsure', 'na', 'paths']) {
    await page.locator('#readinessBody input[value="' + value + '"]').check();
    await page.locator('#readinessFoot .primary').click();
  }
  const body = page.locator('#readinessBody');
  await expect(body.locator('[data-nh-result] h3')).toBeFocused();
  await expect(body.locator('[data-path]')).toHaveCount(0);
  await expect(body).toContainText(source('flows').readiness.messages.limited.en);
  await expect(body.locator('a[href="tel:1345"]')).toBeVisible();
  const link = body.getByRole('link', { name: /Waymaker/ });
  await expect(link).toHaveAttribute('href', 'ai.html?domain=nationality');
  await link.click();
  await expect(page).toHaveURL(/ai\.html\?domain=nationality$/);
  expect(
    await page.evaluate(() => JSON.stringify([location.href, localStorage, sessionStorage, history.state])),
  ).not.toMatch(/r_risk|r_status|r_residence|unsure/);
});

test('choice, birth and post-naturalization questions lead to distinct source notes', async ({ page }) => {
  await page.goto('/new-home.html?lang=ko');
  for (const [start, situation, topic, article] of [
    ['dual', 'afterNaturalization', 'pledge', '제10조'],
    ['dual', 'choicePeriod', 'choice', '제12조'],
    ['restore', 'lostByForeign', 'loss', '제15조'],
    ['restore', 'renounced', 'renunciation', '제14조의2'],
    ['applied', 'afterApproval', 'gazette', '제17조'],
    ['dual', 'byBirth', null, null],
    ['dual', 'unsure', null, null],
  ]) {
    await answer(page, 'pathfinder', [start, situation, 'req']);
    const body = page.locator('#pathfinderBody');
    const note = body.locator('.nh-issue');
    if (topic) {
      await expect(note).toHaveAttribute('data-topic', topic);
      await expect(note.getByRole('button', { name: article, exact: true })).toBeVisible();
      if (topic === 'pledge') await expect(note).toContainText('제10조 제2항');
      if (topic === 'choice') await expect(note).toContainText('기간 경과 시 불이익');
      if (topic === 'gazette') await expect(note).toContainText('선서 면제');
    } else {
      await expect(note).toHaveCount(0);
      await expect(body.locator('[data-path=dual]')).toBeVisible();
    }
    await page.keyboard.press('Escape');
    await expect(page.locator('.nh-hero [data-action=open-pathfinder]')).toBeFocused();
  }
});

test('the dated law reader rejects a changed edition, retains the official link and supports retry', async ({
  page,
}) => {
  const address = '**/data/nationality-act-286415.json';
  const changed = readFileSync(
    new URL('../../data/nationality-act-286415.json', import.meta.url),
    'utf8',
  ).replace('5년 이상 계속', '55년 이상 계속');
  expect(changed).toContain('55년 이상 계속');
  await page.route(address, (r) => r.fulfill({ body: changed, contentType: 'application/json' }), {
    times: 1,
  });
  await page.goto('/new-home.html?lang=ko#hub');
  await page.locator('.nh-hub-item[data-id=naturalization-general]').click();
  const note = page.locator('#detailBody .nh-act');
  const button = note.getByRole('button', { name: '제5조', exact: true });
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(note.getByRole('alert')).toBeVisible();
  await expect(note).not.toContainText('55년 이상 계속');
  await expect(note.locator('a')).toHaveAttribute(
    'href',
    'https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=286415',
  );
  await page.route(address, (r) => r.abort(), { times: 1 });
  await note.getByRole('button', { name: '다시 시도' }).click();
  await expect(note.getByRole('alert')).toBeVisible();
  await note.getByRole('button', { name: '다시 시도' }).click();
  await expect(note.locator('.nh-provision')).toContainText('5년 이상 계속');
  await expect(note.locator('.nh-provision')).toContainText('제6조나 제7조');
  await note.getByRole('button', { name: '닫기' }).click();
  await expect(button).toBeFocused();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
});

test('a current or former Korean parent needs clarification in both journeys', async ({ page }) => {
  await page.goto('/new-home.html?lang=en');
  for (const [flow, values] of [
    ['readiness', ['unsure', 'unsure', 'unsure', 'na', 'parent', 'unsure', 'na', 'docs']],
    ['pathfinder', ['family', 'parentKorean', 'req']],
  ]) {
    await answer(page, flow, values);
    const body = page.locator('#' + flow + 'Body');
    const rule = body.locator('[data-nh-result] .nh-act');
    await expect(rule).toContainText('which law applied at the time');
    const cards = await body.locator('[data-path]').evaluateAll((cards) => cards.map((c) => c.dataset.path));
    expect(cards[0]).toBe('determination');
    expect(cards).toContain('family');
    expect(cards).toContain('special');
    await expect(body.locator('[data-path=family] .nh-act')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('.nh-hero [data-action=open-' + flow + ']')).toBeFocused();
  }
});

test('without the edition checker, the official link and numbers remain usable', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window.crypto, 'subtle', { value: undefined }));
  const loads = [];
  page.on('request', (req) => {
    if (req.url().includes('nationality-act-')) loads.push(req.url());
  });
  await page.goto('/new-home.html?lang=ko#hub');
  await page.locator('.nh-hub-item[data-id=naturalization-general]').click();
  const law = page.locator('#detailBody .nh-act');
  await expect(law.getByRole('link')).toHaveAttribute(
    'href',
    'https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=286415',
  );
  await expect(law.locator('.nh-law-numbers')).toHaveText('제5조 · 제6조 · 제7조');
  await expect(law.getByRole('button')).toHaveCount(0);
  expect(loads).toHaveLength(0);
});

test('a partial pack or a changed statutory number cannot replace the original guide', async ({ page }) => {
  const original = JSON.parse(
    readFileSync(new URL('../../data/i18n/nationality/zh-CN.json', import.meta.url), 'utf8'),
  );
  const missing = structuredClone(original);
  const changed = structuredClone(original);
  const key = Object.keys(changed.labels).find((key) => key.includes('F-5'));
  expect(key).toBeTruthy();
  delete missing.labels[key];
  changed.labels[key] = changed.labels[key].replace('F-5', 'F-9');
  const label = '혼인 간이귀화';
  const deliveries = [];
  const retry = page.locator('#nhLangNote button');
  for (const [index, pack] of [missing, changed, original].entries()) {
    await page.route(
      '**/data/i18n/nationality/zh-CN.json',
      (route) => {
        deliveries.push(index);
        return route.fulfill({ json: pack });
      },
      { times: 1 },
    );
    if (index === 0) {
      await page.goto('/new-home.html?lang=zh-CN#hub');
      await page.locator('#afterList input').first().check();
    } else {
      await retry.click();
      await expect(page.locator('#langBtn')).not.toHaveAttribute('aria-busy', 'true');
    }
    expect(deliveries).toEqual(Array.from({ length: index + 1 }, (_, i) => i));
    await expect(retry).toHaveCount(pack === original ? 0 : 1);
    await expect(page.locator('#afterList input').first()).toBeChecked();
    await page.locator('[data-id=naturalization-simplified]').click();
    await expect(page.locator('#detailBody [data-path=marriage] .nh-path-head-text strong')).toHaveText(
      pack === original ? original.labels[label] : label,
    );
    await expect(page.locator('#detailBody')).not.toContainText('F-9');
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-id=naturalization-simplified]')).toBeFocused();
  }
});

for (const entry of ['en', 'vi']) {
  test(
    'a newer language can be used before an earlier response arrives (open in ' + entry + ')',
    async ({ page }) => {
      const language = page.locator('#langBtn');
      const guide = page.locator('main');
      const viFile = '/data/i18n/nationality/vi.json';
      let finish;
      const block = new Promise((resolve) => {
        finish = resolve;
      });
      const started = page.waitForRequest('**' + viFile);
      let count = 0;
      await page.route('**' + viFile, async (route) => {
        count++;
        await block;
        await route.continue();
      });
      const choose = async (code) => {
        await language.click();
        await page.locator('#nhLangMenu [data-lang=' + code + ']').click();
      };
      try {
        await page.goto('/new-home.html?lang=' + entry + '#dashboard');
        if (entry === 'en') {
          await expect(guide).toHaveAttribute('lang', 'en');
          await choose('vi');
        }
        await started;
        await choose('ar');
        await expect(language).toBeFocused();
        await expect(language).not.toHaveAttribute('aria-busy', 'true');
        await expect(guide).toHaveAttribute('lang', 'ar', { timeout: 2000 });
        await expect(guide).toHaveAttribute('dir', 'rtl');
        const trigger = page.locator('.nh-hero [data-action=open-readiness]');
        await trigger.click();
        const input = page.locator('#readinessBody input').first();
        await input.check();
        await input.focus();
        const completed = page.waitForResponse('**' + viFile);
        finish();
        await (await completed).finished();
        await page.evaluate(() => window.VisableNationalityGuide.prepare('vi'));
        await expect(input).toBeChecked();
        await expect(input).toBeFocused();
        await expect(page.locator('#readinessModal')).toHaveAttribute('lang', 'ar');
        await expect(guide).toHaveAttribute('lang', 'ar');
        expect(await page.evaluate(() => localStorage.getItem('paradiso:language'))).toEqual('ar');
        await page.keyboard.press('Escape');
        await expect(trigger).toBeFocused();
        await expect(page).toHaveURL(/lang=ar#dashboard$/);
        await choose('vi');
        await expect(guide).toHaveAttribute('lang', 'vi');
        await expect(guide).toHaveAttribute('dir', 'ltr');
        expect(count).toBe(1);
      } finally {
        finish();
      }
    },
  );
}

for (const lang of ['ru', 'tl']) {
  test(
    'long ' + lang + ' labels cannot push the survey controls out of a narrow viewport',
    async ({ page }) => {
      await page.goto('/new-home.html?lang=' + lang);
      await expect(page.locator('main')).toHaveAttribute('lang', lang);
      await expect(page.locator('main')).not.toHaveAttribute('aria-busy', 'true');
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(1);
      await page.locator('.nh-hero [data-action=open-readiness]').click();
      await page.locator('#readinessBody input').first().check();
      const next = page.locator('#readinessFoot button.primary');
      await expect(next).toBeInViewport({ ratio: 1 });
      await next.click();
      await expect(page.locator('#readinessBody [role=progressbar]')).toHaveAttribute('aria-valuenow', '2');
    },
  );
}
