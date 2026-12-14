import { test, expect } from '@playwright/test';

test.use({ locale: 'ko-KR' });
const thresholdKey = 'visable.e7guide.base.v1';
const open = async (page, hash) => {
  await page.goto('/e7-guide.html?lang=ko#' + hash);
  await expect(page.locator('#boot')).toBeHidden();
};
const submit = (page, id) => page.locator(`#${id} button[type=submit]`).click();
const settings = async (page) => {
  await page.locator('#settings summary').click();
  await expect(page.locator('#st-form')).toBeVisible();
};

test('worker draft, changed rates and a completed calculation stay separate', async ({ page }) => {
  await open(page, 'foreigner?code=2223');
  const wage = page.locator('#f-form [name=wage]');
  const rate = page.locator('#st-form [name=wageE71]');
  await page.locator('#f-form [value=bach]').check({ force: true });
  await wage.fill('3389');
  await submit(page, 'f-form');
  await expect(page.locator('#f-result .verdict')).toBeVisible();
  await settings(page);
  await rate.fill('4517');
  await page.selectOption('#language', 'fr');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(rate).toHaveValue('4517');
  await expect(wage).toHaveValue('3389');
  await expect(page.locator('#f-result .verdict')).toBeVisible();
  expect(await page.evaluate((k) => localStorage.getItem(k), thresholdKey)).toBeNull();
  await submit(page, 'st-form');
  await expect(page.locator('#st-msg')).toHaveAttribute('data-message', 'saved');
  await expect(page.locator('#f-result')).toHaveAttribute('data-message', 'changedRates');
  await expect(page.locator('#f-result .verdict')).toHaveCount(0);
  await expect(wage).toHaveValue('3389');
  await expect(page.locator('#f-form [value=bach]')).toBeChecked();
  const stored = await page.evaluate(() =>
    JSON.stringify([localStorage, sessionStorage, location.href, history.state]),
  );
  expect(stored).not.toContain('3389');
  expect(stored).toContain('4517');
  await submit(page, 'f-form');
  await expect(page.locator('#f-result .verdict')).toHaveClass(/bad/);
  await page.locator('#settings [data-act=reset-base]').click();
  await expect(page.locator('#st-msg')).toHaveAttribute('data-message', 'defaultSaved');
  await expect(page.locator('#f-result .verdict')).toHaveCount(0);
  await expect(wage).toHaveValue('3389');
  await expect(rate).toHaveValue('3112');
  expect(await page.evaluate((k) => localStorage.getItem(k), thresholdKey)).toBeNull();
});

test('invalid threshold and unavailable browser storage do not report success or alter the edition', async ({
  page,
}) => {
  await open(page, 'occ');
  await settings(page);
  const rate = page.locator('#st-form [name=wageE71]');
  await rate.fill('0');
  await submit(page, 'st-form');
  await expect(rate).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#st-form .field-error')).toContainText('0보다');
  await rate.fill('4001');
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('no space', 'QuotaExceededError');
    };
  });
  await submit(page, 'st-form');
  await expect(page.locator('#st-msg')).toHaveAttribute('data-message', 'saveFailed');
  await expect(page.locator('#banners [data-act=reset-base]')).toHaveCount(0);
  await expect(rate).toHaveValue('4001');
  await page.reload();
  await expect(rate).toHaveValue('3112');
  await rate.evaluate((el) => {
    el.closest('details').open = true;
  });
  await rate.fill('4001');
  await submit(page, 'st-form');
  await page.evaluate(() => {
    Storage.prototype.removeItem = () => {
      throw new Error('blocked');
    };
  });
  await page.locator('#banners [data-act=reset-base]').click();
  await expect(page.locator('#banners [role=alert]')).toHaveText(/이전 기준금액/);
  await expect(rate).toHaveValue('4001');
  await page.reload();
  await expect(rate).toHaveValue('4001');
});

test('quick counts reject negative, fractional and missing staff counts without displaying an estimate for zero', async ({
  page,
}) => {
  await open(page, 'calc');
  const staff = page.locator('[name=qnat]');
  const other = page.locator('[name=qfor]');
  for (const value of ['-7', '4.5', '9999999999999999']) {
    await staff.fill(value);
    await expect(staff).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#q-result table')).toHaveCount(0);
  }
  await staff.fill('45');
  await expect(page.locator('#q-result table')).toContainText('32명');
  await other.fill('');
  await expect(other).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#q-result table')).toHaveCount(0);
  await other.fill('0');
  await expect(page.locator('#q-result table')).toContainText('32명');
});

test('two hiring calculations keep separate counts even with identical field names', async ({ page }) => {
  await open(page, 'calc?code=2395');
  const segment = (id) => page.locator(`[data-group=calc][data-v="${id}"]`).click();
  const field = (id, name) => page.locator(`#calc-${id}-form [name=${name}]`);
  await segment('o');
  await field('o', 'nat').fill('15');
  await field('o', 'all').fill('28');
  await field('o', 'nw').fill('2');
  await submit(page, 'calc-o-form');
  await expect(page.locator('#calc-o-result .verdict')).toBeVisible();
  await segment('k');
  await field('k', 'nat').fill('31');
  await field('k', 'nw').fill('7');
  await submit(page, 'calc-k-form');
  await expect(page.locator('#calc-k-result .verdict')).toBeVisible();
  await page.selectOption('#language', 'vi');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(field('k', 'nat')).toHaveValue('31');
  await expect(field('k', 'nw')).toHaveValue('7');
  await expect(page.locator('#calc-k-result .verdict')).toBeVisible();
  await segment('o');
  await expect(field('o', 'nat')).toHaveValue('15');
  await expect(field('o', 'nw')).toHaveValue('2');
  await expect(page.locator('#calc-o-result .verdict')).toBeVisible();
  await field('o', 'nw').fill('1.1');
  await submit(page, 'calc-o-form');
  await expect(field('o', 'nw')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#calc-o-result .verdict')).toHaveCount(0);
});

test('the construction and restaurant calculations require their own operands', async ({ page }) => {
  await open(page, 'calc?code=451');
  await page.click('[data-group=calc][data-v=k]');
  const form = page.locator('#calc-k-form');
  await form.locator('[name=ind][value=const]').check({ force: true });
  await submit(page, 'calc-k-form');
  const amount = form.locator('[name=constAmt]');
  await expect(amount).toHaveAttribute('aria-invalid', 'true');
  await expect(form.locator('[name=nat]')).not.toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#calc-k-result .verdict')).toHaveCount(0);
  await amount.fill('20');
  await submit(page, 'calc-k-form');
  await expect(page.locator('#calc-k-result .verdict')).toContainText('8명');
  await page.click('[data-group=calc][data-v=o]');
  await submit(page, 'calc-o-form');
  const food = page.locator('#calc-o-form');
  await expect(food.locator('[aria-invalid=true]')).toHaveCount(3);
  await expect(page.locator('#calc-o-result .verdict')).toHaveCount(0);
  await food.locator('[name=r_area]').fill('120');
  await food.locator('[name=r_vat]').fill('800');
  await food.locator('[name=r_nat]').fill('4');
  await submit(page, 'calc-o-form');
  await expect(food.locator('[aria-invalid=true]')).toHaveCount(0);
  await expect(page.locator('#calc-o-result .verdict')).toBeVisible();
});

test('an empty assessment gives no verdict and does not assume an overseas application', async ({ page }) => {
  await open(page, 'foreigner?code=2223');
  await expect(page.locator('#f-form [name=status]')).toHaveValue('unknown');
  await submit(page, 'f-form');
  await expect(page.locator('#f-result')).toHaveAttribute('data-message', 'enterAnswer');
  await expect(page.locator('#f-result .verdict')).toHaveCount(0);
  const wage = page.locator('#f-form [name=wage]');
  await wage.fill('-5');
  await submit(page, 'f-form');
  await expect(wage).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#f-result .verdict')).toHaveCount(0);
  await wage.fill('3370.8');
  await submit(page, 'f-form');
  await expect(page.locator('#f-result [role=note]')).toContainText('국내에서 자격');
  await page.selectOption('#f-form [name=status]', 'e9');
  await submit(page, 'f-form');
  await expect(page.locator('#f-result [role=note]')).toHaveCount(0);
  await expect(page.locator('#f-result')).toContainText('체류자격 변경이 제한');
  await open(page, 'company?code=2223');
  await submit(page, 'c-form');
  await expect(page.locator('#c-result')).toHaveAttribute('data-message', 'enterAnswer');
  await expect(page.locator('#c-result .verdict')).toHaveCount(0);
});
test('a ten-year period and an incomplete points estimate give different guidance', async ({ page }) => {
  await open(page, 'e74');
  const stay = page.locator('#k-form [name=stay]');
  await stay.fill('10.5');
  await page.fill('#k-form [name=tenure]', '2');
  await submit(page, 'k-form');
  await expect(stay).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#k-result .score')).toHaveCount(0);
  await stay.fill('3.2');
  await submit(page, 'k-form');
  await expect(page.locator('#k-result [role=note]')).toContainText('비워 둔 항목');
  await expect(page.locator('#k-result .score')).toBeVisible();
});

test('status restrictions take precedence over a positive assessment of the education and pay requirements', async ({
  page,
}) => {
  await open(page, 'foreigner?code=2223');
  const form = page.locator('#f-form');
  const result = page.locator('#f-result');
  for (const [name, value] of [
    ['deg', 'bach'],
    ['where', 'kr'],
    ['rel', 'no'],
  ]) {
    await form.locator(`[name=${name}][value=${value}]`).check({ force: true });
  }
  const status = form.locator('[name=status]');
  await status.selectOption('abroad');
  await form.locator('[name=wage]').fill('3401');
  await submit(page, 'f-form');
  await expect(result.locator('.verdict.ok')).toBeVisible();
  await expect(result.locator('.review-notice')).toBeVisible();
  await status.selectOption('e9');
  await submit(page, 'f-form');
  await expect(result.locator('.verdict.warn')).toContainText('제한 사항');
  await expect(result.locator('.verdict.ok')).toHaveCount(0);
  await expect(result.locator('.items li').first()).toContainText('체류자격 변경이 제한');
  await expect(result.locator('.items li .ic.ok').first()).toBeVisible();
  await expect(result.locator('.items li .ic.warn').first()).toBeVisible();
  await page.selectOption('#language', 'en');
  await expect(result.locator('.verdict.warn')).toContainText('Check restrictions');
  await expect(result.locator('.items li').first()).toContainText('체류자격 변경이 제한');
  expect(
    await result
      .locator('.job-references a')
      .evaluateAll((links) => links.map((x) => x.getAttribute('href'))),
  ).toEqual(['manual.html?lang=en#c-E-7.v', 'manual.html?lang=en#c-E-7.s', 'tel:1345']);
});

test('job changes only use the applicable branch and do not copy a personal claim to another job', async ({
  page,
}) => {
  await open(page, 'foreigner?code=2223');
  const choose = async (code) => {
    await page.locator('[data-act=unpick][data-key=foreigner]').click();
    await page.fill('[data-q=foreigner]', code);
    await page.locator(`[data-list=foreigner] [data-code="${code}"]`).click();
  };
  const general = page.locator('#f-general');
  const own = page.locator('#f-own');
  await expect(general).toBeVisible();
  await expect(own).toBeHidden();
  await page.locator('.e7-special summary').click();
  const condition = page.locator('[name=special][value=f500]');
  await condition.check();
  await expect(page.locator('#special-count')).toContainText('1');
  await page.fill('#f-form [name=exp]', '-2');
  await choose('451');
  await expect(general).toBeHidden();
  await expect(own).toBeVisible();
  await expect(page.locator('#f-occ-note .e7-original')).toContainText('조리');
  await own.locator('[value=yes]').check({ force: true });
  await submit(page, 'f-form');
  await expect(page.locator('#f-result')).toContainText('별도 요건 충족');
  await expect(page.locator('#f-result')).not.toContainText('포춘');
  await choose('S110');
  await expect(own).toBeHidden();
  await expect(general).toBeHidden();
  await expect(page.locator('#f-occ-note')).toContainText('이력서 제출');
  await choose('451');
  await expect(own.locator('[value=yes]')).not.toBeChecked();
  await choose('2223');
  await expect(condition).toBeChecked();
  await expect(page.locator('#f-form [name=exp]')).toHaveValue('-2');
  await submit(page, 'f-form');
  await expect(page.locator('#f-form [name=exp]')).toHaveAttribute('aria-invalid', 'true');
});

test('the wage unit is explained and converted locally without changing the amount or selected exceptions', async ({
  page,
}) => {
  await open(page, 'foreigner?code=2223');
  await page.locator('.e7-special summary').click();
  await page.check('[name=special][value=f500]');
  const wage = page.locator('#f-form [name=wage]');
  const money = page.locator('#f-form output.e7-won');
  await wage.fill('3300');
  await expect(money).toContainText('33,000,000');
  await page.selectOption('#language', 'fr');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.locator('#f-general legend').first()).toContainText('études');
  await expect(page.locator('[name=special][value=f500]')).toBeChecked();
  await expect(page.locator('#special-count')).toContainText('1');
  await expect(page.locator('.e7-special')).toHaveJSProperty('open', true);
  await expect(money).toContainText(/33\s000\s000/);
  await expect(wage).toHaveValue('3300');
  await wage.fill('3421.25');
  await expect(money).toContainText(/34\s212\s500/);
  await wage.fill('');
  await expect(money).toBeHidden();
});

test('quick ratios use each staff population, with no calculation for untouched group counts', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, 'calc');
  const counts = async (id) =>
    page
      .locator('#' + id + '-result tbody tr')
      .evaluateAll((rows) =>
        rows.map((r) => [...r.cells].slice(1).map((cell) => parseInt(cell.textContent, 10))),
      );
  const fill = (name, n) => page.locator(`.quick-calculator [name="${name}"]`).fill(String(n));
  await fill('qnat', 45);
  await fill('qfor', 8);
  expect(await counts('q')).toEqual([
    [9, 1],
    [14, 6],
    [23, 15],
    [32, 24],
  ]);
  expect(await counts('qs')).toEqual([]);
  expect(await counts('q4')).toEqual([]);
  const ship = page.locator('details.ratio-group').first();
  await ship.locator(':scope > summary').click();
  await fill('qsnat', 45);
  expect(await counts('qs')).toEqual([]);
  await fill('qsfor', 3);
  expect(await counts('qs')).toEqual([[14, 11]]);
  await ship.locator('.ratio-source summary').click();
  for (const code of ['7406', '76212', '78369'])
    await expect(ship.locator('.ratio-source')).toContainText(code);
  const skilled = page.locator('details.ratio-group').last();
  await skilled.locator(':scope > summary').click();
  await fill('q4nat', 49);
  await fill('q4for', 2);
  expect(await counts('q4')).toEqual([
    [15, 13],
    [25, 23],
  ]);
  await fill('qfor', 11);
  expect(await counts('q')).toEqual([
    [9, 0],
    [14, 3],
    [23, 12],
    [32, 21],
  ]);
  expect(await counts('qs')).toEqual([[14, 11]]);
  expect(await counts('q4')).toEqual([
    [15, 13],
    [25, 23],
  ]);
  await page.selectOption('#language', 'de');
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(ship).toHaveJSProperty('open', true);
  await expect(skilled).toHaveJSProperty('open', true);
  await expect(ship.locator('.ratio-source')).toHaveJSProperty('open', true);
  expect(await counts('q4')).toEqual([
    [15, 13],
    [25, 23],
  ]);
  await fill('q4for', '');
  expect(await counts('q4')).toEqual([]);
  await fill('qsfor', -1);
  await expect(ship.locator('[name=qsfor]')).toHaveAttribute('aria-invalid', 'true');
  expect(await counts('qs')).toEqual([]);
  expect(await counts('q')).toHaveLength(4);
});

test('changing a job preserves general employer answers but clears job specific declarations and headcounts', async ({
  page,
}) => {
  await open(page, 'company?code=7406');
  const form = page.locator('#c-form');
  const pick = page.locator('[data-picker=company]');
  const choose = async (code) => {
    await pick.locator('[data-act=unpick]').click();
    await pick.locator('[data-q]').fill(code);
    await pick.locator(`[data-act=pick][data-code="${code}"]`).click();
  };
  const field = (name) => form.locator('[name=' + name + ']');
  for (const name of ['tax', 'm3', 'cmp', 'rec', 'sme']) await field(name).check({ force: true });
  await field('forn').fill('3');
  await field('wage').fill('4010');
  await field('s_small').check({ force: true });
  await expect(field('nat')).toBeDisabled();
  await submit(page, 'c-form');
  await expect(field('s_sales')).toHaveAttribute('aria-invalid', 'true');
  await field('s_sales').fill('45');
  await expect(form.locator('[data-when=shipSales] output')).toContainText('4,500,000,000');
  await submit(page, 'c-form');
  await expect(page.locator('#c-result')).toContainText('추가 가능 4명');
  await choose('2832');
  await expect(page.locator('#c-result .verdict')).toHaveCount(0);
  await expect(field('tax')).toBeChecked();
  await expect(field('m3')).toBeChecked();
  await expect(field('wage')).toHaveValue('4010');
  await expect(field('cmp')).not.toBeChecked();
  await expect(field('rec')).not.toBeChecked();
  await expect(field('forn')).toHaveValue('0');
  for (const name of ['nat', 'sme', 'sp', 's_sales']) await expect(field(name)).toHaveCount(0);
  await choose('2223');
  for (const name of ['m3', 'dom', 'nat', 'all', 'forn', 'nw', 'sme', 'sp'])
    await expect(field(name)).toHaveCount(0);
  await submit(page, 'c-form');
  await expect(page.locator('#c-result')).toContainText('국민고용 보호 비적용');
});

test('an unknown sales role or zero online exports never receives the general sales estimate', async ({
  page,
}) => {
  await open(page, 'calc?code=2842');
  await page.click('[data-group=calc][data-v=o]');
  const form = page.locator('#calc-o-form');
  const output = page.locator('#calc-o-result');
  const field = (name) => form.locator('[name=' + name + ']');
  const role = async (value) => form.locator('[name=salesKind][value=' + value + ']').check({ force: true });
  await expect(field('nat')).toBeDisabled();
  await submit(page, 'calc-o-form');
  await expect(output.locator('.verdict.warn')).toBeVisible();
  await expect(output).toContainText('해외 온라인상품 판매원');
  await role('general');
  await field('nat').fill('85');
  await submit(page, 'calc-o-form');
  await expect(output.locator('.verdict')).toContainText('17명');
  await role('online');
  await expect(field('nat')).toBeDisabled();
  await expect(field('sp')).toBeDisabled();
  await field('x_sales').fill('0');
  await field('x_all').fill('100');
  await submit(page, 'calc-o-form');
  await expect(output.locator('.verdict.warn')).toBeVisible();
  await expect(output).not.toContainText('17명');
  await field('x_sales').fill('70');
  await submit(page, 'calc-o-form');
  await expect(output.locator('.verdict.ok')).toContainText('40명');
  await page.selectOption('#language', 'en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(output.locator('.verdict.ok')).toContainText('40');
  await expect(field('nat')).toBeDisabled();
  await expect(field('x_sales')).toHaveValue('70');
  await role('general');
  await expect(field('nat')).toHaveValue('85');
  await expect(field('x_sales')).toBeDisabled();
  await submit(page, 'calc-o-form');
  await expect(output.locator('.verdict.ok')).toContainText('17');
});

test('special ratios show their original conditions and avoid using excluded draft values', async ({
  page,
}) => {
  await open(page, 'calc?code=2224');
  await page.click('[data-group=calc][data-v=o]');
  const form = page.locator('#calc-o-form');
  const output = page.locator('#calc-o-result');
  const field = (name) => form.locator('[name=' + name + ']');
  await field('nat').fill('20');
  await field('forn').fill('3');
  await field('sp').selectOption('hitech');
  await expect(form.locator('.e7-exception [lang=ko]')).toContainText('KOTRA');
  await submit(page, 'calc-o-form');
  await expect(output.locator('.verdict')).toContainText('추가 가능 7명');
  await field('sp').selectOption('startup');
  await expect(field('nat')).toBeDisabled();
  await expect(field('forn')).toBeDisabled();
  await submit(page, 'calc-o-form');
  await expect(output.locator('.verdict.warn')).toContainText('유예');
  await field('sp').selectOption('');
  await expect(field('nat')).toHaveValue('20');
  await expect(field('forn')).toHaveValue('3');
  await submit(page, 'calc-o-form');
  await expect(output.locator('.verdict.ok')).toContainText('추가 가능 1명');
});

test('one employer letter controls the requirement and its 50 points in both directions', async ({
  page,
}) => {
  await open(page, 'e74');
  const form = page.locator('#k-form');
  const score = page.locator('#k-result .score .total b');
  const letter = form.locator('[name=companyRec]');
  await form.locator('[name=working]').check();
  for (const [name, value] of Object.entries({
    stay: 5,
    cwage: 3000,
    cterm: 2,
    tenure: 2,
    inc1: 2600,
    inc2: 2600,
    age: 31,
  }))
    await form.locator('[name=' + name + ']').fill(String(value));
  await form.locator('[name=korean]').selectOption('2');
  await expect(letter).not.toBeChecked();
  await submit(page, 'k-form');
  await expect(score).toHaveText('160');
  await expect(page.locator('#k-result')).toContainText('기업 대표의 추천서가 필요합니다');
  await letter.check();
  await expect(score).toHaveCount(0);
  await submit(page, 'k-form');
  await expect(score).toHaveText('210');
  await expect(page.locator('#k-result')).toContainText('고용기업 추천 +50');
  await page.selectOption('#language', 'vi');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(letter).toBeChecked();
  await expect(score).toHaveText('210');
  await letter.uncheck();
  await submit(page, 'k-form');
  await expect(score).toHaveText('160');
  await form.locator('.skilled-bonus summary').click();
  await form.locator('[value=tenure5]').check();
  await submit(page, 'k-form');
  await expect(score).toHaveText('160');
  await expect(page.locator('#k-result')).toContainText('근속 가점은 합산하지 않았습니다.');
  await form.locator('[name=tenure]').fill('3');
  await form.locator('[value=tenure3]').check();
  await expect(form.locator('[value=tenure5]')).not.toBeChecked();
  await submit(page, 'k-form');
  await expect(score).toHaveText('180');
});

test('H-2 or prior conversion is not a declaration of current E-9 or E-10 employment for a minimum', async ({
  page,
}) => {
  await open(page, 'e74');
  await page.locator('[data-group=e74][data-v=c]').click();
  const form = page.locator('#kc-form');
  const result = page.locator('#kc-result');
  await form.locator('[name=tax]').check();
  await form.locator('[name=employment][value=other]').check();
  await form.locator('[name=nat]').fill('0');
  await submit(page, 'kc-form');
  await expect(result).toContainText('고용허용 인원 최대 0명');
  await expect(result.locator('.verdict')).not.toHaveClass(/\bok\b/);
  await form.locator('[name=employment][value=current]').check();
  await submit(page, 'kc-form');
  await expect(result).toContainText('고용허용 인원 최대 1명');
  await form.locator('[name=shrink]').check();
  await submit(page, 'kc-form');
  await expect(result).toContainText('고용허용 인원 최대 2명');
  await form.locator('[name=employment][value=other]').check();
  await submit(page, 'kc-form');
  await expect(result).toContainText('고용허용 인원 최대 0명');
  await form.locator('[name=nat]').fill('8');
  await submit(page, 'kc-form');
  await expect(result).toContainText('고용허용 인원 최대 4명');
  await expect(result.locator('.verdict')).toHaveClass(/\bok\b/);
});

test('E-7-4 pay, penalty and exclusion answers stay on the page through a language change and clear on reload', async ({
  page,
}) => {
  await open(page, 'e74');
  const form = page.locator('#k-form');
  const pay = '7432.1823';
  const field = (name) => form.locator('[name=' + name + ']');
  const tax = field('pen_tax');
  const exclusion = field('exclude').first();
  const requests = [];
  const messages = [];
  const storage = () =>
    page.evaluate(() =>
      [localStorage, sessionStorage].map((area) =>
        Object.fromEntries(
          Object.keys(area)
            .filter((k) => !k.toLowerCase().includes('lang'))
            .map((k) => [k, area.getItem(k)]),
        ),
      ),
    );
  const snapshot = await storage();
  page.on('request', (r) =>
    requests.push({
      method: r.method(),
      hasAnswer: [r.url(), ...Object.values(r.headers()), r.postData()].some(
        (part) => part && part.includes(pay),
      ),
    }),
  );
  page.on('console', (entry) => {
    if (entry.text().includes(pay)) messages.push(entry.type());
  });
  await field('stay').fill('4');
  await field('tenure').fill('2');
  await field('inc1').fill(pay);
  await tax.selectOption('2');
  await exclusion.check();
  await submit(page, 'k-form');
  await expect(page.locator('#k-result .verdict')).toBeVisible();
  await page.selectOption('#language', 'es');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(field('inc1')).toHaveValue(pay);
  await expect(tax).toHaveValue('2');
  await expect(exclusion).toBeChecked();
  expect(page.url()).not.toContain(pay);
  expect(await storage()).toEqual(snapshot);
  await page.reload();
  await expect(field('inc1')).toHaveValue('');
  await expect(tax).toHaveValue('0');
  await expect(exclusion).not.toBeChecked();
  expect(requests.filter((r) => r.method !== 'GET' || r.hasAnswer)).toEqual([]);
  expect(messages).toEqual([]);
});

test.describe('date boundaries on the E-7 pilot edition', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });
  test('the dated Korean deferral follows the Korean calendar even on an overseas device', async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date('2026-12-31T14:59:58Z'));
    await open(page, 'e74');
    await expect(page.locator('#k-form [name=korWaiver]')).toBeEnabled();
    await page.locator('#k-form [name=korWaiver]').check();
    await page.locator('#k-form [name=tenure]').fill('2');
    await page.clock.setFixedTime(new Date('2026-12-31T15:00:02Z'));
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(page.locator('#k-form [name=korWaiver]')).toHaveCount(0);
    await expect(page.locator('#k-form [name=tenure]')).toHaveValue('2');
    await page.reload();
    await expect(page.locator('#k-form')).toBeVisible();
    await expect(page.locator('#k-form [name=korWaiver]')).toHaveCount(0);
    await expect(page.locator('#k-form')).toContainText('2026-12-31');
    await expect(page.locator('#k-form')).toContainText('1345');
  });
});

test('industry switches exclude inactive construction operands and keep each figure available', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, 'e74');
  await page.selectOption('#language', 'es');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await page.locator('[data-group=e74][data-v=c]').click();
  const form = page.locator('#kc-form');
  const field = (name) => form.locator('[name=' + name + ']');
  const choose = async (value) => form.locator('[name=ind][value=' + value + ']').check();
  const statement = form.locator('[name=employment][value=current]+span');
  await expect(statement).toContainText('E-9 o E-10');
  expect(await statement.evaluate((el) => getComputedStyle(el).display)).toBe('block');
  await field('nat').fill('12.5');
  await submit(page, 'kc-form');
  await expect(field('nat')).toHaveAttribute('aria-invalid', 'true');
  await choose('const');
  await expect(field('nat')).toBeDisabled();
  await expect(field('nat')).not.toHaveAttribute('aria-invalid', 'true');
  await field('constAmt').fill('30');
  await expect(form.locator('[data-industry=const] output')).toContainText(/3.000.000.000/);
  await submit(page, 'kc-form');
  await expect(page.locator('#kc-result')).toContainText('고용허용 인원 최대 12명');
  await choose('manu');
  await expect(field('constAmt')).toBeDisabled();
  await expect(field('nat')).toHaveValue('12.5');
  await field('nat').fill('10');
  await submit(page, 'kc-form');
  await expect(page.locator('#kc-result')).toContainText('고용허용 인원 최대 3명');
  await choose('const');
  await expect(field('constAmt')).toHaveValue('30');
});
