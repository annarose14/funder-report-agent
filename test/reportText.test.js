import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAny } from '../src/lib/deps.js';
import { makeRecord } from '../src/lib/approval.js';
import { reportText } from '../src/frontend/view.js';

const input = { rulesPageTitle: 'Demo: Funder A rules', periodStart: '2026-12-01', periodEnd: '2026-12-31' };

test('report text has numbers, statuses, warnings, approver and the demo note', async () => {
  const report = await buildAny(input);
  const record = makeRecord(report, { accountId: 'a', name: 'Anna' }, true, new Date('2026-12-11T10:00:00Z'));
  const text = reportText(record, 'Australia/Sydney');
  assert.match(text, /^Funder report: Demo: Funder A rules/);
  assert.match(text, /Period: 2026-12-01 to 2026-12-31/);
  assert.match(text, /Approved by Anna on 11 Dec 2026/);
  assert.match(text, /Cases opened: 90 \(COMPLETE, 90 issues read\)/);
  assert.match(text, /Unique clients: 85 \(WARNINGS, 90 issues read\)/);
  assert.match(text, /Service hours: 223 h \(COMPLETE/);
  assert.match(text, /Read before sending:/);
  assert.match(text, /5 of 90 issues have no label/);
  assert.match(text, /Records to fix for Unique clients: DEMO-1, DEMO-2, DEMO-3, DEMO-4, DEMO-5/);
  assert.match(text, /Sample data/);
});

test('a missing number says Not reported in the text', () => {
  const record = makeRecord({
    ok: true, overall: 'INCOMPLETE', rulesPage: { title: 'X', version: 1 }, period: { start: 'a', end: 'b' }, ruleErrors: [],
    metrics: [{ metric: 'Cases', method: 'count', value: null, status: 'INCOMPLETE', issuesRead: 0, missing: 0, missingIssues: [], warnings: ['Jira failed'] }],
  }, null, false);
  const text = reportText(record, 'UTC');
  assert.match(text, /Cases: Not reported \(INCOMPLETE/);
  assert.match(text, /Unknown user/);
  assert.doesNotMatch(text, /Sample data/);
});
