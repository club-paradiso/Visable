// Golden: status search → interpretation, procedure question, subcodes, unknown
// codes, shareable ?q= URLs, and guidance language. Expected names come from
// visa_data.json / data/i18n/visa-names.json; copy from fixtures/guidance-strings.mjs.
import { test, expect } from '@playwright/test';
import { LOCALES, visaRecord, subcodeRecord, VISA_NAMES, STAY_EDITION, GUIDANCE, pack } from '../helpers/data.mjs';
import { GUIDANCE_STR as STR, fill } from '../fixtures/guidance-strings.mjs';
import { boot, search, guidanceHeading, mainText, normalize } from '../helpers/page.mjs';

import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const zh = {};
runInNewContext(readFileSync(new URL('../../../assets/js/zh-traditional.js', import.meta.url), 'utf8'), zh);

const d2 = visaRecord('D-2');

test.describe('exact status code', () => {
  test('D-2 (ko): interpretation, procedure question, disclaimer, ?q= in the URL', async ({ page }) => {
    const errors = await boot(page);
    await search(page, 'D-2');
    const text = normalize(await mainText(page));
    expect(text).toContain(`${STR.ko.interpLabel}: D-2 ${d2.name}`);
    expect(text).toContain(fill(STR.ko.askProcedure, { status: 'D-2' }));
    expect(text).toContain(STR.ko.askProcedureHint);
    // Procedure options are offered as buttons, extension among them.
    await expect(page.getByRole('button', { name: '체류기간 연장', exact: true }).first()).toBeVisible();
    expect(text).toContain(STR.ko.disclaimer);
    expect(text).toContain(STR.ko.disclaimerMore);
    expect(new URL(page.url()).searchParams.get('q')).toBe('D-2');
    expect(errors).toEqual([]);
  });

  test('D-2 (en): the same question in English with the English visa name', async ({ page }) => {
    await boot(page, { query: { lang: 'en' } });
    await search(page, 'D-2');
    const text = normalize(await mainText(page));
    expect(text).toContain(`${STR.en.interpLabel}: D-2 ${VISA_NAMES['D-2'].en}`);
    expect(text).toContain(fill(STR.en.askProcedure, { status: 'D-2' }));
    expect(text).toContain(STR.en.disclaimer);
  });

  test('a ?q= URL opens straight into the searched state (no landing)', async ({ page }) => {
    await boot(page, { query: { q: 'D-2' } });
    await expect(guidanceHeading(page, 'D-2')).toBeAttached({ timeout: 30_000 });
    const text = normalize(await mainText(page));
    expect(text).toContain(fill(STR.ko.askProcedure, { status: 'D-2' }));
    await expect(page.locator('#civicQuery')).toBeHidden();
  });
});

test.describe('subcodes are never flattened into the parent', () => {
  test('E-7-1 is interpreted as E-7-1, not E-7', async ({ page }) => {
    const { parent, sub } = subcodeRecord('E-7-1');
    await boot(page);
    await search(page, 'E-7-1');
    const text = normalize(await mainText(page));
    expect(text).toContain(`${STR.ko.interpLabel}: E-7-1`);
    expect(text).not.toContain(`${STR.ko.interpLabel}: E-7 ${parent.name}`);
    expect(text).toContain(fill(STR.ko.askProcedure, { status: 'E-7-1' }));
    // The subcode's own name (visa_data.json E-7.subCodes) leads the interpretation.
    expect(text).toContain(sub.name.replace(/\(.*$/, '').trim());
  });
});

test.describe('fail-closed on unknown codes', () => {
  test('Z-9 is reported as not in the current edition; no documents or fees are shown', async ({ page }) => {
    await boot(page);
    await search(page, 'Z-9');
    const text = normalize(await mainText(page));
    // Unknown-code review now identifies both manuals down to the day.
    // This code has no documented parent. Never offer an invented correction.
    const visa = GUIDANCE.sources.visa_manual_2026_10_19;
    expect(text).toContain(fill(pack('ko').civic.notACode, { code: '\u2066Z-9\u2069' }));
    expect(text).toContain(fill(pack('ko').statusCodeSources, {
      visa: '\u2066' + visa.date + '\u2069',
      stay: '\u2066' + STAY_EDITION.date + '\u2069',
    }));
    expect(text).toContain(STR.ko.noStatus);
    expect(text).not.toContain(STR.ko.docsTitle);
    expect(text).not.toContain('₩');
    expect(text).toContain(STR.ko.disclaimer);
    expect(text).toContain(STR.ko.wmCta);
  });
});

test('the guidance heading, disclaimer and procedure prompt use the selected UI language', async ({ page }) => {
  test.slow();
  for (const locale of LOCALES) {
    await page.goto('about:blank');
    await boot(page, { query: { lang: locale, q: 'D-2' } });
    const ui = pack(locale);
    const display = (s) => locale === 'zh-TW' ? zh.ParadisoZhT.convert(s) : s;
    const native = locale === 'ko' || locale === 'en';
    const heading = native ? guidanceHeading(page, 'D-2') : page.getByRole('heading', {
      level: 1, name: display(ui.statusSearchTitle) + ' · \u2068D-2\u2069', exact: true,
    });
    await expect(heading).toBeAttached({ timeout: 30_000 });
    const text = normalize(await mainText(page));
    const prompt = native ? fill(STR[locale].askProcedure, { status: 'D-2' })
      : display(fill(ui.statusActionPrompt, { code:'\u2066D-2\u2069' }));
    expect(text, locale).toContain(native ? STR[locale].disclaimer : display(ui.statusNotice));
    expect(text, locale).toContain(prompt);
    expect(text, locale).toContain(native ? STR[locale].askProcedureHint : display(ui.statusActionHint));
    await expect(page.getByRole('heading', { name:prompt, exact:true })).toBeVisible();
  }
});
