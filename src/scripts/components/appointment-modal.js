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
      var submitBtn = document.getElementById('apptSubmitBtn');
      var doctorSelect = document.getElementById('apptDoctor');
      var doctorName = doctorSelect ? doctorSelect.value : 'Dr. Samhitha Alukur';

      if (!nameInput.value.trim() || !phoneInput.value.trim() || !dateInput.value.trim()) {
        alert('Please fill out all required fields.');
        return;
      }

      var phoneVal = phoneInput.value.trim();
      if (!/^\+?[\d\s\-]{7,15}$/.test(phoneVal)) {
        alert('Please enter a valid phone number.');
        return;
      }

      var origTxt = submitBtn.innerHTML;
      submitBtn.innerHTML = '<span>Processing request...</span> <i class="fa-solid fa-spinner fa-spin button-icon"></i>';
      submitBtn.disabled = true;

      // ── Submit to Google Apps Script (GET via hidden iframe — no CORS issues) ──
      var APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbw54LyJrPltl3R_qMeoFcsYxJfwx4nkdHvbbVW5IPN8vjnb-SPC4kaO3_QAKd-j2uHB/exec';

      // Build query string with all form fields
      var params = new URLSearchParams();
      params.append('doctor_name', doctorName);
      params.append('name', nameInput.value.trim());
      params.append('phone', phoneVal);
      params.append('date', dateInput.value.trim());
      params.append('website', 'kimayahospitals.com');

      // Use hidden iframe GET request — bypasses all CORS and redirect issues
      var iframe = document.createElement('iframe');
      iframe.style.display = 'none';
      iframe.src = APPS_SCRIPT_URL + '?' + params.toString();
      document.body.appendChild(iframe);

      // Show success after GAS processes (fire-and-forget)
      setTimeout(function () {
        submitBtn.innerHTML = '<span>✅ Request Confirmed!</span>';
        submitBtn.style.background = '#28a745';
        submitBtn.style.borderColor = '#28a745';

        var successMessage = 'Appointment requested successfully!\n\nDoctor: ' + doctorName + '\nPatient: ' + nameInput.value.trim() + '\nPhone: ' + phoneVal + '\nDate: ' + dateInput.value.trim();

        setTimeout(function () {
          alert(successMessage);
          form.reset();
          submitBtn.innerHTML = origTxt;
          submitBtn.disabled = false;
          submitBtn.style.background = '';
          submitBtn.style.borderColor = '';
          closeModal();

          // Cleanup
          if (iframe.parentNode) document.body.removeChild(iframe);
        }, 800);
      }, 2000);
    });
  }
}
