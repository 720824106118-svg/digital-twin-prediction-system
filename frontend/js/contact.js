/* ============================================================
   TwinSight — contact.js
   Contact form validation, submission to /api/contact,
   and interactive FAQ accordion behavior.
   ============================================================ */

'use strict';

document.addEventListener('DOMContentLoaded', () => {
  initContactForm();
  initFAQAccordion();
});

/* ============================================================
   Contact Form Validation & Submission
   ============================================================ */
function initContactForm() {
  const form = document.getElementById('contact-form');
  const submitBtn = document.getElementById('contact-submit-btn');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const nameInput = document.getElementById('contact-name');
    const emailInput = document.getElementById('contact-email');
    const subjectInput = document.getElementById('contact-subject');
    const messageInput = document.getElementById('contact-message');

    let isValid = true;

    // Validate Name
    if (!nameInput.value.trim()) {
      showInputError(nameInput, 'contact-name-error', 'Please provide your full name.');
      isValid = false;
    } else {
      clearInputError(nameInput, 'contact-name-error');
    }

    // Validate Email
    const emailVal = emailInput.value.trim();
    if (!emailVal || !emailVal.includes('@') || !emailVal.split('@')[1].includes('.')) {
      showInputError(emailInput, 'contact-email-error', 'Please provide a valid email address.');
      isValid = false;
    } else {
      clearInputError(emailInput, 'contact-email-error');
    }

    // Validate Message
    if (!messageInput.value.trim() || messageInput.value.trim().length < 10) {
      showInputError(messageInput, 'contact-message-error', 'Message must be at least 10 characters long.');
      isValid = false;
    } else {
      clearInputError(messageInput, 'contact-message-error');
    }

    if (!isValid) return;

    // Loading State
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span class="btn-spinner mr-2"></span> Sending message...`;

    try {
      const apiEndpoint = `${window.location.origin.includes(':5000') ? '' : 'http://localhost:5000'}/api/contact`;
      const response = await fetch(apiEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: nameInput.value.trim(),
          email: emailVal,
          subject: subjectInput ? subjectInput.value.trim() : 'General Inquiry',
          message: messageInput.value.trim()
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to submit contact message');
      }

      // Success
      if (window.Toast) {
        Toast.success(data.message || 'Thank you! Your message has been sent successfully.');
      }
      form.reset();

    } catch (err) {
      console.error('Contact submission error:', err);
      if (window.Toast) {
        Toast.error(`Could not submit: ${err.message}. Check backend connection.`);
      }
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `<i class="fa-solid fa-paper-plane mr-2"></i> Send Message`;
    }
  });

  // Real-time error clearing on input
  ['contact-name', 'contact-email', 'contact-message'].forEach(id => {
    const el = document.getElementById(id);
    el?.addEventListener('input', () => {
      if (el.classList.contains('is-invalid')) {
        clearInputError(el, `${id}-error`);
      }
    });
  });
}

function showInputError(inputEl, errorId, msg) {
  inputEl.classList.add('is-invalid');
  const err = document.getElementById(errorId);
  if (err) {
    err.textContent = msg;
    err.classList.add('visible');
  }
}

function clearInputError(inputEl, errorId) {
  inputEl.classList.remove('is-invalid');
  inputEl.classList.add('is-valid');
  const err = document.getElementById(errorId);
  if (err) {
    err.textContent = '';
    err.classList.remove('visible');
  }
}

/* ============================================================
   Interactive FAQ Accordion
   ============================================================ */
function initFAQAccordion() {
  const faqItems = document.querySelectorAll('.faq-item');
  if (!faqItems.length) return;

  faqItems.forEach(item => {
    const trigger = item.querySelector('.faq-question');
    const answer = item.querySelector('.faq-answer');
    if (!trigger || !answer) return;

    trigger.addEventListener('click', () => {
      const isOpen = item.classList.contains('active');

      // Close all other items
      faqItems.forEach(other => {
        other.classList.remove('active');
        const ans = other.querySelector('.faq-answer');
        if (ans) ans.style.maxHeight = null;
        const trig = other.querySelector('.faq-question');
        if (trig) trig.setAttribute('aria-expanded', 'false');
      });

      // Toggle current
      if (!isOpen) {
        item.classList.add('active');
        trigger.setAttribute('aria-expanded', 'true');
        answer.style.maxHeight = answer.scrollHeight + 30 + 'px';
      }
    });
  });
}
