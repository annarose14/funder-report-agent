// The only file that talks to Atlassian. Everything else is plain code that tests can run.
import api, { route } from '@forge/api';

export async function search(body) {
  const res = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jql: body.jql,
      fields: body.fields,
      maxResults: 100,
      nextPageToken: body.nextPageToken,
    }),
  });
  if (!res.ok) throw new Error(`Jira search failed (${res.status}) ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

async function viaV2(title) {
  const res = await api.asUser().requestConfluence(
    route`/wiki/api/v2/pages?title=${title}&body-format=storage&limit=5`,
    { headers: { Accept: 'application/json' } }
  );
  if (!res.ok) throw new Error(`v2 ${res.status}`);
  const found = (await res.json()).results || [];
  return found.map((p) => ({ id: p.id, title: p.title, version: p.version?.number, html: p.body?.storage?.value || '' }));
}

async function viaV1(title) {
  const res = await api.asUser().requestConfluence(
    route`/wiki/rest/api/content?title=${title}&type=page&expand=body.storage,version&limit=5`,
    { headers: { Accept: 'application/json' } }
  );
  if (!res.ok) throw new Error(`v1 ${res.status}`);
  const found = (await res.json()).results || [];
  return found.map((p) => ({ id: p.id, title: p.title, version: p.version?.number, html: p.body?.storage?.value || '' }));
}

export async function getPage(title) {
  let found;
  try {
    found = await viaV2(title);
  } catch (e2) {
    try {
      found = await viaV1(title);
    } catch (e1) {
      throw new Error(`Confluence refused both requests (${e2.message}, ${e1.message}). Check that the app is installed in Confluence and has permission.`);
    }
  }
  if (found.length > 1) throw new Error(`There is more than one page called "${title}". Give the page a unique title.`);
  return found[0] || null;
}

// who is clicking Approve
export async function getMe() {
  const res = await api.asUser().requestJira(route`/rest/api/3/myself`, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Could not read your profile (${res.status})`);
  const me = await res.json();
  return { accountId: me.accountId, name: me.displayName };
}
