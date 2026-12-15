import test from 'node:test';
import assert from 'node:assert/strict';
import { addRecord, approvalProblem, approveFlow, MAX_KEPT, sameNumbers } from '../src/lib/approval.js';
import { approvedLine, seenOf } from '../src/frontend/view.js';

const report = (overall, value = 85) => ({
  ok: true,
  overall,
  period: { start: '2026-12-01', end: '2026-12-31' },
  metrics: [{ metric: 'Unique clients', value, status: overall }],
});

// fake tools: remember what was saved
function tools(fresh, me = async () => ({ accountId: 'u1', name: 'Anna' })) {
  const t = { saved: null, build: async () => fresh, load: async () => [], save: async (l) => { t.saved = l; }, me };
  return t;
}

test('incomplete reports can never be approved', () => {
  assert.match(approvalProblem(report('INCOMPLETE'), true), /cannot be approved/);
});

test('warnings need the person to say they read them', () => {
  assert.match(approvalProblem(report('WARNINGS'), false), /read the warnings/);
  assert.equal(approvalProblem(report('WARNINGS'), true), null);
  assert.equal(approvalProblem(report('COMPLETE'), false), null);
});

test('same numbers means same values and statuses', () => {
  assert.equal(sameNumbers(report('COMPLETE', 90), report('COMPLETE', 90)), true);
  assert.equal(sameNumbers(report('COMPLETE', 90), report('COMPLETE', 91)), false);
});

test('approve saves the numbers calculated now, with the approver name', async () => {
  const fresh = report('WARNINGS');
  const t = tools(fresh);
  const out = await approveFlow(t, { inputs: {}, acknowledged: true, seen: seenOf(fresh) });
  assert.equal(out.ok, true);
  assert.equal(t.saved.length, 1);
  assert.equal(t.saved[0].approvedBy.name, 'Anna');
  assert.equal(t.saved[0].acknowledgedWarnings, true);
  assert.match(approvedLine(t.saved[0]), /Approved by Anna on/);
});

test('approve is refused when the data changed after the person looked', async () => {
  const t = tools(report('COMPLETE', 91));
  const out = await approveFlow(t, { inputs: {}, acknowledged: true, seen: seenOf(report('COMPLETE', 90)) });
  assert.equal(out.ok, false);
  assert.match(out.error, /numbers changed/);
  assert.equal(t.saved, null);
});

test('approve is refused without the warning confirmation', async () => {
  const fresh = report('WARNINGS');
  const t = tools(fresh);
  const out = await approveFlow(t, { inputs: {}, acknowledged: false, seen: seenOf(fresh) });
  assert.equal(out.ok, false);
  assert.equal(t.saved, null);
});

test('if the name cannot be read the record says so, it is still saved', async () => {
  const fresh = report('COMPLETE');
  const t = tools(fresh, async () => { throw new Error('403'); });
  const out = await approveFlow(t, { inputs: {}, acknowledged: false, seen: seenOf(fresh) });
  assert.equal(out.ok, true);
  assert.equal(t.saved[0].approvedBy.name, 'Unknown user');
});

test('only the newest reports are kept', () => {
  let list = [];
  for (let i = 0; i < MAX_KEPT + 5; i++) list = addRecord(list, { id: `r${i}` });
  assert.equal(list.length, MAX_KEPT);
  assert.equal(list[0].id, `r${MAX_KEPT + 4}`);
});

test('approving the same numbers twice is refused, a new rules version is allowed', async () => {
  const withPage = (v) => ({ ...report('COMPLETE'), rulesPage: { id: '1', version: v } });
  const first = withPage(3);
  const t = tools(first);
  await approveFlow(t, { inputs: {}, acknowledged: false, seen: seenOf(first) });
  const again = { ...t, load: async () => t.saved };
  const out = await approveFlow(again, { inputs: {}, acknowledged: false, seen: seenOf(first) });
  assert.equal(out.ok, false);
  assert.match(out.error, /already approved/);
  const newer = withPage(4);
  const ok = await approveFlow({ ...again, build: async () => newer }, { inputs: {}, acknowledged: false, seen: seenOf(newer) });
  assert.equal(ok.ok, true);
});
