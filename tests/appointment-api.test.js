// End-to-end tests: POST /api/appointment handler → simulated Google Apps
// Script web app (the REAL apps-script/Code.gs in a vm) → in-memory sheet.
// No request leaves this process and no real Google Sheet is touched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createAppointmentHandler, secretKeyId, PROTOCOL } from '../server/appointment-api.js';
import { istDate } from '../src/scripts/shared/appointment-validation.js';
import { createAppsScriptSim, createAppsScriptFetch, SPREADSHEET_ID, HEADERS } from './helpers/apps-script-sim.js';

const EXEC_URL = 'https://script.google.com/macros/s/AKfycbSIMULATEDdeploymentIDforTESTS0123456789/exec';
const SECRET = crypto.randomBytes(32).toString('base64url'); // per test run; never a real secret
const ENV = {
  APPS_SCRIPT_URL: EXEC_URL,
  APPS_SCRIPT_API_SECRET: SECRET,
  APPOINTMENT_API_MODE: 'PRODUCTION',
  VERCEL_ENV: 'production',
  VERCEL_PROJECT_PRODUCTION_URL: 'kimaya-website.vercel.app'
};
const PROPS = { API_MODE: 'PRODUCTION', API_SECRET: SECRET, SPREADSHEET_ID };
const FUTURE = istDate(Date.now(), 7);

function setup({ env = ENV, props = PROPS, simOpts = {}, fault = null, timeoutMs } = {}) {
  const sim = createAppsScriptSim({ properties: props, ...simOpts });
  const gas = createAppsScriptFetch(sim, EXEC_URL, { fault });
  const logs = [];
  const handle = createAppointmentHandler({ env, fetchImpl: gas.fetch, logger: { info: (m) => logs.push(m) }, upstreamTimeoutMs: timeoutMs });
  return { sim, gas, logs, handle };
}

let ipCounter = 0;
function req(body, { host = 'kimayahospitals.com', origin, headers = {}, method = 'POST', idem = crypto.randomUUID(), ip } = {}) {
  const h = {
    'content-type': 'application/json',
    origin: origin ?? `https://${host}`,
    'sec-fetch-site': 'same-origin',
    'idempotency-key': idem,
    'x-form-hp': '',
    'x-form-elapsed': '6000',
    'x-real-ip': ip ?? `203.0.113.${(ipCounter++ % 200) + 1}`,
    ...headers
  };
  for (const k of Object.keys(h)) if (h[k] === undefined) delete h[k];
  return new Request(`https://${host}/api/appointment`, {
    method,
    headers: h,
    body: method === 'GET' || method === 'HEAD' ? undefined : typeof body === 'string' ? body : JSON.stringify(body)
  });
}
const valid = (over = {}) => ({ doctor_name: 'Dr. Samhitha Alukur', name: 'Synthetic Tester', phone: '99999 00001', date: FUTURE, source_page: '/laparoscopy/hysterectomy/', ...over });
const call = async (handle, r) => { const res = await handle(r); return { status: res.status, body: await res.json(), headers: res.headers }; };
const PII = ['Synthetic', 'Tester', '9999900001', '99999 00001', FUTURE, 'Samhitha', 'Juhul', '203.0.113', SECRET];
const assertNoPII = (lines) => { for (const l of lines) for (const p of PII) assert.ok(!l.includes(p), `log line leaks "${p}": ${l}`); };

test('success: row written to Enquiries with exact columns, text-only cells and a KIM- reference', async () => {
  const { sim, handle, logs, gas } = setup();
  const r = await call(handle, req(valid()));
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.match(r.body.submission_id, /^KIM-[A-Z2-7]{16}$/);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  const rows = sim.dataRows();
  assert.equal(rows.length, 1);
  const [id, at, status, doctor, name, phone, date, source, dupOf] = rows[0];
  assert.equal(id, "'" + r.body.submission_id);
  assert.match(at, /^'\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  assert.equal(status, "'New");
  assert.equal(doctor, "'Dr. Samhitha Alukur");
  assert.equal(name, "'Synthetic Tester");
  assert.equal(phone, "'+919999900001"); // leading + stored as text, never a formula/number
  assert.equal(date, "'" + FUTURE);        // never auto-converted to a date serial
  assert.equal(source, "'/laparoscopy/hysterectomy/");
  assert.equal(dupOf, '');
  assert.deepEqual(sim.sheet().rows[0], HEADERS, 'header row untouched');
  assert.deepEqual(sim.sheetNames(), ['Enquiries'], 'no other tab (e.g. Test_Enquiries) is ever created');
  // Patient data only in the POST body: never in any URL.
  for (const c of gas.calls) for (const p of PII) assert.ok(!c.url.includes(p));
  assert.equal(sim.stats.lockTaken, sim.stats.lockReleased);
  assertNoPII(logs);
  assertNoPII(sim.logs);
});

test('both doctors are stored exactly; source page outside the 32 pages is stored as "unknown"', async () => {
  const { sim, handle } = setup();
  assert.equal((await call(handle, req(valid({ doctor_name: 'Dr. Juhul Patel', phone: '+44 20 7946 0958', source_page: '/about-us/' })))).status, 200);
  assert.equal((await call(handle, req(valid({ phone: '040 2345 6789', source_page: '/' })))).status, 200);
  const rows = sim.dataRows();
  assert.deepEqual(rows.map((r) => [r[3], r[5], r[7]]), [
    ["'Dr. Juhul Patel", "'+442079460958", "'unknown"],
    ["'Dr. Samhitha Alukur", "'+914023456789", "'/"]
  ]);
});

test('duplicate: same phone within 30 days is stored with Status Duplicate and Duplicate Of = first ID', async () => {
  const { sim, handle } = setup();
  const first = await call(handle, req(valid()));
  const second = await call(handle, req(valid({ doctor_name: 'Dr. Juhul Patel', phone: '+91 99999-00001' })));
  assert.equal(second.status, 200);
  assert.notEqual(second.body.submission_id, first.body.submission_id);
  const rows = sim.dataRows();
  assert.equal(rows.length, 2);
  assert.equal(rows[1][2], "'Duplicate");
  assert.equal(rows[1][8], "'" + first.body.submission_id);
  // A third one points at the ORIGINAL submission, not the duplicate.
  await call(handle, req(valid({ name: 'Another Name' })));
  assert.equal(sim.dataRows()[2][8], "'" + first.body.submission_id);
});

test('idempotency: a retry / double click with the same key returns the same reference and writes ONE row', async () => {
  const { sim, handle } = setup();
  const idem = crypto.randomUUID();
  const ip = '198.51.100.9';
  const [a, b] = await Promise.all([call(handle, req(valid(), { idem, ip })), call(handle, req(valid(), { idem, ip }))]);
  const c = await call(handle, req(valid(), { idem, ip }));
  assert.equal(a.status, 200); assert.equal(b.status, 200); assert.equal(c.status, 200);
  assert.equal(a.body.submission_id, b.body.submission_id);
  assert.equal(a.body.submission_id, c.body.submission_id);
  assert.equal(sim.dataRows().length, 1);
  // Same key but different content is refused (no second row).
  const d = await call(handle, req(valid({ name: 'Different Person' }), { idem, ip }));
  assert.equal(d.status, 409);
  assert.equal(d.body.error, 'idempotency_conflict');
  assert.equal(sim.dataRows().length, 1);
});

test('validation failures are rejected by the server before anything is sent to Apps Script', async () => {
  const { sim, handle, gas } = setup();
  const bad = [
    valid({ doctor_name: 'Dr. Unknown' }),
    valid({ name: '=HYPERLINK("http://evil")' }),
    valid({ name: 'A' }),
    valid({ phone: '123' }),
    valid({ phone: '5123456789' }),
    valid({ date: '2020-01-01' }),
    valid({ date: istDate(Date.now(), -1) }),
    valid({ date: istDate(Date.now(), 400) }),
    valid({ date: '2027-02-30' })
  ];
  for (const b of bad) {
    const r = await call(handle, req(b));
    assert.equal(r.status, 400, JSON.stringify(b));
    assert.equal(r.body.error, 'invalid');
    assert.ok(Array.isArray(r.body.fields) && r.body.fields.length === 1);
  }
  assert.equal(gas.calls.length, 0);
  assert.equal(sim.dataRows().length, 0);
});

test('malformed and unauthorised requests are rejected with no upstream call', async () => {
  const { sim, handle, gas } = setup();
  const cases = [
    [req(valid(), { method: 'GET' }), 405],
    [req(valid(), { method: 'PUT' }), 405],
    [req(valid(), { origin: 'https://evil.example' }), 403],
    [req(valid(), { origin: null, headers: { origin: undefined } }), 403],
    [req(valid(), { headers: { 'sec-fetch-site': 'cross-site' } }), 403],
    [req(valid(), { origin: 'http://kimayahospitals.com' }), 403],
    [req(valid(), { headers: { 'content-type': 'text/plain' } }), 415],
    [req(valid(), { headers: { 'content-type': 'application/x-www-form-urlencoded' } }), 415],
    [req('{not json', {}), 400],
    [req('[]', {}), 400],
    [req({ ...valid(), extra: 'x' }), 400],
    [req({ doctor_name: 'Dr. Juhul Patel', name: 'Asha', phone: '9876543210', date: FUTURE }), 400], // missing source_page
    [req({ ...valid(), phone: 9876543210 }), 400],
    [req(valid(), { idem: 'not-a-uuid' }), 400],
    [req(valid(), { headers: { 'x-form-hp': 'http://spam.example' } }), 400],
    [req(valid(), { headers: { 'x-form-hp': undefined } }), 400],
    [req(valid(), { headers: { 'x-form-elapsed': '400' } }), 400],
    [req(valid(), { headers: { 'x-form-elapsed': 'abc' } }), 400],
    [req({ ...valid(), name: 'x'.repeat(5000) }), 413]
  ];
  for (const [r, expected] of cases) assert.equal((await handle(r)).status, expected, `${r.method} expected ${expected}`);
  assert.equal(gas.calls.length, 0);
  assert.equal(sim.dataRows().length, 0);
});

test('PRODUCTION-only: no write unless mode is PRODUCTION, VERCEL_ENV is production and the host is a production domain', async () => {
  const configs = [
    { ...ENV, APPOINTMENT_API_MODE: undefined },
    { ...ENV, APPOINTMENT_API_MODE: 'TEST' },
    { ...ENV, VERCEL_ENV: 'preview' },
    { ...ENV, VERCEL_ENV: undefined },
    { ...ENV, APPS_SCRIPT_URL: 'https://evil.example/macros/s/AKfycbxxxxxxxxxxxxxxxxxxxxxxxx/exec' },
    { ...ENV, APPS_SCRIPT_URL: EXEC_URL.replace('/exec', '/dev') },
    { ...ENV, APPS_SCRIPT_API_SECRET: 'too-short' },
    {}
  ];
  for (const env of configs) {
    const { sim, handle, gas } = setup({ env });
    const r = await call(handle, req(valid()));
    assert.equal(r.status, 503, JSON.stringify(env));
    assert.equal(r.body.error, 'service_unavailable');
    assert.equal(gas.calls.length, 0);
    assert.equal(sim.dataRows().length, 0);
  }
  // A deployment-specific preview URL is refused even in a production build.
  const { sim, handle, gas } = setup();
  const r = await call(handle, req(valid(), { host: 'kimaya-website-git-abc123-team.vercel.app' }));
  assert.equal(r.status, 503);
  assert.equal(gas.calls.length, 0);
  assert.equal(sim.dataRows().length, 0);
  // The project production domain and www are accepted.
  for (const host of ['kimaya-website.vercel.app', 'www.kimayahospitals.com']) {
    const s = setup();
    assert.equal((await call(s.handle, req(valid(), { host }))).status, 200, host);
  }
});

test('Apps Script fails closed: wrong mode, secret, spreadsheet, tab or headers → no row and no success', async () => {
  const variants = [
    { props: { ...PROPS, API_MODE: 'TEST' } },
    { props: { ...PROPS, API_MODE: '' } },
    { props: { ...PROPS, API_SECRET: crypto.randomBytes(32).toString('base64url') } },
    { props: { ...PROPS, SPREADSHEET_ID: 'short' } },
    { simOpts: { spreadsheetName: 'Samhitha - Appointment Enquiries' } },
    { simOpts: { headers: null } },
    { simOpts: { headers: [...HEADERS.slice(0, 8), 'Notes'] } },
    { simOpts: { headers: HEADERS.slice(0, 8) } },
    { simOpts: { lockAvailable: false } }
  ];
  for (const v of variants) {
    const { sim, handle, logs } = setup(v);
    const r = await call(handle, req(valid()));
    assert.ok(r.status === 503, `${JSON.stringify(v)} → ${r.status}`);
    assert.equal(r.body.ok, false);
    assert.equal(sim.dataRows().length, 0);
    assertNoPII(logs);
    assertNoPII(sim.logs);
  }
  // Mismatched secrets are diagnosable: both sides log the same kind of non-secret key ID.
  const { handle, logs, sim } = setup({ props: { ...PROPS, API_SECRET: crypto.randomBytes(32).toString('base64url') } });
  await call(handle, req(valid()));
  assert.ok(logs.some((l) => l.includes('upstream_unauthorized') && l.includes(secretKeyId(SECRET))));
  assert.ok(sim.logs.some((l) => l.includes('bad_signature') && /"key_id":"[0-9a-f]{8}"/.test(l)));
});

test('upstream failures never show success and keep the outcome retryable', async () => {
  for (const [fault, status, error] of [
    ['network', 502, 'upstream_error'],
    ['status500', 502, 'upstream_error'],
    ['not_json', 502, 'upstream_error'],
    ['bad_redirect', 502, 'upstream_error'],
    ['tamper', 502, 'upstream_error'],
    ['timeout', 504, 'timeout']
  ]) {
    const { handle } = setup({ fault, timeoutMs: 150 });
    const r = await call(handle, req(valid()));
    assert.equal(r.status, status, fault);
    assert.equal(r.body.ok, false, fault);
    assert.equal(r.body.error, error, fault);
  }
});

test('rate limiting: per-client limits apply and no extra rows are written', async () => {
  const { sim, handle } = setup();
  const ip = '192.0.2.50';
  const statuses = [];
  for (let i = 0; i < 7; i++) {
    statuses.push((await handle(req(valid({ phone: `98765${String(10000 + i)}` }), { ip }))).status);
  }
  assert.deepEqual(statuses.slice(0, 5), [200, 200, 200, 200, 200]);
  assert.ok(statuses.slice(5).every((s) => s === 429), statuses.join(','));
  assert.equal(sim.dataRows().length, 5);
  // Same phone from many clients: 3 per 6 h per phone number.
  const s2 = setup();
  const phoneStatuses = [];
  for (let i = 0; i < 5; i++) phoneStatuses.push((await s2.handle(req(valid({ phone: '9123456780' })))).status);
  assert.deepEqual(phoneStatuses, [200, 200, 200, 429, 429]);
});

test('signatures are domain-separated: an envelope signed for another project is rejected', async () => {
  const { sim } = setup();
  const enquiry = JSON.stringify({ doctor_name: 'Dr. Juhul Patel', name: 'Sim User', phone: '+919876500000', date: FUTURE, source_page: '/' });
  const ts = Date.now();
  const nonce = crypto.randomBytes(16).toString('hex');
  const client = crypto.randomBytes(16).toString('hex');
  const id = 'KIM-ABCDEFGHIJKLMNOP';
  const sha = crypto.createHash('sha256').update(enquiry).digest('hex');
  const sign = (proto) => crypto.createHmac('sha256', SECRET).update([proto, 'req', ts, nonce, 'PRODUCTION', id, client, sha].join('|')).digest('hex');
  const res = sim.doPost(JSON.stringify({ v: 1, ts, nonce, mode: 'PRODUCTION', submission_id: id, client, enquiry_json: enquiry, sig: sign('samhitha-appt-v1') }));
  assert.equal(res.code, 'unauthorized');
  assert.equal(PROTOCOL, 'kimaya-appt-v1');
  assert.equal(sim.dataRows().length, 0);
});
