import { test, expect } from '@playwright/test';

const checklists = '/immigration-checklists.html';
const scenario = checklists + '?procedure=extension&scenario=e-0596';
const passport = '#doc-chk-e-0596-1';
const first = '#doc-chk-e-0596-0';
const key = 'visable.checklists.progress.v2.e-0596';
const legacy = 'visable.checklists.checked.v1';
const v1 = { 'e-0596': ['여권', '이전판에만 있는 항목'], 'e-0597': ['수수료'] };
const errors = new WeakMap();

test.beforeEach(async ({ page }) => {
  errors.set(page, []);
  page.on('pageerror', (e) => errors.get(page).push(e.message));
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));

test('all compiled scenarios keep restrictions, omissions and cross-references out of progress', async ({
  page,
}) => {
  await page.goto(checklists);
  await expect(page.locator('#count')).toContainText('224');
  const result = await page.evaluate(() => {
    const { state, parseRequiredDocsStructured: parse } = window.__VISABLE_INTERNALS;
    const progress = window.VisableChecklistProgress;
    const stats = { rows: 0, missing: 0, restricted: 0, lists: 0, bad: [] };
    for (const data of Object.values(state.datasets))
      for (const item of data.items) {
        stats.rows++;
        const parsed = parse(item.required_text, item);
        const labels = parsed.items.map((x) => x.label);
        if (parsed.restrictions.length) stats.restricted++;
        if (parsed.unlisted) stats.missing++;
        const blocked = parsed.restrictions.length || parsed.unlisted;
        if (
          (blocked && labels.length) ||
          (!blocked && !labels.length) ||
          new Set(labels).size !== labels.length ||
          labels.some((x) =>
            /목록.*(?:없음|않음)|변경 불가|대상 아님|행 참조|해당사항 없음|확인 불가|독립된 제출서류표/.test(
              x,
            ),
          )
        ) {
          stats.bad.push(item.id);
        }
        if (!blocked) {
          stats.lists++;
          const before = progress.read(item.id);
          const saved = progress.save(before, item, labels, new Set(labels), false);
          const marks = progress.markSet(saved, item, labels);
          const changed = progress.markSet(saved, { ...item, conditional_text: '다른 조건' }, labels);
          if (
            saved.error ||
            !saved.record ||
            marks.labels.length !== labels.length ||
            changed.labels.length ||
            !changed.review ||
            progress.erase(saved).error
          )
            stats.bad.push(item.id);
        }
      }
    return stats;
  });
  expect(result).toEqual({ rows: 647, missing: 91, restricted: 15, lists: 541, bad: [] });
  await page.goto(checklists + '?procedure=change&scenario=c-0101');
  await expect(page.locator('.restriction-card')).toContainText('변경 불가');
  await expect(page.locator('#ic-raw')).toContainText('통합신청서');
  await expect(page.locator('#checklist-progress-track')).toBeHidden();
  await expect(page.locator('#baseline-docs-list input')).toHaveCount(0);
  await expect(page.locator('#ic-save')).toHaveCount(0);
});

test('tab-only marks follow My Stay, language, private resume and a fresh tab', async ({ page, context }) => {
  await page.goto(scenario);
  await expect(page.locator('#baseline-docs-list input')).toHaveCount(7);
  await page.check(passport);
  await expect(page.locator('#progress-fraction')).toContainText('1 / 7');
  await page.selectOption('#lang-select', 'en');
  await expect(page.locator('#step-4-title')).toContainText('Personalized Document Checklist');
  await expect(page.locator(passport)).toBeChecked();
  expect(
    await page.evaluate(
      ([k, l]) => [localStorage.getItem(k), localStorage.getItem(l), sessionStorage.getItem(k)],
      [key, legacy],
    ),
  ).toEqual([null, null, expect.not.stringMatching(/여권|passport|office|address/)]);
  await page.click('#ic-stay');
  const resume = page.locator('#my-checklists a');
  await expect(resume).toContainText('1 / 7');
  await expect(resume).not.toHaveAttribute('href', /e-0596|D-2|extension/);
  await resume.click();
  await expect(page.locator(passport)).toBeChecked();
  expect(page.url()).not.toMatch(/e-0596|D-2|extension|via=/);
  await page.reload();
  await expect(page.locator(passport)).toBeChecked();
  const fresh = await context.newPage();
  await fresh.route('**/api/**', (r) => r.abort());
  await fresh.goto(scenario);
  await expect(fresh.locator(passport)).not.toBeChecked();
  await fresh.close();
  await page.uncheck(passport);
  await expect(page.locator('#progress-fraction')).toContainText('0 of 7');
  await page.click('#ic-stay');
  await expect(resume).toContainText('0 / 7');
  page.once('dialog', (d) => d.accept());
  await page.locator('#my-checklists button').click();
  await expect(page.locator('#my-checklists')).toHaveCount(0);
  expect(await page.evaluate((k) => sessionStorage.getItem(k), key)).toBeNull();
});

test('device save is explicit, reversible, and cannot overwrite changes in another tab', async ({
  page,
  context,
}) => {
  await page.goto(scenario);
  await page.check(passport);
  await page.click('#ic-save');
  await expect(page.locator('#ic-save')).toContainText('이 탭에서만');
  expect(await page.evaluate((k) => [!!localStorage.getItem(k), sessionStorage.getItem(k)], key)).toEqual([
    true,
    null,
  ]);
  const other = await context.newPage();
  await other.route('**/api/**', (r) => r.abort());
  await other.goto(scenario);
  await expect(other.locator(passport)).toBeChecked();
  await other.check(first);
  await expect(other.locator('#progress-fraction')).toContainText('2 / 7');
  await page.locator(passport).click();
  await expect(page.locator('#ic-status')).toContainText('다른 탭');
  await expect(page.locator(passport)).toBeChecked();
  await other.close();
  await page.reload();
  await expect(page.locator(first)).toBeChecked();
  await page.click('#ic-save');
  expect(await page.evaluate((k) => [localStorage.getItem(k), !!sessionStorage.getItem(k)], key)).toEqual([
    null,
    true,
  ]);
  page.once('dialog', (d) => d.accept());
  await page.click('#checklist-clear-checks-btn');
  await expect(page.locator('#baseline-docs-list input:checked')).toHaveCount(0);
  expect(await page.evaluate((k) => sessionStorage.getItem(k), key)).toBeNull();
});

test('source changes, unconfirmed drafts, and edited office labels never silently become current marks', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'visable.checklists.nationalDrafts.v1',
      JSON.stringify({ 'e-0596': { required_text: '수정한 초안' } }),
    );
    localStorage.setItem(
      'visable.checklists.officeDrafts.v1',
      JSON.stringify({
        'e-0596@jeju': {
          review_state: 'OFFICIAL_LOCAL_GUIDANCE',
          changes: { required_text: '확인되지 않은 관서 초안' },
        },
      }),
    );
  });
  await page.goto(scenario + '&office=jeju');
  await expect(page.locator('#guided-step-4')).not.toContainText('초안');
  await expect(page.locator('#office-docs-content')).not.toContainText('확인되지 않은 관서');
  await page.check(passport);
  await page.route('**/data/immigration-checklists/extension-202609.json', async (r) => {
    const res = await r.fetch(),
      json = await res.json();
    json.items.find((x) => x.id === 'e-0596').conditional_text += ' (테스트용 변경)';
    await r.fulfill({ json });
  });
  await page.reload();
  await expect(page.locator('#ic-status')).toContainText('목록이 바뀌어');
  await expect(page.locator(passport)).toBeDisabled();
  await expect(page.locator(passport)).not.toBeChecked();
  expect(await page.evaluate((k) => JSON.parse(sessionStorage.getItem(k)).marks.length, key)).toBe(1);
});

test('legacy marks are reviewed separately, never silently imported or erased', async ({ page }) => {
  await page.addInitScript(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [legacy, v1]);
  await page.goto(scenario);
  await expect(page.locator(passport)).not.toBeChecked();
  await page.locator('.ic-old summary').click();
  await expect(page.locator('.ic-old ul')).toHaveText('여권');
  await page.locator('.ic-old button').first().click();
  await expect(page.locator(passport)).toBeChecked();
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), legacy)).toEqual(v1);
  await page.locator('.ic-old summary').click();
  page.once('dialog', (d) => d.accept());
  await page.locator('.ic-old button').last().click();
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), legacy)).toEqual({
    'e-0597': ['수수료'],
  });
  await expect(page.locator(passport)).toBeChecked();
});

test('guided Back and Forward restore the chosen status and row but not a free text query in the URL', async ({
  page,
}) => {
  await page.goto(checklists);
  await expect(page.locator('#count')).toContainText('224');
  await page.click('.task-card[data-procedure=extension]');
  await page.fill('#status-picker-input', 'D2');
  await page
    .locator('#status-candidate-grid .candidate-item-btn')
    .filter({ hasText: /D-2유학/ })
    .first()
    .click();
  await page.locator('.scenario-choice-card').first().click();
  await expect(page.locator('#guided-step-4')).toBeVisible();
  await page.check(passport);
  await page.goBack();
  await expect(page.locator('#guided-step-3')).toBeVisible();
  await expect(page.locator('#step-3-code-pill')).toHaveText('D-2');
  await page.goBack();
  await expect(page.locator('#guided-step-2')).toBeVisible();
  await page.goForward();
  await page.goForward();
  await expect(page.locator(passport)).toBeChecked();
  expect(page.url()).not.toMatch(/D2|D-2|e-0596/);
  expect(await page.evaluate(() => JSON.stringify(history.state))).not.toMatch(/D2|D-2|e-0596/);
  await page.reload();
  await expect(page.locator(passport)).toBeChecked();
  await page.click('#guided-reset-btn');
  await page.click('.task-card[data-sub=residence]');
  await expect(page.locator('#status-picker-input')).toHaveValue('F-4');
  await expect(page.locator('#status-candidate-grid .candidate-item-btn').first()).toContainText('F-4');
  await expect(page.locator('#guided-step-4')).toBeHidden();
});

test('a missing snapshot offers a real retry without losing a typed filter or disclosing the failed request', async ({
  page,
}) => {
  let failed = true;
  await page.route('**/extension-202609.json', (r) => {
    if (failed) {
      failed = false;
      return r.fulfill({ status: 503, body: 'internal diagnostic' });
    }
    return r.continue();
  });
  await page.goto(checklists + '?lang=de');
  await expect(page.locator('#ic-load')).toContainText('geladen');
  await expect(page.locator('#cards')).not.toContainText(/internal diagnostic|HTTP|\.json/);
  await page.fill('#query', 'D-2-1');
  await page.locator('#ic-load button').click();
  await expect(page.locator('#cards .doc-card').first()).toContainText('D-2-1');
  await expect(page.locator('#query')).toHaveValue('D-2-1');
  await expect(page.locator('#ic-load')).toBeHidden();
});

test('a private transfer preview does not imply permission to save on this device or to include the selected office in links', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (v) => {
          window.lastCopy = v;
        },
      },
    });
    const put = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (this === localStorage && k.startsWith('visable.checklists.progress.'))
        throw new DOMException('blocked', 'QuotaExceededError');
      return put.call(this, k, v);
    };
  });
  await page.goto(scenario + '&office=jeju');
  await page.check(passport);
  await page.click('#ic-save');
  await expect(page.locator('#ic-status')).toContainText('저장할 수 없어요');
  expect(await page.evaluate((k) => [localStorage.getItem(k), !!sessionStorage.getItem(k)], key)).toEqual([
    null,
    true,
  ]);
  page.once('dialog', (d) => d.accept());
  await page.click('#checklist-copy-link-btn');
  await expect.poll(() => page.evaluate(() => window.lastCopy)).toContain('scenario=e-0596');
  expect(await page.evaluate(() => window.lastCopy)).not.toMatch(/jeju|office|code=|여권|checked|via=/);
  await page.reload();
  await expect(page.locator(passport)).toBeChecked();
});

test('a current mark requires explicit review and an exact row before entering a verified task', async ({
  page,
}) => {
  await page.goto(scenario);
  await page.check(passport);
  const action = page.locator('.checklist-preparation-import');
  await expect(action).not.toHaveAttribute('href', /e-0596|D-2/);
  await action.click();
  await page.click('#review');
  await expect(page.locator('.item input:checked')).toHaveCount(0);
  await page.getByText('기존 목록에서 같은 항목 확인').click();
  await page.getByText('표시된 항목만 가져오기').click();
  await expect(page.locator('[id="check-extension.passport"]')).toBeChecked();
  await expect(page.locator('.item input:checked')).toHaveCount(1);
  expect(page.url()).not.toMatch(/e-0596|D-2/);
});

test('feedback stays local and does not include a selected status, office, or identifying text', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (v) => {
          window.clip = v;
        },
      },
    });
  });
  const name = 'visable.beta.feedback.v1';
  const body = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET') body.push(r.url());
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(scenario + '&office=jeju&lang=de');
  await page.click('#open-feedback-btn');
  await expect(page.locator('#fb-note')).toContainText('Gerät');
  for (const sensitive of ['test@example.org', '０１０－１２３４－５６７８', 'M12345678', '000000-5000000']) {
    await page.fill('#fb-comment', sensitive);
    await page.click('#fb-submit-btn');
    await expect(page.locator('#fb-comment')).toHaveAttribute('aria-invalid', 'true');
    await page.click('#fb-copy-btn');
    expect(await page.evaluate((k) => [localStorage.getItem(k), window.clip || null], name)).toEqual([
      null,
      null,
    ]);
  }
  await page.fill('#fb-comment', 'Text layout <img onerror=alert(1)>');
  await page.click('#fb-copy-btn');
  await expect(page.locator('#fb-status-message')).toContainText('Kopiert');
  const expected = {
    category: 'translation',
    rating: 'helpful',
    comment: 'Text layout <img onerror=alert(1)>',
    context: { lang: 'de' },
  };
  expect(await page.evaluate(() => JSON.parse(window.clip))).toEqual(expected);
  await page.click('#fb-submit-btn');
  await expect(page.locator('#fb-status-message')).toContainText('gespeichert');
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), name)).toEqual([expected]);
  await page.click('#fb-cancel-btn');
  await page.click('#open-feedback-btn');
  await expect(page.locator('#fb-comment')).toHaveValue('');
  await page.click('#fb-stored summary');
  await expect(page.locator('#fb-entries p')).toHaveText(expected.comment);
  await expect(page.locator('#fb-entries img')).toHaveCount(0);
  page.once('dialog', (d) => d.accept());
  await page.locator('#fb-entries button').click();
  expect(await page.evaluate((k) => localStorage.getItem(k), name)).toBeNull();
  expect(body).toEqual([]);
});

test('failed feedback storage never reports success or discards the editable draft', async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'visable.beta.feedback.v1') throw new DOMException('test', 'QuotaExceededError');
      return set.call(this, k, v);
    };
  });
  await page.goto(checklists);
  await page.click('#open-feedback-btn');
  await page.fill('#fb-comment', '글자가 너무 작아요');
  await page.click('#fb-submit-btn');
  await expect(page.locator('#fb-status-message')).toContainText('저장할 수 없어요');
  await expect(page.locator('#fb-comment')).toHaveValue('글자가 너무 작아요');
  await page.keyboard.press('Escape');
  await expect(page.locator('#fb-comment')).toHaveValue('');
});

test('the F-5 card has to be reissued before expiry, distinct from permanent status', async ({ page }) => {
  await page.goto(checklists + '?procedure=extension&scenario=e-0766&lang=en');
  const card = page.locator('#baseline-docs-list .permanent-notice');
  await expect(card).toContainText('before it expires');
  await expect(page.locator('#baseline-docs-list [type=checkbox]')).toHaveCount(0);
  const articles = await card
    .locator('a')
    .evaluateAll((links) => links.map((x) => [decodeURI(x.href), x.rel]));
  expect(articles).toEqual([
    ['https://www.law.go.kr/법령/출입국관리법/제10조의3', 'noopener noreferrer'],
    ['https://www.law.go.kr/법령/출입국관리법/제33조', 'noopener noreferrer'],
    ['https://www.law.go.kr/법령/출입국관리법시행령/제42조의2', 'noopener noreferrer'],
  ]);
  await page.goto('/prepare.html?lang=ko&procedure=extension&current=F-5-1');
  await expect(page.locator('#conditions .permanent-notice')).toContainText('유효기간이 끝나기 전까지');
  await expect(page.locator('#documents a[href*="procedure=extension"]')).toHaveCount(0);
  await expect(page.locator('#documents a[href*="form-helper.html"]')).toBeVisible();
  await expect(page.locator('#kind option[value=visa]')).toHaveText('영주증 만료일');
  await page.selectOption('#current', 'D-2-1');
  await expect(page.locator('#conditions .permanent-notice')).toHaveCount(0);
  await expect(page.locator('#documents a[href*="procedure=extension"]')).toBeVisible();
});

test('saved dates stay editable, with separate card wording for F-5 in My Stay and calendar files', async ({
  page,
}) => {
  await page.goto('/prepare.html?lang=en#stay');
  await page.click('#stay-status');
  await page.selectOption('#stay-current', 'F-5-T');
  await expect(page.locator('#stay-card-note')).toContainText('before it expires');
  await expect(page.locator('#stay-expiry')).toHaveAccessibleName('Permanent resident card expiry');
  await page.fill('#stay-expiry', '2031-10-04');
  await page.click('#stay-apply');
  await page.reload();
  await expect(page.locator('#stay-head')).toContainText('Permanent resident card expiry');
  await expect(page.locator('#stay-head')).toContainText('2031-10-04');
  await page.click('#stay-schedule');
  const when = page.locator('.stay-row').filter({ hasText: '2031-10-04' });
  await expect(when).toContainText('Permanent resident card expiry');
  const pending = page.waitForEvent('download');
  await when.getByRole('button', { name: /ics/ }).click();
  const file = await pending;
  const { readFile } = await import('node:fs/promises');
  const ics = await readFile(await file.path(), 'utf-8');
  expect(ics).toContain('Permanent resident card expiry');
  expect(ics).not.toContain('F-5');
  await page.click('#stay-status');
  await page.selectOption('#stay-current', 'D-2');
  await expect(page.locator('#stay-card-note')).toBeHidden();
  await expect(page.locator('#stay-expiry')).not.toHaveAccessibleName('Permanent resident card expiry');
  await expect(page.locator('#stay-expiry')).toHaveValue('2031-10-04');
});

test('long Filipino procedure labels wrap, with system brightness independent of the old skin', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => {
    localStorage.setItem('paradiso:brightness', 'system');
    localStorage.setItem('visable:theme', 'stamp');
  });
  for (const path of [checklists, '/enforcement.html']) {
    await page.goto(path + '?lang=tl&theme=chrome');
    await expect(page.locator('html')).toHaveAttribute('data-vt', 'default');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate(() => localStorage.getItem('visable:theme'))).toBe('stamp');
    if (path === checklists) {
      await expect(page.locator('#count')).toContainText('224');
      await expect(page.locator('.segmented span').last()).toContainText('Pagpaparehistro');
      expect(
        await page.evaluate(
          () => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth,
        ),
      ).toBeLessThanOrEqual(1);
      await page.fill('#query', '____noSuchDoc999');
      await expect(page.locator('#cards .empty')).toContainText('Walang katugmang resulta');
      await page.click('#reset');
      await expect(page.locator('#count')).toContainText('224');
    }
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark');
    await page.emulateMedia({ colorScheme: 'dark' });
  }
});
