import { parseRules } from './rules.js';
import { runRule } from './metrics.js';

const RANK = { COMPLETE: 0, WARNINGS: 1, INCOMPLETE: 2 };
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// deps = { getPage(title), search(body) }  so tests can use fakes
export async function buildReport(deps, input, limits) {
  const title = String(input.rulesPageTitle || '').trim();
  const start = String(input.periodStart || '').trim();
  const end = String(input.periodEnd || '').trim();

  if (!title) return { ok: false, error: 'Tell me the title of the Confluence page that holds the funder rules.' };
  if (!DATE.test(start) || !DATE.test(end) || Number.isNaN(Date.parse(start)) || Number.isNaN(Date.parse(end))) {
    return { ok: false, error: 'Dates must look like 2026-07-01 (YYYY-MM-DD).' };
  }
  if (start > end) return { ok: false, error: 'The start date is after the end date.' };

  let page;
  try {
    page = await deps.getPage(title);
  } catch (err) {
    return { ok: false, error: `Could not read the Confluence page: ${err.message}` };
  }
  if (!page) return { ok: false, error: `No Confluence page called "${title}" was found.` };

  const { rules, errors } = parseRules(page.html);
  const metrics = [];
  for (const rule of rules) metrics.push(await runRule(rule, { start, end }, deps.search, limits));

  let worst = errors.length ? 'INCOMPLETE' : 'COMPLETE';
  for (const m of metrics) if (RANK[m.status] > RANK[worst]) worst = m.status;

  return {
    ok: true,
    overall: worst,
    rulesPage: { title: page.title, id: page.id, version: page.version },
    period: { start, end },
    calculatedAt: new Date().toISOString(),
    ruleErrors: errors,
    metrics,
  };
}
