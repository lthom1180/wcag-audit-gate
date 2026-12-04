import { describe, expect, it, vi } from 'vitest';
import {
  mapAxeResultsToFindings,
  scanUrls,
  type RawAxeScanResult,
  type SingleUrlScanner,
} from '../src/scanner.js';

describe('mapAxeResultsToFindings', () => {
  it('returns an empty array when RawAxeScanResult has no nodes', () => {
    const rawResult: RawAxeScanResult = { violations: [] };

    const findings = mapAxeResultsToFindings('https://example.com', rawResult);

    expect(findings).toEqual([]);
  });

  it('maps flat RawAxeNode entries into normalized AuditFinding items', () => {
    const rawResult: RawAxeScanResult = {
      violations: [
        {
          ruleId: 'image-alt',
          impact: 'critical',
          help: 'Images must have alternate text',
          target: ['main', 'img.hero'],
          html: '<img class="hero" src="/banner.png">',
        },
        {
          ruleId: 'label',
          impact: 'serious',
          help: 'Form elements must have labels',
          target: ['#search-input'],
        },
      ],
    };

    const findings = mapAxeResultsToFindings('https://example.com/about', rawResult);

    expect(findings).toEqual([
      {
        ruleId: 'image-alt',
        impact: 'critical',
        url: 'https://example.com/about',
        message: 'Images must have alternate text',
        selector: 'main > img.hero',
      },
      {
        ruleId: 'label',
        impact: 'serious',
        url: 'https://example.com/about',
        message: 'Form elements must have labels',
        selector: '#search-input',
      },
    ]);
  });

  it('falls back to moderate when impact is null, undefined, or unrecognized', () => {
    const rawResult: RawAxeScanResult = {
      violations: [
        {
          ruleId: 'rule-null',
          impact: null,
          help: 'Null impact issue',
        },
        {
          ruleId: 'rule-undefined',
          help: 'Undefined impact issue',
        },
        {
          ruleId: 'rule-unknown',
          impact: 'urgent',
          help: 'Unknown impact string',
        },
      ],
    };

    const findings = mapAxeResultsToFindings('https://example.com', rawResult);

    expect(findings.map((f) => f.impact)).toEqual(['moderate', 'moderate', 'moderate']);
    expect(findings[0]?.selector).toEqual('');
  });

  it('leaves selector undefined when target is empty', () => {
    const rawResult: RawAxeScanResult = {
      violations: [
        {
          ruleId: 'document-title',
          impact: 'serious',
          help: 'Documents must have <title> element',
          target: [],
        },
      ],
    };

    const findings = mapAxeResultsToFindings('https://example.com', rawResult);

    expect(findings[0]?.selector).toEqual('');
  });
});

describe('scanUrls', () => {
  it('aggregates findings across multiple URLs using an injected scanner', async () => {
    const fakeScanner = vi.fn<SingleUrlScanner>(async (url) => {
      if (url === 'https://example.com/1') {
        return {
          violations: [
            {
              ruleId: 'image-alt',
              impact: 'critical',
              help: 'Images must have alternate text',
              target: ['img'],
            },
          ],
        };
      }

      return {
        violations: [
          {
            ruleId: 'color-contrast',
            impact: 'serious',
            help: 'Elements must meet minimum color contrast ratio thresholds',
            target: ['p.muted'],
          },
        ],
      };
    });

    const result = await scanUrls(
      {
        urls: ['https://example.com/1', 'https://example.com/2'],
        wcagTags: ['wcag2a', 'wcag2aa'],
        timeoutMs: 15000,
      },
      { runSingleScan: fakeScanner }
    );

    expect(fakeScanner).toHaveBeenCalledTimes(2);
    expect(fakeScanner).toHaveBeenNthCalledWith(1, 'https://example.com/1', {
      wcagTags: ['wcag2a', 'wcag2aa'],
      timeoutMs: 15000,
    });
    expect(result.errors).toEqual([]);
    expect(result.findings).toHaveLength(2);
    expect(result.findings[0]?.url).toBe('https://example.com/1');
    expect(result.findings[1]?.url).toBe('https://example.com/2');
  });

  it('captures per-URL scan errors without aborting remaining URLs', async () => {
    const fakeScanner: SingleUrlScanner = async (url) => {
      if (url === 'https://example.com/broken') {
        throw new Error('Navigation timeout exceeded');
      }

      return {
        violations: [
          {
            ruleId: 'heading-order',
            impact: 'moderate',
            help: 'Heading levels should only increase by one',
            target: ['h3'],
          },
        ],
      };
    };

    const result = await scanUrls(
      {
        urls: ['https://example.com/broken', 'https://example.com/ok'],
        wcagTags: ['wcag2aa'],
        timeoutMs: 5000,
      },
      { runSingleScan: fakeScanner }
    );

    expect(result.errors).toEqual([
      {
        url: 'https://example.com/broken',
        message: 'Navigation timeout exceeded',
      },
    ]);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]?.ruleId).toBe('heading-order');
  });

  it('returns empty findings and errors when urls list is empty', async () => {
    const fakeScanner = vi.fn<SingleUrlScanner>();

    const result = await scanUrls(
      {
        urls: [],
        wcagTags: ['wcag2aa'],
        timeoutMs: 10000,
      },
      { runSingleScan: fakeScanner }
    );

    expect(fakeScanner).not.toHaveBeenCalled();
    expect(result).toEqual({ findings: [], errors: [] });
  });
});