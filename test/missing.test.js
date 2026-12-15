import test from 'node:test';
import assert from 'node:assert/strict';
import { runRule } from '../src/lib/metrics.js';
import { fixLists, formatTime } from '../src/frontend/view.js';

const issue = (key, labels, spent) => ({ key, fields: { labels, timespent: spent } });
const jira = (issues) => async () => ({ issues, isLast: true });
const period = { start: '2026-12-01', end: '2026-12-31' };

test('missing client records are named, not just counted', async () => {
  const issues = [issue('A-1', ['client-C1'], 3600), issue('A-2', [], 3600), issue('A-3', ['x'], 3600)];
  const rule = { metric: 'Clients', method: 'distinct', jql: 'project = A', field: 'labels:client-', dateField: 'created' };
  const r = await runRule(rule, period, jira(issues));
  assert.deepEqual(r.missingIssues, ['A-2', 'A-3']);
  assert.equal(r.missing, 2);
  assert.match(r.warnings[0], /no label starting with "client-"/);
  assert.match(r.warnings[0], /cannot be confirmed/);
});

test('missing hours are named too', async () => {
  const rule = { metric: 'Hours', method: 'sum_hours', jql: 'project = A', field: '', dateField: '' };
  const r = await runRule(rule, period, jira([issue('A-1', [], 7200), issue('A-2', [], 0)]));
  assert.deepEqual(r.missingIssues, ['A-2']);
});

test('only the first 50 keys are kept but the full count stays', async () => {
  const issues = Array.from({ length: 80 }, (_, i) => issue(`A-${i + 1}`, [], 3600));
  const rule = { metric: 'Clients', method: 'distinct', jql: 'project = A', field: 'labels:client-', dateField: '' };
  const r = await runRule(rule, period, jira(issues));
  assert.equal(r.missing, 80);
  assert.equal(r.missingIssues.length, 50);
});

test('fix list shows 10, says how many more, and links to all kept keys', () => {
  const keys = Array.from({ length: 50 }, (_, i) => `A-${i + 1}`);
  const [l] = fixLists({ metrics: [{ metric: 'Clients', missing: 80, missingIssues: keys }, { metric: 'Cases', missing: 0, missingIssues: [] }] });
  assert.equal(l.keys.length, 10);
  assert.equal(l.more, 70);
  assert.equal(l.total, 80);
  assert.match(decodeURIComponent(l.href), /key in \(A-1, A-2/);
});

test('time reads like a person would say it', () => {
  assert.match(formatTime('2026-12-10T12:14:24.250Z', 'UTC'), /10 Dec 2026/);
  assert.equal(formatTime('nonsense'), 'nonsense');
});

test('record keys are listed from lowest to highest', () => {
  const [l] = fixLists({ metrics: [{ metric: 'Clients', missing: 3, missingIssues: ['PLAT-33515', 'PLAT-33511', 'PLAT-33513'] }] });
  assert.deepEqual(l.keys, ['PLAT-33511', 'PLAT-33513', 'PLAT-33515']);
});
