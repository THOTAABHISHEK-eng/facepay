// ============================================================================
// FacePay SQL concurrency tests (isolated local PostgreSQL harness only).
// Creates a throwaway database `facepay_concurrency_test`, loads the schema +
// migration, then races real psql sessions against the server RPCs:
//   1. Double-spend race (two transfers spending more than the balance)
//   2. Same idempotency key race (two legacy transfers with one key)
//   3. Same-intent confirmation race with the SAME idempotency key
//   4. Same-intent confirmation race with DIFFERENT idempotency keys
//   5. Two customers paying one merchant request at the same time
//   6. Confirm vs cancel race on the same intent
// Run: node supabase/tests/run-concurrency-tests.mjs
// ============================================================================
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');

const PSQL = process.env.FPAY_PSQL || 'C:\\Program Files\\PostgreSQL\\16\\bin\\psql.exe';
const PGHOST = process.env.FPAY_PGHOST || 'localhost';
const PGPORT = String(process.env.FPAY_PGPORT || '55432');
const PGUSER = process.env.FPAY_PGUSER || 'postgres';
const TEST_DB = 'facepay_concurrency_test';
const MAINT_DB = 'postgres';

if (!existsSync(PSQL)) {
  console.error(`SKIP: psql not found at ${PSQL}. Set FPAY_PSQL to run concurrency tests.`);
  process.exit(2);
}

function runPsql(sql, { database = TEST_DB, quiet = true } = {}) {
  return new Promise((resolve, reject) => {
    const args = ['-h', PGHOST, '-p', PGPORT, '-U', PGUSER, '-d', database, '-v', 'ON_ERROR_STOP=1', '-X', '-A', '-t'];
    if (quiet) args.push('-q');
    if (sql) args.push('-c', sql);
    const child = spawn(PSQL, args, { env: { ...process.env, PGPASSWORD: process.env.PGPASSWORD || '' } });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d.toString()));
    child.stderr.on('data', (d) => (stderr += d.toString()));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) reject(new Error(`psql failed (${code}) for: ${sql.slice(0, 120)}\n${stderr}`));
      else resolve(stdout.trim());
    });
  });
}

function runPsqlFile(file, database = TEST_DB) {
  return new Promise((resolve, reject) => {
    const args = ['-h', PGHOST, '-p', PGPORT, '-U', PGUSER, '-d', database, '-v', 'ON_ERROR_STOP=1', '-X', '-q', '-f', file];
    const child = spawn(PSQL, args, { env: { ...process.env, PGPASSWORD: process.env.PGPASSWORD || '' } });
    let stderr = '';
    child.stderr.on('data', (d) => (stderr += d.toString()));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) reject(new Error(`psql -f ${path.basename(file)} failed (${code})\n${stderr}`));
      else resolve();
    });
  });
}

function parseJsonLine(stdout) {
  const line = stdout.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.startsWith('{') && l.endsWith('}')).pop();
  if (!line) throw new Error(`No JSON object in psql output: ${JSON.stringify(stdout.slice(0, 400))}`);
  return JSON.parse(line);
}

const results = [];
function check(condition, label) {
  results.push({ label, ok: Boolean(condition) });
  console.log(`${condition ? 'PASS' : 'FAIL'}: ${label}`);
}

async function userCall(uid, sql) {
  const script = `SET ROLE authenticated; SET request.jwt.claim.sub = '${uid}'; ${sql};`;
  return runPsql(script);
}

async function userCallJson(uid, sql) {
  return parseJsonLine(await userCall(uid, sql));
}

async function main() {
  console.log('Creating throwaway concurrency database...');
  await runPsql(`DROP DATABASE IF EXISTS ${TEST_DB} WITH (FORCE);`, { database: MAINT_DB });
  await runPsql(`CREATE DATABASE ${TEST_DB};`, { database: MAINT_DB });
  for (const rel of [
    'supabase/tests/00_harness_bootstrap.sql',
    'supabase/reset_and_init.sql',
    'supabase/migrations/20261220_security_hardening_and_collections.sql',
  ]) {
    await runPsqlFile(path.join(ROOT, rel));
  }

  const C1 = 'a1000000-0000-4000-8000-000000000001';
  const C2 = 'a1000000-0000-4000-8000-000000000002';
  const C3 = 'a1000000-0000-4000-8000-000000000003';
  const C4 = 'a1000000-0000-4000-8000-000000000004';
  const C5 = 'a1000000-0000-4000-8000-000000000005';
  const M1 = 'a1000000-0000-4000-8000-000000000006';

  await runPsql(`
    INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data, aud, role) VALUES
      ('${C1}', 'c1@race.local', '{"full_name":"Race One","role":"customer"}'::jsonb, '{"provider":"email"}'::jsonb, 'authenticated', 'authenticated'),
      ('${C2}', 'c2@race.local', '{"full_name":"Race Two","role":"customer"}'::jsonb, '{"provider":"email"}'::jsonb, 'authenticated', 'authenticated'),
      ('${C3}', 'c3@race.local', '{"full_name":"Race Three","role":"customer"}'::jsonb, '{"provider":"email"}'::jsonb, 'authenticated', 'authenticated'),
      ('${C4}', 'c4@race.local', '{"full_name":"Race Four","role":"customer"}'::jsonb, '{"provider":"email"}'::jsonb, 'authenticated', 'authenticated'),
      ('${C5}', 'c5@race.local', '{"full_name":"Race Five","role":"customer"}'::jsonb, '{"provider":"email"}'::jsonb, 'authenticated', 'authenticated'),
      ('${M1}', 'm1@race.local', '{"full_name":"Race Merchant","role":"merchant","business_name":"Race Cafe","business_category":"Cafe"}'::jsonb, '{"provider":"email"}'::jsonb, 'authenticated', 'authenticated');
    UPDATE public.wallets SET total_earned = 0 WHERE user_id = '${M1}';
  `);

  const facepay = async (uid) => runPsql(`SELECT facepay_id FROM public.profiles WHERE id = '${uid}';`);
  const balance = async (uid) => Number(await runPsql(`SELECT balance FROM public.wallets WHERE user_id = '${uid}';`));
  const fC2 = await facepay(C2);
  const fC3 = await facepay(C3);
  const fC4 = await facepay(C4);
  const fC5 = await facepay(C5);
  const fM1 = await facepay(M1);

  // --------------------------------------------------------------------------
  // Race 1: double-spend. C1 (1000) sends 700 twice concurrently with
  // different idempotency keys. Only one may succeed.
  // --------------------------------------------------------------------------
  console.log('\n--- Race 1a: double-spend 700 from 1000 ---');
  {
    const keyA = '10000000-0000-4000-8000-000000000001';
    const keyB = '10000000-0000-4000-8000-000000000002';
    const [r1, r2] = await Promise.all([
      userCallJson(C1, `SELECT public.transfer_fpc('${fC2}', 700, '${keyA}')`),
      userCallJson(C1, `SELECT public.transfer_fpc('${fC2}', 700, '${keyB}')`),
    ]);
    const responses = [r1, r2];
    check(responses.filter((r) => r.status === 'success').length === 1, 'exactly one concurrent 700 FPC transfer succeeds');
    check(responses.filter((r) => r.code === 'INSUFFICIENT_BALANCE').length === 1, 'the other concurrent transfer returns INSUFFICIENT_BALANCE');
    check((await balance(C1)) === 300, 'C1 balance is 300 after double-spend race');
    check((await balance(C2)) === 1700, 'C2 balance is 1700 after double-spend race');
    const txCount = Number(await runPsql(`SELECT count(*) FROM public.transactions WHERE from_user_id = '${C1}';`));
    check(txCount === 1, 'only one transaction row exists for C1');
    const ledgerCount = Number(await runPsql(`SELECT count(*) FROM public.ledger_entries le JOIN public.transactions t ON t.id = le.transaction_id WHERE t.from_user_id = '${C1}';`));
    check(ledgerCount === 2, 'only two ledger entries exist for the winning transfer');
  }

  console.log('\n--- Race 1b: double-spend remaining 300 with two 250 transfers ---');
  {
    const keyA = '10000000-0000-4000-8000-000000000003';
    const keyB = '10000000-0000-4000-8000-000000000004';
    const [r1, r2] = await Promise.all([
      userCallJson(C1, `SELECT public.transfer_fpc('${fC3}', 250, '${keyA}')`),
      userCallJson(C1, `SELECT public.transfer_fpc('${fC3}', 250, '${keyB}')`),
    ]);
    const responses = [r1, r2];
    check(responses.filter((r) => r.status === 'success').length === 1, 'exactly one concurrent 250 FPC transfer succeeds');
    check(responses.filter((r) => r.code === 'INSUFFICIENT_BALANCE').length === 1, 'second concurrent 250 FPC transfer gets INSUFFICIENT_BALANCE');
    check((await balance(C1)) === 50, 'C1 balance is 50 after second race');
    const recipients = await runPsql(`SELECT to_user_id::text FROM public.transactions WHERE from_user_id = '${C1}' ORDER BY created_at;`);
    check(recipients.split(/\r?\n/).length === 2, 'C1 has exactly two transactions total');
  }

  // --------------------------------------------------------------------------
  // Race 2: same idempotency key concurrent legacy transfers (C2 1700 -> C3 300)
  // --------------------------------------------------------------------------
  console.log('\n--- Race 2: same idempotency key async race (C2 -> C3, 300) ---');
  let c2BeforeRace2;
  let c3BeforeRace2;
  {
    c2BeforeRace2 = await balance(C2);
    c3BeforeRace2 = await balance(C3);
    const key = '20000000-0000-4000-8000-000000000001';
    const [r1, r2] = await Promise.all([
      userCallJson(C2, `SELECT public.transfer_fpc('${fC3}', 300, '${key}')`),
      userCallJson(C2, `SELECT public.transfer_fpc('${fC3}', 300, '${key}')`),
    ]);
    check(r1.status === 'success' && r2.status === 'success', 'both same-key requests return success');
    check([r1, r2].filter((r) => r.replayed === true).length === 1, 'exactly one response is marked replayed');
    check([r1, r2].filter((r) => r.replayed === false).length === 1, 'exactly one response is the original');
    check(r1.transaction_id === r2.transaction_id, 'both same-key responses reference the same transaction');
    const c2AfterRace2 = await balance(C2);
    const c3AfterRace2 = await balance(C3);
    check(c2AfterRace2 === c2BeforeRace2 - 300, `C2 debited exactly once (${c2BeforeRace2} -> ${c2AfterRace2})`);
    check(c3AfterRace2 === c3BeforeRace2 + 300, `C3 credited exactly once (${c3BeforeRace2} -> ${c3AfterRace2})`);
    const cnt = Number(await runPsql(`SELECT count(*) FROM public.transactions WHERE idempotency_key = '${key}';`));
    check(cnt === 1, 'exactly one transaction row exists for the shared key');
  }

  // --------------------------------------------------------------------------
  // Race 3: same-intent confirmation race with the SAME idempotency key
  // --------------------------------------------------------------------------
  console.log('\n--- Race 3: same-intent confirm race, same key (C3 -> C4, 400) ---');
  {
    const c3Before = await balance(C3);
    const c4Before = await balance(C4);
    const created = await userCallJson(C3, `SELECT public.create_payment_intent('${fC4}', 400, 'Race 3')`);
    const intentId = created.intent.id;
    const challenge = created.intent.challenge;
    const key = '30000000-0000-4000-8000-000000000001';
    const [r1, r2] = await Promise.all([
      userCallJson(C3, `SELECT public.confirm_payment_intent('${intentId}', '${challenge}', '${key}')`),
      userCallJson(C3, `SELECT public.confirm_payment_intent('${intentId}', '${challenge}', '${key}')`),
    ]);
    check(r1.status === 'success' && r2.status === 'success', 'both same-key confirmations return success');
    check([r1, r2].filter((r) => r.replayed === true).length === 1, 'exactly one confirmation is marked replayed');
    check(r1.transaction_id === r2.transaction_id, 'both confirmations reference the same transaction');
    const c3AfterRace3 = await balance(C3);
    const c4AfterRace3 = await balance(C4);
    check(c3AfterRace3 === c3Before - 400, `C3 debited exactly once (${c3Before} -> ${c3AfterRace3})`);
    check(c4AfterRace3 === c4Before + 400, `C4 credited exactly once (${c4Before} -> ${c4AfterRace3})`);
    const cnt = Number(await runPsql(`SELECT count(*) FROM public.transactions WHERE intent_id = '${intentId}';`));
    check(cnt === 1, 'exactly one transaction row exists for the intent');
  }

  // --------------------------------------------------------------------------
  // Race 4: same-intent confirmation race with DIFFERENT idempotency keys
  // --------------------------------------------------------------------------
  console.log('\n--- Race 4: same-intent confirm race, different keys (C4 -> C5, 500) ---');
  {
    const c4Before = await balance(C4);
    const c5Before = await balance(C5);
    const created = await userCallJson(C4, `SELECT public.create_payment_intent('${fC5}', 500, 'Race 4')`);
    const intentId = created.intent.id;
    const challenge = created.intent.challenge;
    const [r1, r2] = await Promise.all([
      userCallJson(C4, `SELECT public.confirm_payment_intent('${intentId}', '${challenge}', '40000000-0000-4000-8000-000000000001')`),
      userCallJson(C4, `SELECT public.confirm_payment_intent('${intentId}', '${challenge}', '40000000-0000-4000-8000-000000000002')`),
    ]);
    const responses = [r1, r2];
    check(responses.filter((r) => r.status === 'success').length === 1, 'exactly one confirmation succeeds with different keys');
    check(responses.filter((r) => r.code === 'INTENT_ALREADY_USED').length === 1, 'the other confirmation gets INTENT_ALREADY_USED');
    const c4AfterRace4 = await balance(C4);
    const c5AfterRace4 = await balance(C5);
    check(c4AfterRace4 === c4Before - 500, `C4 debited exactly once (${c4Before} -> ${c4AfterRace4})`);
    check(c5AfterRace4 === c5Before + 500, `C5 credited exactly once (${c5Before} -> ${c5AfterRace4})`);
    const cnt = Number(await runPsql(`SELECT count(*) FROM public.transactions WHERE intent_id = '${intentId}';`));
    check(cnt === 1, 'exactly one transaction row exists for the double-confirmed intent');
    const status = await runPsql(`SELECT status FROM public.payment_intents WHERE id = '${intentId}';`);
    check(status === 'completed', 'intent ends completed');
  }

  // --------------------------------------------------------------------------
  // Race 5: two customers pay the same merchant request simultaneously
  // --------------------------------------------------------------------------
  console.log('\n--- Race 5: two customers pay the same merchant request (250 FPC) ---');
  {
    const reqRes = await userCallJson(M1, `SELECT public.create_collection_request(250, 'Race 5 order', 15)`);
    const token = reqRes.request.token;
    const i1 = await userCallJson(C3, `SELECT public.create_payment_intent(NULL, NULL, NULL, '${token}')`);
    const i2 = await userCallJson(C5, `SELECT public.create_payment_intent(NULL, NULL, NULL, '${token}')`);
    check(i1.status === 'success' && i2.status === 'success', 'both customers can create intents for an open request');
    const c3Before = await balance(C3);
    const c5Before = await balance(C5);
    const m1Before = await balance(M1);
    const [r1, r2] = await Promise.all([
      userCallJson(C3, `SELECT public.confirm_payment_intent('${i1.intent.id}', '${i1.intent.challenge}', '50000000-0000-4000-8000-000000000001')`),
      userCallJson(C5, `SELECT public.confirm_payment_intent('${i2.intent.id}', '${i2.intent.challenge}', '50000000-0000-4000-8000-000000000002')`),
    ]);
    const responses = [r1, r2];
    check(responses.filter((r) => r.status === 'success' && r.request_status === 'completed').length === 1, 'exactly one customer pays the request');
    check(responses.filter((r) => r.code === 'REQUEST_CANCELLED').length === 1, 'the other customer gets REQUEST_CANCELLED');
    const c3After = await balance(C3);
    const c5After = await balance(C5);
    const m1After = await balance(M1);
    const spent = (c3Before - c3After) + (c5Before - c5After);
    check(spent === 250, 'exactly 250 FPC was debited in total across both customers');
    check(m1After - m1Before === 250, 'merchant credited exactly once (+250 FPC)');
    const reqStatus = await runPsql(`SELECT status FROM public.merchant_collection_requests WHERE token = '${token}';`);
    check(reqStatus === 'completed', 'merchant request ends completed');
    const txCount = Number(await runPsql(`SELECT count(*) FROM public.transactions t JOIN public.payment_intents i ON i.id = t.intent_id WHERE i.request_id = (SELECT id FROM public.merchant_collection_requests WHERE token = '${token}');`));
    check(txCount === 1, 'exactly one transaction settled the request');
    const intentStatuses = await runPsql(`SELECT status FROM public.payment_intents WHERE request_id = (SELECT id FROM public.merchant_collection_requests WHERE token = '${token}') ORDER BY status;`);
    check(intentStatuses.split(/\r?\n/).sort().join(',') === 'completed,failed', 'one intent completed and the other failed');
  }

  // --------------------------------------------------------------------------
  // Race 6: confirm vs cancel on the same intent (C5 -> merchant, 100 FPC)
  // Serialised by the intent row lock; both outcomes are valid, inconsistent
  // states are not.
  // --------------------------------------------------------------------------
  console.log('\n--- Race 6: confirm vs cancel on the same intent ---');
  {
    const created = await userCallJson(C5, `SELECT public.create_payment_intent('${fM1}', 100, 'Race 6')`);
    const intentId = created.intent.id;
    const challenge = created.intent.challenge;
    const c5Before = await balance(C5);
    const m1Before = await balance(M1);
    const [conf, cancel] = await Promise.all([
      userCallJson(C5, `SELECT public.confirm_payment_intent('${intentId}', '${challenge}', '60000000-0000-4000-8000-000000000001')`),
      userCallJson(C5, `SELECT public.cancel_payment_intent('${intentId}')`),
    ]);
    const finalStatus = await runPsql(`SELECT status FROM public.payment_intents WHERE id = '${intentId}';`);
    const txCount = Number(await runPsql(`SELECT count(*) FROM public.transactions WHERE intent_id = '${intentId}';`));
    const c5After = await balance(C5);
    const m1After = await balance(M1);
    let consistent = false;
    if (finalStatus === 'completed') {
      consistent = conf.status === 'success' && cancel.code === 'INTENT_ALREADY_USED' && txCount === 1 && c5After === c5Before - 100 && m1After === m1Before + 100;
    } else if (finalStatus === 'cancelled') {
      consistent = cancel.status === 'success' && conf.code === 'INTENT_STALE' && txCount === 0 && c5After === c5Before && m1After === m1Before;
    }
    check(consistent, `confirm-vs-cancel serialised consistently (final intent status: ${finalStatus})`);
  }

  // --------------------------------------------------------------------------
  // Global invariants
  // --------------------------------------------------------------------------
  console.log('\n--- Global invariants ---');
  {
    const totalBalance = Number(await runPsql(`SELECT sum(balance) FROM public.wallets;`));
    check(totalBalance === 5000, 'total simulated FPC conserved at 5000');
    const badTx = Number(await runPsql(`
      SELECT count(*) FROM public.transactions t
       WHERE t.status <> 'completed' OR t.amount <= 0
          OR (SELECT count(*) FROM public.ledger_entries le WHERE le.transaction_id = t.id) <> 2
          OR (SELECT COALESCE(sum(amount),0) FROM public.ledger_entries le WHERE le.transaction_id = t.id AND entry_type = 'debit') <> t.amount
          OR (SELECT COALESCE(sum(amount),0) FROM public.ledger_entries le WHERE le.transaction_id = t.id AND entry_type = 'credit') <> t.amount;`));
    check(badTx === 0, 'every transaction has exactly one debit and one credit ledger entry');
    const badWallets = Number(await runPsql(`SELECT count(*) FROM public.wallets WHERE balance <> total_earned - total_spent OR balance < 0;`));
    check(badWallets === 0, 'all wallets have balance = earned - spent and none is negative');
    const badReconcile = Number(await runPsql(`
      SELECT count(*) FROM (
        SELECT w.user_id, w.total_earned, w.total_spent,
               1000 + COALESCE((SELECT sum(amount) FROM public.ledger_entries le WHERE le.user_id = w.user_id AND le.entry_type = 'credit'), 0) AS expected_earned,
               COALESCE((SELECT sum(amount) FROM public.ledger_entries le WHERE le.user_id = w.user_id AND le.entry_type = 'debit'), 0) AS expected_spent
          FROM public.wallets w
      ) s
      WHERE (s.user_id = '${M1}' AND total_earned <> expected_earned - 1000) OR (s.user_id <> '${M1}' AND (total_earned <> expected_earned OR total_spent <> expected_spent));`));
    check(badReconcile === 0, 'wallet totals reconcile with ledger entries for every user');
    const dupKeys = Number(await runPsql(`SELECT count(*) FROM (SELECT from_user_id, idempotency_key FROM public.transactions GROUP BY 1,2 HAVING count(*) > 1) d;`));
    check(dupKeys === 0, 'no duplicate (payer, idempotency_key) rows exist');
    const dupIntent = Number(await runPsql(`SELECT count(*) FROM (SELECT intent_id FROM public.transactions WHERE intent_id IS NOT NULL GROUP BY 1 HAVING count(*) > 1) d;`));
    check(dupIntent === 0, 'no intent has more than one transaction');
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\nConcurrency summary: ${results.length - failed.length}/${results.length} assertions passed.`);
  if (failed.length > 0) {
    console.error('FAILED assertions:');
    failed.forEach((f) => console.error(' - ' + f.label));
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
