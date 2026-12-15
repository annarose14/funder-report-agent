// Two extra views on the same report: "is it ready to report?" and
// "what changed since the last approved report?". Plain code, no Forge imports.
// No numbers are made up here. We only read numbers the engine already counted.
import { fixLists, valueText } from '../frontend/view.js';

// Can the numbers be reported now, and if not, what must be fixed first?
export function readiness(report) {
  if (!report || !report.ok) return { ok: false, error: report?.error || 'There is no report.' };
  const toFix = [];
  for (const m of report.metrics) {
    if (m.status === 'COMPLETE') continue;
    const list = fixLists({ metrics: [m] })[0];
    toFix.push({
      metric: m.metric,
      status: m.status,
      problems: m.warnings || [],
      records: list ? list.keys : [],
      moreRecords: list ? list.more : 0,
    });
  }
  const ruleErrors = report.ruleErrors || [];
  let verdict = 'READY';
  if (report.overall === 'WARNINGS') verdict = 'FIX_FIRST';
  if (report.overall === 'INCOMPLETE' || ruleErrors.length) verdict = 'NOT_READY';
  const message = {
    READY: 'Every number is complete. A person must still review before sending to a funder.',
    FIX_FIRST: 'The numbers can be calculated, but some records need fixing first. See the list.',
    NOT_READY: 'Some numbers cannot be reported safely yet. Fix the problems in the list first.',
  }[verdict];
  return {
    ok: true,
    verdict,
    message,
    overall: report.overall,
    toFix,
    ruleErrors,
    rulesPage: report.rulesPage,
    period: report.period,
    demo: !!report.demo,
    calculatedAt: report.calculatedAt,
  };
}

// newest approved report for the same rules page (records are newest first)
export function latestFor(current, records) {
  const title = current.rulesPage?.title;
  return (records || []).find((r) => r.report?.rulesPage?.title === title && !!r.report?.demo === !!current.demo) || null;
}

function changeText(now, before, method) {
  if (typeof now !== 'number' || typeof before !== 'number') return 'Cannot compare';
  const d = Math.round((now - before) * 100) / 100;
  const unit = method === 'sum_hours' ? ' h' : '';
  if (d === 0) return `No change`;
  return `${d > 0 ? '+' : ''}${d}${unit}`;
}

// Today's numbers next to the numbers in the last approved report.
export function compareReports(current, records) {
  const rec = latestFor(current, records);
  if (!rec) {
    return { ok: true, hasPrevious: false, message: 'No approved report exists yet for this rules page, so there is nothing to compare with. Approve one first.' };
  }
  const prev = rec.report;
  const rows = [];
  for (const m of current.metrics) {
    const p = prev.metrics.find((x) => x.metric === m.metric);
    rows.push({
      metric: m.metric,
      before: p ? valueText(p) : 'Not in the last report',
      now: valueText(m),
      change: p ? changeText(m.value, p.value, m.method) : 'Cannot compare',
      statusBefore: p ? p.status : '',
      statusNow: m.status,
    });
  }
  for (const p of prev.metrics) {
    if (!current.metrics.find((x) => x.metric === p.metric)) {
      rows.push({ metric: p.metric, before: valueText(p), now: 'Not in this report', change: 'Cannot compare', statusBefore: p.status, statusNow: '' });
    }
  }
  const notes = [];
  const samePeriod = prev.period.start === current.period.start && prev.period.end === current.period.end;
  notes.push(samePeriod
    ? 'Same period as the last approved report, so a change means the Jira data changed after approval.'
    : 'A different period from the last approved report, so changes are expected.');
  if (prev.rulesPage?.version !== current.rulesPage?.version) {
    notes.push(`The rules page changed from version ${prev.rulesPage?.version} to version ${current.rulesPage?.version}, so the counting rules may differ.`);
  }
  for (const r of rows) {
    if (r.statusBefore && r.statusNow && r.statusBefore !== r.statusNow) notes.push(`${r.metric}: status changed from ${r.statusBefore} to ${r.statusNow}.`);
  }
  return {
    ok: true,
    hasPrevious: true,
    previous: {
      approvedAt: rec.approvedAt,
      approvedBy: rec.approvedBy?.name || 'Unknown user',
      period: prev.period,
      overall: prev.overall,
      rulesVersion: prev.rulesPage?.version,
    },
    samePeriod,
    rows,
    notes,
  };
}
