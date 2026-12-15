// Creates the 100 demo cases in a Jira project and logs some work on each.
//
//   JIRA_SITE=https://your-site.atlassian.net JIRA_EMAIL=you@example.com JIRA_API_TOKEN=xxxx node scripts/seed.js
//   add --dry to only print the numbers we expect, without touching Jira
//
// The token stays on your computer. Never paste it anywhere.

import { makeCases, expected } from './demoData.js';

const cases = makeCases();
const want = expected(cases);
const dry = process.argv.includes('--dry');
const project = process.env.JIRA_PROJECT || 'PLAT';

const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const first = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
const last = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate())}`;

function show() {
  console.log('\nNumbers the app should report (period ' + first + ' to ' + last + '):');
  console.log('  Cases without cancelled :', want.casesWithoutCancelled);
  console.log('  Cases with cancelled    :', want.casesWithCancelled);
  console.log('  Distinct clients        :', want.distinctClients, '(and', want.casesMissingClient, 'cases have no client id)');
  console.log('  Service hours           :', want.hours);
}

if (dry) {
  show();
  process.exit(0);
}

const { JIRA_SITE, JIRA_EMAIL, JIRA_API_TOKEN } = process.env;
if (!JIRA_SITE || !JIRA_EMAIL || !JIRA_API_TOKEN) {
  console.error('Set JIRA_SITE, JIRA_EMAIL and JIRA_API_TOKEN first. See the top of this file.');
  process.exit(1);
}

const auth = 'Basic ' + Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString('base64');

async function jira(path, body) {
  const res = await fetch(JIRA_SITE.replace(/\/$/, '') + path, {
    method: 'POST',
    headers: { Authorization: auth, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${path} gave ${res.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

// do not make a second copy by accident
const old = await jira('/rest/api/3/search/jql', { jql: 'labels = fra-demo', maxResults: 1, fields: ['summary'] });
if (old.issues?.length) {
  console.error('Demo cases already exist (label fra-demo). Delete them in Jira first: search labels = fra-demo, then bulk delete.');
  process.exit(1);
}

const keys = [];
for (let i = 0; i < cases.length; i += 50) {
  const batch = cases.slice(i, i + 50).map((c) => ({
    fields: { project: { key: project }, issuetype: { name: 'Story' }, summary: c.summary, labels: c.labels },
  }));
  const res = await jira('/rest/api/3/issue/bulk', { issueUpdates: batch });
  if (res.errors?.length) throw new Error('Jira refused some issues: ' + JSON.stringify(res.errors).slice(0, 300));
  res.issues.forEach((x) => keys.push(x.key));
  console.log(`Created ${keys.length} of ${cases.length} issues`);
}

let logged = 0;
for (let i = 0; i < keys.length; i++) {
  try {
    await jira(`/rest/api/3/issue/${keys[i]}/worklog`, { timeSpentSeconds: cases[i].hours * 3600 });
    logged++;
  } catch (err) {
    console.warn('Could not log time on', keys[i], '-', err.message);
    console.warn('Skipping the rest of the hours. The app will then warn that hours are missing, which is also a fine test.');
    break;
  }
}
console.log(`Logged time on ${logged} issues`);
show();
console.log(`\nFirst issue: ${keys[0]}  Last issue: ${keys[keys.length - 1]}`);
