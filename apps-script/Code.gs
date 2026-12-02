/**
 * ============================================================================
 *  Kimaya Hospital appointment request API — Google Apps Script (Code.gs)
 * ============================================================================
 *
 *  Called ONLY by the website server route POST /api/appointment (server to
 *  server). Browsers never call this web app directly and cannot choose the
 *  spreadsheet, the tab or the mode.
 *
 *  Spreadsheet: "Kimaya Hospital - Appointment Enquiries"
 *    Tab: Enquiries  (the only tab this script ever reads or writes)
 *    Row 1, A1:I1, exactly:
 *      Submission ID | Submitted At (IST) | Status | Doctor Name | Full Name |
 *      Phone Number | Preferred Date | Source Page | Duplicate Of
 *
 *  Script Properties (Project Settings › Script Properties):
 *    API_MODE        PRODUCTION  (anything else, or missing → nothing is written)
 *    API_SECRET      32+ random characters; same value as the website's
 *                    APPS_SCRIPT_API_SECRET. Must be unique to Kimaya.
 *    SPREADSHEET_ID  ID of "Kimaya Hospital - Appointment Enquiries"
 *
 *  Security model
 *  - Every request carries an HMAC-SHA256 signature (protocol tag
 *    "kimaya-appt-v1") over timestamp, one-time nonce, mode, submission ID,
 *    hashed client ID and the SHA-256 of the exact request JSON. Unsigned,
 *    stale (> 5 min) or replayed requests are rejected before anything is read
 *    or written.
 *  - Fails closed: wrong mode, properties, spreadsheet name or headers → no write.
 *  - Idempotency, rate limits, duplicate detection and the write all run under
 *    LockService, so concurrent requests cannot interleave.
 *  - Every cell is written as text with a leading apostrophe, so values starting
 *    with = + - @ never run as formulas, phone numbers stay text and dates are
 *    not converted.
 *  - Success is returned only after the row is written, flushed and read back.
 *    Responses are HMAC-signed so the website can verify them.
 *  - Logs contain result codes and timings only: no patient data, no secrets.
 */

var KIMAYA_APPT_ = (function () {
  var PROTOCOL = 'kimaya-appt-v1';
  var REQUIRED_MODE = 'PRODUCTION';
  var SPREADSHEET_NAME = 'Kimaya Hospital - Appointment Enquiries';
  var SHEET_NAME = 'Enquiries';
  var HEADERS = [
    'Submission ID', 'Submitted At (IST)', 'Status', 'Doctor Name', 'Full Name',
    'Phone Number', 'Preferred Date', 'Source Page', 'Duplicate Of'
  ];
  var COL = { id: 0, at: 1, status: 2, doctor: 3, name: 4, phone: 5, date: 6, source: 7, dupOf: 8 };
  var ENQUIRY_KEYS = ['doctor_name', 'name', 'phone', 'date', 'source_page'];
  var DOCTORS = ['Dr. Samhitha Alukur', 'Dr. Juhul Patel'];
  var TZ = 'Asia/Kolkata';
  var MAX_BODY_CHARS = 8192;
  var MAX_SKEW_MS = 5 * 60 * 1000;
  var MAX_DAYS_AHEAD = 366;          // website allows 365; one day of slack
  var NONCE_TTL_S = 900;             // > 2 x MAX_SKEW
  var IDEM_TTL_S = 21600;            // 6 h (CacheService maximum)
  var LOCK_WAIT_MS = 20000;
  var DUPLICATE_WINDOW_DAYS = 30;
  var DUPLICATE_SCAN_ROWS = 5000;
  // Persistent rate limits (CacheService is shared by all executions).
  var LIMITS = [
    { scope: 'client', windowS: 600, max: 5 },     // 5 per 10 min per client (hashed IP)
    { scope: 'client', windowS: 21600, max: 20 },  // 20 per 6 h per client
    { scope: 'phone', windowS: 21600, max: 3 },    // 3 per 6 h per phone number
    { scope: 'global', windowS: 600, max: 60 }     // circuit breaker: 60 per 10 min overall
  ];

  // ── Helpers ───────────────────────────────────────────────────────────────
  function out(obj) {
    return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
  }
  function hex(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) { var b = (bytes[i] + 256) % 256; s += (b < 16 ? '0' : '') + b.toString(16); }
    return s;
  }
  function hmac(secret, msg) { return hex(Utilities.computeHmacSha256Signature(msg, secret, Utilities.Charset.UTF_8)); }
  function sha256(msg) { return hex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, msg, Utilities.Charset.UTF_8)); }
  function safeEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
    var d = 0;
    for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
  }
  function str(v) { return typeof v === 'string' ? v.trim() : ''; }
  function log(code, startedAt, keyIdValue) {
    var entry = { evt: 'kimaya_appointment_api', code: code, ms: Date.now() - startedAt };
    if (keyIdValue) entry.key_id = keyIdValue;
    console.log(JSON.stringify(entry));
  }
  // Non-secret key ID; the website logs the same value on authentication
  // failures, so the two secrets can be compared without revealing either.
  function keyId(secret) { return hmac(secret, 'kid|' + PROTOCOL).slice(0, 8); }
  function ConfigError(code) { this.code = code; }

  function loadConfig() {
    var p = PropertiesService.getScriptProperties().getProperties();
    var mode = str(p.API_MODE).toUpperCase();
    if (mode !== REQUIRED_MODE) throw new ConfigError('config_api_mode');
    var secret = str(p.API_SECRET);
    if (secret.length < 32) throw new ConfigError('config_api_secret');
    var spreadsheetId = str(p.SPREADSHEET_ID);
    if (!/^[A-Za-z0-9_-]{20,}$/.test(spreadsheetId)) throw new ConfigError('config_spreadsheet_id');
    return { mode: mode, secret: secret, spreadsheetId: spreadsheetId };
  }

  function openSheet(cfg) {
    var ss = SpreadsheetApp.openById(cfg.spreadsheetId);
    // Guard against pointing at the wrong spreadsheet (e.g. another project's).
    if (ss.getName() !== SPREADSHEET_NAME) throw new ConfigError('spreadsheet_name');
    var sheet = ss.getSheetByName(SHEET_NAME);
    if (!sheet) throw new ConfigError('sheet_missing');
    if (sheet.getMaxColumns() < HEADERS.length) throw new ConfigError('sheet_headers');
    var row = sheet.getRange(1, 1, 1, HEADERS.length).getDisplayValues()[0];
    for (var i = 0; i < HEADERS.length; i++) {
      if (String(row[i]).trim() !== HEADERS[i]) throw new ConfigError('sheet_headers');
    }
    return sheet;
  }

  function istDate(ms) { return Utilities.formatDate(new Date(ms), TZ, 'yyyy-MM-dd'); }

  // Defence in depth: the website has already validated everything; this
  // re-checks structure and limits before anything is written.
  function validateEnquiry(a, nowMs) {
    if (!a || typeof a !== 'object' || Array.isArray(a)) return false;
    var keys = Object.keys(a);
    if (keys.length !== ENQUIRY_KEYS.length) return false;
    for (var k = 0; k < ENQUIRY_KEYS.length; k++) {
      if (!Object.prototype.hasOwnProperty.call(a, ENQUIRY_KEYS[k]) || typeof a[ENQUIRY_KEYS[k]] !== 'string') return false;
    }
    if (DOCTORS.indexOf(a.doctor_name) === -1) return false;
    if (a.name.length < 2 || a.name.length > 100 || a.name !== a.name.trim() ||
        /[\u0000-\u001F\u007F]/.test(a.name) || /[\d=+@<>"\\\/;:_*#$%&|~`^{}\[\]()!?,]/.test(a.name) ||
        /^[-.' ]/.test(a.name)) return false;
    if (!/^\+[1-9]\d{7,14}$/.test(a.phone)) return false;
    if (a.phone.indexOf('+91') === 0 && !/^\+91[1-9]\d{9}$/.test(a.phone)) return false;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(a.date);
    if (!m) return false;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (d.toISOString().slice(0, 10) !== a.date) return false;
    if (a.date < istDate(nowMs) || a.date > istDate(nowMs + MAX_DAYS_AHEAD * 86400000)) return false;
    if (a.source_page !== 'unknown' && !/^\/(?:[a-z0-9-]{1,60}\/){0,2}$/.test(a.source_page)) return false;
    return true;
  }

  // Leading apostrophe: stored and shown as plain text (formulas never execute,
  // numbers/dates never convert). Sheets does not display the apostrophe.
  function cell(v) { var s = String(v == null ? '' : v); return s === '' ? '' : "'" + s; }

  function findRowById(sheet, id) {
    var last = sheet.getLastRow();
    if (last < 2) return null;
    var hit = sheet.getRange(2, 1, last - 1, 1).createTextFinder(id).matchEntireCell(true).findNext();
    if (!hit) return null;
    var values = sheet.getRange(hit.getRow(), 1, 1, HEADERS.length).getDisplayValues()[0];
    return { row: hit.getRow(), status: String(values[COL.status]) };
  }

  function submittedAtMs(v) {
    if (v instanceof Date) return v.getTime();
    var m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(String(v).trim());
    return m ? new Date(m[1] + '-' + m[2] + '-' + m[3] + 'T' + m[4] + ':' + m[5] + ':' + m[6] + '+05:30').getTime() : NaN;
  }

  // Same phone number within the last 30 days → duplicate. The row is still
  // stored (nothing is lost) with Status "Duplicate" and the original
  // Submission ID in "Duplicate Of".
  function findDuplicate(sheet, enq, nowMs) {
    var last = sheet.getLastRow();
    if (last < 2) return '';
    var count = Math.min(DUPLICATE_SCAN_ROWS, last - 1);
    var rows = sheet.getRange(last - count + 1, 1, count, HEADERS.length).getDisplayValues();
    var cutoff = nowMs - DUPLICATE_WINDOW_DAYS * 86400000;
    for (var i = rows.length - 1; i >= 0; i--) {
      var r = rows[i];
      if (!(submittedAtMs(r[COL.at]) >= cutoff)) continue;
      if (String(r[COL.phone]) === enq.phone) return String(r[COL.dupOf]) || String(r[COL.id]);
    }
    return '';
  }

  function rateKeys(clientId, phone, nowMs) {
    var keys = [];
    for (var i = 0; i < LIMITS.length; i++) {
      var L = LIMITS[i];
      var who = L.scope === 'client' ? clientId : L.scope === 'phone' ? sha256('phone|' + phone).slice(0, 32) : 'all';
      keys.push({ key: 'rl:' + L.scope + ':' + L.windowS + ':' + who + ':' + Math.floor(nowMs / (L.windowS * 1000)), max: L.max, ttl: L.windowS });
    }
    return keys;
  }

  // ── Request handling ──────────────────────────────────────────────────────
  function handle(e) {
    var startedAt = Date.now();
    var cfg;
    try { cfg = loadConfig(); } catch (err) {
      log(err instanceof ConfigError ? err.code : 'config_error', startedAt);
      return out({ v: 1, ok: false, code: 'server_config' }); // unsigned: the caller fails closed
    }

    var nonce = null;
    function reply(ok, code, extra) {
      var r = { v: 1, ok: ok, code: code, submission_id: '', duplicate: false, replayed: false, mode: cfg.mode, nonce: nonce, ts: Date.now() };
      if (extra) for (var k in extra) r[k] = extra[k];
      r.sig = hmac(cfg.secret, [PROTOCOL, 'resp', r.nonce, r.ok, r.code, r.submission_id, r.duplicate, r.replayed, r.mode, r.ts].join('|'));
      log(code, startedAt);
      return out(r);
    }
    function reject(code) { log(code, startedAt, keyId(cfg.secret)); return out({ v: 1, ok: false, code: 'unauthorized' }); }

    try {
      // 1. Authenticate (nothing is read or written before this passes).
      var raw = e && e.postData && typeof e.postData.contents === 'string' ? e.postData.contents : '';
      if (!raw || raw.length > MAX_BODY_CHARS) return reject('bad_body');
      var env;
      try { env = JSON.parse(raw); } catch (x) { return reject('bad_json'); }
      if (!env || env.v !== 1 || typeof env.ts !== 'number' || typeof env.nonce !== 'string' || !/^[a-f0-9]{32}$/.test(env.nonce) ||
          typeof env.mode !== 'string' || typeof env.submission_id !== 'string' || !/^KIM-[A-Z2-7]{16}$/.test(env.submission_id) ||
          typeof env.client !== 'string' || !/^[a-f0-9]{32}$/.test(env.client) ||
          typeof env.enquiry_json !== 'string' || typeof env.sig !== 'string') return reject('bad_envelope');
      var expected = hmac(cfg.secret, [PROTOCOL, 'req', env.ts, env.nonce, env.mode, env.submission_id, env.client, sha256(env.enquiry_json)].join('|'));
      if (!safeEqual(expected, env.sig)) return reject('bad_signature');
      if (Math.abs(Date.now() - env.ts) > MAX_SKEW_MS) return reject('stale');
      nonce = env.nonce;

      // 2. Only PRODUCTION exists; the caller must agree.
      if (env.mode !== cfg.mode) return reply(false, 'mode_mismatch');

      var enq;
      try { enq = JSON.parse(env.enquiry_json); } catch (x) { return reply(false, 'invalid'); }
      if (!validateEnquiry(enq, Date.now())) return reply(false, 'invalid');

      // 3. Everything that touches shared state runs under the script lock.
      var lock = LockService.getScriptLock();
      if (!lock.tryLock(LOCK_WAIT_MS)) return reply(false, 'busy');
      try {
        var cache = CacheService.getScriptCache();
        // Replay protection: each nonce is accepted once.
        if (cache.get('nonce:' + nonce)) return reply(false, 'replay');
        cache.put('nonce:' + nonce, '1', NONCE_TTL_S);

        var sheet = openSheet(cfg); // verifies spreadsheet name and all 9 headers
        var nowMs = Date.now();
        var payloadHash = sha256(env.enquiry_json);

        // Idempotency: a retry of the same submission returns the original row.
        var existing = findRowById(sheet, env.submission_id);
        if (existing) {
          var prevHash = cache.get('idem:' + env.submission_id);
          if (prevHash && prevHash !== payloadHash) return reply(false, 'idempotency_conflict', { submission_id: env.submission_id });
          return reply(true, 'replayed', { submission_id: env.submission_id, duplicate: existing.status === 'Duplicate', replayed: true });
        }

        // Persistent rate limits.
        var limits = rateKeys(env.client, enq.phone, nowMs);
        for (var i = 0; i < limits.length; i++) {
          if (Number(cache.get(limits[i].key) || 0) >= limits[i].max) return reply(false, 'rate_limited');
        }

        var duplicateOf = findDuplicate(sheet, enq, nowMs);
        var status = duplicateOf ? 'Duplicate' : 'New';
        var row = [
          env.submission_id,
          Utilities.formatDate(new Date(nowMs), TZ, 'yyyy-MM-dd HH:mm:ss'),
          status,
          enq.doctor_name,
          enq.name,
          enq.phone,
          enq.date,
          enq.source_page,
          duplicateOf
        ].map(cell);
        sheet.appendRow(row);
        SpreadsheetApp.flush();

        // Success only after the row is confirmed in the sheet.
        if (!findRowById(sheet, env.submission_id)) return reply(false, 'write_unconfirmed');

        cache.put('idem:' + env.submission_id, payloadHash, IDEM_TTL_S);
        for (var j = 0; j < limits.length; j++) {
          cache.put(limits[j].key, String(Number(cache.get(limits[j].key) || 0) + 1), limits[j].ttl);
        }
        return reply(true, 'created', { submission_id: env.submission_id, duplicate: status === 'Duplicate' });
      } finally {
        lock.releaseLock();
      }
    } catch (err) {
      if (err instanceof ConfigError) return reply(false, 'server_config');
      return reply(false, 'server_error');
    }
  }

  // Run › verifyAppointmentApiSetup. READ-ONLY: writes nothing, sends nothing,
  // logs no secrets. Checks the Script Properties, the spreadsheet name, the
  // Enquiries tab and all nine headers, and prints a non-secret key ID.
  function verifySetup() {
    var cfg = loadConfig();
    var sheet = openSheet(cfg);
    var result = {
      ok: true, mode: cfg.mode, spreadsheet: SPREADSHEET_NAME, sheet: SHEET_NAME,
      headers: HEADERS.length, data_rows: Math.max(0, sheet.getLastRow() - 1), key_id: keyId(cfg.secret)
    };
    console.log(JSON.stringify({ evt: 'kimaya_appointment_api_setup_ok', mode: result.mode, sheet: result.sheet, headers: result.headers, key_id: result.key_id }));
    return result;
  }

  return { handle: handle, verifySetup: verifySetup };
})();

function doPost(e) {
  return KIMAYA_APPT_.handle(e);
}

// Visiting the /exec URL in a browser reveals nothing.
function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ ok: false, code: 'method_not_allowed' }))
    .setMimeType(ContentService.MimeType.JSON);
}

function verifyAppointmentApiSetup() {
  return KIMAYA_APPT_.verifySetup();
}
