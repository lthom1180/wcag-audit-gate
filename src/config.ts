import { existsSync, readFileSync } from 'node:fs';
const VALID_SEVERITIES: ImpactLevel[] = ['critical', 'serious', 'moderate', 'minor'];

export type ImpactLevel = 'critical' | 'serious' | 'moderate' | 'minor';

export interface AiFixesConfig {
  enabled: boolean;
  maxSuggestions: number;
}

export interface AuditConfig {
  urls: string[];
  wcagTags: string[];
  failOnSeverities: ImpactLevel[];
  ignoreRules: string[];
  outputDir: string;
  timeoutMs: number;
  aiFixes: AiFixesConfig;
}

export interface RawAuditConfig {
  urls?: string[];
  wcagTags?: string[];
  failOnSeverities?: ImpactLevel[];
  ignoreRules?: string[];
  outputDir?: string;
  timeoutMs?: number;
  aiFixes?: Partial<AiFixesConfig>;
}

export const DEFAULT_CONFIG: AuditConfig = {
urls: [],
wcagTags: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
failOnSeverities: ['critical', 'serious'],
ignoreRules: [],
outputDir: './reports',
timeoutMs: 15000,
aiFixes: { enabled: false, maxSuggestions: 5 }
}

export function mergeConfigs(
  base: AuditConfig,
  fileConfig?: RawAuditConfig,
  overrides?: RawAuditConfig
): AuditConfig {
    return {
    urls: [...(overrides?.urls ?? fileConfig?.urls ?? base.urls)],
    wcagTags: [...(overrides?.wcagTags ?? fileConfig?.wcagTags ?? base.wcagTags)],
    failOnSeverities: [
      ...(overrides?.failOnSeverities ?? fileConfig?.failOnSeverities ?? base.failOnSeverities),
    ],
    ignoreRules: [...(overrides?.ignoreRules ?? fileConfig?.ignoreRules ?? base.ignoreRules)],
    outputDir: overrides?.outputDir ?? fileConfig?.outputDir ?? base.outputDir,
    timeoutMs: overrides?.timeoutMs ?? fileConfig?.timeoutMs ?? base.timeoutMs,
    aiFixes: {
      enabled:
        overrides?.aiFixes?.enabled ?? fileConfig?.aiFixes?.enabled ?? base.aiFixes.enabled,
      maxSuggestions:
        overrides?.aiFixes?.maxSuggestions ??
        fileConfig?.aiFixes?.maxSuggestions ??
        base.aiFixes.maxSuggestions,
    },
 };
}

export function validateConfig(config: AuditConfig): AuditConfig {
  if (config.outputDir.trim().length === 0) {
    throw new Error('outputDir must be a non-empty string');
  }

  if (!Number.isFinite(config.timeoutMs) || config.timeoutMs <= 0) {
    throw new Error('timeoutMs must be a positive number');
  }

  if (
    !Number.isInteger(config.aiFixes.maxSuggestions) ||
    config.aiFixes.maxSuggestions < 0
  ) {
    throw new Error('aiFixes.maxSuggestions must be a non-negative integer');
  }

  const invalidSeverity = config.failOnSeverities.find(
    (level) => !VALID_SEVERITIES.includes(level)
  );
  if (invalidSeverity !== undefined) {
    throw new Error(`Invalid severity in failOnSeverities: ${String(invalidSeverity)}`);
  }

  return config;
}

export interface LoadConfigOptions {
  configPath?: string;
  overrides?: RawAuditConfig;
  readFile?: (filePath: string) => string;
  fileExists?: (filePath: string) => boolean;
}

export function loadConfig(options: LoadConfigOptions = {}): AuditConfig {
  const {
    configPath,
    overrides,
    readFile = (filePath: string) => readFileSync(filePath, 'utf-8'),
    fileExists = existsSync,
  } = options;

  const targetPath = configPath ?? './wcag-gate.config.json';
  let fileConfig: RawAuditConfig | undefined;

  if (fileExists(targetPath)) {
    const rawText = readFile(targetPath);
    try {
      fileConfig = JSON.parse(rawText) as RawAuditConfig;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(`Failed to parse config file at ${targetPath}: ${message}`);
    }
  } else if (configPath !== undefined) {
    throw new Error(`Config file not found: ${configPath}`);
  }

  const merged = mergeConfigs(DEFAULT_CONFIG, fileConfig, overrides);
  return validateConfig(merged);
}