/* ── APPOINTMENT REQUEST VALIDATION ─────────────────────────────
   Shared by the browser (src/scripts/components/appointment-modal.js)
   and the server (server/appointment-api.js) so both apply exactly the
   same rules. The server always re-validates; apps-script/Code.gs
   re-checks again before anything is written.

   Pure ES module: no DOM and no Node APIs.
   ──────────────────────────────────────────────────────────────── */

// The two doctors offered by the existing <select id="apptDoctor">.
export const DOCTORS = Object.freeze(['Dr. Samhitha Alukur', 'Dr. Juhul Patel']);

// Exact JSON body accepted by POST /api/appointment.
export const REQUEST_FIELDS = Object.freeze(['doctor_name', 'name', 'phone', 'date', 'source_page']);

// The 32 site pages (must match build.rollupOptions.input in vite.config.js;
// tests/appointment-validation.test.js enforces this). Anything else is
// recorded as "unknown". Only the pathname is ever stored, never a query
// string (campaign parameters such as gclid/fbclid are not patient data).
export const SOURCE_PAGES = Object.freeze([
  '/',
  '/doctors/',
  '/fertility-help/infertility-assessment/',
  '/fertility-help/ivf-treatment/',
  '/fertility-help/icsi-treatment/',
  '/fertility-help/genetic-testing-pgt/',
  '/fertility-help/freezing-embryo-egg-or-sperm/',
  '/laparoscopy/hysterectomy/',
  '/laparoscopy/endometriosis/',
  '/laparoscopy/ovarian-cysts/',
  '/laparoscopy/uterine-fibroid/',
  '/laparoscopy/urogynecology/',
  '/laparoscopy/prolapse-uterus/',
  '/laparoscopy/urine-incontinence/',
  '/laparoscopy/pelvic-reconstruction/',
  '/laparoscopy/mullerian-anomalies/',
  '/laparoscopy/gynec-cancers/',
  '/hysteroscopy/polyp-removal/',
  '/hysteroscopy/submucous-fibroid-removal/',
  '/hysteroscopy/septum-removal/',
  '/hysteroscopy/ashermans-syndrome/',
  '/hysteroscopy/tcre/',
  '/cosmetic-gynecology-cg/laser-vaginal-rejuvenation/',
  '/cosmetic-gynecology-cg/electromagnetic-kegel-chair/',
  '/cosmetic-gynecology-cg/prp-labial-augmentation/',
  '/cosmetic-gynecology-cg/labioplasty/',
  '/cosmetic-gynecology-cg/hymenoplasty/',
  '/cosmetic-gynecology-cg/clitoral-hood-reduction/',
  '/cosmetic-gynecology-cg/o-shot-g-shot-treatment/',
  '/cosmetic-gynecology-cg/g-shot-treatment/',
  '/cosmetic-gynecology-cg/low-libido/',
  '/cosmetic-gynecology-cg/vaginismus/'
]);

export const LIMITS = Object.freeze({ nameMin: 2, nameMax: 100, maxDaysAhead: 365 });

const IST_OFFSET_MS = 330 * 60 * 1000; // India has no daylight saving time
// Letters of any script (incl. Telugu/Hindi), combining marks, spaces and . ' -
const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001F\u007F]/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Calendar date (YYYY-MM-DD) in Indian Standard Time for the given instant. */
export function istDate(nowMs, addDays = 0) {
  return new Date(nowMs + IST_OFFSET_MS + addDays * 86400000).toISOString().slice(0, 10);
}

/**
 * Normalises a phone number to E.164 (+<country><number>), or returns null.
 *
 * Accepted (spaces, hyphens, dots and brackets are ignored):
 * - Indian mobile: 10 digits starting 6–9, optionally prefixed 0, 91 or +91
 *   → +91XXXXXXXXXX
 * - Indian landline with STD code and trunk 0, e.g. 040 2345 6789
 *   → +914023456789 (with +91 the trunk 0 is omitted: +91 40 2345 6789)
 * - Any other country: written with + or 00 and the country code
 *   (8–15 digits in total), e.g. +44 20 7946 0958, 0044 20 7946 0958.
 * A 10-digit number that does not start 6–9 and has no prefix is ambiguous
 * (landline without its 0, or a foreign number without its country code) and
 * is rejected with a message asking for the prefix.
 */
export function normalizePhone(raw) {
  if (typeof raw !== 'string') return null;
  let s = raw.trim().replace(/[\s().-]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  if (s.startsWith('+')) {
    if (!/^\+\d+$/.test(s)) return null;
    if (s.startsWith('+91')) {
      const n = s.slice(3);
      return /^[1-9]\d{9}$/.test(n) ? '+91' + n : null;
    }
    return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
  }
  if (!/^\d+$/.test(s)) return null;
  if (s.length === 10 && /^[6-9]/.test(s)) return '+91' + s;
  if (s.length === 11 && /^0[1-9]/.test(s)) return '+91' + s.slice(1);
  if (s.length === 12 && /^91[1-9]/.test(s)) return '+91' + s.slice(2);
  return null;
}

/** Returns the path if it is one of the 32 site pages, otherwise "unknown". */
export function normalizeSourcePage(raw) {
  if (typeof raw !== 'string') return 'unknown';
  let p = raw.split('#')[0].split('?')[0];
  if (p === '/index.html') p = '/';
  else if (p.endsWith('/index.html')) p = p.slice(0, -'index.html'.length);
  else if (p && !p.endsWith('/')) p += '/';
  return SOURCE_PAGES.includes(p) ? p : 'unknown';
}

export const MESSAGES = Object.freeze({
  doctor: 'Please select one of the listed doctors.',
  nameMissing: 'Please enter your full name.',
  nameLength: 'Please enter your full name (2–100 characters).',
  nameChars: 'Your name can contain letters, spaces, dots, apostrophes and hyphens only.',
  phoneMissing: 'Please enter your phone number.',
  phoneInvalid:
    'Please enter a valid phone number: a 10-digit Indian mobile number, a landline with its STD code (e.g. 040 2345 6789), or an international number starting with + and the country code.',
  dateMissing: 'Please choose your preferred appointment date.',
  dateInvalid: 'Please choose a valid appointment date.',
  datePast: 'Please choose today or a future date (India Standard Time).',
  dateTooFar: 'Please choose a date within the next 12 months.'
});

/**
 * Validates and normalises an appointment request.
 * @param {Record<string, unknown>} input  doctor_name, name, phone, date, source_page
 * @param {number} nowMs                   current time (ms since epoch)
 * @returns {{valid: true, payload: Record<string,string>} | {valid: false, errors: Record<string,string>}}
 */
export function validateAppointment(input, nowMs) {
  const str = (v) => (typeof v === 'string' ? v : '');
  const errors = {};

  const doctor = str(input.doctor_name);
  if (!DOCTORS.includes(doctor)) errors.doctor_name = MESSAGES.doctor;

  const name = str(input.name).trim().replace(/\s+/g, ' ');
  if (!name) errors.name = MESSAGES.nameMissing;
  else if (name.length < LIMITS.nameMin || name.length > LIMITS.nameMax) errors.name = MESSAGES.nameLength;
  else if (CONTROL.test(name) || !NAME_RE.test(name)) errors.name = MESSAGES.nameChars;

  const phoneRaw = str(input.phone);
  const phone = phoneRaw.trim() ? normalizePhone(phoneRaw) : null;
  if (!phoneRaw.trim()) errors.phone = MESSAGES.phoneMissing;
  else if (!phone) errors.phone = MESSAGES.phoneInvalid;

  const date = str(input.date).trim();
  const m = DATE_RE.exec(date);
  if (!date) errors.date = MESSAGES.dateMissing;
  else if (!m || new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toISOString().slice(0, 10) !== date) errors.date = MESSAGES.dateInvalid;
  else if (date < istDate(nowMs)) errors.date = MESSAGES.datePast;
  else if (date > istDate(nowMs, LIMITS.maxDaysAhead)) errors.date = MESSAGES.dateTooFar;

  if (Object.keys(errors).length) return { valid: false, errors };
  return {
    valid: true,
    payload: { doctor_name: doctor, name, phone, date, source_page: normalizeSourcePage(input.source_page) }
  };
}
