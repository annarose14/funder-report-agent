// Approval rules. Plain code with no Forge imports, so tests can run it.

export const MAX_KEPT = 20;

export function approvalProblem(report, acknowledged) {
  if (!report || !report.ok) return 'There is no report to approve.';
  if (report.overall === 'INCOMPLETE') return 'This report is INCOMPLETE, so it cannot be approved. Fix the problems first.';
  if (report.overall === 'WARNINGS' && acknowledged !== true) return 'Please confirm you have read the warnings before approving.';
  return null;
}

// do two runs show the same numbers and statuses?
export function sameNumbers(a, b) {
  const pick = (r) => JSON.stringify((r.metrics || []).map((m) => [m.metric, m.value, m.status]));
  return a.overall === b.overall && pick(a) === pick(b);
}

// same rules page version, same period, same numbers: nothing new to approve
export function alreadyApproved(oldReport, fresh) {
  return oldReport.rulesPage?.id === fresh.rulesPage?.id
    && oldReport.rulesPage?.version === fresh.rulesPage?.version
    && oldReport.period?.start === fresh.period?.start
    && oldReport.period?.end === fresh.period?.end
    && sameNumbers(oldReport, fresh);
}

export function makeRecord(report, user, acknowledged, now = new Date()) {
  return { id: `r${now.getTime()}`, approvedAt: now.toISOString(), approvedBy: user, acknowledgedWarnings: acknowledged === true, report };
}

export function addRecord(list, record, max = MAX_KEPT) {
  return [record, ...list].slice(0, max);
}

// The whole approve step. The numbers are calculated again here by code,
// so nobody can approve numbers that the screen only claims to show.
// tools = { build(inputs), load(), save(list), me() }
export async function approveFlow(tools, payload) {
  const p = payload || {};
  const fresh = await tools.build(p.inputs || {});
  const problem = approvalProblem(fresh, p.acknowledged);
  if (problem) return { ok: false, error: problem };
  if (!p.seen || !sameNumbers(p.seen, fresh)) {
    return { ok: false, error: 'The numbers changed since you last calculated. Please calculate again and review them.' };
  }
  let user = { accountId: '', name: 'Unknown user' };
  try {
    user = await tools.me();
  } catch {
    // still approve, but the record says we could not read the name
  }
  const kept = await tools.load();
  const twin = kept.find((r) => alreadyApproved(r.report, fresh));
  if (twin) {
    return { ok: false, error: `These exact numbers were already approved by ${twin.approvedBy?.name || 'someone'}. Open the saved report below to see it.` };
  }
  const record = makeRecord(fresh, user, p.acknowledged);
  await tools.save(addRecord(kept, record));
  return { ok: true, record };
}
