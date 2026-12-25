import { parseCSV, toCSV, profileDataset, correlationMatrix, qualityReport, cleanRows, histogram, markdownSummary, toNumber, parseDateValue } from './src/datalens.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => n === null || n === undefined || Number.isNaN(n) ? '—' : (Math.abs(n) >= 1000 ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(+n.toFixed(3)));
let headers = [], rows = [], profile = [], sortCol = null, sortDir = 1, page = 0, datasetName = 'dataset';

function load(text, name) {
  try {
    const parsed = parseCSV(text);
    if (!parsed.headers.length) throw new Error('No columns found. Is this a CSV with a header row?');
    headers = parsed.headers; rows = parsed.rows; datasetName = name; page = 0; sortCol = null;
    profile = profileDataset(headers, rows);
    $('status').textContent = `Loaded ${name}: ${rows.length} rows × ${headers.length} columns.`;
    renderAll();
  } catch (e) { $('status').textContent = 'Could not parse CSV: ' + e.message; }
}
function renderAll() {
  $('results').hidden = false;
  const q = qualityReport(headers, rows);
  $('summaryCards').innerHTML = [[q.rowCount, 'Rows'], [q.columnCount, 'Columns'],
    [profile.filter(p => p.type === 'number').length, 'Numeric columns'],
    [q.completenessPct + '%', 'Completeness'], [q.duplicateRows, 'Duplicate rows']]
    .map(([v, l]) => `<div class="card"><b>${esc(v)}</b><span>${l}</span></div>`).join('');
  $('profileTable').innerHTML = '<tr><th>Column</th><th>Type</th><th>Missing</th><th>Unique</th><th>Min</th><th>Max</th><th>Mean</th><th>Median</th><th>Std dev</th><th>Top value</th></tr>' +
    profile.map(p => `<tr><td>${esc(p.header)}</td><td><span class="badge">${p.type}</span></td><td>${p.missing} (${p.missingPct.toFixed(1)}%)</td><td>${p.unique}</td>` +
      (p.numeric ? `<td>${fmt(p.numeric.min)}</td><td>${fmt(p.numeric.max)}</td><td>${fmt(p.numeric.mean)}</td><td>${fmt(p.numeric.median)}</td><td>${fmt(p.numeric.stddev)}</td>`
        : p.date ? `<td colspan="5">${p.date.min} → ${p.date.max}</td>` : '<td colspan="5">—</td>') +
      `<td>${p.topValues[0] ? esc(p.topValues[0].value) + ' (' + p.topValues[0].count + ')' : '—'}</td></tr>`).join('');
  const opts = headers.map(h => `<option>${esc(h)}</option>`).join('');
  $('chartCol').innerHTML = opts; $('chartCol2').innerHTML = opts;
  const num = profile.find(p => p.type === 'number'); if (num) $('chartCol').value = num.header;
  drawChart(); drawCorr(); drawQuality(q); drawTable();
}
function bars(data, color = '#38bdf8') {
  const W = 900, H = 320, pad = 46, max = Math.max(...data.map(d => d.count), 1);
  const bw = (W - pad * 2) / data.length;
  return `<svg viewBox="0 0 ${W} ${H}" role="img">${data.map((d, i) => {
    const h = (H - pad * 2) * d.count / max, x = pad + i * bw, y = H - pad - h;
    return `<rect x="${x + 2}" y="${y}" width="${Math.max(2, bw - 4)}" height="${h}" fill="${color}"><title>${esc(d.label)}: ${d.count}</title></rect>` +
      `<text x="${x + bw / 2}" y="${H - pad + 16}" fill="#94a3b8" font-size="11" text-anchor="middle">${esc(String(d.label).slice(0, 12))}</text>` +
      `<text x="${x + bw / 2}" y="${y - 5}" fill="#f1f5f9" font-size="11" text-anchor="middle">${d.count}</text>`;
  }).join('')}</svg>`;
}
function drawChart() {
  const col = $('chartCol').value, col2 = $('chartCol2').value;
  const p = profile.find(x => x.header === col), p2 = profile.find(x => x.header === col2);
  if (!p) return;
  if (p.type === 'date' && p2?.type === 'number') {
    const pts = rows.map(r => [parseDateValue(r[col]), toNumber(r[col2])]).filter(([d, v]) => d && v !== null).sort((a, b) => a[0] - b[0]);
    if (pts.length > 1) {
      const W = 900, H = 320, pad = 46, xs = pts.map(d => d[0].getTime()), ys = pts.map(d => d[1]);
      const sx = v => pad + (W - pad * 2) * (v - Math.min(...xs)) / Math.max(1, Math.max(...xs) - Math.min(...xs));
      const sy = v => H - pad - (H - pad * 2) * (v - Math.min(...ys)) / Math.max(1e-9, Math.max(...ys) - Math.min(...ys));
      $('chart').innerHTML = `<svg viewBox="0 0 ${W} ${H}"><polyline fill="none" stroke="#4ade80" stroke-width="2.5" points="${pts.map(d => sx(d[0].getTime()) + ',' + sy(d[1])).join(' ')}"/></svg>`;
      $('chartHint').textContent = `Line chart: ${col2} over ${col} (${pts.length} points).`;
      return;
    }
  }
  if (p.type === 'number') {
    const h = histogram(rows.map(r => toNumber(r[col])), 14);
    $('chart').innerHTML = bars(h.map(b => ({ label: fmt(b.from), count: b.count })));
    $('chartHint').textContent = `Histogram of ${col} (14 bins). Hover a bar for its range start and count.`;
  } else {
    $('chart').innerHTML = bars(p.topValues.map(t => ({ label: t.value, count: t.count })), '#4ade80');
    $('chartHint').textContent = `Top values of ${col}. For a line chart, pick a date column first and a numeric second column.`;
  }
}
function drawCorr() {
  const { columns, matrix } = correlationMatrix(headers, rows);
  if (columns.length < 2) { $('corrTable').innerHTML = '<tr><td>Need at least two numeric columns.</td></tr>'; return; }
  $('corrTable').innerHTML = '<tr><th></th>' + columns.map(c => `<th>${esc(c)}</th>`).join('') + '</tr>' +
    columns.map((c, i) => `<tr><th>${esc(c)}</th>` + matrix[i].map(v => {
      const bg = v === null ? 'transparent' : v >= 0 ? `rgba(74,222,128,${Math.abs(v) * .55})` : `rgba(248,113,113,${Math.abs(v) * .55})`;
      return `<td style="background:${bg}">${v === null ? '—' : v.toFixed(2)}</td>`;
    }).join('') + '</tr>').join('');
}
function drawQuality(q) {
  $('quality').innerHTML = `<p>Completeness <strong class="${q.completenessPct >= 95 ? 'good' : 'warn'}">${q.completenessPct}%</strong> · Duplicate rows <strong>${q.duplicateRows}</strong> · Missing cells <strong>${q.missingCells}</strong></p>` +
    '<div class="tablewrap"><table><tr><th>Column</th><th>Type</th><th>Missing %</th><th>Unique</th><th>Outliers (IQR)</th></tr>' +
    q.columns.map(c => `<tr><td>${esc(c.header)}</td><td>${c.type}</td><td class="${c.missingPct > 10 ? 'warn' : ''}">${c.missingPct}%</td><td>${c.unique}</td><td class="${c.outliers ? 'warn' : ''}">${c.outliers}</td></tr>`).join('') + '</table></div>';
}
function filteredRows() {
  const q = $('search').value.trim().toLowerCase();
  let out = q ? rows.filter(r => headers.some(h => String(r[h]).toLowerCase().includes(q))) : rows.slice();
  if (sortCol) {
    const p = profile.find(x => x.header === sortCol);
    out.sort((a, b) => {
      const x = p?.type === 'number' ? toNumber(a[sortCol]) ?? -Infinity : String(a[sortCol]);
      const y = p?.type === 'number' ? toNumber(b[sortCol]) ?? -Infinity : String(b[sortCol]);
      return (x < y ? -1 : x > y ? 1 : 0) * sortDir;
    });
  }
  return out;
}
function drawTable() {
  const data = filteredRows(), size = +$('pageSize').value;
  const pages = Math.max(1, Math.ceil(data.length / size));
  page = Math.min(page, pages - 1);
  const slice = data.slice(page * size, page * size + size);
  $('dataTable').innerHTML = '<tr>' + headers.map(h => `<th class="sortable" data-col="${esc(h)}" title="Click to sort">${esc(h)}${sortCol === h ? (sortDir > 0 ? ' ↑' : ' ↓') : ''}</th>`).join('') + '</tr>' +
    slice.map(r => '<tr>' + headers.map(h => `<td>${esc(r[h])}</td>`).join('') + '</tr>').join('');
  $('pageInfo').textContent = `Page ${page + 1} of ${pages} · ${data.length} rows`;
  document.querySelectorAll('th.sortable').forEach(th => th.onclick = () => {
    if (sortCol === th.dataset.col) sortDir *= -1; else { sortCol = th.dataset.col; sortDir = 1; }
    drawTable();
  });
}
const download = (name, text, type = 'text/plain') => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
const drop = $('drop');
drop.onclick = () => $('file').click();
drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') $('file').click(); };
['dragover', 'dragenter'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('drag'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('drag'); }));
drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) f.text().then(t => load(t, f.name)); });
$('file').onchange = e => { const f = e.target.files[0]; if (f) f.text().then(t => load(t, f.name)); };
$('pasteBtn').onclick = () => load($('paste').value, 'pasted CSV');
$('sampleBtn').onclick = async () => {
  try { const r = await fetch('data/sample.csv'); if (!r.ok) throw 0; load(await r.text(), 'SAMPLE dataset'); }
  catch { $('status').textContent = 'Sample file needs a local server or GitHub Pages (file:// blocks fetch). Run: npm run serve'; }
};
$('chartCol').onchange = drawChart; $('chartCol2').onchange = drawChart;
$('search').oninput = () => { page = 0; drawTable(); };
$('pageSize').onchange = () => { page = 0; drawTable(); };
$('prevPage').onclick = () => { page = Math.max(0, page - 1); drawTable(); };
$('nextPage').onclick = () => { page++; drawTable(); };
$('exportCsv').onclick = () => download(datasetName.replace(/\W+/g, '-') + '-cleaned.csv', toCSV(headers, cleanRows(headers, rows)), 'text/csv');
$('exportMd').onclick = () => download(datasetName.replace(/\W+/g, '-') + '-summary.md', markdownSummary(headers, rows, 'DataLens Summary — ' + datasetName), 'text/markdown');
