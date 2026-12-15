import { makeCases } from './demoData.js';

// Demo mode: built-in sample cases and two sample rules pages.
// Nothing is read from or written to the person's Jira or Confluence.
// It runs through the same engine as real data, so the numbers are really calculated.

export const isDemo = (title) => String(title || '').trim().toLowerCase().startsWith('demo:');

const CREATED = '2026-12-09'; // the day the sample cases were "opened"

const issues = makeCases().map((c, i) => ({
  key: `DEMO-${i + 1}`,
  fields: { labels: c.labels, timespent: c.hours * 3600, summary: c.summary, created: `${CREATED}T09:00:00.000+0000` },
}));

const base = 'project = DEMO AND labels = fra-demo';

const PAGES = {
  'demo: funder a rules': [
    ['Cases opened', `${base} AND labels != cancelled`, 'count', '', 'created'],
    ['Unique clients', `${base} AND labels != cancelled`, 'distinct count', 'labels:client-', 'created'],
    ['Service hours', `${base} AND labels != cancelled`, 'sum hours', '', 'created'],
  ],
  'demo: funder b rules': [
    ['Referrals received', base, 'count', '', 'created'],
    ['Households supported', base, 'distinct count', 'labels:client-', 'created'],
    ['Hours of support', base, 'sum hours', '', 'created'],
    ['Cancelled referrals', `${base} AND labels = cancelled`, 'count', '', 'created'],
  ],
};

function tableHtml(rows) {
  const td = (t) => `<td><p>${t}</p></td>`;
  const head = ['Metric', 'JQL', 'Method', 'Field', 'Date field'].map((h) => `<th>${h}</th>`).join('');
  return `<table><tbody><tr>${head}</tr>${rows.map((r) => `<tr>${r.map(td).join('')}</tr>`).join('')}</tbody></table>`;
}

export async function getPage(title) {
  const key = String(title).trim().toLowerCase();
  const rows = PAGES[key];
  if (!rows) return null;
  const nice = key.replace(/^demo: funder (\w) rules$/, (_, l) => `Demo: Funder ${l.toUpperCase()} rules`);
  return { id: `demo-${key}`, title: nice, version: 1, html: tableHtml(rows) };
}

// understands only what our demo rules ask for: cancelled or not, and a created period
export async function search({ jql }) {
  const onlyCancelled = /labels\s*=\s*cancelled/i.test(jql);
  const noCancelled = /labels\s*!=\s*cancelled/i.test(jql);
  const from = /created\s*>=\s*"(\d{4}-\d{2}-\d{2})"/.exec(jql)?.[1];
  const to = /created\s*<\s*"(\d{4}-\d{2}-\d{2})"/.exec(jql)?.[1];
  const found = issues.filter((x) => {
    const cancelled = x.fields.labels.includes('cancelled');
    if (onlyCancelled && !cancelled) return false;
    if (noCancelled && cancelled) return false;
    const day = x.fields.created.slice(0, 10);
    if (from && day < from) return false;
    if (to && day >= to) return false;
    return true;
  });
  return { issues: found, isLast: true };
}

export const demoDeps = { getPage, search };
