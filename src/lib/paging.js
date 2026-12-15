// Reads every page of a Jira search and says whether it is sure it got everything.
// `search` takes { jql, fields, nextPageToken } and returns { issues, nextPageToken, isLast }.

export async function fetchAll(search, jql, fields, limits = {}) {
  const { maxIssues = 5000, maxPages = 80, budgetMs = 18000 } = limits;
  const startedAt = Date.now();
  const byKey = new Map();
  const usedTokens = new Set();
  let token;
  let pages = 0;

  const done = (complete, reason) => ({ complete, reason, issues: [...byKey.values()], pages });

  while (true) {
    if (pages >= maxPages) return done(false, `stopped after ${maxPages} pages`);
    if (Date.now() - startedAt > budgetMs) return done(false, 'ran out of time');

    const res = await search({ jql, fields, nextPageToken: token });
    pages++;

    const before = byKey.size;
    for (const issue of res.issues || []) byKey.set(issue.key, issue);
    if (byKey.size > maxIssues) return done(false, `more than ${maxIssues} issues`);

    if (res.isLast === true) return done(true, '');
    if (!res.nextPageToken) {
      // no token and Jira did not say "more": fine. If it said "not last" something is wrong.
      return res.isLast === false ? done(false, 'Jira said there is more but gave no next page') : done(true, '');
    }
    if (usedTokens.has(res.nextPageToken)) return done(false, 'Jira repeated a page token');
    if (byKey.size === before) return done(false, 'a page had no new issues');

    usedTokens.add(res.nextPageToken);
    token = res.nextPageToken;
  }
}
