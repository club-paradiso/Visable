import { test, expect } from '@playwright/test';

test('a calculator result does not keep moving the next choice as a new answer starts', async ({ page }) => {
  await page.goto('/e7-guide.html?lang=ko#calc?code=2842');
  await expect(page.locator('#boot')).toBeHidden();
  await page.click('[data-group=calc][data-v=o]');
  const form = page.locator('#calc-o-form');
  const submit = form.locator('button[type=submit]');
  await submit.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const movement = await form.evaluate(async (form) => {
    const result = document.getElementById('calc-o-result');
    const button = form.querySelector('button[type=submit]');
    const choice = form.querySelector('[name=salesKind][value=general]');
    button.click();
    const initial = choice.getBoundingClientRect().top;
    const readings = [];
    for (let i = 0; i < 5; i++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      readings.push(Math.abs(choice.getBoundingClientRect().top - initial));
    }
    return {
      max: Math.max(...readings),
      inView: result.getBoundingClientRect().top >= 0 && result.getBoundingClientRect().top < innerHeight,
    };
  });
  expect(movement.inView).toBe(true);
  expect(movement.max).toBeLessThanOrEqual(2);
  const option = form.locator('[name=salesKind][value=general]');
  await option.locator('..').click();
  await expect(option).toBeChecked();
  await expect(form.locator('[name=nat]')).toBeEnabled();
  await expect(form.locator('[name=x_sales]')).toBeDisabled();
});
