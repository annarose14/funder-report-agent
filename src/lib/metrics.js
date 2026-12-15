import { fetchAll } from './paging.js';

// ---- helpers ----

function plain(v) {
  if (v === null || v === undefined || v === '') return [];
  if (Array.isArray(v)) return v.flatMap(plain);
  if (typeof v === 'object') return plain(v.accountId ?? v.value ?? v.name ?? v.id);
  const s = String(v).trim();
  return s ? [s] : [];
}

// "labels:client-" means: take labels that start with client- and use the rest as the id
function valuesOf(issue, field) {
  const m = /^labels:(.+)$/.exec(field);
  if (m) {
    return (issue.fields?.labels || []).filter((l) => l.startsWith(m[1])).map((l) => l.slice(m[1].length));
  }
  return plain(issue.fields?.[field]);
}

function nextDay(date) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function jqlField(name) {
  return /^[A-Za-z_]+$|^customfield_\d+$/.test(name) ? name : `"${name}"`;
}

export function addPeriod(jql, dateField, start, end) {
  const base = jql.replace(/\s+order\s+by[\s\S]*$/i, '').trim();
  if (!dateField) return base;
  const f = jqlField(dateField);
  return `(${base}) AND ${f} >= "${start}" AND ${f} < "${nextDay(end)}"`;
}

// say "client id" style names in words, not code
function fieldName(field) {
  const m = /^labels:(.+)$/.exec(field);
  return m ? `label starting with "${m[1]}"` : `value in "${field}"`;
}

// count every missing record, but keep only the first 50 keys so the answer stays small
const KEEP = 50;
function noteMissing(out, issue) {
  out.missing++;
  if (out.missingIssues.length < KEEP && issue.key) out.missingIssues.push(issue.key);
}

// ---- one metric ----

export async function runRule(rule, period, search, limits) {
  const jql = addPeriod(rule.jql, rule.dateField, period.start, period.end);
  const out = { metric: rule.metric, method: rule.method, jql, value: null, status: 'INCOMPLETE', issuesRead: 0, pagesRead: 0, missing: 0, missingIssues: [], warnings: [] };

  const fieldToRead = rule.method === 'sum_hours' ? 'timespent' : rule.method === 'distinct' ? rule.field.replace(/^(labels):.*$/, '$1') : 'summary';

  let got;
  try {
    got = await fetchAll(search, jql, [fieldToRead], limits);
  } catch (err) {
    out.warnings.push(`Could not read Jira: ${err.message}. This number is not safe to report.`);
    return out;
  }

  out.issuesRead = got.issues.length;
  out.pagesRead = got.pages;
  if (!got.complete) {
    out.warnings.push(`Stopped early (${got.reason}). This number is not safe to report.`);
    return out;
  }

  const issues = got.issues;
  if (rule.method === 'count') {
    out.value = issues.length;
  } else if (rule.method === 'distinct') {
    const ids = new Set();
    for (const issue of issues) {
      const v = valuesOf(issue, rule.field);
      if (!v.length) noteMissing(out, issue);
      v.forEach((x) => ids.add(x));
    }
    out.value = ids.size;
    if (out.missing) {
      out.warnings.push(`${out.missing} of ${issues.length} issues have no ${fieldName(rule.field)}. The true number of distinct values cannot be confirmed from these records.`);
    }
  } else {
    let seconds = 0;
    for (const issue of issues) {
      const s = Number(issue.fields?.timespent);
      if (s > 0) seconds += s; else noteMissing(out, issue);
    }
    out.value = Math.round((seconds / 3600) * 100) / 100;
    if (out.missing) {
      out.warnings.push(`${out.missing} of ${issues.length} issues have no logged time, so the hours may be too low.`);
    }
  }

  if (!issues.length) out.warnings.push('No issues matched this search. Check the JQL and the period.');
  out.status = out.warnings.length ? 'WARNINGS' : 'COMPLETE';
  return out;
}
