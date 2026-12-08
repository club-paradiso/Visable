// Golden: registered immigration-agent finder and designated-hospital finder. Both load an
// official registry snapshot (data/agent_registry_2026-04-30.json,
// data/designated_medical_institutions_2026_11_02.json); expected names come from those files.
import { test, expect } from '@playwright/test';
import { pack, readJson } from '../helpers/data.mjs';
import { boot, normalize } from '../helpers/page.mjs';

const c = pack('ko').civic;
const AGENTS = readJson('data/agent_registry_2026-04-30.json');
const MEDS = readJson('data/designated_medical_institutions_2026_11_02.json');

async function openTool(page, label) {
  // The tool directory is a <details> whose <summary> reads "전체 도구 보기"; its tiles are buttons.
  const summary = page.locator('#csTools summary');
  if (!(await page.locator('#csTools[open]').count())) await summary.click();
  await page.getByRole('button', { name: new RegExp(normalize(label)) }).first().click();
}

test('agent finder lists the official registry by region', async ({ page }) => {
  const errors = await boot(page);
  await openTool(page, c.agencies);
  const region = AGENTS.regions[0];
  const first = AGENTS.agencies.find((a) => a.region1 === region);
  const select = page.locator('#agentFinderRegion');
  await expect(select).toBeVisible({ timeout: 30_000 });
  // 광주광역시 + 전라남도 are one region now (전남광주통합특별시): placeholder + 16 groups, not 17.
  await expect(select.locator('option')).toHaveCount(AGENTS.regions.length); // placeholder + (17 - 2 + 1)
  await select.selectOption({ label: region });
  await expect(page.getByText(first.name, { exact: false }).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(first.address, { exact: false }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('hospital finder lists the designated institutions for a region', async ({ page }) => {
  const errors = await boot(page);
  await openTool(page, c.hospitals);
  // Quick-pick chips are a fixed set (제주 first, the office this tool was built for).
  const region = '제주';
  expect(MEDS.regions).toContain(region);
  const first = MEDS.institutions.find((m) => m.region === region);
  const chips = page.locator('#medFinderChips');
  await expect(chips).toBeVisible({ timeout: 30_000 });
  // The total is rendered into #medFinderCount (medTotalCount); a bare substring search could match an address or phone number.
  await expect(page.locator('#medFinderCount')).toContainText(String(MEDS.institutions.length), { timeout: 30_000 });
  await chips.getByRole('button', { name: region, exact: true }).click();
  await expect(page.getByText(first.institution_name, { exact: false }).first()).toBeVisible({ timeout: 30_000 });
  expect(errors).toEqual([]);
});

test('광주·전남 merge: one choice covers the old 광주광역시 and 전라남도 records in both finders', async ({ page }) => {
  const errors = await boot(page);
  const OLD_AGENT = ['광주광역시', '전라남도'];
  const OLD_MED = ['광주', '전남'];
  const agentTotal = AGENTS.agencies.filter((a) => OLD_AGENT.includes(a.region1 || a.province)).length;
  const medTotal = MEDS.institutions.filter((m) => OLD_MED.includes(m.region)).length;
  expect(agentTotal).toBeGreaterThan(0);
  expect(medTotal).toBeGreaterThan(0);
  await openTool(page, c.agencies);
  const select = page.locator('#agentFinderRegion');
  await expect(select).toBeVisible({ timeout: 30_000 });
  const labels = await select.locator('option').allTextContents();
  expect(labels.filter((t) => /광주|전라남도|전남/.test(t))).toEqual(['전남광주통합특별시']);
  await select.selectOption('전남광주통합특별시');
  await expect(page.locator('#agentFinderCount')).toContainText(String(agentTotal), { timeout: 30_000 });
  await page.keyboard.press('Escape');
  await openTool(page, c.hospitals);
  const chips = page.locator('#medFinderChips');
  await expect(chips).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#medFinderCount')).toContainText(String(MEDS.institutions.length), { timeout: 30_000 });
  await chips.locator('[data-med-region="전남광주통합특별시"]').click();
  await expect(page.locator('#medFinderCount')).toContainText(String(medTotal), { timeout: 30_000 });
  expect(errors).toEqual([]);
});
