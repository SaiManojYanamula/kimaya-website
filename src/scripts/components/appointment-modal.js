/* ── APPOINTMENT BOOKING MODAL ──────────────────────────────── */
export function initApptModal() {
  var modal = document.getElementById('apptModal');
  var closeBtn = document.getElementById('apptModalClose');
  var triggers = document.querySelectorAll('.btn-appt-trigger');

  if (!modal) return;

  // Open Modal
  triggers.forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      modal.classList.add('open');
      document.body.style.overflow = 'hidden';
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

  // Set minimum selectable date to today
  var dateInput = document.getElementById('apptDate');
  if (dateInput) {
    var today = new Date();
    var yyyy = today.getFullYear();
    var mm = today.getMonth() + 1;
    var dd = today.getDate();
    if (mm < 10) mm = '0' + mm;
    if (dd < 10) dd = '0' + dd;
    var minDate = yyyy + '-' + mm + '-' + dd;
    dateInput.setAttribute('min', minDate);
  }

  // Form Submit
  var form = document.getElementById('apptForm');
  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();

      var nameInput = document.getElementById('apptName');
      var phoneInput = document.getElementById('apptPhone');
      var dateInput = document.getElementById('apptDate');

      if (!nameInput.value.trim() || !phoneInput.value.trim() || !dateInput.value.trim()) {
        alert('Please fill out all required fields.');
        return;
      }

      var phoneVal = phoneInput.value.trim();
      if (!/^\+?[\d\s\-]{7,15}$/.test(phoneVal)) {
        alert('Please enter a valid phone number.');
        return;
      }

      // No submission backend is connected (the previous vendor's Google
      // Apps Script endpoint was removed during the migration; a
      // hospital-owned integration is pending — see MIGRATION.md).
      // Nothing is sent and no success is claimed: the visitor is told the
      // truth and pointed to the phone line.
      alert('Online appointment requests are temporarily unavailable, and your request has NOT been sent.\n\nPlease call us on 9550001640 to book your appointment.');
    });
  }
}
