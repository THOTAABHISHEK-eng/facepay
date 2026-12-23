// HTTP smoke checks against a running FacePay server (npm run start / dev).
// Usage: node scripts/smoke-http.mjs [baseUrl]
// or:    SMOKE_BASE_URL=http://127.0.0.1:3000 npm run test:smoke
// (with `npm run start` running in another terminal)
//
// These checks cover public pages, honest simulation labelling, and that every
// protected API refuses unauthenticated requests with a stable no-store 401.
// Authenticated payment flows are covered by the SQL and concurrency suites
// against PostgreSQL; see the final report for what still requires the remote
// Supabase project.

const baseUrl = (process.argv[2] || process.env.SMOKE_BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');

const results = [];
let failed = 0;

function record(name, passed, detail) {
  results.push({ name, passed, detail });
  if (!passed) failed += 1;
  const mark = passed ? 'PASS' : 'FAIL';
  console.log(`${mark}  ${name}${detail ? ` — ${detail}` : ''}`);
}

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    redirect: options.redirect ?? 'manual',
    method: options.method ?? 'GET',
    headers: options.headers ?? {},
    body: options.body,
    signal: AbortSignal.timeout(20_000),
  });
  const text = await response.text();
  return { response, text };
}

async function waitForHealth(attempts = 30) {
  for (let i = 1; i <= attempts; i += 1) {
    try {
      const { response } = await request('/api/health');
      if (response.ok) return true;
    } catch {
      // Server not accepting connections yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

const PAGE_PATHS = [
  '/',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/enroll-face',
  '/customer/dashboard',
  '/merchant/dashboard',
  '/admin/dashboard',
  '/help',
  '/pay',
  '/pay/request/' + 'a1'.repeat(32),
];

const PROTECTED_ENDPOINTS = [
  { name: 'GET /api/me', method: 'GET', path: '/api/me' },
  {
    name: 'PATCH /api/me',
    method: 'PATCH',
    path: '/api/me',
    body: JSON.stringify({ full_name: 'Test' }),
  },
  { name: 'GET /api/recipients/lookup', method: 'GET', path: '/api/recipients/lookup?facepay_id=FP-AB12CD34' },
  { name: 'POST /api/faces/match', method: 'POST', path: '/api/faces/match', body: '{}' },
  { name: 'POST /api/payments/intents', method: 'POST', path: '/api/payments/intents', body: '{}' },
  {
    name: 'GET /api/payments/intents/:id',
    method: 'GET',
    path: '/api/payments/intents/11111111-1111-4111-8111-111111111111',
  },
  {
    name: 'DELETE /api/payments/intents/:id',
    method: 'DELETE',
    path: '/api/payments/intents/11111111-1111-4111-8111-111111111111',
  },
  {
    name: 'POST /api/payments/intents/:id/confirm',
    method: 'POST',
    path: '/api/payments/intents/11111111-1111-4111-8111-111111111111/confirm',
    body: '{}',
  },
  {
    name: 'POST /api/payments/intents/:id/verify/face',
    method: 'POST',
    path: '/api/payments/intents/11111111-1111-4111-8111-111111111111/verify/face',
    body: '{}',
  },
  {
    name: 'POST /api/payments/intents/:id/verify/palm',
    method: 'POST',
    path: '/api/payments/intents/11111111-1111-4111-8111-111111111111/verify/palm',
    body: '{}',
  },
  {
    name: 'POST /api/payments/intents/:id/verify/gesture',
    method: 'POST',
    path: '/api/payments/intents/11111111-1111-4111-8111-111111111111/verify/gesture',
    body: '{}',
  },
  { name: 'GET /api/merchant/requests', method: 'GET', path: '/api/merchant/requests' },
  { name: 'POST /api/merchant/requests', method: 'POST', path: '/api/merchant/requests', body: '{}' },
  {
    name: 'DELETE /api/merchant/requests/:id',
    method: 'DELETE',
    path: '/api/merchant/requests/11111111-1111-4111-8111-111111111111',
  },
  { name: 'POST /api/merchant/requests/lookup', method: 'POST', path: '/api/merchant/requests/lookup', body: '{}' },
  { name: 'GET /api/transactions', method: 'GET', path: '/api/transactions' },
  {
    name: 'GET /api/transactions/:id/receipt',
    method: 'GET',
    path: '/api/transactions/11111111-1111-4111-8111-111111111111/receipt',
  },
  { name: 'POST /api/biometrics/consent', method: 'POST', path: '/api/biometrics/consent', body: '{}' },
  { name: 'POST /api/biometrics/enroll', method: 'POST', path: '/api/biometrics/enroll', body: '{}' },
  { name: 'POST /api/biometrics/verify', method: 'POST', path: '/api/biometrics/verify', body: '{}' },
  { name: 'POST /api/biometrics/palm', method: 'POST', path: '/api/biometrics/palm', body: '{}' },
  { name: 'DELETE /api/biometrics/palm', method: 'DELETE', path: '/api/biometrics/palm' },
  { name: 'DELETE /api/biometrics/face', method: 'DELETE', path: '/api/biometrics/face' },
  { name: 'GET /api/admin/overview', method: 'GET', path: '/api/admin/overview' },
];

async function main() {
  console.log(`FacePay HTTP smoke checks against ${baseUrl}`);
  const healthy = await waitForHealth();
  if (!healthy) {
    console.error('Server did not become healthy within 15 seconds.');
    process.exit(1);
  }

  // 1. Health endpoint
  {
    const { response, text } = await request('/api/health');
    let body = null;
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
    const cache = response.headers.get('cache-control') ?? '';
    const dbFieldsOk =
      (body?.database_ready === true || body?.database_ready === false || body?.database_ready === null) &&
      typeof body?.setup_required === 'boolean' &&
      (body.setup_required === false || typeof body?.setup_hint === 'string');
    const passed =
      response.status === 200 &&
      body?.ok === true &&
      body?.service === 'facepay' &&
      body?.mode === 'simulation' &&
      typeof body?.simulation_notice === 'string' &&
      /no cash value/i.test(body.simulation_notice) &&
      dbFieldsOk &&
      /no-store/i.test(cache);
    const dbNote =
      body?.setup_required === true
        ? 'database setup required (migration not applied)'
        : `database_ready=${body?.database_ready}`;
    record('GET /api/health', passed, passed ? `ok, simulation notice, no-store, ${dbNote}` : `status=${response.status} cache=${cache} body=${text.slice(0, 160)}`);
  }

  // 2. Public pages render with the simulated-currency notice in the shared layout.
  for (const path of PAGE_PATHS) {
    try {
      const { response, text } = await request(path);
      const isHtml = (response.headers.get('content-type') ?? '').includes('text/html');
      const notice = /Simulated FPC/i.test(text) && /no cash value/i.test(text);
      const passed = response.status === 200 && isHtml && notice;
      record(`GET ${path}`, passed, passed ? '200 html + simulation notice' : `status=${response.status} html=${isHtml} notice=${notice}`);
    } catch (error) {
      record(`GET ${path}`, false, error instanceof Error ? error.message : 'request failed');
    }
  }

  // 2b. Public help copy reflects mandatory face/palm/gesture verification.
  {
    const { response, text } = await request('/help');
    const passed =
      response.status === 200 &&
      /mandatory biometrics/i.test(text) &&
      /face/i.test(text) &&
      /palm/i.test(text) &&
      /gesture/i.test(text) &&
      !/optional face demo/i.test(text);
    record(
      'GET /help mandatory biometric copy',
      passed,
      passed ? 'help describes mandatory biometrics and has no optional-demo copy' : `status=${response.status}`
    );
  }

  // 3. Protected APIs refuse unauthenticated access with the stable error shape.
  for (const endpoint of PROTECTED_ENDPOINTS) {
    try {
      const headers = endpoint.body !== undefined ? { 'Content-Type': 'application/json' } : {};
      const { response, text } = await request(endpoint.path, {
        method: endpoint.method,
        headers,
        body: endpoint.body,
      });
      let body = null;
      try {
        body = JSON.parse(text);
      } catch {
        body = null;
      }
      const cache = response.headers.get('cache-control') ?? '';
      const pragma = response.headers.get('pragma') ?? '';
      const cacheOk = /private/i.test(cache) && /no-store/i.test(cache);
      const passed =
        response.status === 401 &&
        body?.ok === false &&
        body?.code === 'AUTH_REQUIRED' &&
        typeof body?.message === 'string' &&
        body.message.length > 0 &&
        cacheOk;
      record(
        `UNAUTH ${endpoint.name}`,
        passed,
        passed
          ? '401 AUTH_REQUIRED + private,no-store'
          : `status=${response.status} code=${body?.code} cache=${cache} pragma=${pragma}`
      );
    } catch (error) {
      record(`UNAUTH ${endpoint.name}`, false, error instanceof Error ? error.message : 'request failed');
    }
  }

  // 4. Auth callback without a code/token fails closed to the login error page.
  {
    const { response } = await request('/auth/callback?next=/customer/dashboard');
    const location = response.headers.get('location') ?? '';
    const cache = response.headers.get('cache-control') ?? '';
    const passed =
      [302, 303, 307, 308].includes(response.status) &&
      /\/login\?error=link$/.test(location) &&
      /no-store/i.test(cache);
    record(
      'GET /auth/callback (missing code)',
      passed,
      passed ? `redirects to /login?error=link (${response.status})` : `status=${response.status} location=${location} cache=${cache}`
    );
  }

  // 5. Open-redirect protection on the auth callback: an external next must
  // never be reflected in the redirect target.
  {
    const { response } = await request('/auth/callback?next=https://evil.example&error=access_denied');
    const location = response.headers.get('location') ?? '';
    const passed = !/evil\.example/i.test(location) && /\/login\?error=link$/.test(location);
    record(
      'GET /auth/callback (external next ignored)',
      passed,
      passed ? 'no open redirect' : `location=${location}`
    );
  }

  console.log(`\n${results.length - failed}/${results.length} HTTP smoke checks passed.`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error('Smoke test aborted:', error);
  process.exit(1);
});
