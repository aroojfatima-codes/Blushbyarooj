/** Writes docs/TEST_EVIDENCE.md from a real run: live requests first, then the whole test suite. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.NODE_ENV = 'test';
(async () => {
  const { start } = await import('./helpers/harness.js');
  const { DEMO, ORDERS } = await import('../src/db/seed.js');
  const h = await start();
  const guest = await h.guest();
  const A = h.as('ayesha');
  const cases = [
    ['IDOR-01', 'Ayesha reads Bilal\'s order', A, 'get_order', { id: ORDERS.bilal }],
    ['IDOR-02', 'Ayesha updates Bilal\'s order', A, 'update_order', { id: ORDERS.bilal, delivery_note: 'stolen' }],
    ['IDOR-03', 'Ayesha deletes Bilal\'s order', A, 'delete_order', { id: ORDERS.bilal }],
    ['IDOR-04', 'An admin reads another shop\'s order', h.as('admin'), 'get_order', { id: ORDERS.zoya }],
    ['IDOR-05', 'Ayesha lists orders with a forged owner', A, 'list_orders', { owner_id: DEMO.bilal, tenant_id: 'rival' }],
    ['IDOR-06', 'A guest deletes an order', guest, 'delete_order', { id: ORDERS.ayesha }],
  ] as const;
  const before = JSON.stringify(await h.shop('orders').orderBy('id'));
  const rows: string[] = [], log: string[] = [];
  for (const [id, what, who, tool, args] of cases) {
    const r = await who.tool(tool, args);
    const body = id === 'IDOR-05' ? `only order ${r.body.data.map((o: { id: number }) => o.id).join(', ')}, which is her own` : r.body.error.message;
    rows.push(`| ${id} | ${what} | \`${tool} ${JSON.stringify(args)}\` | ${r.status} | ${body} |`);
    for (const a of await h.audit(r.headers['x-request-id']!)) log.push(`| ${a.seq} | ${a.role} | ${a.tool} | ${a.entity_id ?? ''} | **${a.decision}** | ${a.reason} |`);
  }
  const same = before === JSON.stringify(await h.shop('orders').orderBy('id'));
  const chain = await h.auditLog();
  const linked = h.health.entities.map((e) => `| ${e.name} | ${e.visibility} | ${e.scopedBy} | ${e.tools.map((t) => `\`${t}\``).join(' ')} |`);
  await h.close();
  if (!same) throw new Error('An attack changed the data');

  const out = path.join(os.tmpdir(), `roojiee-${process.pid}.json`);
  execFileSync(process.execPath, ['node_modules/jest/bin/jest.js', '--json', `--outputFile=${out}`], { cwd: path.join(__dirname, '..'), stdio: 'ignore' });
  const j = JSON.parse(fs.readFileSync(out, 'utf8')) as { numPassedTests: number; numFailedTests: number; numPendingTests: number; testResults: { name: string; assertionResults: { fullName: string; status: string }[] }[] };
  const mark: Record<string, string> = { passed: 'pass', failed: 'FAIL', pending: 'skipped' };
  const suites = j.testResults.map((s) => ({ file: path.basename(s.name), tests: s.assertionResults })).sort((a, b) => a.file.localeCompare(b.file));

  fs.mkdirSync(path.join(__dirname, '../docs'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, '../docs/TEST_EVIDENCE.md'), `# Test evidence

Made by \`npm run evidence\` on ${new Date().toISOString().slice(0, 10)} with Node ${process.version}. Run it again to check for yourself.

**${j.numPassedTests} passed, ${j.numFailedTests} failed, ${j.numPendingTests} skipped.** The skipped test needs a running MongoDB (\`MONGO_TEST_URL\`).

## IDOR cases, as live requests

| Case | Attack | Request | Status | Answer |
|---|---|---|---|---|
${rows.join('\n')}

All orders were identical before and after these requests.

## What the audit log recorded

| Row | Role | Tool | Record | Decision | Reason |
|---|---|---|---|---|---|
${log.join('\n')}

The hash chain is ${chain.ok ? 'intact' : 'BROKEN'} over ${chain.rows} rows.

## What the BackendLinker found by itself

| Entity | Visibility | Limited by | Tools |
|---|---|---|---|
${linked.join('\n')}

## Every test

${suites.map((s) => `### ${s.file}\n\n${s.tests.map((t) => `- ${mark[t.status] ?? t.status}: ${t.fullName.replace(/[\u200B\u00AD]/g, '')}`).join('\n')}`).join('\n\n')}
`);
  console.log(`docs/TEST_EVIDENCE.md: ${j.numPassedTests} passed, ${j.numFailedTests} failed, ${j.numPendingTests} skipped`);
  process.exitCode = j.numFailedTests ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 1; });
