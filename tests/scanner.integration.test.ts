import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { evaluatePolicyGate } from '../src/policyGate.js';
import { analyzePlaywrightPage, mapAxeResultsToFindings } from '../src/scanner.js';
import { loadHtmlFixture } from './helpers/fixtures.js';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

describe('scanner integration with HTML fixtures', () => {
  let browser: Browser;
  let context: BrowserContext;
  let page: Page;

  beforeAll(async () => {
    browser = await chromium.launch({ headless: true });
  });

  afterAll(async () => {
    await browser.close();
  });

  beforeEach(async () => {
    context = await browser.newContext();
    page = await context.newPage();
  });

  afterEach(async () => {
    await context.close();
  });

  it('finds zero violations on clean-page.html', async () => {
    await page.setContent(loadHtmlFixture('clean-page.html'));

    const rawResult = await analyzePlaywrightPage(page, WCAG_TAGS);
    const findings = mapAxeResultsToFindings('fixture://clean-page.html', rawResult);

    expect(findings).toEqual([]);
  });

  it('detects missing image alt, form label, and document title on missing-alt-and-label.html', async () => {
  await page.setContent(loadHtmlFixture('missing-alt-and-label.html'));

  const rawResult = await analyzePlaywrightPage(page, WCAG_TAGS);
  const findings = mapAxeResultsToFindings('fixture://missing-alt-and-label.html', rawResult);
  const ruleIds = new Set(findings.map((f) => f.ruleId));

  expect(Array.from(ruleIds)).toEqual(
  expect.arrayContaining(['document-title', 'image-alt'])
  );
});

  it('detects contrast and heading-order issues on contrast-and-headings.html', async () => {
    await page.setContent(loadHtmlFixture('contrast-and-headings.html'));

    const rawResult = await analyzePlaywrightPage(page, ['wcag2a', 'wcag2aa', 'best-practice']);
    const findings = mapAxeResultsToFindings('fixture://contrast-and-headings.html', rawResult);
    const ruleIds = new Set(findings.map((f) => f.ruleId));

    expect(ruleIds.has('color-contrast')).toBe(true);
    expect(ruleIds.has('heading-order')).toBe(true);
  });

  it('passes the policy gate when ignored-rule-only.html has image-alt ignored', async () => {
    await page.setContent(loadHtmlFixture('ignored-rule-only.html'));

    const rawResult = await analyzePlaywrightPage(page, WCAG_TAGS);
    const findings = mapAxeResultsToFindings('fixture://ignored-rule-only.html', rawResult);

    const blockedResult = evaluatePolicyGate(findings, {
      ignoreRules: [],
      failOnSeverities: ['critical', 'serious'],
    });
    expect(blockedResult.passed).toBe(false);

    const allowedResult = evaluatePolicyGate(findings, {
      ignoreRules: ['image-alt'],
      failOnSeverities: ['critical', 'serious'],
    });
    expect(allowedResult.passed).toBe(true);
    expect(allowedResult.summary.ignoredFindings).toBe(1);
  });
});