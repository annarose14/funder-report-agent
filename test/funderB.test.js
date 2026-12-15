import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReport } from '../src/lib/report.js';
import { makeCases } from '../scripts/demoData.js';

// A second funder with different rules on its own page. Same engine, no code change.
const all = makeCases().map((c, i) => ({ key: `PLAT-${i + 1}`, fields: { labels: c.labels, timespent: c.hours * 3600, summary: c.summary } }));
const cancelled = all.filter((x) => x.fields.labels.includes('cancelled'));

// the fake Jira answers by what the JQL asks for
const search = async ({ jql }) => ({ issues: /labels = cancelled/.test(jql) ? cancelled : all, isLast: true });

const row = (...c) => `<tr>${c.map((x) => `<td><p>${x}</p></td>`).join('')}</tr>`;
const base = 'project = PLAT AND labels = fra-demo';
const pageB = `<table><tbody>
  <tr><th>Metric</th><th>JQL</th><th>Method</th><th>Field</th><th>Date field</th></tr>
  ${row('Referrals received', base, 'count', '', 'created')}
  ${row('Households supported', base, 'distinct count', 'labels:client-', 'created')}
  ${row('Hours of support', base, 'sum hours', '', 'created')}
  ${row('Cancelled referrals', `${base} AND labels = cancelled`, 'count', '', 'created')}
</tbody></table>`;

test('funder B counts cancelled cases too, from its own rules page', async () => {
  const deps = { getPage: async () => ({ id: '2', title: 'Funder B rules', version: 1, html: pageB }), search };
  const r = await buildReport(deps, { rulesPageTitle: 'Funder B rules', periodStart: '2026-12-01', periodEnd: '2026-12-31' });
  const by = Object.fromEntries(r.metrics.map((m) => [m.metric, m]));
  assert.equal(by['Referrals received'].value, 100);
  assert.equal(by['Households supported'].value, 85);
  assert.equal(by['Households supported'].missing, 5);
  assert.equal(by['Households supported'].status, 'WARNINGS');
  assert.equal(by['Cancelled referrals'].value, 10);
  assert.equal(by['Hours of support'].value, all.reduce((s, x) => s + x.fields.timespent, 0) / 3600);
  console.log('FUNDER B expected hours:', by['Hours of support'].value);
});
