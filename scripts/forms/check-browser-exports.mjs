// Exercise the production renderer and downloaded PDFs with existing synthetic
// fixtures. These are layout checks. The interactive path is in tests/e2e/.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { chromium, webkit } from 'playwright';

const origin = new URL(process.env.FHBASE || 'http://127.0.0.1:4173');
assert.ok(origin.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(origin.hostname));
const engine = process.argv[2] || 'chromium';
assert.ok(['chromium', 'webkit'].includes(engine));
const client = engine === 'chromium' ? chromium : webkit;
const sampleData = JSON.parse(readFileSync('tests/fixtures/form_field_samples.json'));
const schemas = JSON.parse(readFileSync('data/form_schemas.json')).forms;
const cases = Object.keys(sampleData).filter((key) => !key.startsWith('_'));
const versions = new Set();
const fail = [];
const browser = await client.launch({ executablePath: client.executablePath() });
const temp = mkdtempSync(join(tmpdir(), 'visable-form-qa-'));
try {
  for (const key of cases) {
    const form = key.split('_')[0];
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      locale: 'ko-KR',
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    const errors = [];
    page.on('pageerror', () => errors.push('page'));
    page.setDefaultTimeout(20000);
    await page.route('**/*', (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (['blob:', 'data:'].includes(url.protocol)) return route.continue();
      if (url.origin === origin.origin && req.method() === 'GET' && !url.pathname.startsWith('/api/'))
        return route.continue();
      errors.push('network');
      return route.abort();
    });
    try {
      await page.goto(new URL('/form-helper.html?form=' + form, origin).href);
      await page.waitForFunction(() => window.VisableFormHelper?.state?.fontReady);
      const preview = await page.evaluate(
        ({ form, sample }) => {
          const app = window.VisableFormHelper;
          if (app.state.formId !== form) throw Error('entry');
          const f = app.data.defs.forms[form];
          const v = app.state.values[form];
          for (const [id, value] of Object.entries(sample)) {
            const field = f.fields.find((x) => x.key === id);
            v[id] = field ? app.engine.normalizeValue(field, value) : value;
          }
          app.recompute();
          app.go('review');
          return {
            edition: app.engine.editionOf(f, v),
            missing: app.state.validation.filter((i) => i.level === 'error').map((i) => i.key),
            issues: app.state.issues.map((i) => i.kind + ':' + i.key),
          };
        },
        { form, sample: sampleData[key] },
      );
      const { edition, issues } = preview;
      assert.ok(Object.hasOwn(schemas, edition));
      assert.deepEqual(preview.missing, [], 'required values');
      assert.ok(
        issues.every((i) => i.startsWith('SHRUNK:')),
        'fit ' + issues.join(','),
      );
      await page.click('#fhToPreview');
      const ops = await page.evaluate(() => window.VisableFormHelper.state.ops);
      assert.ok(ops.length >= 8);
      assert.equal(await page.locator('#fhFullPreview canvas').count(), schemas[edition].pages);
      if (edition === 'F06') {
        assert.deepEqual(
          ops.filter((o) => ['start_y', 'conf_y'].includes(o.key)).map((o) => o.size),
          [8, 8],
        );
        assert.deepEqual(issues, []);
      }
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        (async () => {
          await page.click('#fhExport');
          if (issues.length) {
            await page.waitForSelector('#fhExportDialog[open]');
            await page.click('#fhExportDialog button[value=go]');
          }
        })(),
      ]);
      assert.equal(await download.failure(), null);
      const pdf = await download.path();
      const comparison = join(temp, 'preview.json');
      writeFileSync(comparison, JSON.stringify({ form, edition, ops }), { mode: 0o600 });
      const match = spawnSync('python3', ['scripts/forms/verify_export.py', pdf, comparison], {
        encoding: 'utf8',
      });
      if (match.status !== 0) {
        // Restrict output to the field key, not its value.
        const keys = Array.from((match.stdout || '').matchAll(/FAIL (?:text|check) op (\w+)/g), (m) => m[1]);
        throw Error('PDF comparison ' + (keys.join(',') || 'failed'));
      }
      await page.waitForFunction(() => window.VisableFormHelper.lastExport?.ops > 0);
      assert.equal(await page.evaluate(() => window.VisableFormHelper.lastExport.ops), ops.length);
      assert.deepEqual(errors, []);
      versions.add(edition);
      console.log(JSON.stringify({ engine, key, edition, ops: ops.length, issues, verified: true }));
    } catch (e) {
      fail.push(key);
      console.error(
        JSON.stringify({ engine, key, verified: false, reason: e.message.split('\n')[0].slice(0, 150) }),
      );
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
  rmSync(temp, { recursive: true, force: true });
}
assert.deepEqual(fail, []);
assert.deepEqual([...versions].sort(), Object.keys(schemas).sort());
