// ============================================================================
// FacePay SQL concurrency tests (isolated local PostgreSQL harness only).
// Creates a throwaway database `facepay_concurrency_test`, loads the schema +
// migrations, seeds mandatory biometric enrollments through the real RPCs,
// then races real psql sessions against the server RPCs:
//   1. Double-spend race (two verified intents spending more than balance)
//   2. Same idempotency key race across two verified intents
//   3. Same-intent confirmation race with the SAME idempotency key
//   4. Same-intent confirmation race with DIFFERENT idempotency keys
//   5. Two customers paying one merchant request at the same time
//   6. Confirm vs cancel race on the same intent
// Direct transfer_fpc is verified to be denied for authenticated customers.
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

// Deterministic biometric fixtures (same geometry as the SQL suite).
const FACE_VEC = 'ARRAY(SELECT 1.0::DOUBLE PRECISION FROM generate_series(1, 128))';
const OPEN_PALM = `ARRAY[
  0.50,0.90, 0.38,0.82, 0.30,0.72, 0.24,0.62, 0.18,0.52,
  0.42,0.62, 0.41,0.48, 0.40,0.38, 0.40,0.28,
  0.50,0.60, 0.50,0.45, 0.50,0.34, 0.50,0.23,
  0.58,0.62, 0.59,0.48, 0.60,0.38, 0.60,0.29,
  0.66,0.66, 0.68,0.54, 0.70,0.46, 0.71,0.38
]::DOUBLE PRECISION[]`;
const THUMBS_UP = `ARRAY[
  0.50,0.85, 0.48,0.76, 0.46,0.68, 0.45,0.58, 0.44,0.45,
  0.55,0.68, 0.56,0.74, 0.57,0.78, 0.58,0.81,
  0.50,0.68, 0.50,0.75, 0.50,0.79, 0.50,0.82,
  0.45,0.68, 0.44,0.75, 0.43,0.79, 0.42,0.82,
  0.40,0.70, 0.38,0.76, 0.37,0.80, 0.36,0.83
]::DOUBLE PRECISION[]`;

async function seedBiometrics(uid) {
  const consent = await userCallJson(uid, `SELECT public.give_biometric_consent('v1-race')`);
  if (consent.status !== 'success') throw new Error(`consent failed for ${uid}: ${JSON.stringify(consent)}`);
  const face = await userCallJson(uid, `SELECT public.enroll_face(${FACE_VEC}, 1, 3)`);
  if (face.status !== 'success') throw new Error(`face enrollment failed for ${uid}: ${JSON.stringify(face)}`);
  const palm = await userCallJson(uid, `SELECT public.enroll_palm(${OPEN_PALM}, 1, 1)`);
  if (palm.status !== 'success') throw new Error(`palm enrollment failed for ${uid}: ${JSON.stringify(palm)}`);
}

async function verifyAllSteps(uid, intentId) {
  const face = await userCallJson(uid, `SELECT public.verify_payment_face('${intentId}', ${FACE_VEC})`);
  if (face.status !== 'success' || face.step !== 'face') throw new Error(`face verify failed: ${JSON.stringify(face)}`);
  const palm = await userCallJson(uid, `SELECT public.verify_payment_palm('${intentId}', ${OPEN_PALM})`);
  if (palm.status !== 'success' || palm.step !== 'palm') throw new Error(`palm verify failed: ${JSON.stringify(palm)}`);
  const gesture = await userCallJson(uid, `SELECT public.verify_payment_gesture('${intentId}', ${THUMBS_UP})`);
  if (gesture.status !== 'success' || gesture.step !== 'gesture') throw new Error(`gesture verify failed: ${JSON.stringify(gesture)}`);
}

async function createVerifiedIntent(uid, argsSql) {
  const created = await userCallJson(uid, `SELECT public.create_payment_intent(${argsSql})`);
  if (created.status !== 'success') throw new Error(`intent creation failed: ${JSON.stringify(created)}`);
  await verifyAllSteps(uid, created.intent.id);
  return created.intent;
}

async function main() {
  console.log('Creating throwaway concurrency database...');
  await runPsql(`DROP DATABASE IF EXISTS ${TEST_DB} WITH (FORCE);`, { database: MAINT_DB });
  await runPsql(`CREATE DATABASE ${TEST_DB};`, { database: MAINT_DB });
  for (const rel of [
    'supabase/tests/00_harness_bootstrap.sql',
    'supabase/reset_and_init.sql',
    'supabase/migrations/20261220_security_hardening_and_collections.sql',
    'supabase/migrations/20261221_mandatory_biometric_payments.sql',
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

  for (const uid of [C1, C2, C3, C4, C5]) {
    await seedBiometrics(uid);
  }

  const facepay = async (uid) => runPsql(`SELECT facepay_id FROM public.profiles WHERE id = '${uid}';`);
  const balance = async (uid) => Number(await runPsql(`SELECT balance FROM public.wallets WHERE user_id = '${uid}';`));
  const fC2 = await facepay(C2);
  const fC3 = await facepay(C3);
  const fC4 = await facepay(C4);
  const fC5 = await facepay(C5);
  const fM1 = await facepay(M1);

  // --------------------------------------------------------------------------
  // Direct legacy transfer RPC must be denied even with valid enrollments.
  // --------------------------------------------------------------------------
  console.log('\n--- Direct transfer_fpc denial ---');
  {
    const denied = await userCallJson(C1, `DO $x$ BEGIN
      BEGIN
        PERFORM public.transfer_fpc('${fC2}', 1, gen_random_uuid());
        RAISE EXCEPTION 'direct transfer unexpectedly succeeded';
      EXCEPTION WHEN insufficient_privilege THEN NULL;
      END;
    END $x$; SELECT '{"denied":true}'::jsonb`);
    check(denied.denied === true, 'direct transfer_fpc is denied for authenticated customers');
  }

  // --------------------------------------------------------------------------
  // Race 1: double-spend. C1 (1000) creates and verifies two 700 intents to
  // C2, then confirms both concurrently with different keys. Only one may
  // succeed.
  // --------------------------------------------------------------------------
  console.log('\n--- Race 1a: double-spend 700 from 1000 ---');
  {
    const i1 = await createVerifiedIntent(C1, `'${fC2}', 700, 'Race 1a one'`);
    const i2 = await createVerifiedIntent(C1, `'${fC2}', 700, 'Race 1a two'`);
    const [r1, r2] = await Promise.all([
      userCallJson(C1, `SELECT public.confirm_payment_intent('${i1.id}', '${i1.challenge}', '10000000-0000-4000-8000-000000000001')`),
      userCallJson(C1, `SELECT public.confirm_payment_intent('${i2.id}', '${i2.challenge}', '10000000-0000-4000-8000-000000000002')`),
    ]);
    const responses = [r1, r2];
    check(responses.filter((r) => r.status === 'success').length === 1, 'exactly one concurrent 700 FPC verified payment succeeds');
    check(responses.filter((r) => r.code === 'INSUFFICIENT_BALANCE').length === 1, 'the other concurrent payment returns INSUFFICIENT_BALANCE');
    check((await balance(C1)) === 300, 'C1 balance is 300 after double-spend race');
    check((await balance(C2)) === 1700, 'C2 balance is 1700 after double-spend race');
    const txCount = Number(await runPsql(`SELECT count(*) FROM public.transactions WHERE from_user_id = '${C1}';`));
    check(txCount === 1, 'only one transaction row exists for C1');
    const ledgerCount = Number(await runPsql(`SELECT count(*) FROM public.ledger_entries le JOIN public.transactions t ON t.id = le.transaction_id WHERE t.from_user_id = '${C1}';`));
    check(ledgerCount === 2, 'only two ledger entries exist for the winning transfer');
  }

  console.log('\n--- Race 1b: double-spend remaining 300 with two 250 payments ---');
  {
    const i1 = await createVerifiedIntent(C1, `'${fC3}', 250, 'Race 1b one'`);
    const i2 = await createVerifiedIntent(C1, `'${fC3}', 250, 'Race 1b two'`);
    const [r1, r2] = await Promise.all([
      userCallJson(C1, `SELECT public.confirm_payment_intent('${i1.id}', '${i1.challenge}', '10000000-0000-4000-8000-000000000003')`),
      userCallJson(C1, `SELECT public.confirm_payment_intent('${i2.id}', '${i2.challenge}', '10000000-0000-4000-8000-000000000004')`),
    ]);
    const responses = [r1, r2];
    check(responses.filter((r) => r.status === 'success').length === 1, 'exactly one concurrent 250 FPC verified payment succeeds');
    check(responses.filter((r) => r.code === 'INSUFFICIENT_BALANCE').length === 1, 'second concurrent 250 FPC payment gets INSUFFICIENT_BALANCE');
    check((await balance(C1)) === 50, 'C1 balance is 50 after second race');
    const recipients = await runPsql(`SELECT to_user_id::text FROM public.transactions WHERE from_user_id = '${C1}' ORDER BY created_at;`);
    check(recipients.split(/\r?\n/).length === 2, 'C1 has exactly two transactions total');
  }

  // --------------------------------------------------------------------------
  // Race 2: same idempotency key across two verified intents (C2 -> C3, 300)
  // --------------------------------------------------------------------------
  console.log('\n--- Race 2: same idempotency key async race across two intents (C2 -> C3, 300) ---');
  let c2BeforeRace2;
  let c3BeforeRace2;
  {
    c2BeforeRace2 = await balance(C2);
    c3BeforeRace2 = await balance(C3);
    const key = '20000000-0000-4000-8000-000000000001';
    const i1 = await createVerifiedIntent(C2, `'${fC3}', 300, 'Race 2 one'`);
    const i2 = await createVerifiedIntent(C2, `'${fC3}', 300, 'Race 2 two'`);
    const [r1, r2] = await Promise.all([
      userCallJson(C2, `SELECT public.confirm_payment_intent('${i1.id}', '${i1.challenge}', '${key}')`),
      userCallJson(C2, `SELECT public.confirm_payment_intent('${i2.id}', '${i2.challenge}', '${key}')`),
    ]);
    const responses = [r1, r2];
    check(responses.filter((r) => r.status === 'success').length === 1, 'exactly one of the two same-key payments succeeds');
    check(responses.filter((r) => r.code === 'DUPLICATE_REQUEST').length === 1, 'the other same-key payment gets DUPLICATE_REQUEST');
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
    const intent = await createVerifiedIntent(C3, `'${fC4}', 400, 'Race 3'`);
    const intentId = intent.id;
    const challenge = intent.challenge;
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
    const intent = await createVerifiedIntent(C4, `'${fC5}', 500, 'Race 4'`);
    const intentId = intent.id;
    const challenge = intent.challenge;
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
    const c3Before = await balance(C3);
    const c5Before = await balance(C5);
    const m1Before = await balance(M1);
    const created1 = await userCallJson(C3, `SELECT public.create_payment_intent(NULL, NULL, NULL, '${token}')`);
    const created2 = await userCallJson(C5, `SELECT public.create_payment_intent(NULL, NULL, NULL, '${token}')`);
    check(created1.status === 'success' && created2.status === 'success', 'both customers can create intents for an open request');
    await verifyAllSteps(C3, created1.intent.id);
    await verifyAllSteps(C5, created2.intent.id);
    const [r1, r2] = await Promise.all([
      userCallJson(C3, `SELECT public.confirm_payment_intent('${created1.intent.id}', '${created1.intent.challenge}', '50000000-0000-4000-8000-000000000001')`),
      userCallJson(C5, `SELECT public.confirm_payment_intent('${created2.intent.id}', '${created2.intent.challenge}', '50000000-0000-4000-8000-000000000002')`),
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
    const intent = await createVerifiedIntent(C5, `'${fM1}', 100, 'Race 6'`);
    const intentId = intent.id;
    const challenge = intent.challenge;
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
    const legacyTx = Number(await runPsql(`SELECT count(*) FROM public.transactions WHERE intent_id IS NULL;`));
    check(legacyTx === 0, 'no legacy intent-less transaction exists');
    const badProofs = Number(await runPsql(`
      SELECT count(*) FROM public.payment_intents i
       WHERE i.status = 'completed'
         AND (
           (SELECT count(*) FROM public.payment_biometric_verifications v WHERE v.intent_id = i.id) <> 3
           OR (SELECT count(*) FROM public.payment_biometric_verifications v WHERE v.intent_id = i.id AND v.consumed_at IS NOT NULL) <> 3
         );`));
    check(badProofs === 0, 'every completed intent consumed exactly three biometric proofs');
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
