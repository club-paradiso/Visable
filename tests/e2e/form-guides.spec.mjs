import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
const data = (file) => JSON.parse(readFileSync(new URL('../../data/' + file, import.meta.url), 'utf8'));
const definitions = data('form_definitions.json');
async function open(page, query = '') {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/form-helper.html?' + query);
  await expect(page.locator('body')).toHaveClass(/fh-ready/);
}

test('leaving a form while a redraw is pending never paints the previous template on the directory', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.stack || e.message));
  await open(page, 'form=F08');
  // Model two taps before the scheduled 60ms preview draw, in the same turn.
  await page.evaluate(() => {
    document.querySelector('#fhStart').click();
    document.querySelector('#fhMobileBar .fh-btn-ghost').click();
    document.querySelector('#fhExplain .fh-crumbs a').click();
  });
  await expect(page.locator('#fhSearch')).toBeVisible();
  await page.evaluate(() => new Promise((done) => setTimeout(done, 150)));
  expect(errors).toEqual([]);
});

test('one row per supported task, all original groups, and translated searches with a dedicated result', async ({
  page,
}) => {
  await open(page, 'lang=fr');
  const group = page.locator('#fhFormGroup');
  const list = page.locator('#fhBrowse [data-form]');
  await expect(list).toHaveCount(Object.keys(definitions.forms).length);
  const ids = () => list.evaluateAll((nodes) => nodes.map((el) => el.dataset.form).sort());
  expect(await ids()).toEqual(Object.keys(definitions.forms).sort());
  expect(
    await page
      .locator('.fh-filter [role="status"]')
      .evaluate((el) => el.clientHeight < 1.5 * parseFloat(getComputedStyle(el).lineHeight)),
  ).toBe(true);
  for (const item of definitions.groups) {
    await group.selectOption(item.id);
    expect(await ids()).toEqual(
      Object.keys(definitions.forms)
        .filter((id) => definitions.forms[id].groups.includes(item.id))
        .sort(),
    );
  }
  await group.selectOption('overseas');
  const input = page.locator('#fhSearch');
  for (const [query, expected] of [
    ['changement d’adresse', 'F08'],
    ['demande integree', 'F01'],
    ['Hébergement', 'F06'],
    ['F-4', 'F04'],
    ['주소 변경', 'F08'],
    ['address change', 'F08'],
  ]) {
    await input.fill(query);
    await expect(page.locator('#fhResults .fh-result').first()).toHaveAttribute('data-form', expected);
  }
  await input.fill('');
  await expect(group).toHaveValue('overseas');
  await page.locator('#fhBrowse [data-form="F04"]').click();
  await expect(page.locator('#fhExplain h1')).toHaveText(data('document_terms/fr.json').labels.doc_form_f04);
  await page.locator('.fh-original summary').click();
  await expect(page.locator('.fh-original [lang="ko"]')).toContainText(definitions.forms.F04.attachments.ko);
  await page.goBack();
  await expect(group).toHaveValue('overseas');
  await page.selectOption('#fhLang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(group).toHaveValue('overseas');
  await expect(page.locator('#fhGroupLead')).toHaveText(
    data('i18n/form-guides/ar.json').labels[definitions.groups.find((g) => g.id === 'overseas').lead.ko],
  );
});

test('certificate choices start blank, stay independent and map to the same document boxes in another language', async ({
  page,
}) => {
  await open(page, 'lang=vi&form=F10');
  await page.locator('#fhStart').click();
  await page.locator('#fhMobileBar .fh-btn-primary').click();
  await page.locator('label[for="f_cert_reg"]').click();
  const fields = ['prev_regno', 'prev_name', 'prev_addr', 'prev_status', 'addr_en'];
  async function marked() {
    return page.evaluate((keys) => {
      const { engine, data, state } = window.VisableFormHelper;
      const values = engine.overlayValues(data.defs.forms.F10, state.values.F10);
      return Object.keys(values)
        .filter((key) => keys.some((field) => key.startsWith(field + '_')) && values[key] === true)
        .sort();
    }, fields);
  }
  expect(await marked()).toEqual([]);
  const choices = fields.map((key, i) => [key, i % 2 ? 'yes' : 'no']);
  for (const [key, value] of choices) {
    const row = page.locator('[data-key="' + key + '"]');
    await expect(row.locator('input[type=radio]')).toHaveCount(2);
    await expect(row.locator('input:checked')).toHaveCount(0);
    await row.locator('label:has(input[value="' + value + '"])').click();
  }
  const chosen = choices.map(([key, value]) => key + '_' + value).sort();
  expect(await marked()).toEqual(chosen);
  await page.selectOption('#fhLang', 'fr');
  await expect(page.locator('[data-key="prev_regno"] .fh-label')).toContainText(
    'Inclure les anciens numéros',
  );
  expect(await marked()).toEqual(chosen);
  for (const [key, choice] of choices)
    await expect(page.locator('[data-key="' + key + '"] input:checked')).toHaveValue(choice);
  await page.locator('label[for="f_cert_reg"]').click();
  expect(await marked()).toEqual([]);
  await expect(page.locator('[data-key="prev_regno"]')).toHaveCount(0);
});

test('workplace changes preserve both employers, while a first job never prints the previous one', async ({
  page,
}) => {
  const requests = [];
  page.on('request', (r) => requests.push(r.url() + ' ' + (r.postData() || '')));
  await open(page, 'form=F13&lang=vi');
  const next = () => page.locator('#fhMobileBar .fh-btn-primary').click();
  const prev = () => page.locator('#fhMobileBar .fh-btn-ghost').click();
  const select = (value) =>
    page.locator('[data-key="reason"] label:has(input[value="' + value + '"])').click();
  await page.locator('#fhStart').click();
  await next();
  await select('change');
  await next();
  await expect(page.locator('[data-key="prev_name"] .fh-label')).toContainText('nơi làm việc cũ');
  await expect(page.locator('[data-key="cur_name"] .fh-label')).toContainText('nơi làm việc hiện tại');
  await page.fill('#f_prev_name', 'FORMTESTBEFORE');
  await page.fill('#f_cur_name', 'FORMTESTAFTER');
  const printed = () =>
    page.evaluate(() => {
      const { engine, data, state } = window.VisableFormHelper;
      const values = engine.overlayValues(data.defs.forms.F13, state.values.F13);
      return [values.prev_name || '', values.cur_name || ''];
    });
  const both = ['FORMTESTBEFORE', 'FORMTESTAFTER'];
  expect(await printed()).toEqual(both);
  await page.selectOption('#fhLang', 'ja');
  await expect(page.locator('[data-key="cur_name"] .fh-label')).toContainText('現在の勤務先');
  expect(await printed()).toEqual(both);
  await prev();
  await select('first');
  await next();
  await expect(page.locator('#f_prev_name')).toHaveCount(0);
  expect(await printed()).toEqual(['', both[1]]);
  await prev();
  await select('change');
  await next();
  expect(await printed()).toEqual(both);
  // Values can persist in RAM in the active tab, never in links or web storage.
  const exposed = await page.evaluate(() =>
    JSON.stringify([localStorage, sessionStorage, location.href, history.state]),
  );
  expect([exposed, ...requests].join(' ')).not.toContain('FORMTEST');
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/fh-ready/);
  expect(await printed()).toEqual(['', '']);
});

test('language loss, malformed responses and a stale translation cannot erase a local draft', async ({
  page,
}) => {
  const seen = [];
  let release;
  const wait = new Promise((resolve) => (release = resolve));
  await page.route('**/form-guides/*.json', async (route) => {
    const request = route.request();
    const lang = request.url().split('/').at(-1).split('.')[0];
    seen.push({ lang, referrer: request.headers().referer || '' });
    if (lang === 'fr') {
      await wait;
      return route.fulfill({ json: data('i18n/form-guides/fr.json') });
    }
    if (lang === 'ru')
      return route.fulfill({ json: { version: 1, language: 'ru', labels: { 성명: '<b>altered</b>' } } });
    if (lang === 'es') return route.fulfill({ json: data('i18n/form-guides/vi.json') });
    if (lang === 'de') return route.fulfill({ status: 503, body: '' });
    return route.continue();
  });
  await open(page, 'lang=en&form=F08');
  await page.locator('#fhStart').click();
  await page.fill('#f_name', 'FORMTESTDRAFT');
  expect(seen).toEqual([]);
  const field = page.locator('[data-key="name"] .fh-label');
  for (const lang of ['de', 'es', 'ru']) {
    await page.selectOption('#fhLang', lang);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(field).toContainText('Full name');
    await expect(field).not.toContainText('altered');
    await expect(page.locator('#f_name')).toHaveValue('FORMTESTDRAFT');
  }
  await page.selectOption('#fhLang', 'fr');
  await expect.poll(() => seen.some((r) => r.lang === 'fr')).toBe(true);
  await page.selectOption('#fhLang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(field).toContainText(data('i18n/form-guides/ar.json').labels['성명']);
  await page.fill('#f_name', 'FORMTESTUPDATED');
  const late = page.waitForResponse('**/form-guides/fr.json');
  release();
  await late;
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  );
  await expect(page.locator('#f_name')).toHaveValue('FORMTESTUPDATED');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('#fhLang')).toHaveValue('ar');
  expect(seen.map((r) => r.lang)).toEqual(['de', 'es', 'ru', 'fr', 'ar']);
  expect(seen.every((r) => !r.referrer)).toBe(true);
});

test('a revision date is not a list of annex numbers and excluded forms wrap at 320px', async ({ page }) => {
  await open(page, 'lang=id');
  const input = page.locator('#fhSearch');
  await input.fill(data('i18n/form-guides/id.json').labels[definitions.forms.F08.number.ko]);
  await expect(page.locator('#fhResults .fh-result')).toHaveCount(1, { timeout: 1500 });
  await expect(page.locator('#fhResults .fh-result')).toHaveAttribute('data-form', 'F08');
  for (const query of ['난민', '출국기한유예', '제12호서식', '제14호서식', '12']) {
    await input.fill(query);
    await expect(page.locator('#fhResults .fh-result-static').first()).toBeVisible();
    const extra = await page.evaluate(() =>
      Math.max(
        document.documentElement.scrollWidth - innerWidth,
        ...[...document.querySelectorAll('#fhResults .fh-result, #fhResults .fh-handoff')].map(
          (el) => el.scrollWidth - el.clientWidth,
        ),
      ),
    );
    expect(extra, query).toBeLessThanOrEqual(1);
  }
});

test('long translations keep the language selector and first text field clear of adjacent actions', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'form=F08&lang=id');
  const picker = page.locator('#fhLang');
  await expect(picker).toHaveValue('id');
  expect((await picker.boundingBox()).width).toBeGreaterThanOrEqual(160);
  await expect(page.locator('#fhLinks #fhTheme')).toBeVisible();
  await page.locator('#fhStart').click();
  const first = page.locator('#f_name');
  for (const lang of ['id', 'ru', 'uk', 'de', 'tl']) {
    if (lang !== 'id') await picker.selectOption(lang);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(first).toBeVisible();
    const rect = await first.boundingBox();
    expect(rect.y).toBeGreaterThanOrEqual(0);
    expect(rect.y + rect.height, lang).toBeLessThanOrEqual((await page.locator('#fhMobileBar').boundingBox()).y);
    await expect(page.locator('#fhEdit [data-key=name] .fh-official')).toContainText('성명');
    for (const button of await page.locator('#fhMobileBar button').all()) {
      const size = await button.boundingBox();
      expect(size.height).toBeGreaterThanOrEqual(44);
      expect(size.height).toBeLessThanOrEqual(50);
    }
  }
});
