import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  Checkbox,
  DynamicTable,
  Heading,
  Inline,
  Link,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  Textfield,
  TextArea,
  xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { approvedLine, collectWarnings, DEMO, fixLists, formatTime, methodLabel, proofHref, reportText, seenOf, statusAppearance, valueText } from './view.js';

const card = xcss({
  backgroundColor: 'elevation.surface.raised',
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'radius.large',
  padding: 'space.200',
  minWidth: '200px',
});

const head = {
  cells: ['Metric', 'Result', 'Status', 'Issues read', 'How it is counted', 'Proof'].map((c) => ({ key: c, content: c })),
};

function rowFor(m, demo) {
  return {
    key: m.metric,
    cells: [
      { key: 'metric', content: <Text>{m.metric}</Text> },
      { key: 'result', content: <Text>{valueText(m)}</Text> },
      { key: 'status', content: <Lozenge appearance={statusAppearance(m.status)} isBold>{m.status}</Lozenge> },
      { key: 'read', content: <Text>{String(m.issuesRead)}</Text> },
      { key: 'how', content: <Text>{methodLabel(m.method)}</Text> },
      { key: 'proof', content: demo ? <Text>Sample data</Text> : <Link href={proofHref(m.jql)} openNewTab>Show the Jira search</Link> },
    ],
  };
}

// the box on top: the first thing the person reads
function TopBox({ report }) {
  const warnings = collectWarnings(report);
  if (report.overall === 'COMPLETE') {
    return <SectionMessage appearance="success" title="Every number is complete">
      <Text>All issues were read and no data is missing. A person must still review before sending to a funder.</Text>
    </SectionMessage>;
  }
  return <SectionMessage
    appearance={report.overall === 'INCOMPLETE' ? 'error' : 'warning'}
    title={report.overall === 'INCOMPLETE' ? 'Some numbers cannot be reported safely' : 'Check these before you report'}
  >
    {warnings.map((w) => <Text key={w}>{w}</Text>)}
  </SectionMessage>;
}

// the three results, big, so they are the first thing the eye finds
function BigNumbers({ report }) {
  return (
    <Inline space="space.200" shouldWrap>
      {report.metrics.map((m) => (
        <Box key={m.metric} xcss={card}>
          <Stack space="space.100">
            <Text>{m.metric}</Text>
            <Heading size="xlarge">{valueText(m)}</Heading>
            <Lozenge appearance={statusAppearance(m.status)} isBold>{m.status}</Lozenge>
          </Stack>
        </Box>
      ))}
    </Inline>
  );
}

// which records to fix, with a link to each one
function FixList({ report, demo }) {
  const lists = fixLists(report);
  if (!lists.length) return null;
  return (
    <Stack space="space.100">
      <Heading size="small">Records to fix</Heading>
      {lists.map((l) => (
        <Stack key={l.metric} space="space.050">
          <Text>{l.metric}: {l.total} records need attention.</Text>
          <Inline space="space.100" shouldWrap>
            {l.keys.map((k) => (demo ? <Text key={k}>{k}</Text> : <Link key={k} href={`/browse/${k}`} openNewTab>{k}</Link>))}
            {l.more > 0 && <Text>and {l.more} more</Text>}
          </Inline>
          {!demo && <Link href={l.href} openNewTab>Open these in Jira</Link>}
        </Stack>
      ))}
    </Stack>
  );
}

// numbers next to the last approved report, so people see what changed
function Comparison({ c }) {
  if (!c || !c.ok) return null;
  if (!c.hasPrevious) {
    return (
      <Stack space="space.100">
        <Heading size="small">Compared with the last approved report</Heading>
        <Text>{c.message}</Text>
      </Stack>
    );
  }
  const rows = c.rows.map((r) => ({
    key: r.metric,
    cells: [
      { key: 'm', content: <Text>{r.metric}</Text> },
      { key: 'b', content: <Text>{r.before}</Text> },
      { key: 'n', content: <Text>{r.now}</Text> },
      { key: 'c', content: <Text>{r.change}</Text> },
    ],
  }));
  return (
    <Stack space="space.100">
      <Heading size="small">Compared with the last approved report</Heading>
      <Text>Last approved by {c.previous.approvedBy} on {formatTime(c.previous.approvedAt)}, period {c.previous.period.start} to {c.previous.period.end}.</Text>
      <DynamicTable head={{ cells: ['Metric', 'Last approved', 'Now', 'Change'].map((x) => ({ key: x, content: x })) }} rows={rows} />
      {c.notes.map((n) => <Text key={n}>{n}</Text>)}
    </Stack>
  );
}

// short guide for anyone who opens the page for the first time
function StartHere() {
  return (
    <SectionMessage appearance="information" title="Start here (about 2 minutes)">
      <Text>1. The sample numbers below are already calculated. Look at the three big numbers and their statuses.</Text>
      <Text>2. Tick "I have read the warnings", press "Approve and save this report", then press View on the saved report to see the text to send.</Text>
      <Text>3. Press Calculate again. The box "Compared with the last approved report" shows what changed.</Text>
      <Text>4. Open Rovo, then Browse agents, then Funder Report Agent, then Chat. Ask: Is Demo: Funder A rules ready to report for 2026-12-01 to 2026-12-31?</Text>
    </SectionMessage>
  );
}

const App = () => {
  const [title, setTitle] = useState(DEMO.title);
  const [start, setStart] = useState(DEMO.start);
  const [end, setEnd] = useState(DEMO.end);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(null);
  const [viewing, setViewing] = useState(null); // a saved record shown instead of the live report
  const [saved, setSaved] = useState([]);
  const [ack, setAck] = useState(false);
  const [ackKey, setAckKey] = useState(0);
  const [notice, setNotice] = useState(null);

  async function loadSaved() {
    try {
      const res = await invoke('listApproved');
      setSaved(res.records || []);
    } catch (err) {
      setSaved([]);
    }
  }

  async function run() {
    setBusy(true);
    setViewing(null);
    setNotice(null);
    setAck(false);
    setAckKey((k) => k + 1);
    try {
      setReport(await invoke('runReport', { rulesPageTitle: title, periodStart: start, periodEnd: end }));
    } catch (err) {
      setReport({ ok: false, error: `Could not run the report: ${err.message}` });
    }
    setBusy(false);
  }

  async function approve() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await invoke('approveReport', {
        inputs: { rulesPageTitle: report.rulesPage.title, periodStart: report.period.start, periodEnd: report.period.end },
        acknowledged: ack,
        seen: seenOf(report),
      });
      if (res.ok) {
        setNotice({ appearance: 'success', title: approvedLine(res.record), text: 'A copy of exactly these numbers is saved below.' });
        setAck(false);
        setAckKey((k) => k + 1);
        await loadSaved();
      } else {
        const twin = /already approved/.test(res.error || '');
        setNotice({ appearance: twin ? 'information' : 'error', title: twin ? 'Already approved' : 'Not approved', text: res.error });
      }
    } catch (err) {
      setNotice({ appearance: 'error', title: 'Not approved', text: err.message });
    }
    setBusy(false);
  }

  // numbers are ready when the page opens
  useEffect(() => { run(); loadSaved(); }, []);

  const shown = viewing ? viewing.report : report;
  const canApprove = !viewing && report && report.ok && report.overall !== 'INCOMPLETE';

  const savedRows = saved.map((r) => ({
    key: r.id,
    cells: [
      { key: 'when', content: <Text>{formatTime(r.approvedAt)}</Text> },
      { key: 'who', content: <Text>{r.approvedBy?.name || 'Unknown user'}</Text> },
      { key: 'rules', content: <Text>{r.report.rulesPage?.title || ''}</Text> },
      { key: 'period', content: <Text>{r.report.period.start} to {r.report.period.end}</Text> },
      { key: 'status', content: <Lozenge appearance={statusAppearance(r.report.overall)}>{r.report.overall}</Lozenge> },
      { key: 'view', content: <Button onClick={() => setViewing(r)}>View</Button> },
    ],
  }));

  return (
    <Stack space="space.200">
      <StartHere />
      <Text>Numbers come from your Jira issues, counted by code using the rules on your Confluence page. Nothing is estimated.</Text>
      <Text>Try the built-in samples: "Demo: Funder A rules" or "Demo: Funder B rules". For your own data, type the title of your Confluence rules page.</Text>

      <Inline space="space.200" alignBlock="end">
        <Box><Text>Rules page title</Text><Textfield value={title} onChange={(e) => setTitle(e.target.value)} /></Box>
        <Box><Text>Start (YYYY-MM-DD)</Text><Textfield value={start} onChange={(e) => setStart(e.target.value)} /></Box>
        <Box><Text>End (YYYY-MM-DD)</Text><Textfield value={end} onChange={(e) => setEnd(e.target.value)} /></Box>
        <Button appearance="primary" onClick={run} isDisabled={busy}>Calculate</Button>
      </Inline>

      {busy && <Spinner label="Working" />}

      {notice && <SectionMessage appearance={notice.appearance} title={notice.title}><Text>{notice.text}</Text></SectionMessage>}

      {viewing && (
        <SectionMessage appearance="information" title={`Saved report. ${approvedLine(viewing)}`}>
          <Text>These numbers are exactly as they were when approved. They are not live.</Text>
          <Button onClick={() => setViewing(null)}>Back to live numbers</Button>
        </SectionMessage>
      )}

      {viewing && (
        <Stack space="space.100">
          <Heading size="small">Report text to send</Heading>
          <Text>Click inside the box, press Cmd+A (Ctrl+A on Windows), then Cmd+C to copy. Paste it into your email or funder form.</Text>
          <TextArea value={reportText(viewing)} isReadOnly isMonospaced minimumRows={12} />
        </Stack>
      )}

      {report && !report.ok && !viewing && <SectionMessage appearance="error" title="No report"><Text>{report.error}</Text></SectionMessage>}

      {shown && shown.ok && (
        <Stack space="space.200">
          {shown.demo && (
            <SectionMessage appearance="information" title="Demo data">
              <Text>These are built-in sample cases with no real people. Nothing was read from your Jira. The numbers are still calculated by the same code that reads real data.</Text>
            </SectionMessage>
          )}
          <TopBox report={shown} />
          <BigNumbers report={shown} />
          <DynamicTable head={head} rows={shown.metrics.map((m) => rowFor(m, shown.demo))} />
          <FixList report={shown} demo={shown.demo} />
          <Text>
            Period {shown.period.start} to {shown.period.end}. Rules from "{shown.rulesPage.title}" (version {shown.rulesPage.version}). Calculated {formatTime(shown.calculatedAt)}.
          </Text>
        </Stack>
      )}

      {report && report.ok && !viewing && <Comparison c={report.comparison} />}

      {report && report.ok && !viewing && (
        <Stack space="space.100">
          <Heading size="small">Approve this report</Heading>
          {canApprove ? (
            <Stack space="space.100">
              <Text>A person must review this report before it is sent to any funder. Approving saves a copy of exactly these numbers with your name and the time.</Text>
              {report.overall === 'WARNINGS' && (
                <Checkbox key={ackKey} label="I have read the warnings above" value="ack" isChecked={ack} onChange={() => setAck((v) => !v)} />
              )}
              <Inline><Button appearance="primary" onClick={approve} isDisabled={busy || (report.overall === 'WARNINGS' && !ack)}>Approve and save this report</Button></Inline>
            </Stack>
          ) : (
            <Text>This report cannot be approved until the problems above are fixed.</Text>
          )}
        </Stack>
      )}

      {saved.length > 0 && (
        <Stack space="space.100">
          <Heading size="small">Approved reports</Heading>
          <DynamicTable
            head={{ cells: ['Approved', 'By', 'Rules page', 'Period', 'Status', ''].map((c) => ({ key: c || 'view', content: c })) }}
            rows={savedRows}
          />
        </Stack>
      )}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
