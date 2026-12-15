import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRules } from '../src/lib/rules.js';
import { fetchAll } from '../src/lib/paging.js';
import { runRule, addPeriod } from '../src/lib/metrics.js';
import { buildReport } from '../src/lib/report.js';
import { makeCases, expected } from '../scripts/demoData.js';

// ---- fakes ----

function fakeJira(issues, pageSize = 100) {
  const calls = [];
  const search = async ({ jql, nextPageToken }) => {
    calls.push(jql);
    const from = nextPageToken ? Number(nextPageToken) : 0;
    const next = from + pageSize;
    const last = next >= issues.length;
    return { issues: issues.slice(from, next), nextPageToken: last ? undefined : String(next), isLast: last };
  };
  search.calls = calls;
  return search;
}

// what Jira would return for the "not cancelled" search
const openIssues = makeCases()
  .map((c, i) => ({ key: `PLAT-${i + 1}`, fields: { labels: c.labels, timespent: c.hours * 3600, summary: c.summary } }))
  .filter((x) => !x.fields.labels.includes('cancelled'));

const period = { start: '2026-12-01', end: '2026-12-31' };
const want = expected();

function rulesHtml() {
  const row = (a, b, c, d, e) => `<tr><td><p>${a}</p></td><td><p>${b}</p></td><td><p>${c}</p></td><td><p>${d}</p></td><td><p>${e}</p></td></tr>`;
  const jql = 'project = PLAT AND labels = fra-demo AND labels != cancelled';
  return `<p>Funder A rules</p><table><tbody>
    <tr><th>Metric</th><th>JQL</th><th>Method</th><th>Field</th><th>Date field</th></tr>
    ${row('Cases completed', jql, 'count', '', 'created')}
    ${row('Unique clients', jql, 'distinct count', 'labels:client-', 'created')}
    ${row('Service hours', jql, 'sum hours', '', 'created')}
  </tbody></table>`;
}

// ---- rules ----

test('reads a rules table, including entities and curly quotes', () => {
  const html = `<table><tr><th>Metric</th><th>JQL</th><th>Method</th><th>Field</th><th>Date field</th></tr>
    <tr><td>Cases</td><td>status = &ldquo;Done&rdquo; AND priority &gt; Low &amp; x</td><td>Count</td><td></td><td>resolutiondate</td></tr></table>`
    .replace('&ldquo;', '“').replace('&rdquo;', '”');
  const { rules, errors } = parseRules(html);
  assert.equal(errors.length, 0);
  assert.equal(rules[0].jql, 'status = "Done" AND priority > Low & x');
  assert.equal(rules[0].method, 'count');
  assert.equal(rules[0].dateField, 'resolutiondate');
});

test('bad rows are reported, not guessed', () => {
  const html = `<table><tr><th>Metric</th><th>JQL</th><th>Method</th><th>Field</th></tr>
    <tr><td>A</td><td>project = X</td><td>magic</td><td></td></tr>
    <tr><td>B</td><td>project = X</td><td>distinct</td><td></td></tr>
    <tr><td>C</td><td></td><td>count</td><td></td></tr></table>`;
  const { rules, errors } = parseRules(html);
  assert.equal(rules.length, 0);
  assert.equal(errors.length, 3);
});

test('a page without our table gives a clear error', () => {
  const { rules, errors } = parseRules('<p>just text</p>');
  assert.equal(rules.length, 0);
  assert.match(errors[0], /No rules table/);
});

// ---- paging ----

test('reads all pages', async () => {
  const issues = Array.from({ length: 250 }, (_, i) => ({ key: `K-${i}` }));
  const got = await fetchAll(fakeJira(issues), 'x', ['summary']);
  assert.equal(got.complete, true);
  assert.equal(got.issues.length, 250);
  assert.equal(got.pages, 3);
});

test('a repeated page token is not trusted', async () => {
  let n = 0;
  const loop = async () => ({ issues: [{ key: `K-${n++}` }], nextPageToken: 'same', isLast: false });
  const got = await fetchAll(loop, 'x', ['summary']);
  assert.equal(got.complete, false);
  assert.match(got.reason, /repeated/);
});

test('stops at the page limit and says so', async () => {
  const issues = Array.from({ length: 500 }, (_, i) => ({ key: `K-${i}` }));
  const got = await fetchAll(fakeJira(issues, 10), 'x', ['summary'], { maxPages: 5 });
  assert.equal(got.complete, false);
  assert.match(got.reason, /5 pages/);
});

test('Jira saying "more" with no token is not complete', async () => {
  const odd = async () => ({ issues: [{ key: 'A-1' }], isLast: false });
  const got = await fetchAll(odd, 'x', ['summary']);
  assert.equal(got.complete, false);
});

// ---- metrics ----

test('period is added to the JQL, end day included', () => {
  assert.equal(
    addPeriod('project = A ORDER BY created', 'created', '2026-12-01', '2026-12-31'),
    '(project = A) AND created >= "2026-12-01" AND created < "2027-01-01"'
  );
  assert.equal(addPeriod('project = A', '', '2026-12-01', '2026-12-31'), 'project = A');
  assert.match(addPeriod('project = A', 'Service date', '2026-12-01', '2026-12-31'), /"Service date" >=/);
});

test('cases: exact count, complete', async () => {
  const r = await runRule({ metric: 'Cases', method: 'count', jql: 'project = PLAT', field: '', dateField: 'created' }, period, fakeJira(openIssues, 30));
  assert.equal(r.value, want.casesWithoutCancelled);
  assert.equal(r.status, 'COMPLETE');
  assert.equal(r.pagesRead, 3);
});

test('clients: 85 distinct, 5 missing, warning', async () => {
  const rule = { metric: 'Clients', method: 'distinct', jql: 'project = PLAT', field: 'labels:client-', dateField: 'created' };
  const r = await runRule(rule, period, fakeJira(openIssues));
  assert.equal(r.value, want.distinctClients);
  assert.equal(r.missing, want.casesMissingClient);
  assert.equal(r.status, 'WARNINGS');
  assert.match(r.warnings[0], /cannot be confirmed/);
});

test('hours: sums logged time', async () => {
  const r = await runRule({ metric: 'Hours', method: 'sum_hours', jql: 'project = PLAT', field: '', dateField: '' }, period, fakeJira(openIssues));
  assert.equal(r.value, want.hours);
  assert.equal(r.status, 'COMPLETE');
});

test('hours with no worklogs warns', async () => {
  const bare = openIssues.map((x) => ({ key: x.key, fields: { labels: x.fields.labels } }));
  const r = await runRule({ metric: 'Hours', method: 'sum_hours', jql: 'project = PLAT', field: '', dateField: '' }, period, fakeJira(bare));
  assert.equal(r.value, 0);
  assert.equal(r.status, 'WARNINGS');
});

test('broken paging gives no number at all', async () => {
  const loop = async () => ({ issues: [{ key: 'A-1', fields: {} }], nextPageToken: 't', isLast: false });
  const r = await runRule({ metric: 'Cases', method: 'count', jql: 'x', field: '', dateField: '' }, period, loop);
  assert.equal(r.status, 'INCOMPLETE');
  assert.equal(r.value, null);
});

test('a Jira error gives no number and says why', async () => {
  const down = async () => { throw new Error('Jira search failed (403)'); };
  const r = await runRule({ metric: 'Cases', method: 'count', jql: 'x', field: '', dateField: '' }, period, down);
  assert.equal(r.status, 'INCOMPLETE');
  assert.match(r.warnings[0], /403/);
});

// ---- whole report ----

test('whole report from a rules page', async () => {
  const getPage = async () => ({ id: '1', title: 'Funder A rules', version: 3, html: rulesHtml() });
  const search = fakeJira(openIssues);
  const r = await buildReport({ getPage, search }, { rulesPageTitle: 'Funder A rules', periodStart: '2026-12-01', periodEnd: '2026-12-31' });
  assert.equal(r.ok, true);
  assert.equal(r.overall, 'WARNINGS');
  assert.deepEqual(r.metrics.map((m) => m.value), [want.casesWithoutCancelled, want.distinctClients, want.hours]);
  assert.equal(r.rulesPage.version, 3);
  assert.ok(search.calls.every((q) => q.includes('created >= "2026-12-01"')));
});

test('changing the rule changes the number', async () => {
  const all = makeCases().map((c, i) => ({ key: `PLAT-${i + 1}`, fields: { labels: c.labels, timespent: c.hours * 3600 } }));
  const r = await runRule({ metric: 'Cases', method: 'count', jql: 'project = PLAT AND labels = fra-demo', field: '', dateField: '' }, period, fakeJira(all));
  assert.equal(r.value, want.casesWithCancelled);
});

test('a rules error makes the whole report INCOMPLETE', async () => {
  const html = rulesHtml().replace('sum hours', 'banana');
  const getPage = async () => ({ id: '1', title: 'x', version: 1, html });
  const r = await buildReport({ getPage, search: fakeJira(openIssues) }, { rulesPageTitle: 'x', periodStart: '2026-12-01', periodEnd: '2026-12-31' });
  assert.equal(r.overall, 'INCOMPLETE');
  assert.equal(r.ruleErrors.length, 1);
});

test('bad input is refused clearly', async () => {
  const deps = { getPage: async () => null, search: fakeJira([]) };
  assert.equal((await buildReport(deps, { rulesPageTitle: '', periodStart: '2026-12-01', periodEnd: '2026-12-31' })).ok, false);
  assert.equal((await buildReport(deps, { rulesPageTitle: 'x', periodStart: '1 Dec', periodEnd: '2026-12-31' })).ok, false);
  assert.equal((await buildReport(deps, { rulesPageTitle: 'x', periodStart: '2026-12-31', periodEnd: '2026-12-01' })).ok, false);
  const missing = await buildReport(deps, { rulesPageTitle: 'x', periodStart: '2026-12-01', periodEnd: '2026-12-31' });
  assert.match(missing.error, /No Confluence page/);
});

test('demo numbers are the ones we promise', () => {
  assert.deepEqual(want, { casesWithoutCancelled: 90, casesWithCancelled: 100, distinctClients: 85, casesMissingClient: 5, hours: 223 });
});
