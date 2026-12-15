import { buildAny } from './lib/deps.js';
import { compareReports, readiness } from './lib/insight.js';
import { loadRecords } from './lib/store.js';

const inputOf = (payload) => payload?.inputs ?? payload ?? {};

// Rovo calls this when the agent uses the "Calculate funder metrics" action.
export async function calculateMetrics(payload) {
  const input = inputOf(payload);
  console.log('calculateMetrics called', input.rulesPageTitle, input.periodStart, input.periodEnd);
  try {
    const report = await buildAny(input);
    console.log('calculateMetrics done', report.ok, report.overall);
    return report;
  } catch (err) {
    console.log('calculateMetrics failed', err.message);
    return { ok: false, error: `Something went wrong: ${err.message}` };
  }
}

// "Is this ready to report? What must be fixed first?" Same engine, shown as a to-do list.
export async function checkReadiness(payload) {
  const input = inputOf(payload);
  console.log('checkReadiness called', input.rulesPageTitle, input.periodStart, input.periodEnd);
  try {
    const out = readiness(await buildAny(input));
    console.log('checkReadiness done', out.ok, out.verdict);
    return out;
  } catch (err) {
    console.log('checkReadiness failed', err.message);
    return { ok: false, error: `Something went wrong: ${err.message}` };
  }
}

// "What changed since the last approved report?" Uses the saved approvals.
export async function compareWithLast(payload) {
  const input = inputOf(payload);
  console.log('compareWithLast called', input.rulesPageTitle, input.periodStart, input.periodEnd);
  try {
    const report = await buildAny(input);
    if (!report.ok) return report;
    const out = compareReports(report, await loadRecords());
    out.rulesPage = report.rulesPage;
    out.period = report.period;
    out.overall = report.overall;
    out.demo = !!report.demo;
    console.log('compareWithLast done', out.hasPrevious);
    return out;
  } catch (err) {
    console.log('compareWithLast failed', err.message);
    return { ok: false, error: `Something went wrong: ${err.message}` };
  }
}
