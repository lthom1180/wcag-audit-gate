import { readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadHtmlFixture } from './helpers/fixtures.js';

const currentDir = dirname(fileURLToPath(import.meta.url));
const fixturesDir = resolve(currentDir, 'fixtures');

function getFixtureFiles(): string[] {
  return readdirSync(fixturesDir)
    .filter((file) => file.endsWith('.html'))
    .sort();
}

describe('HTML test fixtures', () => {
  it('discovers non-empty HTML fixture files', () => {
    const files = getFixtureFiles();

    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const html = loadHtmlFixture(file);
      expect(html.trim().length).toBeGreaterThan(0);
      expect(html.toLowerCase()).toContain('<main');
    }
  });

  it('includes baseline accessibility features in clean-page.html', () => {
    const html = loadHtmlFixture('clean-page.html');

    expect(html).toContain('<html lang="en">');
    expect(html).toContain('<title>Accessible Audit Sample</title>');
    expect(html).toContain('<label for="email-input">Work email</label>');
    expect(html).toContain('alt="Blue circle status indicator"');
  });

  it('contains intentional missing alt and form label issues in missing-alt-and-label.html', () => {
    const html = loadHtmlFixture('missing-alt-and-label.html');

    expect(html).toContain('<img');
    expect(html).not.toContain('alt=');
    expect(html).toContain('<input type="text" placeholder="Search query" />');
    expect(html).not.toContain('<label');
  });

  it('contains skipped heading order and low-contrast styling in contrast-and-headings.html', () => {
    const html = loadHtmlFixture('contrast-and-headings.html');

    expect(html).toContain('<h1>Report Summary</h1>');
    expect(html).toContain('<h3>Skipped Heading Level</h3>');
    expect(html).toContain('class="low-contrast"');
  });

  it('contains a single image missing alt in ignored-rule-only.html', () => {
    const html = loadHtmlFixture('ignored-rule-only.html');
    const imgMatches = html.match(/<img\b/gi) ?? [];

    expect(imgMatches).toHaveLength(1);
    expect(html).not.toContain('alt=');
  });
});