// 100 made up cases. No real people. Client ids are just C001, C002 and so on.
//
//   cases 1 to 5    no client id (so the app must warn)
//   cases 6 to 90   85 different clients, C001 to C085
//   cases 91 to 100 repeat clients C001 to C010 and are cancelled

export function makeCases() {
  return Array.from({ length: 100 }, (_, i) => {
    const labels = ['fra-demo'];
    if (i >= 5 && i <= 89) labels.push(`client-C${String(i - 4).padStart(3, '0')}`);
    if (i >= 90) labels.push(`client-C${String(i - 89).padStart(3, '0')}`, 'cancelled');
    return { summary: `FRA demo case ${String(i + 1).padStart(3, '0')}`, labels, hours: (i % 4) + 1 };
  });
}

// What the app should report when it skips cancelled cases.
export function expected(cases = makeCases()) {
  const open = cases.filter((c) => !c.labels.includes('cancelled'));
  const clients = new Set();
  let missing = 0;
  for (const c of open) {
    const id = c.labels.find((l) => l.startsWith('client-'));
    if (id) clients.add(id.slice(7)); else missing++;
  }
  return {
    casesWithoutCancelled: open.length,
    casesWithCancelled: cases.length,
    distinctClients: clients.size,
    casesMissingClient: missing,
    hours: open.reduce((sum, c) => sum + c.hours, 0),
  };
}
