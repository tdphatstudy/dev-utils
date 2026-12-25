import { expect, it } from 'vitest'
import { checkDependencyAudit } from '../scripts/dependency-audit.mjs'

it('passes only a complete, successful audit with no advisories', () => {
  expect(checkDependencyAudit({ advisories: {}, metadata: { vulnerabilities: { info: 0, low: 0, moderate: 0, high: 0, critical: 0 } } })).toEqual([])
  for (const invalid of [null, {}, { error: { code: 'ENETWORK' } }, { advisories: {}, metadata: {} }, { advisories: {}, metadata: { vulnerabilities: { critical: 0 } } }, { advisories: {}, metadata: { vulnerabilities: { info: 0, low: 0, moderate: 0, high: 0, critical: 0, unknown: 0 } } }]) expect(() => checkDependencyAudit(invalid)).toThrow(/audit/i)
})

it('fails for build dependencies too and rejects mismatched severity counters', () => {
  const audit = { advisories: { '1': { module_name: 'app-builder-lib', severity: 'high', github_advisory_id: 'GHSA-test', title: 'Search path issue', findings: [{ paths: ['.>electron-builder>app-builder-lib'] }] } }, metadata: { vulnerabilities: { info: 0, low: 0, moderate: 0, high: 1, critical: 0 } } }
  expect(checkDependencyAudit(audit)).toEqual(['high: app-builder-lib — GHSA-test'])
  expect(() => checkDependencyAudit({ ...audit, metadata: { vulnerabilities: { info: 0, low: 0, moderate: 0, high: 0, critical: 0 } } })).toThrow(/inconsistent/i)
  expect(() => checkDependencyAudit({ ...audit, advisories: {}, metadata: { vulnerabilities: { info: 0, low: 0, moderate: 1, high: 0, critical: 0 } } })).toThrow(/inconsistent/i)
})

it('counts each advisory once, regardless of how many dependency paths reach it', () => {
  const audit = {
    advisories: {
      '1': { module_name: 'tar', severity: 'high', github_advisory_id: 'GHSA-one', findings: [{ version: '7.5.22', paths: ['.>a>tar', '.>b>tar'] }, { version: '7.5.22', paths: ['.>c>tar'] }] },
      '2': { module_name: 'semver', severity: 'moderate', github_advisory_id: 'GHSA-two', findings: [{ version: '7.7.4', paths: ['.>a>semver'] }] }
    },
    metadata: { vulnerabilities: { info: 0, low: 0, moderate: 1, high: 1, critical: 0 } }
  }
  expect(checkDependencyAudit(audit)).toEqual(['high: tar — GHSA-one', 'moderate: semver — GHSA-two'])
  expect(() => checkDependencyAudit({ ...audit, advisories: { ...audit.advisories, extra: audit.advisories['1'] } })).toThrow(/inconsistent/i)
})

it('rejects unknown severities and malformed advisories', () => {
  const counts = { info: 0, low: 0, moderate: 0, high: 0, critical: 0 }
  for (const advisory of [null, {}, { module_name: '', severity: 'high' }, { module_name: 'braces', severity: 'unknown' }, { module_name: 'braces', severity: '' }, { module_name: 'braces', severity: 1 }]) expect(() => checkDependencyAudit({ advisories: { '1': advisory }, metadata: { vulnerabilities: counts } })).toThrow(/invalid advisory/i)
})
