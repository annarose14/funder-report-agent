import ResolverPkg from '@forge/resolver';
import { buildAny } from './lib/deps.js';
import { getMe } from './lib/atlassian.js';
import { approveFlow } from './lib/approval.js';
import { loadRecords, saveRecords } from './lib/store.js';
import { compareReports } from './lib/insight.js';

// The Jira page calls these. It uses the same engine as the Rovo agent,
// so the page and the agent can never give different numbers.
// works whether the bundler gives the class or the package object
const Resolver = ResolverPkg.default || ResolverPkg;
const resolver = new Resolver();

const build = (inputs) => buildAny(inputs);

resolver.define('runReport', async ({ payload }) => {
  console.log('runReport called', payload?.rulesPageTitle, payload?.periodStart, payload?.periodEnd);
  try {
    const report = await build(payload || {});
    console.log('runReport done', report.ok, report.overall);
    if (report.ok) {
      try {
        report.comparison = compareReports(report, await loadRecords());
      } catch (err) {
        console.log('compare skipped', err.message);
      }
    }
    return report;
  } catch (err) {
    console.log('runReport failed', err.message);
    return { ok: false, error: `Something went wrong: ${err.message}` };
  }
});

resolver.define('approveReport', async ({ payload }) => {
  console.log('approveReport called');
  try {
    const out = await approveFlow({ build, load: loadRecords, save: saveRecords, me: getMe }, payload);
    console.log('approveReport done', out.ok);
    return out;
  } catch (err) {
    console.log('approveReport failed', err.message);
    return { ok: false, error: `Something went wrong: ${err.message}` };
  }
});

resolver.define('listApproved', async () => {
  try {
    return { ok: true, records: await loadRecords() };
  } catch (err) {
    console.log('listApproved failed', err.message);
    return { ok: false, error: `Could not read saved reports: ${err.message}`, records: [] };
  }
});

export const handler = resolver.getDefinitions();
