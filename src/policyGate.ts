import type { AuditConfig, ImpactLevel } from './config.js';

export interface AuditFindings {
  ruleId: string;
  impact: ImpactLevel;
  url: string;
  message: string;
  selector?: string;
}

export interface GateSummary {
  totalFindings: number;
  ignoredFindings: number;
  evaluatedFindings: number;
  failingFindings: number;
  countsByImpact: Record<ImpactLevel, number>;
}

export interface PolicyGateResult {
  passed: boolean;
  blockingFindings: AuditFindings[];
  ignoredFindings: AuditFindings[];
  summary: GateSummary;
}

export function evaluatePolicyGate(
  findings: readonly AuditFindings[],
  config: Pick<AuditConfig, 'ignoreRules' | 'failOnSeverities'>
): PolicyGateResult {
  const ignoredSet = new Set(config.ignoreRules);
  const failingSeveritySet = new Set(config.failOnSeverities);

  const countsByImpact: Record<ImpactLevel, number> = {
    critical: 0,
    serious: 0,
    moderate: 0,
    minor: 0,
  };

  const ignoredFindings: AuditFindings[] = [];
  const blockingFindings: AuditFindings[] = [];
  let evaluatedFindings = 0;

  for (const finding of findings) {
    if (ignoredSet.has(finding.ruleId)) {
      ignoredFindings.push(finding);
      continue;
    }

    evaluatedFindings += 1;
    countsByImpact[finding.impact] += 1;

    if (failingSeveritySet.has(finding.impact)) {
      blockingFindings.push(finding);
    }
  }

  return {
    passed: blockingFindings.length === 0,
    blockingFindings,
    ignoredFindings,
    summary: {
      totalFindings: findings.length,
      ignoredFindings: ignoredFindings.length,
      evaluatedFindings,
      failingFindings: blockingFindings.length,
      countsByImpact,
    },
  };
}