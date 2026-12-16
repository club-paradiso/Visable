// Form Helper — Korean road-name address lookup (Kakao Postcode Service) E2E regression.
//
// Verifies:
// 1. Privacy contract: the Kakao Postcode script is NOT fetched on page boot or manual typing.
// 2. The "도로명주소 찾기" button mounts on Korean address fields (e.g. F01 korean_address,
//    F08 new_address) and does NOT mount on overseas address fields (F01 home_addr).
// 3. Clicking the button opens the accessible modal, selecting an address moves to the detail
//    address step, and applying writes the formatted address into the field and live PDF ops.
import { test, expect } from '@playwright/test';

async function boot(page, query = '') {
  await page.goto('/form-helper.html' + query);
  await page.waitForSelector('body.fh-ready', { timeout: 30_000 });
}

test.describe('Form Helper — Road-name address search', () => {
  test('lazy-loads only on click, formats road + detail address, and updates preview ops', async ({ page }) => {
    const kakaoRequests = [];
    await page.route('https://t1.kakaocdn.net/**', async (route) => {
      kakaoRequests.push(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: 'application/javascript; charset=utf-8',
        body: `
          window.kakao = window.kakao || {};
          window.kakao.Postcode = function MockPostcode(opts) {
            this.embed = function (container) {
              var btn = document.createElement('button');
              btn.type = 'button';
              btn.id = 'mockKakaoPick';
              btn.textContent = '제주특별자치도 제주시 문연로 6';
              btn.addEventListener('click', function () {
                opts.oncomplete({
                  zonecode: '63122',
                  userSelectedType: 'R',
                  roadAddress: '제주특별자치도 제주시 문연로 6',
                  roadAddressEnglish: '6 Munyeon-ro, Jeju-si, Jeju-do',
                  jibunAddress: '제주특별자치도 제주시 연동 312-1',
                  bname: '연동',
                  buildingName: '',
                  apartment: 'N'
                });
              });
              container.appendChild(btn);
            };
          };
        `,
      });
    });

    await boot(page, '?form=F01&type=sojourn_extension');
    await page.click('#fhStart');
    // Step 2 (index 2): 주소와 연락처
    await page.evaluate(() => VisableFormHelper.go('edit', { stepIndex: 2 }));

    // Korean address field has the road-name search button; home_addr does not.
    const krBtn = page.locator('[data-key="korean_address"] [data-fh-addr-search]');
    await expect(krBtn).toBeVisible();
    await expect(krBtn).toContainText('도로명주소 찾기');
    await expect(page.locator('[data-key="home_addr"] [data-fh-addr-search]')).toHaveCount(0);

    // Privacy: no external Kakao script request before the user clicks the button.
    expect(kakaoRequests).toEqual([]);

    // Click to open dialog -> mocked widget loads -> pick address -> add detail -> apply.
    await krBtn.click();
    await expect(page.locator('#fhAddressDialog')).toBeVisible();
    expect(kakaoRequests.length).toBe(1);
    expect(kakaoRequests[0]).toBe('https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js');

    await page.click('#mockKakaoPick');
    await expect(page.locator('.fh-addr-picked-ko')).toContainText('제주특별자치도 제주시 문연로 6 (연동)');
    await expect(page.locator('.fh-addr-picked-en')).toContainText('6 Munyeon-ro, Jeju-si, Jeju-do');

    await page.fill('#fhAddrDetail', '201호');
    await page.click('#fhAddrApply');

    await expect(page.locator('#fhAddressDialog')).toHaveCount(0);
    await expect(page.locator('#f_korean_address')).toHaveValue('제주특별자치도 제주시 문연로 6, 201호 (연동)');

    const printedAddr = await page.evaluate(() =>
      VisableFormHelper.state.ops
        .filter((o) => o.field === 'korean_address')
        .map((o) => o.text)
        .join('')
    );
    expect(printedAddr).toContain('제주특별자치도 제주시 문연로 6, 201호 (연동)');
  });

  test('F08 textarea address field also mounts the road-name search button', async ({ page }) => {
    await boot(page, '?form=F08');
    await page.click('#fhStart');
    await page.evaluate(() => VisableFormHelper.go('edit', { stepIndex: 1 }));
    await expect(page.locator('[data-key="new_address"] [data-fh-addr-search]')).toBeVisible();
  });
});
