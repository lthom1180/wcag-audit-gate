import { describe, expect, it } from 'vitest';
import { loadHtmlFixture } from './helpers/fixtures.js';

import {
  DEFAULT_CONFIG,
  loadConfig,
  mergeConfigs,
  validateConfig,
  type AuditConfig,
} from '../src/config.js';

describe('mergeConfigs', () => {
  it('returns default values when no file or override config is provided', () => {
    const merged = mergeConfigs(DEFAULT_CONFIG);

    expect(merged).toEqual(DEFAULT_CONFIG);
  });

  it('gives overrides precedence over fileConfig and base config', () => {
    const merged = mergeConfigs(
      DEFAULT_CONFIG,
      {
        outputDir: './from-file',
        timeoutMs: 20000,
        aiFixes: { enabled: true, maxSuggestions: 3 },
      },
      {
        outputDir: './from-override',
        aiFixes: { maxSuggestions: 10 },
      }
    );

    expect(merged.outputDir).toBe('./from-override');
    expect(merged.timeoutMs).toBe(20000);
    expect(merged.aiFixes).toEqual({ enabled: true, maxSuggestions: 10 });
  });

  it('copies arrays so mutating the result does not mutate DEFAULT_CONFIG', () => {
    const merged = mergeConfigs(DEFAULT_CONFIG);
    merged.urls.push('https://example.com');

    expect(DEFAULT_CONFIG.urls).toEqual([]);
  });
});

describe('validateConfig', () => {
  it('accepts a valid configuration object', () => {
    const valid: AuditConfig = {
      ...DEFAULT_CONFIG,
      urls: ['https://example.com'],
    };

    expect(validateConfig(valid)).toEqual(valid);
  });

  it('throws when outputDir is empty or whitespace', () => {
    expect(() => validateConfig({ ...DEFAULT_CONFIG, outputDir: '   ' })).toThrow(
      'outputDir must be a non-empty string'
    );
  });

  it('throws when timeoutMs is zero or negative', () => {
    expect(() => validateConfig({ ...DEFAULT_CONFIG, timeoutMs: 0 })).toThrow(
      'timeoutMs must be a positive number'
    );
  });

  it('throws when aiFixes.maxSuggestions is negative or non-integer', () => {
    expect(() =>
      validateConfig({
        ...DEFAULT_CONFIG,
        aiFixes: { enabled: true, maxSuggestions: -1 },
      })
    ).toThrow('aiFixes.maxSuggestions must be a non-negative integer');
  });

  it('throws when failOnSeverities contains an invalid level', () => {
    const badConfig = {
      ...DEFAULT_CONFIG,
      failOnSeverities: ['critical', 'urgent' as AuditConfig['failOnSeverities'][number]],
    };

    expect(() => validateConfig(badConfig)).toThrow(
      'Invalid severity in failOnSeverities: urgent'
    );
  });
});

describe('loadConfig', () => {
  it('falls back to DEFAULT_CONFIG when default config file does not exist', () => {
    const config = loadConfig({
      fileExists: () => false,
    });

    expect(config).toEqual(DEFAULT_CONFIG);
  });

  it('throws when an explicitly provided configPath does not exist', () => {
    expect(() =>
      loadConfig({
        configPath: './missing.json',
        fileExists: () => false,
      })
    ).toThrow('Config file not found: ./missing.json');
  });

  it('reads, parses, merges, and validates config using injected functions', () => {
    const config = loadConfig({
      configPath: './custom.json',
      fileExists: (path) => path === './custom.json',
      readFile: () =>
        JSON.stringify({
          urls: ['https://a11y.example.org'],
          timeoutMs: 25000,
          aiFixes: { enabled: true },
        }),
      overrides: {
        aiFixes: { maxSuggestions: 2 },
      },
    });

    expect(config.urls).toEqual(['https://a11y.example.org']);
    expect(config.timeoutMs).toBe(25000);
    expect(config.aiFixes).toEqual({ enabled: true, maxSuggestions: 2 });
  });

  it('throws a clear error when JSON is malformed', () => {
    expect(() =>
      loadConfig({
        configPath: './bad.json',
        fileExists: () => true,
        readFile: () => '{ bad json',
      })
    ).toThrow('Failed to parse config file at ./bad.json');
  });
});


describe('HTML fixtures', () => {
  it('loads the clean baseline fixture with language and title attributes', () => {
    const html = loadHtmlFixture('clean-page.html');

    expect(html).toContain('<html lang="en">');
    expect(html).toContain('<title>Accessible Audit Sample</title>');
  });

  it('throws when a fixture file does not exist', () => {
    expect(() => loadHtmlFixture('does-not-exist.html')).toThrow();
  });
});