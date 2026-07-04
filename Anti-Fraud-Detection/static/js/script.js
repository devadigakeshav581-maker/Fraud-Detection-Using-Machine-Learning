/* Anti-Fraud Detection Dashboard */

// Initialize Sentry for frontend error and performance monitoring
Sentry.init({
  dsn: "https://your-public-key@o000000.ingest.sentry.io/0000000", // Use the same DSN
  integrations: [new Sentry.BrowserTracing()],

  // We recommend adjusting this value in production
  tracesSampleRate: 1.0,
});


let currentFraudCsv = '';
let currentNonFraudCsv = '';
const charts = {};
let lastDatasetRatio = null;
let lastAnalysisData = null;

const MODEL_HINTS = {
    isolation_forest: 'Unsupervised — detects statistical outliers without using labels.',
    local_outlier_factor: 'Unsupervised — flags transactions that differ from local neighborhoods.',
    random_forest: 'Supervised — an ensemble of decision trees trained on labeled data with an 80/20 split.',
    xgboost: 'Supervised — an efficient gradient boosting algorithm with class imbalance handling.',
    logistic_regression: 'Supervised — a linear model for binary classification with an 80/20 split.',
};

document.addEventListener('DOMContentLoaded', () => {
    const modelSelect = document.getElementById('model_type');
    const hintEl = document.getElementById('model-hint');
    const resamplingGroup = document.getElementById('resampling-group');
    const resamplingSelect = document.getElementById('resampling_method');
    const smoteOptions = document.getElementById('smote-options');
    const smoteRatioInput = document.getElementById('smote_ratio');
    const smoteRatioVal = document.getElementById('smote-ratio-val');
    const thresholdGroup = document.getElementById('threshold-group');
    const thresholdInput = document.getElementById('threshold');
    const thresholdVal = document.getElementById('threshold-val');

    if (modelSelect && hintEl) {
        const updateUI = () => {
            hintEl.textContent = MODEL_HINTS[modelSelect.value] || '';
            const isSupervised = ['random_forest', 'xgboost', 'logistic_regression'].includes(modelSelect.value);
            if (resamplingGroup) resamplingGroup.classList.toggle('hidden', !isSupervised);
            
            // Hide SMOTE options if not supervised or not SMOTE
            if (!isSupervised || resamplingSelect.value !== 'smote') {
                smoteOptions.classList.add('hidden');
            } else if (resamplingSelect.value === 'smote') {
                smoteOptions.classList.remove('hidden');
            }

            // Threshold slider is useful if we have probabilities (usually Supervised models)
            if (thresholdGroup) {
                const canAdjust = ['random_forest', 'xgboost', 'isolation_forest', 'logistic_regression'].includes(modelSelect.value);
                thresholdGroup.classList.toggle('hidden', !canAdjust);
            }
        };
        modelSelect.addEventListener('change', updateUI);
        resamplingSelect.addEventListener('change', updateUI);
        
        smoteRatioInput.addEventListener('input', () => {
            smoteRatioVal.textContent = smoteRatioInput.value;
            updateSmoteWarning(smoteRatioInput.value);
        });

        thresholdInput.addEventListener('input', () => {
            thresholdVal.textContent = parseFloat(thresholdInput.value).toFixed(2);
            updateMetricsByThreshold();
        });
        updateUI();
    }

    document.getElementById('upload-form').addEventListener('submit', handleUpload);
    document.getElementById('download-fraud-btn').addEventListener('click', () => downloadCsv(currentFraudCsv, 'detected_fraudulent_transactions.csv'));
    document.getElementById('download-non-fraud-btn').addEventListener('click', () => downloadCsv(currentNonFraudCsv, 'non_fraudulent_transactions.csv'));
    document.getElementById('download-pdf-btn').addEventListener('click', downloadPdf);
});

async function handleUpload(e) {
    e.preventDefault();
    const formData = new FormData(e.target);
    const fileInput = document.getElementById('file');

    if (fileInput.files.length === 0) {
        showAlert('Please select a CSV file to analyze.', 'error');
        return;
    }

    if (fileInput.files.length > 0) {
        const fileSizeMB = fileInput.files[0].size / 1024 / 1024;
        if (fileSizeMB > 10) {
            showAlert('The selected file is too large (Max 10MB). Please upload a smaller dataset.', 'error');
            return;
        }
    }

    showLoading(true);
    hideResults();

    try {
        // The backend runs on port 5000, so we use an absolute URL for the fetch request.
        const response = await fetch('http://127.0.0.1:5000/analyze', { method: 'POST', body: formData });
        const result = await response.json();

        if (!response.ok || result.error) {
            showAlert(result.error || 'Upload failed. Please try again.', 'error');
            return;
        }

        lastAnalysisData = result;
        renderResults(result);
    } catch (err) {
        showAlert('Network error. Please check your connection and try again.', 'error');
        console.error(err);
    } finally {
        showLoading(false);
    }
}

function showLoading(show) {
    document.getElementById('loading-spinner').classList.toggle('hidden', !show);
}

function hideResults() {
    document.getElementById('results').classList.add('hidden');
    document.getElementById('alert-area').innerHTML = '';
}

function showAlert(message, type = 'info') {
    const area = document.getElementById('alert-area');
    area.innerHTML = `<div class="alert alert-${type}">${message}</div>`;
}

function renderResults(result) {
    document.getElementById('results').classList.remove('hidden');

    document.getElementById('detected-fraud-count').textContent = result.detected_fraud ?? result.fraudulent;
    document.getElementById('detected-legit-count').textContent = result.detected_legit ?? result.non_fraudulent;
    document.getElementById('labeled-fraud-count').textContent = result.labeled_fraud ?? '—';
    document.getElementById('labeled-legit-count').textContent = result.labeled_legit ?? '—';

    const badge = document.getElementById('model-badge');
    badge.textContent = result.model_category === 'supervised' ? 'Supervised' : 'Unsupervised';
    badge.className = `badge ${result.model_category}`;

    // Update Resampling badge visibility
    const smoteBadge = document.getElementById('smote-badge');
    if (result.resampling_applied) {
        smoteBadge.textContent = `${result.resampling_applied} Applied`;
        smoteBadge.classList.remove('hidden');
    } else {
        smoteBadge.classList.add('hidden');
    }

    // Update ratio display for user reference
    document.getElementById('current-ratio-display').textContent = result.dataset_ratio ?? '—';

    lastDatasetRatio = result.dataset_ratio;

    // Dynamically update SMOTE slider minimum based on returned dataset ratio
    const smoteRatioInput = document.getElementById('smote_ratio');
    const currentRatio = result.dataset_ratio;
    if (smoteRatioInput && currentRatio !== undefined && currentRatio !== null) {
        // The SMOTE sampling_strategy must be strictly greater than the current ratio.
        smoteRatioInput.min = currentRatio;
        if (parseFloat(smoteRatioInput.value) <= currentRatio) {
            // Adjust value to be valid (at least current + step)
            smoteRatioInput.value = Math.min(1.0, currentRatio + 0.05);
            document.getElementById('smote-ratio-val').textContent = smoteRatioInput.value;
        }
    }

    updateSmoteWarning(smoteRatioInput.value);
    document.getElementById('model-info').textContent = formatModelInfo(result);

    currentFraudCsv = result.fraudulent_csv;
    currentNonFraudCsv = result.non_fraudulent_csv;

    renderMetrics(result.metrics, 'full-metrics');
    if (result.test_metrics) {
        document.getElementById('test-metrics-section').classList.remove('hidden');
        renderMetrics(result.test_metrics, 'test-metrics');
        document.getElementById('split-info').textContent =
            `Train: ${result.train_size} rows | Test: ${result.test_size} rows`;
    } else {
        document.getElementById('test-metrics-section').classList.add('hidden');
    }

    renderConfusionMatrix(result.metrics.confusion_matrix, 'confusion-matrix');
    renderPieChart(result);
    renderClassDistributionChart(result);
    renderPRCurveChart(result);
    renderFeatureImportanceChart(result);
    renderCorrelationHeatmap(result);
    renderTopCorrelations(result);
    renderSummaries(result);
    renderFraudIds(result);
}

function updateMetricsByThreshold() {
    if (!lastAnalysisData || !lastAnalysisData.y_prob || lastAnalysisData.y_prob.length === 0) return;

    const threshold = parseFloat(document.getElementById('threshold').value);
    const { y_true, y_prob, all_ids } = lastAnalysisData;

    let tp = 0, tn = 0, fp = 0, fn = 0;
    const fraudIds = [];

    y_prob.forEach((prob, i) => {
        const pred = prob >= threshold ? 1 : 0;
        const actual = y_true[i];

        if (pred === 1) fraudIds.push(all_ids[i]);

        if (actual === 1 && pred === 1) tp++;
        else if (actual === 0 && pred === 0) tn++;
        else if (actual === 0 && pred === 1) fp++;
        else if (actual === 1 && pred === 0) fn++;
    });

    const total = y_true.length;
    const metrics = {
        accuracy: (tp + tn) / total,
        precision: tp / (tp + fp) || 0,
        recall: tp / (tp + fn) || 0,
        f1_score: (2 * tp) / (2 * tp + fp + fn) || 0,
        roc_auc: lastAnalysisData.metrics.roc_auc, // Threshold independent
        confusion_matrix: {
            true_negative: tn,
            false_positive: fp,
            false_negative: fn,
            true_positive: tp
        }
    };

    // Update relevant UI parts
    document.getElementById('detected-fraud-count').textContent = tp + fp;
    document.getElementById('detected-legit-count').textContent = tn + fn;
    
    renderMetrics(metrics, 'full-metrics');
    renderConfusionMatrix(metrics.confusion_matrix, 'confusion-matrix');
    
    // Update PR Curve threshold line and colored marker point
    if (charts.prCurve && charts.prCurve.data.datasets.length > 2) {
        charts.prCurve.data.datasets[1].data = [
            { x: metrics.recall, y: 0 },
            { x: metrics.recall, y: 1 }
        ];
        
        const markerDataset = charts.prCurve.data.datasets[2];
        markerDataset.data = [{ x: metrics.recall, y: metrics.precision }];
        markerDataset.backgroundColor = getPerformanceColor(metrics.precision, metrics.recall);
        
        charts.prCurve.update('none');
    }

    // Update Pie Chart
    const pieData = {
        detected_fraud: tp + fp,
        detected_legit: tn + fn
    };
    renderPieChart(pieData);

    // Update Fraud IDs list
    renderFraudIds({ 
        fraud_ids: fraudIds.slice(0, 100), 
        fraud_ids_total: fraudIds.length 
    });

    // Note: We don't update CSV content here as that usually requires server regeneration
    // or heavy client-side string building, but the visual impact is immediate.
}

function updateSmoteWarning(value) {
    const warningEl = document.getElementById('smote-warning');
    const valDisplay = document.getElementById('smote-ratio-val');
    if (!warningEl || lastDatasetRatio === null) return;

    const diff = parseFloat(value) - parseFloat(lastDatasetRatio);
    // Show warning if the margin is less than 0.05
    if (diff >= 0 && diff < 0.05) {
        warningEl.classList.remove('hidden');
        valDisplay.classList.add('text-warning');
    } else {
        warningEl.classList.add('hidden');
        valDisplay.classList.remove('text-warning');
    }
}

function getPerformanceColor(precision, recall) {
    if (precision >= 0.8 && recall >= 0.8) return '#22c55e'; // Success (Green)
    if (precision >= 0.5 && recall >= 0.5) return '#f59e0b'; // Warning (Orange)
    return '#ef4444'; // Danger (Red)
}

function formatModelInfo(result) {
    const name = result.model_type.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    let info = `Model: ${name}`;
    if (result.contamination != null) {
        info += ` | Contamination: ${(result.contamination * 100).toFixed(2)}%`;
    }
    return info;
}

function renderMetrics(metrics, containerId) {
    const container = document.getElementById(containerId);
    const items = [
        { label: 'Accuracy', value: metrics.accuracy, pct: true, desc: 'Overall percentage of correct predictions (Legit + Fraud).' },
        { label: 'Precision', value: metrics.precision, pct: true, desc: 'Quality: Of all transactions flagged as fraud, how many were actually fraud?' },
        { label: 'Recall', value: metrics.recall, pct: true, desc: 'Quantity: Of all actual fraud cases, how many did the model correctly catch?' },
        { label: 'F1 Score', value: metrics.f1_score, pct: true, desc: 'Harmonic mean of Precision and Recall. Best for imbalanced data.' },
    ];
    if (metrics.roc_auc != null) {
        items.push({ label: 'ROC AUC', value: metrics.roc_auc, pct: false, desc: 'Model performance across all classification thresholds.' });
    }

    container.innerHTML = items.map(item => `
        <div class="metric-item">
            <div class="tooltip-text">${item.desc}</div>
            <div class="metric-value">${item.pct ? (item.value * 100).toFixed(1) + '%' : item.value}</div>
            <div class="metric-label">
                ${item.label}
                <span class="tooltip-icon">ⓘ</span>
            </div>
        </div>
    `).join('');
}

function renderConfusionMatrix(cm, containerId) {
    const container = document.getElementById(containerId);
    container.innerHTML = `
        <div class="confusion-matrix">
            <div></div>
            <div class="header">Pred: Legit</div>
            <div class="header">Pred: Fraud</div>
            <div class="header">Actual: Legit</div>
            <div class="cell tn">${cm.true_negative}</div>
            <div class="cell fp">${cm.false_positive}</div>
            <div class="header">Actual: Fraud</div>
            <div class="cell fn">${cm.false_negative}</div>
            <div class="cell tp">${cm.true_positive}</div>
        </div>
    `;
}

function destroyChart(name) {
    if (charts[name]) {
        charts[name].destroy();
        charts[name] = null;
    }
}

function renderPieChart(result) {
    destroyChart('pie');
    const ctx = document.getElementById('fraudChart').getContext('2d');
    charts.pie = new Chart(ctx, {
        type: 'pie',
        data: {
            labels: ['Detected Fraud', 'Detected Legit'],
            datasets: [{
                data: [result.detected_fraud ?? result.fraudulent, result.detected_legit ?? result.non_fraudulent],
                backgroundColor: ['rgba(239, 68, 68, 0.8)', 'rgba(34, 197, 94, 0.8)'],
                borderColor: '#1e293b',
                borderWidth: 2,
            }],
        },
        options: {
            responsive: true,
            plugins: {
                legend: { position: 'bottom', labels: { color: '#94a3b8' } },
                title: { display: true, text: 'Detection Results', color: '#f1f5f9' },
            },
        },
    });
}

function renderClassDistributionChart(result) {
    destroyChart('classBar');
    const dist = result.class_distribution || {};
    const labels = Object.keys(dist).map(k => k === '1' ? 'Labeled Fraud' : 'Labeled Legit');
    const values = Object.values(dist);

    const ctx = document.getElementById('classDistChart').getContext('2d');
    charts.classBar = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Ground Truth Distribution',
                data: values,
                backgroundColor: ['rgba(239, 68, 68, 0.7)', 'rgba(34, 197, 94, 0.7)'],
                borderRadius: 6,
            }],
        },
        options: {
            responsive: true,
            plugins: {
                legend: { display: false },
                title: { display: true, text: 'Ground Truth Labels', color: '#f1f5f9' },
            },
            scales: {
                y: { beginAtZero: true, ticks: { color: '#94a3b8' }, grid: { color: 'rgba(148,163,184,0.1)' } },
                x: { ticks: { color: '#94a3b8' }, grid: { display: false } },
            },
        },
    });
}

function renderPRCurveChart(result) {
    const section = document.getElementById('pr-curve-section');
    // Only show if we have probabilities and actual labels
    if (!result.y_prob || result.y_prob.length === 0 || !result.y_true) {
        section.classList.add('hidden');
        return;
    }
    section.classList.remove('hidden');

    destroyChart('prCurve');

    // Combine and sort by probability descending
    const combined = result.y_prob.map((p, i) => ({ p, t: result.y_true[i] }))
        .sort((a, b) => b.p - a.p);
    
    const totalPositives = result.y_true.reduce((a, b) => a + b, 0);
    if (totalPositives === 0) return;

    const curveData = [];
    let tp = 0;
    let fp = 0;
    const sampleRate = Math.max(1, Math.floor(combined.length / 100));

    combined.forEach((item, index) => {
        if (item.t === 1) tp++;
        else fp++;

        if (index % sampleRate === 0 || index === combined.length - 1) {
            curveData.push({ x: tp / totalPositives, y: tp / (tp + fp) || 1 });
        }
    });

    // Add start point for visual consistency
    if (curveData.length > 0 && curveData[0].x !== 0) curveData.unshift({ x: 0, y: 1 });

    const ctx = document.getElementById('prCurveChart').getContext('2d');
    charts.prCurve = new Chart(ctx, {
        type: 'line',
        data: {
            datasets: [{
                label: 'Precision-Recall',
                data: curveData,
                borderColor: '#6366f1',
                backgroundColor: 'rgba(99, 102, 241, 0.1)',
                borderWidth: 2,
                pointRadius: 0,
                fill: true,
                tension: 0.1,
            },
            {
                label: 'Current Threshold',
                data: [{ x: result.metrics.recall, y: 0 }, { x: result.metrics.recall, y: 1 }],
                borderColor: '#f59e0b', // Matches var(--warning)
                borderWidth: 2,
                borderDash: [5, 5],
                pointRadius: 0,
                fill: false,
                showLine: true
            },
            {
                label: 'Operating Point',
                data: [{ x: result.metrics.recall, y: result.metrics.precision }],
                backgroundColor: getPerformanceColor(result.metrics.precision, result.metrics.recall),
                borderColor: '#f1f5f9',
                borderWidth: 2,
                pointRadius: 6,
                pointHoverRadius: 8,
                fill: false,
                showLine: false
            }],
        },
        options: {
            responsive: true,
            plugins: {
                title: { display: true, text: 'Precision-Recall Curve', color: '#f1f5f9' },
                legend: { display: false },
            },
            scales: {
                x: { type: 'linear', title: { display: true, text: 'Recall', color: '#94a3b8' }, min: 0, max: 1, ticks: { color: '#94a3b8' }, grid: { color: 'rgba(148,163,184,0.1)' } },
                y: { type: 'linear', title: { display: true, text: 'Precision', color: '#94a3b8' }, min: 0, max: 1, ticks: { color: '#94a3b8' }, grid: { color: 'rgba(148,163,184,0.1)' } },
            },
        },
    });
}

function renderFeatureImportanceChart(result) {
    const section = document.getElementById('feature-importance-section');
    if (!result.feature_importance || result.feature_importance.length === 0) {
        section.classList.add('hidden');
        return;
    }
    section.classList.remove('hidden');

    destroyChart('importance');
    const labels = result.feature_importance.map(f => f.feature);
    const values = result.feature_importance.map(f => f.importance);

    const ctx = document.getElementById('importanceChart').getContext('2d');
    charts.importance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Importance',
                data: values,
                backgroundColor: 'rgba(99, 102, 241, 0.7)',
                borderRadius: 4,
            }],
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            plugins: {
                legend: { display: false },
                title: { display: true, text: 'Top Feature Importance', color: '#f1f5f9' },
            },
            scales: {
                x: { beginAtZero: true, ticks: { color: '#94a3b8' }, grid: { color: 'rgba(148,163,184,0.1)' } },
                y: { ticks: { color: '#94a3b8' }, grid: { display: false } },
            },
        },
    });
}

function renderCorrelationHeatmap(result) {
    destroyChart('matrix');
    const ctx = document.getElementById('correlationChart').getContext('2d');
    charts.matrix = new Chart(ctx, {
        type: 'matrix',
        data: {
            datasets: [{
                label: 'Correlation',
                data: result.correlation_matrix,
                backgroundColor(context) {
                    const item = context.dataset.data[context.dataIndex];
                    if (!item) return 'transparent';
                    const alpha = Math.abs(item.v);
                    return item.v > 0
                        ? `rgba(34, 197, 94, ${alpha})`
                        : `rgba(239, 68, 68, ${alpha})`;
                },
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.1)',
                width: ({ chart }) => (chart.chartArea || {}).width / result.numeric_labels.length - 1,
                height: ({ chart }) => (chart.chartArea || {}).height / result.numeric_labels.length - 1,
            }],
        },
        options: {
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        title: () => '',
                        label: (ctx) => {
                            const v = ctx.dataset.data[ctx.dataIndex];
                            return `Corr(${v.x}, ${v.y}): ${v.v}`;
                        },
                    },
                },
            },
            scales: {
                x: { type: 'category', labels: result.numeric_labels, ticks: { display: true, font: { size: 9 }, color: '#94a3b8' } },
                y: { type: 'category', labels: result.numeric_labels, offset: true, ticks: { display: true, font: { size: 9 }, color: '#94a3b8' } },
            },
        },
    });
}

function renderTopCorrelations(result) {
    const list = document.getElementById('top-correlations-list');
    if (!result.top_correlations_with_class || result.top_correlations_with_class.length === 0) {
        list.innerHTML = '<li>No correlation data available</li>';
        return;
    }

    list.innerHTML = result.top_correlations_with_class.map(item => {
        const sign = item.correlation >= 0 ? 'positive' : 'negative';
        const prefix = item.correlation >= 0 ? '+' : '';
        return `
            <li>
                <span class="feature-name">${item.feature}</span>
                <span class="corr-value ${sign}">${prefix}${item.correlation.toFixed(4)}</span>
            </li>
        `;
    }).join('');
}

function renderSummaries(result) {
    const renderTable = (summary, elementId) => {
        const el = document.getElementById(elementId);
        if (!summary) { el.innerHTML = '<p>No data</p>'; return; }
        el.innerHTML = `
            <table class="summary-table">
                <thead><tr><th>Stat</th><th>Value</th></tr></thead>
                <tbody>
                    ${Object.entries(summary).map(([k, v]) =>
                        `<tr><td>${k}</td><td>${
                            typeof v === 'number' 
                                ? (v % 1 === 0 ? v.toLocaleString() : v.toFixed(4)) 
                                : v
                        }</td></tr>`
                    ).join('')}
                </tbody>
            </table>
        `;
    };

    renderTable(result.class_summary, 'class-summary-table');
    renderTable(result.amount_summary, 'amount-summary-table');
    document.getElementById('id-unique').textContent = result.id_unique ?? '—';
}

function renderFraudIds(result) {
    const listElement = document.getElementById('fraud-ids-list');
    const ids = result.fraud_ids || [];
    const total = result.fraud_ids_total ?? ids.length;

    if (ids.length === 0) {
        listElement.textContent = 'No fraudulent transactions detected.';
        return;
    }

    // Only join the first 100 to prevent UI lag on large datasets
    const displayedIds = ids.slice(0, 100);
    let text = displayedIds.join(', ');
    if (total > ids.length) {
        text += ` ... and ${total - ids.length} more`;
    }
    listElement.textContent = text;
}

function downloadCsv(content, filename) {
    if (!content) return;
    const blob = new Blob([content], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    window.URL.revokeObjectURL(url);
}

async function downloadPdf() {
    const element = document.getElementById('results');
    if (!element || element.classList.contains('hidden')) return;

    const options = {
        margin: 0.3,
        filename: 'anti_fraud_analysis_summary.pdf',
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { 
            scale: 2, 
            useCORS: true, // Important for external resources if any
            backgroundColor: '#0f172a' // Explicitly set background to match site theme
        },
        jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' }
    };

    try {
        // Temporarily hide the buttons and tooltips icons during PDF generation
        const btnGroup = element.querySelector('.btn-group');
        const tooltips = element.querySelectorAll('.tooltip-icon');
        
        if (btnGroup) btnGroup.style.visibility = 'hidden';
        tooltips.forEach(icon => icon.style.visibility = 'hidden');

        await html2pdf().set(options).from(element).save();

        if (btnGroup) btnGroup.style.visibility = 'visible';
        tooltips.forEach(icon => icon.style.visibility = 'visible');
    } catch (error) {
        console.error('PDF generation failed:', error);
        showAlert('Failed to generate PDF. Please try again.', 'error');
    }
}
