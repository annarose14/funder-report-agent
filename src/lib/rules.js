// Reads the rules table from a Confluence page (storage format html).
// Columns: Metric | JQL | Method | Field | Date field

function clean(cell) {
  return cell
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    // the Confluence editor turns straight quotes into curly ones, which breaks JQL
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function toMethod(text) {
  const t = text.toLowerCase();
  if (t.includes('distinct') || t.includes('unique')) return 'distinct';
  if (t.includes('hour') || t.includes('sum')) return 'sum_hours';
  if (t.includes('count')) return 'count';
  return null;
}

function cellsOf(row) {
  const out = [];
  const re = /<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = re.exec(row))) out.push(clean(m[2]));
  return out;
}

export function parseRules(html) {
  const rules = [];
  const errors = [];
  const tables = html.match(/<table[\s\S]*?<\/table>/gi) || [];

  for (const table of tables) {
    const rows = table.match(/<tr[\s\S]*?<\/tr>/gi) || [];
    if (rows.length < 2) continue;
    const head = cellsOf(rows[0]).map((h) => h.toLowerCase());
    const col = (name) => head.findIndex((h) => h === name || h === name.replace(' ', ''));
    const at = { metric: col('metric'), jql: col('jql'), method: col('method'), field: col('field'), date: col('date field') };
    if (at.metric < 0 || at.jql < 0 || at.method < 0) continue; // not our table

    rows.slice(1).forEach((row, i) => {
      const c = cellsOf(row);
      const get = (k) => (at[k] >= 0 && c[at[k]] ? c[at[k]] : '');
      const name = get('metric');
      if (!name && !get('jql')) return; // empty row
      const label = `Row ${i + 1} (${name || 'no name'})`;
      const method = toMethod(get('method'));
      if (!name) return errors.push(`${label}: the Metric name is empty`);
      if (!get('jql')) return errors.push(`${label}: the JQL is empty`);
      if (!method) return errors.push(`${label}: Method must be count, distinct or sum hours, not "${get('method')}"`);
      if (method === 'distinct' && !get('field')) return errors.push(`${label}: a distinct count needs a Field`);
      rules.push({ metric: name, jql: get('jql'), method, field: get('field'), dateField: get('date') });
    });
  }

  if (!rules.length && !errors.length) {
    errors.push('No rules table found. The page needs a table with the columns Metric, JQL, Method, Field and Date field.');
  }
  return { rules, errors };
}
