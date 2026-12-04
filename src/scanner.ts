import { AxeBuilder } from '@axe-core/playwright';
import { chromium, type Page } from 'playwright';
import type { AuditConfig, ImpactLevel } from './config.js';
import type { AuditFindings } from './policyGate.ts';

export interface RawAxeNode {
  ruleId: string;
  impact?: string | null;
  help: string;
  target?: unknown[];
  html?: string;
}

export interface RawAxeViolation {
    id: string;
    impact?: string | null;
    description?: string;
    help: string;
    nodes: RawAxeNode[];
}

export interface RawAxeScanResult {
  violations: RawAxeNode[];
}

export interface ScanError {
  message: string;
  url: string;
}

export interface ScanBatchResult {
  findings: AuditFindings[];
  errors: ScanError[];
}

export type SingleUrlScanner = (url: string, options: {wcagTags: readonly string[]; timeoutMs: number}) => Promise<RawAxeScanResult>;

export interface ScanUrlsOptions  {
    runSingleScan?: SingleUrlScanner;  
}

const VALID_IMPACTS = new Set<ImpactLevel>(['critical', 'serious', 'moderate', 'minor']);

function normalizeImpact(rawImpact: string | null | undefined ): ImpactLevel {
    if (rawImpact && VALID_IMPACTS.has(rawImpact as ImpactLevel)) {
        return rawImpact as ImpactLevel;
    }
    return 'moderate'; // Default impact level 
}

function extractSelector(node: RawAxeNode): string {
    if (!Array.isArray(node.target) || node.target.length === 0) {
        return '';
    }
    return node.target.map((selector) => String(selector).trim()).join(' > ');
}

/**
 * Maps raw axe-core violations for a single URL
 * into normalized AuditFinding items.
 */
export function mapAxeResultsToFindings(
  url: string,
  rawResult: RawAxeScanResult
): AuditFindings[] {
    

  return rawResult.violations.map((node) => ({
    ruleId: node.ruleId,
    impact: normalizeImpact(node.impact),
    url,
    message: node.help,
    selector: extractSelector(node),
  }));
}

/**
 * Runs axe-core on an open Playwright Page using configured WCAG tags.
 */
export async function analyzePlaywrightPage(
  page: Page,
  wcagTags: readonly string[]
): Promise<RawAxeScanResult> {
  const builder = new AxeBuilder({ page });

  if (wcagTags.length > 0) {
    builder.withTags([...wcagTags]);
  }

  const results = await builder.analyze();
  return {
    violations: results.violations.map((v) => ({
      ruleId: v.id,
      impact: v.impact,
      help: v.help,
      description: v.description,
      nodes: v.nodes.map((n) => ({
        target: n.target,
        html: n.html,
      })),
    })),
  };
}

/**
 * Default scanner for a single URL.
 */
export async function scanUrlWithPlaywright(
  url: string,
  options: { wcagTags: readonly string[]; timeoutMs: number }
): Promise<RawAxeScanResult> {
  const browser = await chromium.launch({ headless: true });

  try {
    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto(url, {
      waitUntil: 'domcontentloaded',
      timeout: options.timeoutMs,
    });

    return await analyzePlaywrightPage(page, options.wcagTags);
  } finally {
    await browser.close();
  }
}

/**
 * Scans all configured URLs, collecting normalized findings and per-URL errors.
 */
export async function scanUrls(
  config: Pick<AuditConfig, 'urls' | 'wcagTags' | 'timeoutMs'>,
  options: ScanUrlsOptions = {}
): Promise<ScanBatchResult> {
  const runSingleScan = options.runSingleScan ?? scanUrlWithPlaywright;
  const findings: AuditFindings[] = [];
  const errors: ScanError[] = [];

  for (const url of config.urls) {
    try {
      const rawResult = await runSingleScan(url, {
        wcagTags: config.wcagTags,
        timeoutMs: config.timeoutMs,
      });
      findings.push(...mapAxeResultsToFindings(url, rawResult));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      errors.push({ url, message });
    }
  }

  return { findings, errors };
}