import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  DOCTORS, SOURCE_PAGES, REQUEST_FIELDS, istDate, normalizePhone, normalizeSourcePage, validateAppointment, MESSAGES
} from '../src/scripts/shared/appointment-validation.js';

// 2026-12-03 18:40:00 UTC = 2026-12-04 00:10 IST
const NOW = Date.UTC(2026, 11, 3, 18, 40, 0);
const ok = (over = {}) => ({ doctor_name: 'Dr. Samhitha Alukur', name: 'Test Patient', phone: '9876543210', date: '2026-12-10', source_page: '/', ...over });

test('both existing doctor options are accepted; anything else is rejected', () => {
  assert.deepEqual([...DOCTORS], ['Dr. Samhitha Alukur', 'Dr. Juhul Patel']);
  for (const d of DOCTORS) assert.equal(validateAppointment(ok({ doctor_name: d }), NOW).valid, true);
  for (const d of ['', 'Dr. Someone Else', 'dr. samhitha alukur', 'Dr. Samhitha Alukur ', 'Dr. Juhul  Patel']) {
    const r = validateAppointment(ok({ doctor_name: d }), NOW);
    assert.equal(r.valid, false, d);
    assert.equal(r.errors.doctor_name, MESSAGES.doctor);
  }
});

test('the option values in footer.html match DOCTORS exactly', () => {
  const html = fs.readFileSync(new URL('../footer.html', import.meta.url), 'utf8');
  const values = [...html.matchAll(/<option value="([^"]+)">/g)].map((m) => m[1]);
  assert.deepEqual(values, [...DOCTORS]);
});

test('name: letters of any script, spaces, . \' - ; 2–100 chars; whitespace collapsed', () => {
  for (const n of ['Anitha Reddy', "D'Souza Mary-Ann", 'K. Lakshmi', 'సమీత అలుకుర్', 'अनीता शर्मा', 'José Núñez']) {
    const r = validateAppointment(ok({ name: n }), NOW);
    assert.equal(r.valid, true, n);
  }
  assert.equal(validateAppointment(ok({ name: '  Asha   Rani  ' }), NOW).payload.name, 'Asha Rani');
  assert.equal(validateAppointment(ok({ name: 'Asha\n\tRani' }), NOW).payload.name, 'Asha Rani'); // line breaks/tabs collapse to one space
  for (const n of ['', '   ', 'A', 'x'.repeat(101), 'Patient 123', '=HYPERLINK("http://x")', '+SUM(1)', '@cmd', '-1', '<script>', 'a\u0000b', 'a\u007Fb']) {
    assert.equal(validateAppointment(ok({ name: n }), NOW).valid, false, JSON.stringify(n));
  }
});

test('phone: Indian mobiles, landlines with STD code and international numbers are normalised to E.164', () => {
  const cases = {
    '9876543210': '+919876543210',
    '98765 43210': '+919876543210',
    '98765-43210': '+919876543210',
    '+91 98765 43210': '+919876543210',
    '+91-9876543210': '+919876543210',
    '919876543210': '+919876543210',
    '09876543210': '+919876543210',
    '(+91) 98765.43210': '+919876543210',
    '040 2345 6789': '+914023456789',       // Hyderabad landline
    '011-2345-6789': '+911123456789',       // Delhi landline
    '+91 40 2345 6789': '+914023456789',
    '9550001640': '+919550001640',          // the hospital's own number
    '+44 20 7946 0958': '+442079460958',    // UK
    '0044 20 7946 0958': '+442079460958',
    '+1 (212) 555-0100': '+12125550100',    // USA
    '+971 50 123 4567': '+971501234567',    // UAE
    '+65 6123 4567': '+6561234567'          // Singapore (8-digit national number)
  };
  for (const [input, expected] of Object.entries(cases)) assert.equal(normalizePhone(input), expected, input);
});

test('phone: invalid or ambiguous numbers are rejected', () => {
  for (const p of ['', 'abc', '123', '1234567', '12345678901234567890', '+91 12345', '+91 0987654321', '+0 123456789', '5123456789', '2125550100', '+91 98765 4321a', '98765 4321', '++919876543210', '+', '0']) {
    assert.equal(normalizePhone(p), null, p);
    if (p.trim()) assert.equal(validateAppointment(ok({ phone: p }), NOW).errors.phone, MESSAGES.phoneInvalid, p);
  }
  assert.equal(validateAppointment(ok({ phone: '  ' }), NOW).errors.phone, MESSAGES.phoneMissing);
});

test('date: today (IST) through 365 days ahead; past dates use India Standard Time', () => {
  assert.equal(istDate(NOW), '2026-12-04'); // already the 4th in India, still the 3rd in UTC
  assert.equal(validateAppointment(ok({ date: '2026-12-04' }), NOW).valid, true);  // today IST
  assert.equal(validateAppointment(ok({ date: '2026-12-03' }), NOW).errors.date, MESSAGES.datePast); // "today" in UTC, yesterday in IST
  assert.equal(validateAppointment(ok({ date: '2025-01-01' }), NOW).errors.date, MESSAGES.datePast);
  assert.equal(validateAppointment(ok({ date: istDate(NOW, 365) }), NOW).valid, true);
  assert.equal(validateAppointment(ok({ date: istDate(NOW, 366) }), NOW).errors.date, MESSAGES.dateTooFar);
  for (const d of ['2027-02-30', '2026-13-01', '04-12-2026', '2026-12-4', '20261210', 'tomorrow', '2026-12-10T10:00']) {
    assert.equal(validateAppointment(ok({ date: d }), NOW).errors.date, MESSAGES.dateInvalid, d);
  }
  assert.equal(validateAppointment(ok({ date: '' }), NOW).errors.date, MESSAGES.dateMissing);
  // IST midnight boundary: 18:29:59 UTC is still the 3rd in India.
  assert.equal(istDate(Date.UTC(2026, 11, 3, 18, 29, 59)), '2026-12-03');
  assert.equal(istDate(Date.UTC(2026, 11, 3, 18, 30, 0)), '2026-12-04');
});

test('source page: only the 32 site paths are kept; query strings and unknown paths are dropped', () => {
  assert.equal(SOURCE_PAGES.length, 32);
  assert.equal(new Set(SOURCE_PAGES).size, 32);
  assert.equal(normalizeSourcePage('/laparoscopy/hysterectomy/'), '/laparoscopy/hysterectomy/');
  assert.equal(normalizeSourcePage('/laparoscopy/hysterectomy'), '/laparoscopy/hysterectomy/');
  assert.equal(normalizeSourcePage('/laparoscopy/hysterectomy/index.html'), '/laparoscopy/hysterectomy/');
  assert.equal(normalizeSourcePage('/index.html'), '/');
  assert.equal(normalizeSourcePage('/doctors/?utm_source=x&gclid=y#top'), '/doctors/');
  for (const p of ['', '/about-us/', '/../etc/passwd', 'https://evil.example/', '=HYPERLINK("x")', '/Doctors/', null, 42]) {
    assert.equal(normalizeSourcePage(p), 'unknown', String(p));
  }
  assert.equal(validateAppointment(ok({ source_page: '/nope/' }), NOW).payload.source_page, 'unknown');
});

test('SOURCE_PAGES matches the 32 build entries in vite.config.js exactly', () => {
  const cfg = fs.readFileSync(new URL('../vite.config.js', import.meta.url), 'utf8');
  const entries = [...cfg.matchAll(/resolve\(__dirname, '([^']*index\.html)'\)/g)].map((m) => '/' + m[1].replace(/index\.html$/, ''));
  assert.equal(entries.length, 32);
  assert.deepEqual([...entries].sort(), [...SOURCE_PAGES].sort());
});

test('a valid request is normalised; the request field list is exactly the five expected keys', () => {
  assert.deepEqual([...REQUEST_FIELDS], ['doctor_name', 'name', 'phone', 'date', 'source_page']);
  const r = validateAppointment(ok({ doctor_name: 'Dr. Juhul Patel', name: ' Ravi  Kumar ', phone: '+91 98765-43210', source_page: '/hysteroscopy/tcre/?x=1' }), NOW);
  assert.deepEqual(r, { valid: true, payload: { doctor_name: 'Dr. Juhul Patel', name: 'Ravi Kumar', phone: '+919876543210', date: '2026-12-10', source_page: '/hysteroscopy/tcre/' } });
});
