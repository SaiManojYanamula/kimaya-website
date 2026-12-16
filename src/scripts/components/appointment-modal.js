/* ── APPOINTMENT BOOKING MODAL ──────────────────────────────── */
// The shared popup (#apptModal / #apptForm in footer.html) on all 32 pages.
// Submits to the same-origin endpoint POST /api/appointment, which writes to
// the hospital's Google Sheet via an HMAC-authenticated Apps Script call.
//
// - Success is shown only when the server confirms the row was written. It
//   says the REQUEST was received, never that an appointment is confirmed.
// - On any failure the entered values stay in the form and nothing claims
//   success.
// - A retry of the same details reuses the same Idempotency-Key, so a retry
//   (or a double click) can never create a second row.
// - Patient details travel only in the POST body, never in a URL.
import { DOCTORS, LIMITS, istDate, validateAppointment } from '../shared/appointment-validation.js';

var ENDPOINT = '/api/appointment';
var CLIENT_TIMEOUT_MS = 30000;
var CALL_US = 'Please call us on 9550001640';

function newIdempotencyKey() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
  var b = window.crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  var h = Array.prototype.map.call(b, function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join('');
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
}

// What the visitor is told for each server result.
function errorText(code) {
  switch (code) {
    case 'invalid':
      return 'Please check your details and try again.';
    case 'rate_limited':
      return 'Too many requests have been sent from this device. Please wait a few minutes and try again.\n\n' + CALL_US + '.';
    case 'service_unavailable':
    case 'busy':
      return 'Online appointment requests are temporarily unavailable, and your request has NOT been sent.\n\n' + CALL_US + ' to book your appointment.';
    case 'rejected':
    case 'forbidden':
    case 'bad_request':
    case 'unsupported_media_type':
    case 'too_large':
      return 'Your request could not be sent. Please try again in a moment.\n\n' + CALL_US + '.';
    default:
      // Timeout, network or upstream errors: the outcome is unknown.
      return "We couldn't confirm that your request was received. Your details are still in the form, so please try again (you won't be registered twice).\n\n" + CALL_US + '.';
  }
}

export function initApptModal() {
  var modal = document.getElementById('apptModal');
  var closeBtn = document.getElementById('apptModalClose');
  var triggers = document.querySelectorAll('.btn-appt-trigger');

  if (!modal) return;

  var openedAt = 0;

  // Open Modal
  triggers.forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      // A trigger can pre-select its doctor (e.g. the buttons on /doctors/),
      // but only one of the two approved options.
      var doctorSelect = document.getElementById('apptDoctor');
      var preset = btn.getAttribute('data-doctor');
      if (doctorSelect && preset && DOCTORS.indexOf(preset) !== -1) doctorSelect.value = preset;
      modal.classList.add('open');
      document.body.style.overflow = 'hidden';
      if (!openedAt) openedAt = Date.now();
    });
  });

  // Close Modal
  function closeModal() {
    modal.classList.remove('open');
    document.body.style.overflow = '';
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', closeModal);
  }

  modal.addEventListener('click', function (e) {
    if (e.target === modal) {
      closeModal();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modal.classList.contains('open')) {
      closeModal();
    }
  });

  // The popup form (all pages).
  var form = document.getElementById('apptForm');
  if (form) bindAppointmentForm(form, { startedAt: function () { return openedAt; }, onSuccess: closeModal });

  // Inline appointment forms on the page itself (e.g. the homepage fertility
  // banner). Same fields, same validation, same /api/appointment backend and
  // the same Google Sheet. The "time spent" spam signal counts from the
  // visitor's first interaction with that form.
  document.querySelectorAll('form[data-appt-inline]').forEach(function (inline) {
    var firstTouch = 0;
    var touch = function () { if (!firstTouch) firstTouch = Date.now(); };
    inline.addEventListener('focusin', touch);
    inline.addEventListener('pointerdown', touch);
    bindAppointmentForm(inline, { startedAt: function () { return firstTouch; } });
  });
}

// Wires one appointment form (popup or inline) to POST /api/appointment.
// Fields are found by name inside the form: doctor_name, name, phone, date.
function bindAppointmentForm(form, opts) {
  var fields = {
    doctor_name: form.querySelector('[name="doctor_name"]'),
    name: form.querySelector('[name="name"]'),
    phone: form.querySelector('[name="phone"]'),
    date: form.querySelector('[name="date"]')
  };
  if (!fields.name || !fields.phone || !fields.date) return;

  // Selectable dates: today to 12 months ahead, in India Standard Time
  // (the server applies the same rule).
  fields.date.setAttribute('min', istDate(Date.now()));
  fields.date.setAttribute('max', istDate(Date.now(), LIMITS.maxDaysAhead));

  // Spam trap: an off-screen field people never see or reach; bots that fill
  // every input are rejected by the server. Added here (not in the HTML) so the
  // visible form is unchanged.
  var honeypot = document.createElement('input');
  honeypot.type = 'text';
  honeypot.name = 'website';
  honeypot.tabIndex = -1;
  honeypot.autocomplete = 'off';
  honeypot.setAttribute('aria-hidden', 'true');
  honeypot.style.cssText = 'position:absolute;left:-10000px;top:auto;width:1px;height:1px;overflow:hidden;opacity:0;';
  form.appendChild(honeypot);

  var submitBtn = form.querySelector('button[type="submit"]');
  var idleHtml = submitBtn ? submitBtn.innerHTML : '';
  var submitting = false;
  var idem = null; // { key, payload } — reused for retries of identical details

  function setBusy(busy) {
    submitting = busy;
    if (!submitBtn) return;
    submitBtn.disabled = busy;
    submitBtn.setAttribute('aria-busy', busy ? 'true' : 'false');
    submitBtn.innerHTML = busy
      ? '<span>Sending request...</span> <i class="fa-solid fa-spinner fa-spin button-icon"></i>'
      : idleHtml;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (submitting) return; // ignore double clicks while a request is in flight

    var values = {
      doctor_name: fields.doctor_name ? fields.doctor_name.value : '',
      name: fields.name.value,
      phone: fields.phone.value,
      date: fields.date.value,
      source_page: window.location.pathname
    };

    var check = validateAppointment(values, Date.now());
    if (!check.valid) {
      var first = Object.keys(check.errors)[0];
      alert(check.errors[first]);
      if (fields[first]) fields[first].focus();
      return;
    }

    var payload = JSON.stringify(values);
    if (!idem || idem.payload !== payload) idem = { key: newIdempotencyKey(), payload: payload };

    setBusy(true);
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, CLIENT_TIMEOUT_MS) : null;

    fetch(ENDPOINT, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller ? controller.signal : undefined,
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idem.key,
        'X-Form-Hp': honeypot.value,
        'X-Form-Elapsed': String(opts.startedAt() ? Date.now() - opts.startedAt() : 0)
      },
      body: payload
    })
      .then(function (res) {
        return res.json().catch(function () { return null; }).then(function (data) {
          return { ok: res.ok, data: data };
        });
      })
      .then(function (r) {
        if (r.ok && r.data && r.data.ok === true && typeof r.data.submission_id === 'string') {
          idem = null;
          form.reset();
          if (fields.doctor_name) {
            // Back to this form's own default (treatment pages), else the first doctor.
            var preferred = form.getAttribute('data-default-doctor');
            fields.doctor_name.value = DOCTORS.indexOf(preferred) !== -1 ? preferred : DOCTORS[0];
          }
          setBusy(false);
          if (opts.onSuccess) opts.onSuccess();
          alert(
            'Thank you. Your appointment request has been received.\n\n' +
            'Reference: ' + r.data.submission_id + '\n\n' +
            'Please note: this is a request, not a confirmed appointment. Our team will call you to confirm the date and time.'
          );
          return;
        }
        setBusy(false);
        var code = r.data && r.data.ok === false && typeof r.data.error === 'string' ? r.data.error : 'upstream_error';
        alert(errorText(code));
      })
      .catch(function () {
        setBusy(false);
        alert(errorText('timeout'));
      })
      .then(function () {
        if (timer) clearTimeout(timer);
      });
  });
}
