/* ============================================================
   TwinSight — dataset.js
   Dataset explorer: KPIs, distributions, statistics table,
   search, filtering, pagination, and CSV export.
   ============================================================ */

'use strict';

let datasetCache = null;
let filteredRecords = [];
let currentPage = 1;
const PAGE_SIZE = 10;
let distChartInstances = {};

/* ============================================================
   Number Counter Animation
   ============================================================ */
function animateCounter(el, target, duration = 1200, suffix = '') {
  if (!el) return;
  const start = performance.now();
  const step = (now) => {
    const elapsed = now - start;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    const val = Math.round(eased * target);
    el.textContent = `${val.toLocaleString()}${suffix}`;
    if (progress < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ============================================================
   Fetch & Initialize Dataset
   ============================================================ */
async function loadDataset() {
  const apiEndpoint = `${window.location.origin.includes(':5000') ? '' : 'http://localhost:5000'}/api/dataset`;
  try {
    const response = await fetch(apiEndpoint);
    if (!response.ok) throw new Error(`HTTP error ${response.status}`);
    const raw = await response.json();
    const data = raw.data || raw;
    datasetCache = data;

    renderKPIs(data);
    renderClassDistChart(data.class_distribution);
    renderSensorDistributionCharts(data.numeric_stats);
    renderSensorStatsTable(data);
    initSampleTable(data.sample_data);

  } catch (err) {
    console.error('Failed to load dataset:', err);
    if (window.Toast) Toast.error('Could not connect to backend dataset API. Using cached schema preview.');
    useFallbackData();
  }
}

/* ============================================================
   Render KPIs
   ============================================================ */
function renderKPIs(data) {
  const recordsEl = document.getElementById('dataset-total-records');
  const featuresEl = document.getElementById('dataset-total-features');
  const missingEl = document.getElementById('dataset-missing-values');
  const sourceEl = document.getElementById('dataset-data-source');

  animateCounter(recordsEl, data.total_records || 5000);
  animateCounter(featuresEl, (data.total_features || 8) + 1); // 8 features + target

  // Total missing values calculation
  let totalMissing = 0;
  if (data.missing_values) {
    totalMissing = Object.values(data.missing_values).reduce((a, b) => a + b, 0);
  }
  const totalCells = (data.total_records || 5000) * ((data.columns || []).length || 9);
  const missingPct = totalCells > 0 ? ((totalMissing / totalCells) * 100).toFixed(2) : '0.00';
  
  if (missingEl) {
    missingEl.innerHTML = `${totalMissing} <span class="text-xs text-muted">(${missingPct}%)</span>`;
  }
  if (sourceEl) {
    sourceEl.textContent = data.data_source === 'file' ? 'dataset.csv (Active)' : 'Mock Telemetry Model';
  }
}

/* ============================================================
   Class Distribution Doughnut Chart
   ============================================================ */
function renderClassDistChart(classDist) {
  const canvas = document.getElementById('class-dist-chart');
  if (!canvas || !classDist) return;

  const labels = Object.keys(classDist);
  const counts = Object.values(classDist);

  const colors = labels.map(l => {
    const s = l.toLowerCase();
    if (s.includes('norm')) return '#10b981';
    if (s.includes('warn')) return '#f59e0b';
    return '#ef4444';
  });

  new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: labels,
      datasets: [{
        data: counts,
        backgroundColor: colors,
        borderColor: 'rgba(255,255,255,0.08)',
        borderWidth: 2,
        hoverOffset: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '72%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: { boxWidth: 12, padding: 14, font: { size: 11 } }
        },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const total = counts.reduce((a, b) => a + b, 0);
              const pct = ((ctx.parsed / total) * 100).toFixed(1);
              return ` ${ctx.label}: ${ctx.parsed.toLocaleString()} (${pct}%)`;
            }
          }
        }
      }
    }
  });
}

/* ============================================================
   Sensor Distribution Mini-Histograms
   ============================================================ */
function renderSensorDistributionCharts(numericStats) {
  const container = document.getElementById('sensor-dist-grid');
  if (!container || !numericStats) return;

  container.innerHTML = '';

  const sensors = [
    { key: 'Temperature_C', name: 'Temperature (°C)', color: '#00c8f0' },
    { key: 'Vibration_mmps', name: 'Vibration (mm/s)', color: '#8b5cf6' },
    { key: 'Pressure_bar', name: 'Pressure (bar)', color: '#f59e0b' },
    { key: 'Humidity_pct', name: 'Humidity (%)', color: '#10b981' },
    { key: 'RPM', name: 'Rotor Speed (RPM)', color: '#00c8f0' },
    { key: 'Current_A', name: 'Motor Current (A)', color: '#f59e0b' },
    { key: 'Voltage_V', name: 'Supply Voltage (V)', color: '#8b5cf6' },
    { key: 'Load_pct', name: 'Operating Load (%)', color: '#ef4444' }
  ];

  sensors.forEach(sensor => {
    const stats = numericStats[sensor.key];
    if (!stats) return;

    // Generate bell curve distribution bins around mean & std
    const bins = 9;
    const labels = [];
    const values = [];
    const step = (stats.max - stats.min) / bins;

    for (let i = 0; i < bins; i++) {
      const binMid = stats.min + step * (i + 0.5);
      labels.push(binMid.toFixed(1));
      // Normal distribution bell estimate
      const z = (binMid - stats.mean) / (stats.std || 1);
      const density = Math.exp(-0.5 * z * z);
      values.push(Math.round(density * 100));
    }

    const card = document.createElement('div');
    card.className = 'dist-chart-card glass-card';
    card.innerHTML = `
      <div class="dist-chart-header d-flex justify-between items-center mb-2">
        <span class="dist-chart-name">${sensor.name}</span>
        <span class="text-xs text-muted">μ: ${stats.mean} | σ: ${stats.std}</span>
      </div>
      <div style="height: 90px; position: relative;">
        <canvas id="canvas-dist-${sensor.key}"></canvas>
      </div>
    `;
    container.appendChild(card);

    const canvas = card.querySelector(`#canvas-dist-${sensor.key}`);
    new Chart(canvas, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [{
          data: values,
          backgroundColor: sensor.color + '44',
          borderColor: sensor.color,
          borderWidth: 1,
          borderRadius: 3
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: (items) => `${sensor.name} ~ ${items[0].label}`,
              label: (item) => ` Frequency density: ${item.parsed.y}`
            }
          }
        },
        scales: {
          x: { display: false },
          y: { display: false }
        }
      }
    });
  });
}

/* ============================================================
   Sensor Statistical Parameters Table
   ============================================================ */
function renderSensorStatsTable(data) {
  const tbody = document.getElementById('sensor-stats-tbody');
  if (!tbody || !data.numeric_stats) return;

  const metadata = {
    'Temperature_C': { unit: '°C', desc: 'Equipment surface thermal telemetry' },
    'Vibration_mmps': { unit: 'mm/s', desc: 'Tri-axial accelerometer peak velocity' },
    'Pressure_bar': { unit: 'bar', desc: 'Hydraulic/pneumatic circuit pressure' },
    'Humidity_pct': { unit: '%', desc: 'Ambient atmospheric moisture content' },
    'RPM': { unit: 'rpm', desc: 'Drive shaft angular revolutions per minute' },
    'Current_A': { unit: 'A', desc: 'Primary drive phase electrical current draw' },
    'Voltage_V': { unit: 'V', desc: 'RMS incoming line terminal voltage' },
    'Load_pct': { unit: '%', desc: 'Percentage of rated maximum load capacity' }
  };

  tbody.innerHTML = Object.keys(data.numeric_stats).map(key => {
    const s = data.numeric_stats[key];
    const meta = metadata[key] || { unit: '-', desc: '-' };
    const missing = (data.missing_values && data.missing_values[key]) || 0;
    const missingPct = data.total_records ? ((missing / data.total_records) * 100).toFixed(2) : 0;

    return `
      <tr>
        <td><strong>${key}</strong></td>
        <td><code>${meta.unit}</code></td>
        <td><span class="badge badge-primary">float64</span></td>
        <td>${s.min}</td>
        <td>${s.max}</td>
        <td><strong>${s.mean}</strong></td>
        <td>${s.std}</td>
        <td>${s.median}</td>
        <td>
          <span class="badge ${missing > 0 ? 'badge-warning' : 'badge-success'}">
            ${missing} (${missingPct}%)
          </span>
        </td>
      </tr>
    `;
  }).join('');
}

/* ============================================================
   Interactive Sample Data Table (Search, Filter, Pagination)
   ============================================================ */
function initSampleTable(sampleData) {
  if (!sampleData || sampleData.length === 0) return;

  filteredRecords = [...sampleData];
  setupTableEventListeners();
  renderSamplePage();
}

function setupTableEventListeners() {
  const searchInput = document.getElementById('sample-table-search');
  const statusFilter = document.getElementById('sample-table-filter');
  const exportBtn = document.getElementById('export-sample-csv');

  searchInput?.addEventListener('input', () => {
    const q = searchInput.value.toLowerCase().trim();
    const status = statusFilter?.value || 'all';
    filterTable(q, status);
  });

  statusFilter?.addEventListener('change', () => {
    const q = searchInput?.value.toLowerCase().trim() || '';
    const status = statusFilter.value;
    filterTable(q, status);
  });

  exportBtn?.addEventListener('click', () => {
    exportTableToCSV(filteredRecords);
  });
}

function filterTable(query, status) {
  if (!datasetCache || !datasetCache.sample_data) return;

  filteredRecords = datasetCache.sample_data.filter(row => {
    const matchStatus = (status === 'all') || (row.Status && row.Status.toLowerCase() === status.toLowerCase());
    const matchQuery = !query || Object.values(row).some(v => String(v).toLowerCase().includes(query));
    return matchStatus && matchQuery;
  });

  currentPage = 1;
  renderSamplePage();
}

function renderSamplePage() {
  const tbody = document.getElementById('sample-table-tbody');
  const infoEl = document.getElementById('table-records-info');
  const paginationEl = document.getElementById('sample-pagination');
  if (!tbody) return;

  const total = filteredRecords.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (currentPage > totalPages) currentPage = totalPages;

  const startIdx = (currentPage - 1) * PAGE_SIZE;
  const pageRows = filteredRecords.slice(startIdx, startIdx + PAGE_SIZE);

  if (pageRows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted p-4">No matching records found.</td></tr>`;
  } else {
    tbody.innerHTML = pageRows.map((row, idx) => {
      const statusClass = row.Status === 'Normal' ? 'badge-success' :
                          row.Status === 'Warning' ? 'badge-warning' : 'badge-danger';

      return `
        <tr>
          <td><span class="text-xs text-muted">#${startIdx + idx + 1}</span></td>
          <td>${row.Temperature_C ?? '-'}</td>
          <td>${row.Vibration_mmps ?? '-'}</td>
          <td>${row.Pressure_bar ?? '-'}</td>
          <td>${row.Humidity_pct ?? '-'}</td>
          <td>${row.RPM ?? '-'}</td>
          <td>${row.Current_A ?? '-'}</td>
          <td>${row.Voltage_V ?? '-'}</td>
          <td>${row.Load_pct ?? '-'}</td>
          <td><span class="badge ${statusClass}">${row.Status}</span></td>
        </tr>
      `;
    }).join('');
  }

  if (infoEl) {
    infoEl.textContent = `Showing ${pageRows.length > 0 ? startIdx + 1 : 0}–${Math.min(startIdx + PAGE_SIZE, total)} of ${total} records`;
  }

  // Render pagination buttons
  if (paginationEl) {
    let btnsHtml = `
      <button class="page-btn" ${currentPage === 1 ? 'disabled' : ''} onclick="changePage(${currentPage - 1})">
        <i class="fa-solid fa-chevron-left"></i>
      </button>
    `;
    for (let p = 1; p <= totalPages; p++) {
      btnsHtml += `
        <button class="page-btn ${p === currentPage ? 'active' : ''}" onclick="changePage(${p})">
          ${p}
        </button>
      `;
    }
    btnsHtml += `
      <button class="page-btn" ${currentPage === totalPages ? 'disabled' : ''} onclick="changePage(${currentPage + 1})">
        <i class="fa-solid fa-chevron-right"></i>
      </button>
    `;
    paginationEl.innerHTML = btnsHtml;
  }
}

window.changePage = function(p) {
  currentPage = p;
  renderSamplePage();
};

/* ============================================================
   CSV Export
   ============================================================ */
function exportTableToCSV(dataRows) {
  if (!dataRows || dataRows.length === 0) {
    if (window.Toast) Toast.error('No records available to export.');
    return;
  }

  const headers = Object.keys(dataRows[0]);
  const csvRows = [headers.join(',')];

  dataRows.forEach(row => {
    const vals = headers.map(h => {
      const val = row[h] ?? '';
      return typeof val === 'string' && val.includes(',') ? `"${val}"` : val;
    });
    csvRows.push(vals.join(','));
  });

  const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', 'twinsight_sensor_dataset_sample.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  if (window.Toast) Toast.success(`Exported ${dataRows.length} records to CSV!`);
}

/* ============================================================
   Fallback Mock Data if API unreachable
   ============================================================ */
function useFallbackData() {
  const fallback = {
    total_records: 5000,
    total_features: 8,
    data_source: 'mock',
    class_distribution: { 'Normal': 3150, 'Warning': 1250, 'Critical': 600 },
    missing_values: { 'Temperature_C': 0, 'Vibration_mmps': 9, 'Pressure_bar': 0, 'Humidity_pct': 9, 'RPM': 0, 'Current_A': 0, 'Voltage_V': 0, 'Load_pct': 0, 'Status': 0 },
    numeric_stats: {
      'Temperature_C': { min: 38.2, max: 124.7, mean: 58.4, std: 14.3, median: 55.1 },
      'Vibration_mmps': { min: 0.8, max: 14.8, mean: 3.6, std: 2.1, median: 3.1 },
      'Pressure_bar': { min: 3.5, max: 16.7, mean: 6.8, std: 2.4, median: 6.2 },
      'Humidity_pct': { min: 28.5, max: 96.0, mean: 54.2, std: 16.5, median: 52.0 },
      'RPM': { min: 1400, max: 4800, mean: 2450, std: 720, median: 2300 },
      'Current_A': { min: 3.8, max: 42.0, mean: 12.4, std: 6.8, median: 10.5 },
      'Voltage_V': { min: 175.0, max: 232.0, mean: 218.5, std: 12.1, median: 224.0 },
      'Load_pct': { min: 24.0, max: 100.0, mean: 58.5, std: 21.0, median: 56.0 }
    },
    sample_data: [
      { Temperature_C: 52.4, Vibration_mmps: 2.15, Pressure_bar: 5.2, Humidity_pct: 45.0, RPM: 1950, Current_A: 8.2, Voltage_V: 224.5, Load_pct: 54.0, Status: 'Normal' },
      { Temperature_C: 82.5, Vibration_mmps: 6.20, Pressure_bar: 9.8, Humidity_pct: 76.5, RPM: 3100, Current_A: 17.5, Voltage_V: 204.0, Load_pct: 84.5, Status: 'Warning' },
      { Temperature_C: 112.5, Vibration_mmps: 11.40, Pressure_bar: 14.8, Humidity_pct: 91.0, RPM: 4350, Current_A: 31.5, Voltage_V: 182.0, Load_pct: 96.0, Status: 'Critical' },
      { Temperature_C: 48.1, Vibration_mmps: 1.80, Pressure_bar: 4.8, Humidity_pct: 42.0, RPM: 1820, Current_A: 7.5, Voltage_V: 226.0, Load_pct: 48.0, Status: 'Normal' },
      { Temperature_C: 78.9, Vibration_mmps: 5.80, Pressure_bar: 8.9, Humidity_pct: 72.0, RPM: 2950, Current_A: 15.8, Voltage_V: 208.0, Load_pct: 81.0, Status: 'Warning' }
    ]
  };

  renderKPIs(fallback);
  renderClassDistChart(fallback.class_distribution);
  renderSensorDistributionCharts(fallback.numeric_stats);
  renderSensorStatsTable(fallback);
  initSampleTable(fallback.sample_data);
}

document.addEventListener('DOMContentLoaded', () => {
  loadDataset();
});
