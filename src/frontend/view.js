// Small helpers for the Jira page. No Forge code here, so they are easy to test.

const METHODS = {
  count: 'Count of issues',
  distinct: 'Distinct values',
  sum_hours: 'Sum of logged hours',
};

export function methodLabel(method) {
  return METHODS[method] || method;
}

// INCOMPLETE gives no number, so we show that clearly instead of a blank
export function valueText(m) {
  if (m.value === null || m.value === undefined) return 'Not reported';
  return m.method === 'sum_hours' ? `${m.value} h` : String(m.value);
}

export function statusAppearance(status) {
  if (status === 'COMPLETE') return 'success';
  if (status === 'WARNINGS') return 'moved';
  return 'removed';
}

// every warning in one list, each tagged with its metric, rule errors first
export function collectWarnings(report) {
  const out = (report.ruleErrors || []).map((e) => `Rules page: ${e}`);
  for (const m of report.metrics || []) {
    for (const w of m.warnings || []) out.push(`${m.metric}: ${w}`);
  }
  return out;
}

export function proofHref(jql) {
  return `/issues/?jql=${encodeURIComponent(jql)}`;
}

function iso(d) {
  return d.toISOString().slice(0, 10);
}

// default period is the current month
export function defaultPeriod(now = new Date()) {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  return { start: iso(new Date(Date.UTC(y, m, 1))), end: iso(new Date(Date.UTC(y, m + 1, 0))) };
}

// "10 Dec 2026, 11:14 pm" in the viewer's own time
export function formatTime(iso, timeZone) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone });
}

// one entry per metric that has records to fix: keys to show, how many more, and a link to all of them
// PLAT-33511 before PLAT-33515
const num = (k) => Number(String(k).split('-').pop()) || 0;

export function fixLists(report, show = 10) {
  const out = [];
  for (const m of report.metrics || []) {
    const keys = [...(m.missingIssues || [])].sort((a, b) => num(a) - num(b));
    if (!keys.length) continue;
    out.push({
      metric: m.metric,
      total: m.missing,
      keys: keys.slice(0, show),
      more: Math.max(0, m.missing - Math.min(keys.length, show)),
      href: proofHref(`key in (${keys.join(', ')})`),
    });
  }
  return out;
}

export function approvedLine(record) {
  const name = record.approvedBy?.name || 'Unknown user';
  return `Approved by ${name} on ${formatTime(record.approvedAt)}`;
}

// what the screen was showing, sent back so the server can check nothing changed
export function seenOf(report) {
  return { overall: report.overall, metrics: report.metrics.map((m) => ({ metric: m.metric, value: m.value, status: m.status })) };
}

// what the page shows the first time someone opens it
export const DEMO = { title: 'Demo: Funder A rules', start: '2026-12-01', end: '2026-12-31' };

// Plain text of a saved report, ready to paste into an email or a funder form.
// It says what the numbers are, how good they are, and who approved them.
export function reportText(record, timeZone) {
  const r = record.report;
  const lines = [];
  lines.push(`Funder report: ${r.rulesPage?.title || 'Unknown rules page'}`);
  lines.push(`Period: ${r.period.start} to ${r.period.end}`);
  lines.push(`Approved by ${record.approvedBy?.name || 'Unknown user'} on ${formatTime(record.approvedAt, timeZone)}`);
  lines.push(`Rules page version: ${r.rulesPage?.version}`);
  lines.push(`Overall status: ${r.overall}`);
  lines.push('');
  for (const m of r.metrics) lines.push(`${m.metric}: ${valueText(m)} (${m.status}, ${m.issuesRead} issues read)`);
  const warnings = collectWarnings(r);
  if (warnings.length) {
    lines.push('');
    lines.push('Read before sending:');
    for (const w of warnings) lines.push(w);
  }
  for (const f of fixLists(r)) {
    lines.push(`Records to fix for ${f.metric}: ${f.keys.join(', ')}${f.more ? ` and ${f.more} more` : ''}`);
  }
  lines.push('');
  lines.push(r.demo
    ? 'Sample data: these numbers come from built-in demo cases, not from a real Jira.'
    : 'Counted by code from Jira issues using the rules on the Confluence rules page named at the top. Nothing is estimated.');
  return lines.join('\n');
}
