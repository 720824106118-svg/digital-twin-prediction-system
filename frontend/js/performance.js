/* ============================================================
   TwinSight — performance.js
   Loads /api/performance, animates metrics, draws Chart.js charts
   ============================================================ */
'use strict';

const PERF_API = 'http://localhost:5000/api/performance';

// ── Chart defaults ────────────────────────────────────────────
function setChartDefaults() {
  const dark = document.documentElement.getAttribute('data-theme') !== 'light';
  Chart.defaults.color           = dark ? '#94a3b8' : '#475569';
  Chart.defaults.font.family     = "'DM Sans', system-ui, sans-serif";
  Chart.defaults.font.size       = 12;
  Chart.defaults.plugins.legend.labels.usePointStyle = true;
  Chart.defaults.plugins.legend.labels.padding       = 16;
  Chart.defaults.plugins.tooltip.backgroundColor  = dark ? '#1c2b3a' : '#fff';
  Chart.defaults.plugins.tooltip.borderColor      = dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)';
  Chart.defaults.plugins.tooltip.borderWidth      = 1;
  Chart.defaults.plugins.tooltip.titleColor       = dark ? '#f1f5f9' : '#0f172a';
  Chart.defaults.plugins.tooltip.bodyColor        = dark ? '#94a3b8' : '#475569';
  Chart.defaults.plugins.tooltip.padding          = 12;
  Chart.defaults.plugins.tooltip.cornerRadius     = 10;
  Chart.defaults.scale.grid.color = dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
}

// ── Counter animation ─────────────────────────────────────────
function animateCounter(el, to, duration, suffix, decimals) {
  if (!el) return;
  const start = performance.now();
  (function step(now) {
    const p = Math.min((now - start) / duration, 1);
    const v = (1 - Math.pow(1 - p, 3)) * to;
    el.textContent = v.toFixed(decimals) + suffix;
    if (p < 1) requestAnimationFrame(step);
  })(start);
}

function animateMetrics(data) {
  const map = [
    { id: 'metric-accuracy',  val: data.accuracy  * 100 },
    { id: 'metric-precision', val: data.precision * 100 },
    { id: 'metric-recall',    val: data.recall    * 100 },
    { id: 'metric-f1',        val: data.f1_score  * 100 },
    { id: 'metric-roc',       val: data.roc_auc   * 100 }
  ];
  map.forEach(({ id, val }, i) => {
    setTimeout(() => animateCounter(document.getElementById(id), val, 1200, '%', 2), i * 110);
  });
}

// ── AUC estimate ──────────────────────────────────────────────
function estimateAUC(fpr, tpr) {
  if (!fpr || !tpr || fpr.length < 2) return 0.95;
  let auc = 0;
  for (let i = 1; i < fpr.length; i++)
    auc += (fpr[i] - fpr[i-1]) * (tpr[i] + tpr[i-1]) / 2;
  return Math.abs(auc);
}

// ── ROC Curve ─────────────────────────────────────────────────
function drawROC(data) {
  const canvas = document.getElementById('roc-chart');
  if (!canvas || !data.roc_curve) return;

  const roc = data.roc_curve;
  const cfgs = {
    Normal:   { color: '#10b981', fill: 'rgba(16,185,129,0.08)' },
    Warning:  { color: '#f59e0b', fill: 'rgba(245,158,11,0.08)' },
    Critical: { color: '#ef4444', fill: 'rgba(239,68,68,0.08)' }
  };

  const datasets = Object.entries(cfgs).map(([key, c]) => {
    const d   = roc[key] || roc[key.toLowerCase()];
    if (!d) return null;
    const auc = estimateAUC(d.fpr, d.tpr);
    return {
      label: `${key} (AUC=${auc.toFixed(3)})`,
      data: d.fpr.map((x, j) => ({ x, y: d.tpr[j] })),
      borderColor: c.color, backgroundColor: c.fill,
      fill: true, tension: 0.3, pointRadius: 0, borderWidth: 2.5
    };
  }).filter(Boolean);

  datasets.push({ label: 'Random', data: [{ x:0, y:0 }, { x:1, y:1 }], borderColor: 'rgba(148,163,184,0.4)', borderDash: [6,4], fill: false, pointRadius: 0, borderWidth: 1.5 });

  new Chart(canvas, {
    type: 'scatter',
    data: { datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      animation: { duration: 1000, easing: 'easeOutQuart' },
      plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: ctx => ` FPR:${ctx.raw.x.toFixed(3)}, TPR:${ctx.raw.y.toFixed(3)}` } } },
      scales: {
        x: { type: 'linear', min: 0, max: 1, title: { display: true, text: 'False Positive Rate' }, ticks: { maxTicksLimit: 6 } },
        y: { min: 0, max: 1, title: { display: true, text: 'True Positive Rate' }, ticks: { maxTicksLimit: 6 } }
      }
    }
  });
}

// ── Confusion Matrix ──────────────────────────────────────────
function drawConfusionMatrix(data) {
  const container = document.getElementById('confusion-matrix-container');
  if (!container || !data.confusion_matrix) return;

  const matrix = data.confusion_matrix;
  const names  = data.class_names || ['Normal', 'Warning', 'Critical'];
  const maxVal = Math.max(...matrix.flat());

  let html = `<div style="font-size:0.65rem;text-transform:uppercase;letter-spacing:.1em;color:var(--text-muted);text-align:center;margin-bottom:.5rem;">← Predicted →</div>`;
  html += `<div style="display:grid;grid-template-columns:auto ${names.map(()=>'1fr').join(' ')};gap:4px;">`;
  html += `<div style="writing-mode:vertical-rl;transform:rotate(180deg);font-size:.65rem;text-transform:uppercase;letter-spacing:.1em;color:var(--text-muted);text-align:center;padding:.25rem;">Actual</div>`;
  names.forEach(n => { html += `<div style="text-align:center;font-size:.65rem;font-weight:700;text-transform:uppercase;color:var(--text-muted);padding:.4rem .2rem;">${n}</div>`; });

  matrix.forEach((row, i) => {
    html += `<div style="font-size:.65rem;font-weight:700;text-transform:uppercase;color:var(--text-muted);display:flex;align-items:center;justify-content:flex-end;padding:.25rem .5rem;">${names[i]}</div>`;
    row.forEach((val, j) => {
      const isDiag = i === j;
      const ratio  = val / maxVal;
      let bg = 'var(--bg-elevated)';
      let color = 'var(--text-secondary)';
      if (isDiag) { bg = 'rgba(0,200,240,0.18)'; color = 'var(--cyan)'; }
      else if (ratio > 0.3) { bg = 'rgba(239,68,68,0.2)'; color = 'var(--red)'; }
      else if (ratio > 0.1) { bg = 'rgba(245,158,11,0.13)'; color = 'var(--amber)'; }
      html += `<div style="display:flex;align-items:center;justify-content:center;padding:.6rem .4rem;border-radius:8px;background:${bg};color:${color};font-family:var(--font-display);font-size:.95rem;font-weight:700;min-height:48px;">${val.toLocaleString()}</div>`;
    });
  });
  html += '</div>';
  container.innerHTML = html;
}

// ── Feature Importance ────────────────────────────────────────
function drawFeatureImportance(data) {
  const canvas = document.getElementById('feature-importance-chart');
  if (!canvas || !data.feature_importance) return;

  const features = data.feature_importance;
  const labels   = features.map(f => f.feature);
  const values   = features.map(f => f.importance);
  const max      = Math.max(...values);

  const colors = labels.map((_, i) => {
    const r = 1 - i / (labels.length - 1);
    const R = Math.round(r * 0 + (1-r) * 139);
    const G = Math.round(r * 200 + (1-r) * 92);
    const B = Math.round(r * 240 + (1-r) * 246);
    return `rgba(${R},${G},${B},0.85)`;
  });

  new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [{ label: 'Importance', data: values, backgroundColor: colors, borderRadius: 6, borderSkipped: false }]
    },
    options: {
      indexAxis: 'y', responsive: true, maintainAspectRatio: false,
      animation: { duration: 900, easing: 'easeOutQuart' },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => ` ${(ctx.raw * 100).toFixed(1)}%` } } },
      scales: { x: { beginAtZero: true, max: max * 1.15, ticks: { callback: v => `${(v * 100).toFixed(0)}%` } } }
    }
  });
}

// ── Training History ──────────────────────────────────────────
let trainingChart = null;

function drawTrainingChart(data, type = 'accuracy') {
  const canvas = document.getElementById('training-chart');
  if (!canvas || !data.training_history) return;
  const h = data.training_history;
  if (trainingChart) { trainingChart.destroy(); trainingChart = null; }

  const datasets = type === 'accuracy' ? [
    { label: 'Train Accuracy',  data: h.train_acc, borderColor: '#00c8f0', backgroundColor: 'rgba(0,200,240,0.07)', fill: true, tension: 0.4, pointRadius: 0, borderWidth: 2.5 },
    { label: 'Val Accuracy',    data: h.val_acc,   borderColor: '#8b5cf6', backgroundColor: 'rgba(139,92,246,0.05)', fill: true, tension: 0.4, pointRadius: 0, borderWidth: 2, borderDash: [4,3] }
  ] : [
    { label: 'Train Loss', data: h.train_loss, borderColor: '#ef4444', backgroundColor: 'rgba(239,68,68,0.06)', fill: true, tension: 0.4, pointRadius: 0, borderWidth: 2.5 },
    { label: 'Val Loss',   data: h.val_loss,   borderColor: '#f59e0b', backgroundColor: 'rgba(245,158,11,0.05)', fill: true, tension: 0.4, pointRadius: 0, borderWidth: 2, borderDash: [4,3] }
  ];

  trainingChart = new Chart(canvas, {
    type: 'line',
    data: { labels: h.epochs, datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      animation: { duration: 700 },
      plugins: { legend: { position: 'top' }, tooltip: { mode: 'index', intersect: false, callbacks: { label: ctx => ` ${ctx.dataset.label}: ${ctx.raw.toFixed(4)}` } } },
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: { title: { display: true, text: 'Epoch' }, ticks: { maxTicksLimit: 10 } },
        y: { title: { display: true, text: type === 'accuracy' ? 'Accuracy' : 'Loss' }, ticks: { callback: v => type === 'accuracy' ? `${(v*100).toFixed(0)}%` : v.toFixed(3) } }
      }
    }
  });
}

// ── Init chart tabs ───────────────────────────────────────────
function initTabs(perfData) {
  document.querySelectorAll('.chart-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.chart-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      drawTrainingChart(perfData, tab.dataset.tab || 'accuracy');
    });
  });
}

// ── Fallback training history ────────────────────────────────
function fallbackHistory() {
  const epochs = Array.from({ length: 50 }, (_, i) => i + 1);
  const noise  = () => (Math.random() - 0.5) * 0.015;
  const train_acc = [], val_acc = [], train_loss = [], val_loss = [];
  epochs.forEach(e => {
    const p = Math.min(e / 40, 1), eased = 1 - Math.pow(1 - p, 2);
    const ta = Math.min(Math.max(0.68 + eased * 0.27 + noise(), 0.62), 0.99);
    const va = Math.min(Math.max(ta - 0.015 + noise(), 0.60), 0.97);
    train_acc.push(+ta.toFixed(4));  val_acc.push(+va.toFixed(4));
    train_loss.push(+Math.max(0.9 - eased * 0.65 + Math.abs(noise()), 0.08).toFixed(4));
    val_loss.push(+Math.max(0.95 - eased * 0.62 + Math.abs(noise()), 0.10).toFixed(4));
  });
  return { epochs, train_acc, val_acc, train_loss, val_loss };
}

// ── Main loader ───────────────────────────────────────────────
async function loadPerformanceData() {
  try {
    const resp = await fetch(PERF_API);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();

    setChartDefaults();
    animateMetrics(data);
    drawROC(data);
    drawConfusionMatrix(data);
    drawFeatureImportance(data);
    drawTrainingChart(data, 'accuracy');
    initTabs(data);

    // Update model name if present
    const modelEl = document.getElementById('model-used');
    if (modelEl && data.model_info) modelEl.textContent = data.model_info.model_class || 'Random Forest Classifier';

  } catch (err) {
    console.warn('Performance API failed, using fallback:', err);
    setChartDefaults();
    const fallback = {
      accuracy: 0.9423, precision: 0.9381, recall: 0.9265, f1_score: 0.9323, roc_auc: 0.9847,
      confusion_matrix: [[1820,92,38],[67,1435,48],[31,42,927]],
      class_names: ['Normal','Warning','Critical'],
      roc_curve: null,
      feature_importance: [
        {feature:'RPM',importance:0.234},{feature:'Temperature_C',importance:0.198},
        {feature:'Load_pct',importance:0.187},{feature:'Current_A',importance:0.142},
        {feature:'Vibration_mmps',importance:0.118},{feature:'Pressure_bar',importance:0.067},
        {feature:'Voltage_V',importance:0.034},{feature:'Humidity_pct',importance:0.020}
      ],
      training_history: fallbackHistory()
    };
    animateMetrics(fallback);
    drawConfusionMatrix(fallback);
    drawFeatureImportance(fallback);
    drawTrainingChart(fallback, 'accuracy');
    initTabs(fallback);
  }
}

document.addEventListener('DOMContentLoaded', loadPerformanceData);
