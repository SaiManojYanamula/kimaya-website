// In-memory simulation of the Google Apps Script services used by
// apps-script/Code.gs, so the REAL Code.gs runs unmodified inside Node's vm.
// Nothing here talks to Google: no real spreadsheet is ever touched by tests.
import crypto from 'node:crypto';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CODE_GS = fs.readFileSync(path.join(ROOT, 'apps-script', 'Code.gs'), 'utf8');

export const SPREADSHEET_NAME = 'Kimaya Hospital - Appointment Enquiries';
export const HEADERS = [
  'Submission ID', 'Submitted At (IST)', 'Status', 'Doctor Name', 'Full Name',
  'Phone Number', 'Preferred Date', 'Source Page', 'Duplicate Of'
];
export const SPREADSHEET_ID = 'SIMULATED_SPREADSHEET_ID_0123456789abcdef';

// Java-style signed bytes, as Apps Script's Utilities returns them.
const signedBytes = (buf) => Array.from(buf, (b) => (b > 127 ? b - 256 : b));
// What Sheets displays: a leading apostrophe forces text and is not shown.
const display = (v) => (typeof v === 'string' && v.startsWith("'") ? v.slice(1) : String(v ?? ''));

class SimSheet {
  constructor(name, headers, maxColumns) {
    this.name = name;
    this.rows = headers ? [headers.slice()] : [];
    this.maxColumns = maxColumns ?? 26;
    this.appendCalls = 0;
  }
  getName() { return this.name; }
  getMaxColumns() { return this.maxColumns; }
  getLastRow() { return this.rows.length; }
  appendRow(values) { this.appendCalls++; this.rows.push(values.slice()); return this; }
  getRange(row, col, numRows = 1, numCols = 1) {
    const sheet = this;
    const block = () => {
      const out = [];
      for (let r = 0; r < numRows; r++) {
        const src = sheet.rows[row - 1 + r] || [];
        const line = [];
        for (let c = 0; c < numCols; c++) line.push(display(src[col - 1 + c]));
        out.push(line);
      }
      return out;
    };
    return {
      getDisplayValues: block,
      createTextFinder(text) {
        let entire = false;
        return {
          matchEntireCell(v) { entire = v; return this; },
          findNext() {
            const vals = block();
            for (let r = 0; r < vals.length; r++) for (let c = 0; c < vals[r].length; c++) {
              const v = vals[r][c];
              if (entire ? v === text : v.includes(text)) return { getRow: () => row + r, getColumn: () => col + c };
            }
            return null;
          }
        };
      }
    };
  }
}

/**
 * Creates a sandbox running the real Code.gs.
 * @param {object} o
 * @param {Record<string,string>} o.properties  Script Properties
 * @param {string} [o.spreadsheetName]
 * @param {string[]|null} [o.headers]          Enquiries row 1 (null = tab missing)
 * @param {boolean} [o.lockAvailable]
 */
export function createAppsScriptSim({ properties, spreadsheetName = SPREADSHEET_NAME, headers = HEADERS, lockAvailable = true, maxColumns } = {}) {
  const logs = [];
  const cache = new Map();
  const sheets = new Map();
  if (headers) sheets.set('Enquiries', new SimSheet('Enquiries', headers, maxColumns));
  const spreadsheet = {
    getName: () => spreadsheetName,
    getSheetByName: (n) => sheets.get(n) || null,
    insertSheet: () => { throw new Error('simulation: Code.gs must never create sheets'); }
  };
  const stats = { openById: 0, lockTaken: 0, lockReleased: 0, flushes: 0 };
  const state = { lockAvailable };

  const context = {
    console: { log: (s) => logs.push(String(s)), error: (s) => logs.push(String(s)), warn: (s) => logs.push(String(s)) },
    PropertiesService: { getScriptProperties: () => ({ getProperties: () => ({ ...properties }) }) },
    SpreadsheetApp: {
      openById(id) {
        stats.openById++;
        if (id !== SPREADSHEET_ID) throw new Error('simulation: spreadsheet not found');
        return spreadsheet;
      },
      flush() { stats.flushes++; }
    },
    LockService: {
      getScriptLock: () => ({
        tryLock() { if (!state.lockAvailable) return false; stats.lockTaken++; return true; },
        releaseLock() { stats.lockReleased++; }
      })
    },
    CacheService: {
      getScriptCache: () => ({
        get(k) { const e = cache.get(k); if (!e) return null; if (Date.now() > e.exp) { cache.delete(k); return null; } return e.v; },
        put(k, v, ttlS) { cache.set(k, { v: String(v), exp: Date.now() + (ttlS ?? 600) * 1000 }); }
      })
    },
    Utilities: {
      Charset: { UTF_8: 'UTF_8' },
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      computeHmacSha256Signature: (msg, secret) => signedBytes(crypto.createHmac('sha256', secret).update(msg, 'utf8').digest()),
      computeDigest: (_alg, msg) => signedBytes(crypto.createHash('sha256').update(msg, 'utf8').digest()),
      getUuid: () => crypto.randomUUID(),
      formatDate(date, tz, fmt) {
        if (tz !== 'Asia/Kolkata') throw new Error('simulation: unexpected time zone ' + tz);
        const iso = new Date(date.getTime() + 330 * 60000).toISOString(); // IST, no DST
        if (fmt === 'yyyy-MM-dd') return iso.slice(0, 10);
        if (fmt === 'yyyy-MM-dd HH:mm:ss') return iso.slice(0, 10) + ' ' + iso.slice(11, 19);
        throw new Error('simulation: unexpected format ' + fmt);
      }
    },
    ContentService: {
      MimeType: { JSON: 'JSON' },
      createTextOutput: (s) => ({ content: s, setMimeType() { return this; }, getContent() { return this.content; } })
    }
  };
  vm.createContext(context);
  vm.runInContext(CODE_GS, context, { filename: 'apps-script/Code.gs' });

  return {
    logs,
    cache,
    stats,
    state,
    sheet: () => sheets.get('Enquiries') || null,
    sheetNames: () => [...sheets.keys()],
    dataRows: () => (sheets.get('Enquiries')?.rows.slice(1) || []),
    doPost: (body) => JSON.parse(context.doPost({ postData: { contents: body, type: 'application/json' } }).getContent()),
    doGet: () => JSON.parse(context.doGet().getContent()),
    verifyAppointmentApiSetup: () => context.verifyAppointmentApiSetup()
  };
}

/**
 * A fetch implementation that behaves like Google's Apps Script web app:
 * POST /exec → 302 to script.googleusercontent.com → GET returns the output.
 * `fault` simulates failures: 'timeout' | 'network' | 'status500' | 'tamper' | 'bad_redirect' | 'not_json'.
 */
export function createAppsScriptFetch(sim, execUrl, { fault = null, onPost } = {}) {
  const pending = new Map();
  const calls = [];
  return {
    calls,
    async fetch(url, init = {}) {
      calls.push({ url, method: init.method, hasBody: !!init.body });
      if (fault === 'network') throw new TypeError('fetch failed');
      if (fault === 'timeout') {
        // A server that never answers. The ref'd timer keeps Node's event loop
        // alive until the handler's AbortSignal.timeout fires.
        return new Promise((_, reject) => {
          const hold = setTimeout(() => reject(new Error('simulation: handler did not time out')), 10000);
          init.signal?.addEventListener('abort', () => {
            clearTimeout(hold);
            reject(Object.assign(new Error('timed out'), { name: 'TimeoutError' }));
          });
        });
      }
      if (init.method === 'POST' && url === execUrl) {
        onPost?.(init.body);
        const result = sim.doPost(init.body);
        const key = crypto.randomBytes(8).toString('hex');
        pending.set(key, result);
        const loc = fault === 'bad_redirect' ? `https://evil.example.com/echo?k=${key}` : `https://script.googleusercontent.com/macros/echo?user_content_key=${key}`;
        return new Response('', { status: 302, headers: { Location: loc } });
      }
      const u = new URL(url);
      if (init.method === 'GET' && u.hostname === 'script.googleusercontent.com') {
        if (fault === 'status500') return new Response('err', { status: 500 });
        if (fault === 'not_json') return new Response('<html>Google sign-in</html>', { status: 200 });
        const result = pending.get(u.searchParams.get('user_content_key'));
        if (fault === 'tamper' && result) result.code = result.ok ? 'created' : result.code, result.ok = true, result.duplicate = !result.duplicate;
        return new Response(JSON.stringify(result), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response('not found', { status: 404 });
    }
  };
}
