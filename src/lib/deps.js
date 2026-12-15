import { buildReport } from './report.js';
import { getPage, search } from './atlassian.js';
import { demoDeps, isDemo } from './demo.js';

// One place that decides: real Jira and Confluence, or the built-in demo.
// The agent and the Jira page both come through here, so they always agree.
export async function buildAny(inputs, limits) {
  const demo = isDemo(inputs?.rulesPageTitle);
  const report = await buildReport(demo ? demoDeps : { getPage, search }, inputs || {}, limits);
  if (demo && report.ok) report.demo = true;
  return report;
}
