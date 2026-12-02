// Server-side handler for POST /api/appointment (wired up in api/appointment.js).
// Lives outside src/ and is never imported by browser code, so nothing here
// (and no environment variable) can reach the website bundle.
//
// Browser ──(same-origin JSON POST)──► /api/appointment ──(HMAC-signed)──► Apps Script doPost ──► Google Sheet "Enquiries"
//
// - Secrets live only in server environment variables (never VITE_*) and in
//   Apps Script Script Properties.
// - PRODUCTION ONLY: the handler sends nothing unless APPOINTMENT_API_MODE is
//   PRODUCTION, VERCEL_ENV is "production" and the request arrived on an
//   approved production host. Preview and development deployments never write.
// - The browser cannot choose the sheet: unknown keys are rejected and Apps
//   Script picks the sheet from its own fixed configuration.
// - Success (200 {ok:true}) is returned only after Apps Script returns a validly
//   signed "row written and read back" response.
// - Logs contain result codes and timings only: no names, phone numbers, dates,
//   doctors, IP addresses or secrets.

import crypto from 'node:crypto';
import { REQUEST_FIELDS, validateAppointment } from '../src/scripts/shared/appointment-validation.js';

// Domain-separated protocol tag: signatures made for another project's backend
// (e.g. Samhitha's or Juhul's) can never verify here, even with the same key.
export const PROTOCOL = 'kimaya-appt-v1';
export const REQUIRED_MODE = 'PRODUCTION';
const MAX_BODY_BYTES = 4 * 1024;
const MAX_UPSTREAM_BYTES = 64 * 1024;
const UPSTREAM_TIMEOUT_MS = 25_000;
const MAX_SKEW_MS = 5 * 60 * 1000;
const MIN_FILL_MS = 2500;
const MAX_FILL_MS = 24 * 60 * 60 * 1000;
// Per-instance first-line rate limit (the persistent limits live in Apps Script).
const LOCAL_LIMIT = { windowMs: 10 * 60 * 1000, max: 8 };
// Hosts allowed to write in PRODUCTION, plus VERCEL_PROJECT_PRODUCTION_URL
// (the project's production domain, set by Vercel).
const PRODUCTION_HOSTS = ['kimayahospitals.com', 'www.kimayahospitals.com'];
// Apps Script web app /exec URL (consumer or Google Workspace form).
const APPS_SCRIPT_URL =
  /^https:\/\/script\.google\.com\/(?:a\/macros\/[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+|macros)\/s\/[A-Za-z0-9_-]{20,}\/exec$/;
const REDIRECT_HOST = 'script.googleusercontent.com';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

// ── Helpers ──────────────────────────────────────────────────────────────────
export const hmac = (secret, msg) => crypto.createHmac('sha256', secret).update(msg, 'utf8').digest('hex');
export const sha256 = (msg) => crypto.createHash('sha256').update(msg, 'utf8').digest('hex');
/** Non-secret key ID (identical to Apps Script keyId()); safe to log and compare. */
export const secretKeyId = (secret) => hmac(secret, `kid|${PROTOCOL}`).slice(0, 8);

function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}
function base32(buf, len) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = ((value << 8) | byte) & 0xffff;
    bits += 8;
    while (bits >= 5 && out.length < len) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return out;
}
function json(status, body, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
      ...extraHeaders
    }
  });
}
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;

// ── Configuration (fails closed) ─────────────────────────────────────────────
export function loadServerConfig(env) {
  const url = String(env.APPS_SCRIPT_URL || '').trim();
  // Trimmed (as Apps Script does): a pasted newline would otherwise break every signature.
  const secret = String(env.APPS_SCRIPT_API_SECRET || '').trim();
  const mode = String(env.APPOINTMENT_API_MODE || '').trim().toUpperCase();
  if (!url && !secret && !mode) return { error: 'config_not_configured' };
  if (mode !== REQUIRED_MODE) return { error: 'config_mode' };
  if (env.VERCEL_ENV !== 'production') return { error: 'config_not_vercel_production' };
  if (!APPS_SCRIPT_URL.test(url)) return { error: 'config_url' };
  if (secret.length < 32) return { error: 'config_secret' };
  const hosts = new Set(PRODUCTION_HOSTS);
  const prodUrl = String(env.VERCEL_PROJECT_PRODUCTION_URL || '').trim().toLowerCase();
  if (/^[a-z0-9.-]+$/.test(prodUrl)) hosts.add(prodUrl);
  return { url, secret, mode, hosts };
}

// ── Request checks ───────────────────────────────────────────────────────────
function requestHosts(request) {
  const hosts = new Set([new URL(request.url).host.toLowerCase()]);
  const fwd = request.headers.get('x-forwarded-host');
  if (fwd) hosts.add(fwd.split(',')[0].trim().toLowerCase());
  return hosts;
}
/** The Origin header's host if the request is same-origin HTTPS, else null. */
function sameOriginHost(request) {
  const origin = request.headers.get('origin');
  if (!origin) return null;
  let o;
  try {
    o = new URL(origin);
  } catch {
    return null;
  }
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return null;
  if (o.protocol !== 'https:') return null;
  return requestHosts(request).has(o.host.toLowerCase()) ? o.host.toLowerCase() : null;
}
function clientIp(request) {
  // On Vercel these are set by the platform edge (client-supplied values are overwritten).
  return (request.headers.get('x-real-ip') || (request.headers.get('x-forwarded-for') || '').split(',')[0] || 'unknown').trim();
}
function checkShape(body) {
  if (!isPlainObject(body)) return 'not_object';
  const keys = Object.keys(body);
  if (keys.length !== REQUEST_FIELDS.length || !REQUEST_FIELDS.every((k) => Object.prototype.hasOwnProperty.call(body, k))) return 'unexpected_fields';
  for (const k of REQUEST_FIELDS) if (typeof body[k] !== 'string') return 'type';
  return null;
}

// ── Apps Script call (manual redirect handling, timeout, size limit) ─────────
async function readLimited(res) {
  const len = Number(res.headers.get('content-length') || 0);
  if (len > MAX_UPSTREAM_BYTES) throw new Error('upstream_too_large');
  const text = await res.text();
  if (Buffer.byteLength(text, 'utf8') > MAX_UPSTREAM_BYTES) throw new Error('upstream_too_large');
  return text;
}
async function callAppsScript(url, envelope, fetchImpl, timeoutMs) {
  const signal = AbortSignal.timeout(timeoutMs);
  let res = await fetchImpl(url, {
    method: 'POST',
    redirect: 'manual',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(envelope)
  });
  // Apps Script answers a POST with a 302 to script.googleusercontent.com, where
  // the result is read with GET. Only that host is followed.
  if ([301, 302, 303, 307, 308].includes(res.status)) {
    let next;
    try {
      next = new URL(res.headers.get('location') || '');
    } catch {
      throw new Error('upstream_bad_redirect');
    }
    if (next.protocol !== 'https:' || next.hostname !== REDIRECT_HOST) throw new Error('upstream_bad_redirect');
    res = await fetchImpl(next.href, { method: 'GET', redirect: 'manual', signal });
  }
  if (res.status !== 200) throw new Error('upstream_status');
  const text = await readLimited(res);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('upstream_not_json');
  }
}

function verifyUpstream(cfg, d, nonce, nowMs) {
  if (!isPlainObject(d) || d.v !== 1) return 'upstream_shape';
  if (d.ok === false && d.code === 'unauthorized') return 'upstream_unauthorized';
  if (d.ok === false && d.code === 'server_config' && !d.sig) return 'upstream_config';
  if (typeof d.sig !== 'string' || d.nonce !== nonce || typeof d.ts !== 'number') return 'upstream_unsigned';
  const expected = hmac(cfg.secret, [PROTOCOL, 'resp', d.nonce, d.ok, d.code, d.submission_id, d.duplicate, d.replayed, d.mode, d.ts].join('|'));
  if (!safeEqualHex(expected, d.sig)) return 'upstream_bad_signature';
  if (Math.abs(nowMs - d.ts) > MAX_SKEW_MS) return 'upstream_stale';
  if (d.mode !== cfg.mode) return 'upstream_mode';
  return null;
}

// What the browser is told for each (signed) Apps Script result code.
const UPSTREAM_ERRORS = {
  invalid: [400, 'invalid'],
  rate_limited: [429, 'rate_limited'],
  idempotency_conflict: [409, 'idempotency_conflict'],
  busy: [503, 'busy'],
  mode_mismatch: [503, 'service_unavailable'],
  server_config: [503, 'service_unavailable'],
  replay: [502, 'upstream_error'],
  write_unconfirmed: [502, 'upstream_error'],
  server_error: [502, 'upstream_error']
};

// ── Handler ──────────────────────────────────────────────────────────────────
export function createAppointmentHandler({
  env = process.env,
  fetchImpl = (...a) => fetch(...a),
  logger = console,
  now = () => Date.now(),
  upstreamTimeoutMs = UPSTREAM_TIMEOUT_MS
} = {}) {
  const localHits = new Map();

  function localRateLimited(client, t) {
    if (localHits.size > 5000) localHits.clear(); // bounded memory
    const e = localHits.get(client);
    if (!e || t - e.start > LOCAL_LIMIT.windowMs) {
      localHits.set(client, { start: t, count: 1 });
      return false;
    }
    e.count += 1;
    return e.count > LOCAL_LIMIT.max;
  }

  return async function handle(request) {
    const startedAt = Date.now();
    const done = (status, body, result, extraHeaders, logExtra) => {
      logger.info(JSON.stringify({ evt: 'kimaya_appointment_submit', result, status, ms: Date.now() - startedAt, ...logExtra }));
      return json(status, body, extraHeaders);
    };

    try {
      if (request.method !== 'POST') return done(405, { ok: false, error: 'method_not_allowed' }, 'method', { Allow: 'POST' });
      const originHost = sameOriginHost(request);
      if (!originHost) return done(403, { ok: false, error: 'forbidden' }, 'cross_origin');
      if (!/^application\/json(\s*;|$)/i.test(request.headers.get('content-type') || ''))
        return done(415, { ok: false, error: 'unsupported_media_type' }, 'content_type');

      const cfg = loadServerConfig(env);
      if (cfg.error) return done(503, { ok: false, error: 'service_unavailable' }, cfg.error);
      // Production writes only from the approved production domain(s), never
      // from a deployment-specific *.vercel.app URL.
      if (!cfg.hosts.has(originHost)) return done(503, { ok: false, error: 'service_unavailable' }, 'host_not_production');

      if (Number(request.headers.get('content-length') || 0) > MAX_BODY_BYTES) return done(413, { ok: false, error: 'too_large' }, 'too_large');
      const raw = await request.text();
      if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) return done(413, { ok: false, error: 'too_large' }, 'too_large');

      // Spam signals from the form: the hidden honeypot must be empty, and the
      // form must have been open for a human-plausible time.
      const hp = request.headers.get('x-form-hp');
      const elapsed = Number(request.headers.get('x-form-elapsed'));
      if (hp === null || hp !== '' || !Number.isFinite(elapsed) || elapsed < MIN_FILL_MS || elapsed > MAX_FILL_MS)
        return done(400, { ok: false, error: 'rejected' }, 'spam_signal');

      const idemKey = request.headers.get('idempotency-key') || '';
      if (!UUID.test(idemKey)) return done(400, { ok: false, error: 'bad_request' }, 'idempotency_key');

      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return done(400, { ok: false, error: 'bad_request' }, 'bad_json');
      }
      const shape = checkShape(body);
      if (shape) return done(400, { ok: false, error: 'invalid' }, 'shape_' + shape);

      const t = now();
      const result = validateAppointment(body, t);
      if (!result.valid) return done(400, { ok: false, error: 'invalid', fields: Object.keys(result.errors) }, 'validation');

      const client = hmac(cfg.secret, 'client|' + clientIp(request)).slice(0, 32);
      if (localRateLimited(client, t)) return done(429, { ok: false, error: 'rate_limited' }, 'local_rate_limited', { 'Retry-After': '600' });

      const enquiryJson = JSON.stringify(result.payload);
      const submissionId = 'KIM-' + base32(crypto.createHmac('sha256', cfg.secret).update('idem|' + idemKey.toLowerCase()).digest(), 16);
      const nonce = crypto.randomBytes(16).toString('hex');
      const sig = hmac(cfg.secret, [PROTOCOL, 'req', t, nonce, cfg.mode, submissionId, client, sha256(enquiryJson)].join('|'));
      const envelope = { v: 1, ts: t, nonce, mode: cfg.mode, submission_id: submissionId, client, enquiry_json: enquiryJson, sig };

      let data;
      try {
        data = await callAppsScript(cfg.url, envelope, fetchImpl, upstreamTimeoutMs);
      } catch (err) {
        const timedOut = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
        // Outcome unknown: the browser keeps the same Idempotency-Key, so a
        // retry can never create a second row.
        return done(
          timedOut ? 504 : 502,
          { ok: false, error: timedOut ? 'timeout' : 'upstream_error' },
          timedOut ? 'upstream_timeout' : err && /^upstream_/.test(err.message) ? err.message : 'upstream_network'
        );
      }

      const bad = verifyUpstream(cfg, data, nonce, now());
      if (bad) {
        const unavailable = bad === 'upstream_unauthorized' || bad === 'upstream_config' || bad === 'upstream_mode';
        return done(
          unavailable ? 503 : 502,
          { ok: false, error: unavailable ? 'service_unavailable' : 'upstream_error' },
          bad,
          undefined,
          bad === 'upstream_unauthorized' ? { key_id: secretKeyId(cfg.secret) } : undefined
        );
      }

      if (data.ok === true && (data.code === 'created' || data.code === 'replayed') && data.submission_id === submissionId) {
        return done(200, { ok: true, submission_id: submissionId }, data.code + (data.duplicate ? '_duplicate' : ''));
      }
      const [status, error] = UPSTREAM_ERRORS[data.code] || [502, 'upstream_error'];
      return done(status, { ok: false, error }, 'upstream_' + data.code, status === 429 ? { 'Retry-After': '600' } : undefined);
    } catch {
      // Never echo or log the request contents.
      return done(500, { ok: false, error: 'server_error' }, 'unhandled');
    }
  };
}
