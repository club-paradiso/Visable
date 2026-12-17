import {test, expect} from '@playwright/test';
import {createRequire} from 'node:module';
import {examples, assessmentDate} from '../fixtures/enforcement-first-question.mjs';

const extract = createRequire(import.meta.url)('../../api/enforcement/extract.js');

test('first message alone drives clarification and optional questions', async ({page}) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date(assessmentDate + 'T03:00:00Z'));
  await page.route('**/api/enforcement/**', async route => {
    const request = route.request();
    expect(request.url()).toMatch(/\/extract$/);
    await extract({method:'POST', body:request.postDataJSON()}, {
      setHeader() {},
      status(code) { this.code = code; return this; },
      json(json) { return route.fulfill({status:this.code, json}); },
    });
  });
  await page.goto('/enforcement.html');
  await expect(page.locator('#case-text')).toBeVisible();
  for (const item of examples) {
    const view = await page.evaluate(({text, date}) => {
      const q = selector => document.querySelector(selector);
      const form = q('#case-form');
      if (!q('[data-step="2"]').hidden) q('#confirm-form [data-back="1"]').click();
      q('#assessment-date').value = date;
      q('#case-text').value = text;
      q('#case-text').dispatchEvent(new Event('input'));
      form.requestSubmit();
      return new Promise(resolve => {
        const observer = new MutationObserver(done);
        observer.observe(form, {attributes:true, attributeFilter:['aria-busy']});
        function done() {
          if (form.getAttribute('aria-busy') === 'true') return;
          observer.disconnect();
          if (q('[data-step="2"]').hidden) return resolve({error:q('#input-error').textContent});
          // Include collapsed questions so folding the card cannot conceal repeats.
          const keys = [...document.querySelectorAll('#accuracy-card [data-accuracy-key]')];
          resolve({
            required:q('#clarification-card').hidden ? null : q('[data-clarify-skip]')?.dataset.clarifySkip,
            optional:[...new Set(keys.map(button => button.dataset.accuracyKey))],
            enabled:!q('#confirm-primary').disabled,
          });
        }
        done();
      });
    }, {text:item.text, date:assessmentDate});
    if (item.blocked) {
      expect(view.error, item.text).toBeTruthy();
    } else {
      expect(view, item.text).toEqual({required:item.required, optional:item.optional, enabled:!item.required});
    }
  }
});
