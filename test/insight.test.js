import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAny } from '../src/lib/deps.js';
import { makeRecord } from '../src/lib/approval.js';
import { compareReports, latestFor, readiness } from '../src/lib/insight.js';

const A = { rulesPageTitle: 'Demo: Funder A rules', periodStart: '2026-12-01', periodEnd: '2026-12-31' };
const B = { rulesPageTitle: 'Demo: Funder B rules', periodStart: '2026-12-01', periodEnd: '2026-12-31' };
const rec = (report, when) => makeRecord(report, { accountId: 'a', name: 'Anna' }, true, new Date(when));

test('readiness names the records to fix for warnings', async () => {
  const r = readiness(await buildAny(A));
  assert.equal(r.ok, true);
  assert.equal(r.verdict, 'FIX_FIRST');
  assert.equal(r.toFix.length, 1);
  assert.equal(r.toFix[0].metric, 'Unique clients');
  assert.deepEqual(r.toFix[0].records, ['DEMO-1', 'DEMO-2', 'DEMO-3', 'DEMO-4', 'DEMO-5']);
});

test('readiness is READY when every metric is complete', () => {
  const r = readiness({ ok: true, overall: 'COMPLETE', ruleErrors: [], rulesPage: { title: 'X' }, period: {}, metrics: [{ metric: 'Cases', status: 'COMPLETE', warnings: [] }] });
  assert.equal(r.verdict, 'READY');
  assert.equal(r.toFix.length, 0);
});

test('readiness is NOT_READY for incomplete numbers and rule errors', () => {
  const r = readiness({ ok: true, overall: 'INCOMPLETE', ruleErrors: ['Row 2: bad method'], rulesPage: { title: 'X' }, period: {}, metrics: [{ metric: 'Cases', status: 'INCOMPLETE', warnings: ['Jira failed'], missing: 0, missingIssues: [] }] });
  assert.equal(r.verdict, 'NOT_READY');
  assert.equal(r.toFix[0].problems[0], 'Jira failed');
});

test('readiness passes an error report through', () => {
  const r = readiness({ ok: false, error: 'No Confluence page called "X" was found.' });
  assert.equal(r.ok, false);
  assert.match(r.error, /No Confluence page/);
});

test('compare with nothing approved says so', async () => {
  const c = compareReports(await buildAny(A), []);
  assert.equal(c.hasPrevious, false);
  assert.match(c.message, /nothing to compare/);
});

test('compare with the same numbers shows no change', async () => {
  const now = await buildAny(A);
  const c = compareReports(now, [rec(await buildAny(A), '2026-12-10T00:00:00Z')]);
  assert.equal(c.hasPrevious, true);
  assert.equal(c.samePeriod, true);
  assert.ok(c.rows.every((r) => r.change === 'No change'));
  assert.equal(c.previous.approvedBy, 'Anna');
});

test('compare shows plus and minus changes with units', async () => {
  const now = await buildAny(A);
  const old = await buildAny(A);
  old.metrics[0].value -= 5; // cases
  old.metrics[2].value += 3; // hours
  old.period = { start: '2026-11-01', end: '2026-11-30' };
  old.rulesPage = { ...old.rulesPage, version: (old.rulesPage.version || 1) - 1 };
  const c = compareReports(now, [rec(old, '2026-12-10T00:00:00Z')]);
  assert.equal(c.rows[0].change, '+5');
  assert.equal(c.rows[2].change, '-3 h');
  assert.equal(c.samePeriod, false);
  assert.ok(c.notes.some((n) => /rules page changed/.test(n)));
});

test('compare says Cannot compare when a number was not reported', async () => {
  const now = await buildAny(A);
  const old = await buildAny(A);
  old.metrics[1].value = null;
  const c = compareReports(now, [rec(old, '2026-12-10T00:00:00Z')]);
  assert.equal(c.rows[1].change, 'Cannot compare');
});

test('compare lists a status change', async () => {
  const now = await buildAny(A);
  const old = await buildAny(A);
  old.metrics[1].status = 'COMPLETE';
  const c = compareReports(now, [rec(old, '2026-12-10T00:00:00Z')]);
  assert.ok(c.notes.some((n) => /status changed from COMPLETE to WARNINGS/.test(n)));
});

test('compare uses the newest approved report of the same rules page only', async () => {
  const now = await buildAny(A);
  const b = await buildAny(B);
  const older = await buildAny(A);
  older.metrics[0].value = 1;
  const newer = await buildAny(A);
  newer.metrics[0].value = 80;
  const list = [rec(b, '2026-12-12T00:00:00Z'), rec(newer, '2026-12-11T00:00:00Z'), rec(older, '2026-12-10T00:00:00Z')];
  assert.equal(latestFor(now, list).report.metrics[0].value, 80);
  assert.equal(compareReports(now, list).rows[0].change, '+10');
});
