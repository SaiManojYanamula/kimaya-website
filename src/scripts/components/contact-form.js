/* ── FORM SUBMIT ──────────────────────────────────────────── */
// Not currently wired up to any page (no caller in main.js), kept
// as-is from the pre-restructure main.js.
export function handleFormSubmit(e) {
  e.preventDefault();

  var name = document.getElementById('name');
  var phone = document.getElementById('phone');
  var btn = e.target.querySelector('button[type="submit"]');
  var origTxt = btn.textContent;

  // Simple validation
  if (!name.value.trim() || !phone.value.trim()) {
    showFieldError(name.value.trim() ? phone : name, 'This field is required');
    return;
  }
  if (!/^\+?[\d\s\-]{7,15}$/.test(phone.value.trim())) {
    showFieldError(phone, 'Please enter a valid phone number');
    return;
  }

  // Submit feedback
  btn.textContent = 'Submitting…';
  btn.disabled = true;

  setTimeout(function () {
    btn.textContent = '✅ Request Sent!';
    btn.style.background = '#28a745';
    e.target.reset();
    setTimeout(function () {
      btn.textContent = origTxt;
      btn.disabled = false;
      btn.style.background = '';
    }, 3000);
  }, 1200);
}

export function showFieldError(field, msg) {
  field.style.borderColor = '#dc3545';
  field.focus();
  var existing = field.nextElementSibling;
  if (existing && existing.classList.contains('field-error')) return;
  var err = document.createElement('span');
  err.className = 'field-error';
  err.style.cssText = 'color:#dc3545;font-size:.78rem;display:block;margin-top:4px;';
  err.textContent = msg;
  field.parentNode.appendChild(err);
  setTimeout(function () {
    field.style.borderColor = '';
    if (err.parentNode) err.parentNode.removeChild(err);
  }, 3000);
}
