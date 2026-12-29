'use strict';
/* Sentiment & Predictive Analytics — all computation runs in the browser. */
const $ = (id) => document.getElementById(id);
const LS_KEY = 'sentiment-analytics-v1';

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._h); toast._h = setTimeout(() => { t.hidden = true; }, 2600);
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function fmt(n, d) {
  if (!isFinite(n)) return '—';
  const v = Number(n);
  return v.toLocaleString('en-IN', { maximumFractionDigits: d === undefined ? 2 : d, minimumFractionDigits: 0 });
}
function download(name, content, type) {
  const blob = new Blob([content], { type: type || 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 800);
  toast('Downloaded ' + name);
}
function csvEscape(v) {
  const s = String(v === null || v === undefined ? '' : v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/* ---------- Sentiment lexicon ---------- */
const POS = {
  love:3, loved:3, loves:3, excellent:3, amazing:3, awesome:3, fantastic:3, wonderful:3,
  brilliant:3, perfect:3, best:3, superb:3, outstanding:3, delightful:3, thrilled:3,
  great:2, good:2, happy:2, glad:2, pleased:2, enjoy:2, enjoyed:2, like:1.5, liked:1.5,
  nice:2, beautiful:2, impressive:2, recommend:2, recommended:2, helpful:2, friendly:2,
  fast:1.5, quick:1.5, smooth:2, easy:1.5, reliable:2, quality:1.5, fresh:1.5, tasty:2,
  delicious:2.5, comfortable:2, clean:1.5, affordable:1.5, worth:1.5, satisfied:2,
  success:2, successful:2, win:2, won:2, better:1.5, improved:2, improvement:1.5,
  favourite:2.5, favorite:2.5, gladly:2, thanks:1.5, thank:1, welcome:1, fine:1,
  decent:1, okay:0.5, ok:0.5, fine_:0, sturdy:1.5, durable:1.5, bright:1.5, generous:2,
  polite:2, professional:2, responsive:2, intuitive:2, powerful:2, efficient:2, value:1.5
};
const NEG = {
  hate:3, hated:3, terrible:3, awful:3, horrible:3, worst:3, disgusting:3, pathetic:3,
  useless:3, dreadful:3, appalling:3, furious:3, scam:3, fraud:3, broken:2.5,
  bad:2, poor:2, disappointing:2.5, disappointed:2.5, disappointment:2.5, slow:1.5,
  rude:2.5, dirty:2, damaged:2.5, damage:2, crash:2.5, crashes:2.5, crashing:2.5,
  crashed:2.5, bug:2, bugs:2, error:1.5, errors:1.5, fail:2.5, failed:2.5, failure:2.5,
  problem:1.5, problems:1.5, issue:1, issues:1, annoying:2, frustrated:2.5, frustrating:2.5,
  angry:2.5, unhappy:2.5, sad:2, regret:2.5, waste:2.5, wasted:2.5, expensive:1.5,
  overpriced:2, late:1.5, delayed:2, delay:1.5, missing:2, wrong:2, difficult:1.5,
  hard:1, confusing:2, complicated:1.5, weak:1.5, noisy:1.5, cold:1, stale:2,
  bland:1.5, boring:2, mediocre:1.5, average:0.5, cheap:0.5, uncomfortable:2,
  unhelpful:2.5, ignored:2, cancel:1.5, cancelled:1.5, refund:1.5, complaint:2,
  never:0, avoid:2, stop:1, stopped:1.5, dead:2, stuck:2, lag:1.5, laggy:2
};
delete POS.fine_; delete NEG.never;
const NEGATORS = new Set(['not','no','never','none','neither','nor','cannot',"can't",'cant',"won't",'wont',"don't",'dont',"doesn't",'doesnt',"didn't",'didnt',"isn't",'isnt',"aren't",'arent',"wasn't",'wasnt',"weren't",'werent',"haven't",'havent',"hasn't",'hasnt','without','hardly','barely','scarcely','nobody','nothing','nowhere']);
const INTENSIFIERS = { very:1.5, extremely:2, really:1.4, so:1.3, absolutely:1.8, totally:1.6, completely:1.6, incredibly:1.9, highly:1.5, quite:1.2, pretty:1.15, super:1.6, truly:1.5, especially:1.3 };
const DIMINISHERS = { slightly:0.5, somewhat:0.6, mildly:0.5, fairly:0.8, rather:0.85 };

function analyzeText(text) {
  const tokens = text.toLowerCase().match(/[a-z']+/g) || [];
  let raw = 0; const hits = [];
  let negateWindow = 0, multiplier = 1;
  tokens.forEach((tok) => {
    const w = tok.replace(/^'+|'+$/g, '');
    if (NEGATORS.has(w) || NEGATORS.has(tok)) { negateWindow = 3; return; }
    if (INTENSIFIERS[w]) { multiplier *= INTENSIFIERS[w]; if (negateWindow > 0) negateWindow--; return; }
    if (DIMINISHERS[w]) { multiplier *= DIMINISHERS[w]; if (negateWindow > 0) negateWindow--; return; }
    let score = 0;
    if (POS[w]) score = POS[w];
    else if (NEG[w]) score = -NEG[w];
    if (score !== 0) {
      let applied = score * multiplier;
      const negated = negateWindow > 0;
      if (negated) applied = -applied * 0.9;
      raw += applied;
      hits.push({ word: w, score: applied, negated });
      multiplier = 1; negateWindow = 0;
    } else {
      if (negateWindow > 0) negateWindow--;
      if (multiplier !== 1 && negateWindow === 0) multiplier = 1;
    }
  });
  // Normalise to -1..1 (tanh-like squash keeps long texts in range).
  const score = raw === 0 ? 0 : raw / (Math.abs(raw) + 3);
  const label = score > 0.08 ? 'positive' : score < -0.08 ? 'negative' : 'neutral';
  return { text, score: Math.round(score * 1000) / 1000, raw: Math.round(raw * 100) / 100, label, hits };
}

function highlight(text, hits) {
  if (!hits.length) return esc(text);
  const map = {};
  hits.forEach((h) => { map[h.word] = h.score >= 0 ? 'hl-pos' : 'hl-neg'; });
  return esc(text).replace(/[A-Za-z']+/g, (m) => {
    const cls = map[m.toLowerCase().replace(/^'+|'+$/g, '')];
    return cls ? '<mark class="' + cls + '">' + m + '</mark>' : m;
  });
}

const SAMPLE_REVIEWS = [
  'Absolutely love this product, the quality is excellent and delivery was very fast!',
  'Not good at all. The app keeps crashing and support was unhelpful.',
  'The package arrived on Tuesday in a plain brown box.',
  'Great value for money, comfortable and the battery lasts really long.',
  'Terrible experience, the item was damaged and the refund process was slow and frustrating.',
  'It is decent overall, nothing amazing but not bad either.',
  'Staff were friendly and helpful, I would definitely recommend this place.',
  'Never buying again, worst purchase I have made this year.',
  'The food was fresh and delicious, service was quick and polite.',
  'Average quality, slightly expensive for what you get.'
].join('\n');

let sentResults = [];

function runSentiment() {
  const input = $('sentInput').value.trim();
  if (!input) {
    $('sentHint').textContent = 'Please paste some text first, or load the sample reviews.';
    sentResults = []; renderSentiment(); return;
  }
  const lines = input.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  sentResults = lines.map(analyzeText);
  $('sentHint').textContent = 'Analysed ' + sentResults.length + ' item' + (sentResults.length === 1 ? '' : 's') + '. Highlighted words drove each score.';
  renderSentiment(); saveState();
}

function renderSentiment() {
  const has = sentResults.length > 0;
  $('aggregateEmpty').hidden = has;
  $('aggregateBody').hidden = !has;
  $('resultsCard').hidden = !has;
  $('exportSentJson').disabled = !has;
  $('exportSentCsv').disabled = !has;
  if (!has) return;

  const counts = { positive: 0, neutral: 0, negative: 0 };
  let sum = 0;
  sentResults.forEach((r) => { counts[r.label]++; sum += r.score; });
  const avg = sum / sentResults.length;
  $('avgScore').textContent = (avg > 0 ? '+' : '') + avg.toFixed(2);

  const colors = { positive: '#059669', neutral: '#94a3b8', negative: '#dc2626' };
  const labels = { positive: 'Positive', neutral: 'Neutral', negative: 'Negative' };
  // Donut via stroke-dasharray segments
  const total = sentResults.length, R = 54, C = 2 * Math.PI * R;
  let offset = 0, segs = '';
  ['positive', 'neutral', 'negative'].forEach((k) => {
    const frac = counts[k] / total;
    if (frac > 0) {
      segs += '<circle cx="70" cy="70" r="' + R + '" fill="none" stroke="' + colors[k] + '" stroke-width="20" stroke-dasharray="' + (frac * C).toFixed(2) + ' ' + C.toFixed(2) + '" stroke-dashoffset="' + (-offset * C).toFixed(2) + '" transform="rotate(-90 70 70)"/>';
      offset += frac;
    }
  });
  $('donut').innerHTML = '<circle cx="70" cy="70" r="' + R + '" fill="none" stroke="#eef2f5" stroke-width="20"/>' + segs;
  $('legend').innerHTML = ['positive', 'neutral', 'negative'].map((k) =>
    '<li><span class="swatch" style="background:' + colors[k] + '"></span>' + labels[k] +
    '<b>' + counts[k] + ' · ' + Math.round(counts[k] / total * 100) + '%</b></li>').join('');
  $('aggBars').innerHTML = ['positive', 'neutral', 'negative'].map((k) =>
    '<div class="agg-bar"><span>' + labels[k] + '</span><div class="bar-track"><div class="bar-fill" style="width:' +
    (counts[k] / total * 100) + '%;background:' + colors[k] + '"></div></div><span>' + counts[k] + '</span></div>').join('');
  const overall = avg > 0.08 ? 'positive' : avg < -0.08 ? 'negative' : 'neutral';
  $('aggSummary').textContent = 'Overall sentiment is ' + overall + ' across ' + total + ' item' + (total === 1 ? '' : 's') + ' (average score ' + avg.toFixed(2) + ').';

  renderSentItems();
}

function renderSentItems() {
  const filter = $('sentFilter').value;
  const items = sentResults.filter((r) => filter === 'all' || r.label === filter);
  if (!items.length) {
    $('sentResults').innerHTML = '<div class="empty"><p>No ' + esc(filter) + ' items in the current results.</p></div>';
    return;
  }
  $('sentResults').innerHTML = items.map((r) => {
    const pct = ((r.score + 1) / 2 * 100).toFixed(1);
    const badge = r.label === 'positive' ? 'badge-pos' : r.label === 'negative' ? 'badge-neg' : 'badge-neu';
    const markerColor = r.label === 'positive' ? '#059669' : r.label === 'negative' ? '#dc2626' : '#64748b';
    const words = r.hits.length
      ? '<span class="hint">Signal words: ' + r.hits.map((h) => esc(h.word) + (h.negated ? ' (negated)' : '') + ' ' + (h.score > 0 ? '+' : '') + h.score.toFixed(1)).join(', ') + '</span>'
      : '<span class="hint">No sentiment words found — scored neutral.</span>';
    return '<article class="sent-item"><div class="sent-item-head"><span class="badge ' + badge + '">' + r.label + '</span>' +
      '<span class="score">' + (r.score > 0 ? '+' : '') + r.score.toFixed(2) + '</span></div>' +
      '<p>' + highlight(r.text, r.hits) + '</p>' +
      '<div class="gauge"><span class="gauge-marker" style="left:' + pct + '%;border-color:' + markerColor + '"></span></div>' +
      '<div class="gauge-labels"><span>−1 negative</span><span>0</span><span>+1 positive</span></div>' + words + '</article>';
  }).join('');
}

/* ---------- CSV parsing & stats ---------- */
const SAMPLE_SALES = [
  'month,sales_inr,orders,ad_spend_inr,returns',
  'Jan,184000,412,18000,14', 'Feb,196500,438,18500,12', 'Mar,221000,489,21000,15',
  'Apr,208750,462,19500,11', 'May,243200,531,23000,16', 'Jun,268900,584,25500,18',
  'Jul,259400,556,24000,13', 'Aug,287300,612,27000,17', 'Sep,312600,664,29500,15',
  'Oct,348900,731,33000,19', 'Nov,391200,812,36500,21', 'Dec,429800,884,40000,23'
].join('\n');

function parseCSV(text) {
  const rows = []; let row = [], cell = '', inQuotes = false;
  const src = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else inQuotes = false;
      } else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
}

let dataset = null; // {name, headers, rows:[[...]], numeric:{colIndex:[values with row idx]}, stats}
let lastRegression = null;

function loadDataset(text, name) {
  const err = $('csvError'); err.hidden = true;
  const parsed = parseCSV(text);
  if (parsed.length < 2) {
    err.textContent = 'Could not parse that CSV — it needs a header row and at least one data row.';
    err.hidden = false; return;
  }
  const headers = parsed[0].map((h, i) => String(h).trim() || ('column_' + (i + 1)));
  const rows = parsed.slice(1).map((r) => headers.map((_, i) => (r[i] === undefined ? '' : String(r[i]).trim())));
  const numeric = {};
  headers.forEach((h, ci) => {
    const vals = [];
    rows.forEach((r, ri) => {
      const raw = r[ci].replace(/,/g, '').replace(/^[₹$]/, '');
      if (raw !== '' && isFinite(Number(raw))) vals.push({ row: ri, value: Number(raw), label: rows[ri][0] });
    });
    const nonEmpty = rows.filter((r) => r[ci] !== '').length;
    if (vals.length >= 2 && nonEmpty > 0 && vals.length / nonEmpty >= 0.6) numeric[ci] = vals;
  });
  if (!Object.keys(numeric).length) {
    err.textContent = 'No numeric columns detected. Check that numbers are plain values (e.g. 12000, not “12k”).';
    err.hidden = false; return;
  }
  dataset = { name: name || 'dataset.csv', headers, rows, numeric };
  lastRegression = null; $('regBody').hidden = true;
  $('csvStatus').textContent = dataset.name + ' — ' + rows.length + ' rows, ' + headers.length + ' columns, ' +
    Object.keys(numeric).length + ' numeric.';
  renderDataset(); saveState();
  toast('Dataset loaded: ' + dataset.name);
}

function columnStats(vals) {
  const nums = vals.map((v) => v.value).slice().sort((a, b) => a - b);
  const n = nums.length;
  const mean = nums.reduce((a, b) => a + b, 0) / n;
  const median = n % 2 ? nums[(n - 1) / 2] : (nums[n / 2 - 1] + nums[n / 2]) / 2;
  const variance = nums.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / n;
  return { count: n, mean, median, min: nums[0], max: nums[n - 1], std: Math.sqrt(variance) };
}

function numericOptions(selected) {
  return Object.keys(dataset.numeric).map((ci) =>
    '<option value="' + ci + '"' + (String(selected) === String(ci) ? ' selected' : '') + '>' + esc(dataset.headers[ci]) + '</option>').join('');
}

function renderDataset() {
  $('csvBody').hidden = false;
  const numericCols = Object.keys(dataset.numeric);
  $('datasetStrip').innerHTML =
    '<div class="stat"><span>Rows</span><strong>' + dataset.rows.length + '</strong></div>' +
    '<div class="stat"><span>Columns</span><strong>' + dataset.headers.length + '</strong></div>' +
    '<div class="stat"><span>Numeric columns</span><strong>' + numericCols.length + '</strong></div>' +
    '<div class="stat"><span>Source</span><strong style="font-size:1rem">' + esc(dataset.name) + '</strong></div>';

  $('statsTable').querySelector('tbody').innerHTML = numericCols.map((ci) => {
    const s = columnStats(dataset.numeric[ci]);
    return '<tr><td>' + esc(dataset.headers[ci]) + '</td><td>' + s.count + '</td><td>' + fmt(s.mean) + '</td><td>' +
      fmt(s.median) + '</td><td>' + fmt(s.min) + '</td><td>' + fmt(s.max) + '</td><td>' + fmt(s.std) + '</td></tr>';
  }).join('');

  const first = numericCols[0];
  $('chartColumn').innerHTML = numericOptions(first);
  $('regY').innerHTML = numericOptions(first);
  $('regX').innerHTML = '<option value="index">Row order (time trend)</option>' +
    numericCols.filter((ci) => ci !== first).map((ci) => '<option value="' + ci + '">' + esc(dataset.headers[ci]) + '</option>').join('');
  drawColumnChart();

  const previewRows = dataset.rows.slice(0, 10);
  $('previewHint').textContent = 'Showing ' + previewRows.length + ' of ' + dataset.rows.length + ' rows.';
  $('previewTable').innerHTML =
    '<thead><tr>' + dataset.headers.map((h) => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
    previewRows.map((r) => '<tr>' + r.map((c) => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('') + '</tbody>';
}

function axisScale(min, max) {
  if (min === max) { min -= 1; max += 1; }
  const pad = (max - min) * 0.08;
  return [Math.min(0, min - pad) === 0 && min >= 0 ? 0 : min - pad, max + pad];
}

function drawColumnChart() {
  if (!dataset) return;
  const ci = $('chartColumn').value, type = $('chartType').value;
  const vals = dataset.numeric[ci];
  if (!vals) { $('columnChart').innerHTML = '<div class="empty"><p>Select a numeric column.</p></div>'; return; }
  const W = 860, H = 320, m = { t: 18, r: 16, b: 44, l: 64 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const nums = vals.map((v) => v.value);
  const scale = axisScale(Math.min.apply(null, nums), Math.max.apply(null, nums));
  const y = (v) => m.t + ih - ((v - scale[0]) / (scale[1] - scale[0])) * ih;
  let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Chart of ' + esc(dataset.headers[ci]) + '">';
  for (let g = 0; g <= 4; g++) {
    const gv = scale[0] + (scale[1] - scale[0]) * g / 4, gy = y(gv);
    svg += '<line x1="' + m.l + '" y1="' + gy + '" x2="' + (W - m.r) + '" y2="' + gy + '" stroke="#e7eeea"/>' +
      '<text x="' + (m.l - 8) + '" y="' + (gy + 4) + '" text-anchor="end" font-size="11" fill="#5b6b66">' + fmt(gv, 0) + '</text>';
  }
  const step = iw / vals.length;
  if (type === 'bar') {
    const bw = Math.max(3, Math.min(46, step * 0.62));
    vals.forEach((v, i) => {
      const x = m.l + step * i + (step - bw) / 2;
      svg += '<rect x="' + x.toFixed(1) + '" y="' + y(Math.max(v.value, scale[0])).toFixed(1) + '" width="' + bw.toFixed(1) +
        '" height="' + Math.max(1, y(scale[0]) - y(v.value)).toFixed(1) + '" rx="3" fill="#0d9488"><title>' +
        esc(v.label) + ': ' + fmt(v.value) + '</title></rect>';
    });
  } else {
    const pts = vals.map((v, i) => (m.l + step * i + step / 2).toFixed(1) + ',' + y(v.value).toFixed(1)).join(' ');
    svg += '<polyline points="' + pts + '" fill="none" stroke="#0d9488" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>';
    vals.forEach((v, i) => {
      svg += '<circle cx="' + (m.l + step * i + step / 2).toFixed(1) + '" cy="' + y(v.value).toFixed(1) +
        '" r="3.5" fill="#fff" stroke="#0d9488" stroke-width="2"><title>' + esc(v.label) + ': ' + fmt(v.value) + '</title></circle>';
    });
  }
  const every = Math.ceil(vals.length / 12);
  vals.forEach((v, i) => {
    if (i % every === 0) {
      svg += '<text x="' + (m.l + step * i + step / 2).toFixed(1) + '" y="' + (H - 18) +
        '" text-anchor="middle" font-size="11" fill="#5b6b66">' + esc(String(v.label).slice(0, 10)) + '</text>';
    }
  });
  svg += '</svg>';
  $('columnChart').innerHTML = svg;
}

/* ---------- Regression ---------- */
function runRegression() {
  const err = $('regError'); err.hidden = true;
  if (!dataset) { err.textContent = 'Load a dataset first.'; err.hidden = false; return; }
  const yCol = $('regY').value, xSel = $('regX').value;
  const nForecast = Math.max(1, Math.min(24, parseInt($('forecastN').value, 10) || 3));
  const yVals = dataset.numeric[yCol];
  let pairs = [];
  if (xSel === 'index') {
    pairs = yVals.map((v, i) => ({ x: i + 1, y: v.value, label: v.label }));
  } else {
    const xMap = {};
    dataset.numeric[xSel].forEach((v) => { xMap[v.row] = v.value; });
    pairs = yVals.filter((v) => xMap[v.row] !== undefined)
      .map((v) => ({ x: xMap[v.row], y: v.value, label: v.label }));
  }
  if (pairs.length < 3) {
    err.textContent = 'Need at least 3 paired data points to fit a regression.';
    err.hidden = false; return;
  }
  const n = pairs.length;
  const mx = pairs.reduce((a, p) => a + p.x, 0) / n;
  const my = pairs.reduce((a, p) => a + p.y, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  pairs.forEach((p) => { sxy += (p.x - mx) * (p.y - my); sxx += Math.pow(p.x - mx, 2); syy += Math.pow(p.y - my, 2); });
  if (sxx === 0) { err.textContent = 'The X column has no variation, so a slope cannot be fitted.'; err.hidden = false; return; }
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const r2 = syy === 0 ? 1 : (sxy * sxy) / (sxx * syy);
  const predict = (x) => intercept + slope * x;

  // Forecast: extend X by its average step (sorted by X for step estimate).
  const sortedX = pairs.map((p) => p.x).slice().sort((a, b) => a - b);
  let stepSum = 0, stepCount = 0;
  for (let i = 1; i < sortedX.length; i++) {
    const d = sortedX[i] - sortedX[i - 1];
    if (d > 0) { stepSum += d; stepCount++; }
  }
  const step = stepCount ? stepSum / stepCount : 1;
  const maxX = sortedX[sortedX.length - 1];
  const forecast = [];
  for (let i = 1; i <= nForecast; i++) {
    const fx = maxX + step * i;
    forecast.push({ step: i, x: Math.round(fx * 1000) / 1000, y: Math.round(predict(fx) * 100) / 100 });
  }

  const xName = xSel === 'index' ? 'row order' : dataset.headers[xSel];
  lastRegression = {
    target: dataset.headers[yCol], predictor: xName, points: n,
    slope: Math.round(slope * 10000) / 10000, intercept: Math.round(intercept * 100) / 100,
    r2: Math.round(r2 * 10000) / 10000, forecast
  };

  $('regBody').hidden = false;
  $('regStrip').innerHTML =
    '<div class="stat"><span>Equation</span><strong style="font-size:1rem" class="mono">y = ' + fmt(intercept) + ' + ' + fmt(slope, 4) + '·x</strong></div>' +
    '<div class="stat"><span>R² (fit quality)</span><strong>' + r2.toFixed(3) + '</strong></div>' +
    '<div class="stat"><span>Slope</span><strong>' + fmt(slope, 4) + '</strong></div>' +
    '<div class="stat"><span>Data points</span><strong>' + n + '</strong></div>';
  $('forecastTable').querySelector('tbody').innerHTML = forecast.map((f) =>
    '<tr><td>+' + f.step + '</td><td>' + fmt(f.x) + '</td><td>' + fmt(f.y) + '</td></tr>').join('');
  drawRegressionChart(pairs, predict, forecast, xName, dataset.headers[yCol]);
  saveState();
}

function drawRegressionChart(pairs, predict, forecast, xName, yName) {
  const W = 860, H = 340, m = { t: 18, r: 16, b: 48, l: 64 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const allX = pairs.map((p) => p.x).concat(forecast.map((f) => f.x));
  const allY = pairs.map((p) => p.y).concat(forecast.map((f) => f.y));
  const xMin = Math.min.apply(null, allX), xMax = Math.max.apply(null, allX);
  const yScale = axisScale(Math.min.apply(null, allY), Math.max.apply(null, allY));
  const X = (v) => m.l + ((v - xMin) / ((xMax - xMin) || 1)) * iw;
  const Y = (v) => m.t + ih - ((v - yScale[0]) / (yScale[1] - yScale[0])) * ih;
  let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Regression scatter and trend line">';
  for (let g = 0; g <= 4; g++) {
    const gv = yScale[0] + (yScale[1] - yScale[0]) * g / 4, gy = Y(gv);
    svg += '<line x1="' + m.l + '" y1="' + gy + '" x2="' + (W - m.r) + '" y2="' + gy + '" stroke="#e7eeea"/>' +
      '<text x="' + (m.l - 8) + '" y="' + (gy + 4) + '" text-anchor="end" font-size="11" fill="#5b6b66">' + fmt(gv, 0) + '</text>';
  }
  const lineX1 = Math.min.apply(null, pairs.map((p) => p.x));
  svg += '<line x1="' + X(lineX1) + '" y1="' + Y(predict(lineX1)) + '" x2="' + X(xMax) + '" y2="' + Y(predict(xMax)) +
    '" stroke="#0f766e" stroke-width="2.5" stroke-linecap="round"/>';
  pairs.forEach((p) => {
    svg += '<circle cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) +
      '" r="4" fill="#0d9488" fill-opacity=".75"><title>' + esc(p.label) + ' — x ' + fmt(p.x) + ', y ' + fmt(p.y) + '</title></circle>';
  });
  forecast.forEach((f) => {
    svg += '<circle cx="' + X(f.x).toFixed(1) + '" cy="' + Y(f.y).toFixed(1) +
      '" r="5" fill="#fff" stroke="#0f766e" stroke-width="2.5"><title>Forecast +' + f.step + ': ' + fmt(f.y) + '</title></circle>';
  });
  svg += '<text x="' + (m.l + iw / 2) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="12" fill="#5b6b66">' +
    esc(xName) + ' → &nbsp;·&nbsp; hollow points = forecast of ' + esc(yName) + '</text></svg>';
  $('regChart').innerHTML = svg;
}

/* ---------- Exports ---------- */
function statsObject() {
  const out = {};
  Object.keys(dataset.numeric).forEach((ci) => {
    const s = columnStats(dataset.numeric[ci]);
    out[dataset.headers[ci]] = {
      count: s.count, mean: +s.mean.toFixed(4), median: +s.median.toFixed(4),
      min: s.min, max: s.max, stdDev: +s.std.toFixed(4)
    };
  });
  return out;
}

/* ---------- Persistence ---------- */
function saveState() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify({
      sentInput: $('sentInput').value,
      datasetName: dataset ? dataset.name : null,
      datasetCsv: dataset ? [dataset.headers.join(',')].concat(dataset.rows.map((r) => r.map(csvEscape).join(','))).join('\n') : null
    }));
  } catch (e) { /* storage full/unavailable — non-fatal */ }
}
function restoreState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return;
    const s = JSON.parse(raw);
    if (s.sentInput) { $('sentInput').value = s.sentInput; runSentiment(); }
    if (s.datasetCsv) loadDataset(s.datasetCsv, s.datasetName || 'restored dataset');
  } catch (e) { /* ignore corrupt state */ }
}

/* ---------- Wiring ---------- */
$('analyzeBtn').addEventListener('click', runSentiment);
$('sampleReviewsBtn').addEventListener('click', () => { $('sentInput').value = SAMPLE_REVIEWS; runSentiment(); });
$('clearSentBtn').addEventListener('click', () => {
  $('sentInput').value = ''; sentResults = []; renderSentiment(); saveState();
  $('sentHint').textContent = 'Cleared. Paste text or load the sample reviews to start again.';
});
$('sentFilter').addEventListener('change', renderSentItems);
$('exportSentJson').addEventListener('click', () => {
  download('sentiment-results.json', JSON.stringify(sentResults.map((r) => ({
    text: r.text, label: r.label, score: r.score, signalWords: r.hits
  })), null, 2), 'application/json');
});
$('exportSentCsv').addEventListener('click', () => {
  const lines = ['text,label,score'].concat(sentResults.map((r) =>
    [csvEscape(r.text), r.label, r.score].join(',')));
  download('sentiment-results.csv', lines.join('\n'), 'text/csv;charset=utf-8');
});
$('csvFile').addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => loadDataset(String(reader.result || ''), file.name);
  reader.onerror = () => { $('csvError').textContent = 'Could not read that file.'; $('csvError').hidden = false; };
  reader.readAsText(file);
  e.target.value = '';
});
$('sampleSalesBtn').addEventListener('click', () => loadDataset(SAMPLE_SALES, 'monthly-sales-sample.csv'));
$('parsePasteBtn').addEventListener('click', () => {
  const text = $('csvPaste').value.trim();
  if (!text) { $('csvError').textContent = 'Paste some CSV text first.'; $('csvError').hidden = false; return; }
  loadDataset(text, 'pasted-data.csv');
});
$('chartColumn').addEventListener('change', drawColumnChart);
$('chartType').addEventListener('change', drawColumnChart);
$('regY').addEventListener('change', () => {
  // Keep X options in sync so Y cannot also be X.
  const y = $('regY').value;
  const currentX = $('regX').value;
  $('regX').innerHTML = '<option value="index">Row order (time trend)</option>' +
    Object.keys(dataset.numeric).filter((ci) => ci !== y)
      .map((ci) => '<option value="' + ci + '">' + esc(dataset.headers[ci]) + '</option>').join('');
  if (currentX !== y && $('regX').querySelector('option[value="' + currentX + '"]')) $('regX').value = currentX;
});
$('runRegBtn').addEventListener('click', runRegression);
$('exportStatsJson').addEventListener('click', () => {
  if (!dataset) return;
  download('column-statistics.json', JSON.stringify({ dataset: dataset.name, rows: dataset.rows.length, columns: statsObject() }, null, 2), 'application/json');
});
$('exportStatsCsv').addEventListener('click', () => {
  if (!dataset) return;
  const stats = statsObject();
  const lines = ['column,count,mean,median,min,max,std_dev'].concat(Object.keys(stats).map((k) => {
    const s = stats[k];
    return [csvEscape(k), s.count, s.mean, s.median, s.min, s.max, s.stdDev].join(',');
  }));
  download('column-statistics.csv', lines.join('\n'), 'text/csv;charset=utf-8');
});
$('exportRegJson').addEventListener('click', () => {
  if (lastRegression) download('regression-model.json', JSON.stringify(lastRegression, null, 2), 'application/json');
});
$('exportRegCsv').addEventListener('click', () => {
  if (!lastRegression) return;
  const lines = ['step,x,forecast_y'].concat(lastRegression.forecast.map((f) => [f.step, f.x, f.y].join(',')));
  download('forecast.csv', lines.join('\n'), 'text/csv;charset=utf-8');
});
$('sentInput').addEventListener('input', saveState);

restoreState();

/* ---------- GSAP animations (progressive enhancement) ---------- */
(function animate() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || typeof window.gsap === 'undefined') return; // content stays visible
  try {
    if (window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);
    const items = document.querySelectorAll('.reveal');
    items.forEach((el) => {
      gsap.from(el, {
        y: 24, opacity: 0, duration: 0.7, ease: 'power2.out',
        scrollTrigger: window.ScrollTrigger ? { trigger: el, start: 'top 88%', once: true } : undefined,
        clearProps: 'transform,opacity'
      });
    });
    // Safety: never leave content hidden if something goes wrong.
    setTimeout(() => {
      items.forEach((el) => { el.style.opacity = ''; el.style.transform = ''; });
    }, 3500);
  } catch (e) { /* animations are optional */ }
})();
