import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAny } from '../src/lib/deps.js';
import { isDemo } from '../src/lib/demo.js';

const input = (title, start = '2026-12-01', end = '2026-12-31') => ({ rulesPageTitle: title, periodStart: start, periodEnd: end });
const by = (r) => Object.fromEntries(r.metrics.map((m) => [m.metric, m]));

test('demo titles are recognised, real titles are not', () => {
  assert.equal(isDemo('Demo: Funder A rules'), true);
  assert.equal(isDemo('  demo: funder b rules'), true);
  assert.equal(isDemo('Funder A rules'), false);
});

test('demo funder A gives the promised numbers and is marked as demo', async () => {
  const r = await buildAny(input('Demo: Funder A rules'));
  assert.equal(r.ok, true);
  assert.equal(r.demo, true);
  const m = by(r);
  assert.equal(m['Cases opened'].value, 90);
  assert.equal(m['Unique clients'].value, 85);
  assert.equal(m['Unique clients'].status, 'WARNINGS');
  assert.deepEqual(m['Unique clients'].missingIssues, ['DEMO-1', 'DEMO-2', 'DEMO-3', 'DEMO-4', 'DEMO-5']);
  assert.equal(m['Service hours'].value, 223);
  assert.equal(r.overall, 'WARNINGS');
});

test('demo funder B gives different numbers from different rules', async () => {
  const r = await buildAny(input('Demo: Funder B rules'));
  const m = by(r);
  assert.equal(m['Referrals received'].value, 100);
  assert.equal(m['Households supported'].value, 85);
  assert.equal(m['Hours of support'].value, 250);
  assert.equal(m['Cancelled referrals'].value, 10);
});

test('the period really filters the demo cases', async () => {
  const r = await buildAny(input('Demo: Funder A rules', '2027-01-01', '2027-01-31'));
  assert.equal(by(r)['Cases opened'].value, 0);
  assert.match(by(r)['Cases opened'].warnings[0], /No issues matched/);
});

test('an unknown demo page is reported, not guessed', async () => {
  const r = await buildAny(input('Demo: Funder Z rules'));
  assert.equal(r.ok, false);
  assert.match(r.error, /No Confluence page/);
});
