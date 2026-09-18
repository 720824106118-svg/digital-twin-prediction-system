/* ============================================================
   TwinSight — prediction.js
   Form validation, preset filling, API call, result render
   ============================================================ */
'use strict';

const PRESET_VALUES = {
  normal: {
    temperature: 52.5, vibration: 1.8, pressure: 5.2, humidity: 45.0,
    rpm: 1850, current: 7.4, voltage: 223.5, load: 42.0
  },
  warning: {
    temperature: 88.0, vibration: 6.2, pressure: 11.5, humidity: 72.0,
    rpm: 3200, current: 16.8, voltage: 208.0, load: 81.0
  },
  critical: {
    temperature: 115.5, vibration: 14.3, pressure: 14.8, humidity: 91.0,
    rpm: 4500, current: 24.6, voltage: 162.0, load: 96.5
  }
};

// ── Preset buttons ────────────────────────────────────────────
function fillPreset(name) {
  const vals = PRESET_VALUES[name];
  if (!vals) return;
  Object.entries(vals).forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (el) el.value = val;
  });
  clearAllErrors();
}

document.addEventListener('DOMContentLoaded', () => {
  ['normal', 'warning', 'critical'].forEach(name => {
    const btn = document.getElementById(`preset-${name}`);
    if (btn) btn.addEventListener('click', () => fillPreset(name));
  });
});

// ── Validation ────────────────────────────────────────────────
const FIELD_RANGES = {
  temperature: { min: -50, max: 500, label: 'Temperature' },
  vibration:   { min: 0,   max: 100, label: 'Vibration' },
  pressure:    { min: 0,   max: 200, label: 'Pressure' },
  humidity:    { min: 0,   max: 100, label: 'Humidity' },
  rpm:         { min: 0,   max: 10000, label: 'RPM' },
  current:     { min: 0,   max: 500, label: 'Current' },
  voltage:     { min: 0,   max: 1000, label: 'Voltage' },
  load:        { min: 0,   max: 100, label: 'Load' }
};

function validateField(id) {
  const input = document.getElementById(id);
  const errEl = document.getElementById(`${id}-error`);
  const range = FIELD_RANGES[id];
  if (!input || !range) return true;

  const val = input.value.trim();
  let msg = '';

  if (val === '') {
    msg = `${range.label} is required.`;
  } else {
    const num = parseFloat(val);
    if (isNaN(num)) msg = `${range.label} must be a number.`;
    else if (num < range.min || num > range.max) msg = `Valid range: ${range.min} – ${range.max}.`;
  }

  if (errEl) errEl.textContent = msg;
  input.classList.toggle('is-invalid', !!msg);
  input.classList.toggle('is-valid',   !msg && val !== '');
  return !msg;
}

function validateAll() {
  return Object.keys(FIELD_RANGES).map(id => validateField(id)).every(Boolean);
}

function clearAllErrors() {
  Object.keys(FIELD_RANGES).forEach(id => {
    const input = document.getElementById(id);
    const errEl = document.getElementById(`${id}-error`);
    if (input) { input.classList.remove('is-invalid', 'is-valid'); }
    if (errEl)  { errEl.textContent = ''; }
  });
}

function getInputValues() {
  const data = {};
  Object.keys(FIELD_RANGES).forEach(id => {
    const el = document.getElementById(id);
    data[id] = el ? parseFloat(el.value) : 0;
  });
  return data;
}

// ── DOM helpers ───────────────────────────────────────────────
function setText(id, text) { const el = document.getElementById(id); if (el) el.textContent = text; }
function setHTML(id, html) { const el = document.getElementById(id); if (el) el.innerHTML = html; }
function setClass(id, cls) { const el = document.getElementById(id); if (el) el.className = cls; }
function setStyle(id, prop, val) { const el = document.getElementById(id); if (el) el.style[prop] = val; }
function setAttr(id, attr, val) { const el = document.getElementById(id); if (el) el.setAttribute(attr, val); }

// ── Gauge animation ───────────────────────────────────────────
function animateGauge(confidence, riskLevel) {
  // SVG arc: d="M 20 105 A 80 80 0 0 1 180 105"  length ≈ 251.3 (π*r)
  // We use stroke-dasharray: 220 so full arc = 220 units
  const dashLen = 220;
  const fill    = dashLen - (confidence / 100) * dashLen;
  const fillEl  = document.querySelector('.gauge-fill');

  if (fillEl) {
    // Update colour class
    fillEl.className = `gauge-fill ${riskLevel}`;
    // Force reflow for re-animation
    fillEl.style.strokeDashoffset = dashLen;
    requestAnimationFrame(() => {
      setTimeout(() => { fillEl.style.strokeDashoffset = fill; }, 30);
    });
  }

  // Animate number
  const percentEl = document.querySelector('.gauge-percent');
  if (!percentEl) return;
  const start = performance.now();
  const target = confidence;
  const dur    = 1300;
  (function step(now) {
    const t = Math.min((now - start) / dur, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    percentEl.textContent = (eased * target).toFixed(1) + '%';
    if (t < 1) requestAnimationFrame(step);
  })(start);
}

// ── Probability bars ──────────────────────────────────────────
function animateProbBar(id, prob) {
  const el = document.getElementById(id);
  if (!el) return;
  el.style.width = '0%';
  requestAnimationFrame(() => {
    setTimeout(() => { el.style.width = (prob * 100).toFixed(1) + '%'; }, 80);
  });
}

// ── Render result ─────────────────────────────────────────────
const STATUS_CFG = {
  0: { cls: 'result-status-icon normal',   icon: 'fas fa-check-circle',       risk: 'low',    badgeCls: 'badge badge-success', badgeText: '🟢 Low Risk',    recTitle: '✅ Recommendation' },
  1: { cls: 'result-status-icon warning',  icon: 'fas fa-exclamation-triangle', risk: 'medium', badgeCls: 'badge badge-warning', badgeText: '🟡 Medium Risk', recTitle: '⚠️ Recommendation' },
  2: { cls: 'result-status-icon critical', icon: 'fas fa-times-circle',        risk: 'high',   badgeCls: 'badge badge-danger',  badgeText: '🔴 High Risk',   recTitle: '🚨 Urgent Action' }
};

function renderResult(data) {
  const code = data.prediction_code ?? 0;
  const cfg  = STATUS_CFG[code] || STATUS_CFG[0];
  const probs = data.probabilities || [0.33, 0.33, 0.34];

  // Status icon
  setClass('result-status-icon', cfg.cls);
  setHTML('result-status-icon', `<i class="${cfg.icon}"></i>`);

  // Label + badge
  setText('result-prediction-label', data.prediction || 'Unknown');
  setClass('result-risk-badge', cfg.badgeCls);
  setText('result-risk-badge', cfg.badgeText);

  // Gauge
  animateGauge(data.confidence || 0, cfg.risk);

  // Probability bars
  animateProbBar('prob-normal',   probs[0]);
  animateProbBar('prob-warning',  probs[1]);
  animateProbBar('prob-critical', probs[2]);
  setText('prob-normal-val',   (probs[0] * 100).toFixed(1) + '%');
  setText('prob-warning-val',  (probs[1] * 100).toFixed(1) + '%');
  setText('prob-critical-val', (probs[2] * 100).toFixed(1) + '%');

  // Recommendation
  const recBox = document.getElementById('result-recommendation-box');
  if (recBox) recBox.className = `recommendation-box ${cfg.risk} mb-3`;
  setText('result-recommendation-title', cfg.recTitle);
  setText('result-recommendation-text', data.recommendation || 'No recommendation available.');

  // Key factors
  const factors = data.key_factors || [];
  const listEl = document.getElementById('key-factors-list');
  if (listEl) {
    if (!factors.length) {
      listEl.innerHTML = `<li class="key-factor-item"><span class="factor-icon"><i class="fas fa-check"></i></span><span>All readings within nominal tolerances.</span></li>`;
    } else {
      listEl.innerHTML = factors.map(f =>
        `<li class="key-factor-item"><span class="factor-icon"><i class="fas fa-exclamation-circle"></i></span><span>${f}</span></li>`
      ).join('');
    }
  }

  // Timestamp
  setText('result-timestamp', `Analysis at ${new Date().toLocaleString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', day: 'numeric', month: 'short', year: 'numeric' })}`);

  // Show card
  const card = document.getElementById('result-card');
  if (card) {
    card.style.display = 'block';
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

// ── Submit handler ────────────────────────────────────────────
async function handleSubmit() {
  if (!validateAll()) {
    const first = document.querySelector('.form-input.is-invalid');
    if (first) { first.classList.add('shake'); setTimeout(() => first.classList.remove('shake'), 500); first.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    if (window.DT?.Toast) window.DT.Toast.error('Please fix the highlighted errors.');
    return;
  }

  const predictBtn = document.getElementById('predict-btn');
  if (predictBtn) {
    predictBtn.disabled = true;
    predictBtn.innerHTML = '<span class="btn-spinner"></span> Running ML Analysis...';
  }

  // Hide old result
  const resultCard = document.getElementById('result-card');
  if (resultCard) resultCard.style.display = 'none';

  try {
    const resp = await fetch('http://localhost:5000/api/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(getInputValues())
    });

    if (!resp.ok) {
      const err = await resp.json();
      throw new Error(err.error || `Server error ${resp.status}`);
    }

    const data = await resp.json();
    renderResult(data);

    const code = data.prediction_code ?? 0;
    if (window.DT?.Toast) {
      if (code === 0)      window.DT.Toast.success('Equipment is operating normally.');
      else if (code === 1) window.DT.Toast.warning('Warning detected — review recommendation.');
      else                 window.DT.Toast.error('Critical status detected — immediate action required!');
    }
  } catch (err) {
    console.error('Prediction error:', err);
    if (window.DT?.Toast) window.DT.Toast.error(`Prediction failed: ${err.message}`);
  } finally {
    if (predictBtn) {
      predictBtn.disabled = false;
      predictBtn.innerHTML = '<i class="fa-solid fa-brain"></i> Analyze Equipment Health';
    }
  }
}

// ── Init ──────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Live validation
  Object.keys(FIELD_RANGES).forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('blur',  () => validateField(id));
    el.addEventListener('input', () => { if (el.classList.contains('is-invalid')) validateField(id); });
  });

  // Form submit
  const form = document.getElementById('prediction-form');
  if (form) form.addEventListener('submit', e => { e.preventDefault(); handleSubmit(); });

  const predictBtn = document.getElementById('predict-btn');
  if (predictBtn) predictBtn.addEventListener('click', e => { e.preventDefault(); handleSubmit(); });

  // Reset
  const resetBtn = document.getElementById('reset-btn');
  if (resetBtn) resetBtn.addEventListener('click', () => {
    const form = document.getElementById('prediction-form');
    if (form) form.reset();
    clearAllErrors();
    const resultCard = document.getElementById('result-card');
    if (resultCard) resultCard.style.display = 'none';
    if (window.DT?.Toast) window.DT.Toast.info('Form reset.');
  });

  // New prediction button
  const newBtn = document.getElementById('new-prediction-btn');
  if (newBtn) newBtn.addEventListener('click', () => {
    const resultCard = document.getElementById('result-card');
    if (resultCard) resultCard.style.display = 'none';
    const form = document.getElementById('prediction-form');
    if (form) form.scrollIntoView({ behavior: 'smooth' });
  });

  // Print
  const printBtn = document.getElementById('print-report-btn');
  if (printBtn) printBtn.addEventListener('click', () => window.print());
});
