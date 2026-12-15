import test from 'node:test';
import assert from 'node:assert/strict';
import { collectWarnings, defaultPeriod, methodLabel, proofHref, statusAppearance, valueText } from '../src/frontend/view.js';

test('a missing number says Not reported, hours get an h', () => {
  assert.equal(valueText({ value: null, method: 'count' }), 'Not reported');
  assert.equal(valueText({ value: 223, method: 'sum_hours' }), '223 h');
  assert.equal(valueText({ value: 0, method: 'count' }), '0');
});

test('every warning is listed with its metric, rule errors first', () => {
  const report = {
    ruleErrors: ['Row 3: needs a Field'],
    metrics: [
      { metric: 'Cases', warnings: [] },
      { metric: 'Clients', warnings: ['5 of 90 issues have no value'] },
    ],
  };
  assert.deepEqual(collectWarnings(report), ['Rules page: Row 3: needs a Field', 'Clients: 5 of 90 issues have no value']);
});

test('status colours and method names', () => {
  assert.equal(statusAppearance('COMPLETE'), 'success');
  assert.equal(statusAppearance('WARNINGS'), 'moved');
  assert.equal(statusAppearance('INCOMPLETE'), 'removed');
  assert.equal(methodLabel('sum_hours'), 'Sum of logged hours');
});

test('proof link keeps the whole JQL', () => {
  const href = proofHref('project = PLAT AND labels != cancelled');
  assert.equal(decodeURIComponent(href.split('jql=')[1]), 'project = PLAT AND labels != cancelled');
});

test('default period is the current month', () => {
  assert.deepEqual(defaultPeriod(new Date('2026-12-10T12:00:00Z')), { start: '2026-12-01', end: '2026-12-31' });
  assert.deepEqual(defaultPeriod(new Date('2027-02-15T12:00:00Z')), { start: '2027-02-01', end: '2027-02-28' });
});
