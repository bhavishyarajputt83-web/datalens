// DataLens core library — dependency-free, works in browser and Node.
// CSV parsing (RFC 4180), type inference, statistics, correlation, data quality.

export function parseCSV(text) {
  if (typeof text !== 'string') throw new TypeError('parseCSV expects a string');
  let src = text.replace(/^\uFEFF/, '');
  const records = [];
  let field = '', record = [], inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') {
      if (field === '') inQuotes = true; else field += c;
    } else if (c === ',') { record.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      record.push(field); field = '';
      records.push(record); record = [];
    } else field += c;
  }
  if (inQuotes) throw new Error('Unterminated quoted field in CSV');
  if (field !== '' || record.length) { record.push(field); records.push(record); }
  const nonEmpty = records.filter(r => !(r.length === 1 && r[0].trim() === ''));
  if (!nonEmpty.length) return { headers: [], rows: [] };
  const rawHeaders = nonEmpty[0].map((h, i) => h.trim() || `column_${i + 1}`);
  const seen = new Map();
  const headers = rawHeaders.map(h => {
    const n = (seen.get(h) || 0) + 1; seen.set(h, n);
    return n === 1 ? h : `${h}_${n}`;
  });
  const rows = nonEmpty.slice(1).map(r => {
    const obj = {};
    headers.forEach((h, i) => { obj[h] = r[i] !== undefined ? r[i] : ''; });
    return obj;
  });
  return { headers, rows };
}

export function toCSV(headers, rows) {
  const esc = v => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return [headers.map(esc).join(','), ...rows.map(r => headers.map(h => esc(r[h])).join(','))].join('\n') + '\n';
}

const isMissing = v => v === null || v === undefined || String(v).trim() === '';
const BOOL = new Set(['true', 'false', 'yes', 'no']);
export function isNumberLike(v) {
  if (isMissing(v)) return false;
  const s = String(v).trim().replace(/,/g, '');
  return s !== '' && Number.isFinite(Number(s));
}
export function parseDateValue(v) {
  if (isMissing(v)) return null;
  const s = String(v).trim();
  if (!/^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?$/.test(s) && !/^\d{1,2}[\/-]\d{1,2}[\/-]\d{4}$/.test(s)) return null;
  const d = new Date(s.replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? null : d;
}
export function inferType(values) {
  const present = values.filter(v => !isMissing(v));
  if (!present.length) return 'text';
  const ratio = fn => present.filter(fn).length / present.length;
  if (ratio(v => BOOL.has(String(v).trim().toLowerCase())) >= 0.9) return 'boolean';
  if (ratio(isNumberLike) >= 0.9) return 'number';
  if (ratio(v => parseDateValue(v) !== null) >= 0.9) return 'date';
  return 'text';
}
export const toNumber = v => isNumberLike(v) ? Number(String(v).trim().replace(/,/g, '')) : null;

export function numericSummary(nums) {
  const xs = nums.filter(n => n !== null && Number.isFinite(n)).slice().sort((a, b) => a - b);
  if (!xs.length) return null;
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  const q = p => { const i = (xs.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return xs[lo] + (xs[hi] - xs[lo]) * (i - lo); };
  const variance = xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length;
  return { count: xs.length, min: xs[0], max: xs[xs.length - 1], mean, median: q(0.5), q1: q(0.25), q3: q(0.75), stddev: Math.sqrt(variance), sum: xs.reduce((a, b) => a + b, 0) };
}

export function columnStats(rows, header) {
  const values = rows.map(r => r[header]);
  const type = inferType(values);
  const missing = values.filter(isMissing).length;
  const present = values.filter(v => !isMissing(v)).map(v => String(v).trim());
  const freq = new Map();
  present.forEach(v => freq.set(v, (freq.get(v) || 0) + 1));
  const topValues = [...freq.entries()].map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)).slice(0, 10);
  const stats = { header, type, count: rows.length, missing, missingPct: rows.length ? missing / rows.length * 100 : 0, unique: freq.size, topValues };
  if (type === 'number') stats.numeric = numericSummary(values.map(toNumber));
  if (type === 'date') {
    const dates = values.map(parseDateValue).filter(Boolean).sort((a, b) => a - b);
    if (dates.length) stats.date = { min: dates[0].toISOString().slice(0, 10), max: dates[dates.length - 1].toISOString().slice(0, 10) };
  }
  return stats;
}
export const profileDataset = (headers, rows) => headers.map(h => columnStats(rows, h));

export function pearson(xs, ys) {
  const pairs = xs.map((x, i) => [x, ys[i]]).filter(([x, y]) => x !== null && y !== null && Number.isFinite(x) && Number.isFinite(y));
  if (pairs.length < 3) return null;
  const mx = pairs.reduce((a, p) => a + p[0], 0) / pairs.length;
  const my = pairs.reduce((a, p) => a + p[1], 0) / pairs.length;
  let num = 0, dx = 0, dy = 0;
  for (const [x, y] of pairs) { num += (x - mx) * (y - my); dx += (x - mx) ** 2; dy += (y - my) ** 2; }
  if (!dx || !dy) return null;
  return num / Math.sqrt(dx * dy);
}
export function correlationMatrix(headers, rows) {
  const numeric = headers.filter(h => inferType(rows.map(r => r[h])) === 'number');
  const cols = Object.fromEntries(numeric.map(h => [h, rows.map(r => toNumber(r[h]))]));
  return { columns: numeric, matrix: numeric.map(a => numeric.map(b => a === b ? 1 : pearson(cols[a], cols[b]))) };
}

export function outliersIQR(rows, header) {
  const nums = rows.map(r => toNumber(r[header])).filter(n => n !== null);
  const s = numericSummary(nums);
  if (!s) return { count: 0, lower: null, upper: null };
  const iqr = s.q3 - s.q1, lower = s.q1 - 1.5 * iqr, upper = s.q3 + 1.5 * iqr;
  return { count: nums.filter(n => n < lower || n > upper).length, lower, upper };
}

export function qualityReport(headers, rows) {
  const seen = new Map(); let duplicates = 0;
  for (const r of rows) {
    const key = headers.map(h => r[h]).join('\u0001');
    if (seen.has(key)) duplicates++; else seen.set(key, 1);
  }
  const columns = profileDataset(headers, rows).map(s => ({
    header: s.header, type: s.type, missing: s.missing, missingPct: +s.missingPct.toFixed(2), unique: s.unique,
    outliers: s.type === 'number' ? outliersIQR(rows, s.header).count : 0,
  }));
  const totalCells = headers.length * rows.length;
  const missingCells = columns.reduce((a, c) => a + c.missing, 0);
  return { rowCount: rows.length, columnCount: headers.length, duplicateRows: duplicates,
    missingCells, completenessPct: totalCells ? +(100 - missingCells / totalCells * 100).toFixed(2) : 100, columns };
}

export function cleanRows(headers, rows) {
  const seen = new Set(), out = [];
  for (const r of rows) {
    const clean = Object.fromEntries(headers.map(h => [h, typeof r[h] === 'string' ? r[h].trim() : r[h]]));
    const key = headers.map(h => clean[h]).join('\u0001');
    if (!seen.has(key)) { seen.add(key); out.push(clean); }
  }
  return out;
}

export function histogram(values, bins = 12) {
  const xs = values.filter(n => n !== null && Number.isFinite(n));
  if (!xs.length) return [];
  const min = Math.min(...xs), max = Math.max(...xs);
  if (min === max) return [{ from: min, to: max, count: xs.length }];
  const width = (max - min) / bins;
  const out = Array.from({ length: bins }, (_, i) => ({ from: min + i * width, to: min + (i + 1) * width, count: 0 }));
  xs.forEach(x => { out[Math.min(bins - 1, Math.floor((x - min) / width))].count++; });
  return out;
}

const fmt = n => n === null || n === undefined ? '—' : (Math.abs(n) >= 1000 ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : +n.toFixed(4)).toString();
export function markdownSummary(headers, rows, title = 'DataLens Summary') {
  const q = qualityReport(headers, rows);
  const lines = [`# ${title}`, '', `- Rows: ${q.rowCount}`, `- Columns: ${q.columnCount}`,
    `- Duplicate rows: ${q.duplicateRows}`, `- Completeness: ${q.completenessPct}%`, '',
    '| Column | Type | Missing % | Unique | Min | Max | Mean | Median | Std dev |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|'];
  for (const s of profileDataset(headers, rows)) {
    const n = s.numeric;
    lines.push(`| ${s.header} | ${s.type} | ${s.missingPct.toFixed(1)} | ${s.unique} | ${n ? fmt(n.min) : '—'} | ${n ? fmt(n.max) : '—'} | ${n ? fmt(n.mean) : '—'} | ${n ? fmt(n.median) : '—'} | ${n ? fmt(n.stddev) : '—'} |`);
  }
  lines.push('', '_Generated locally by DataLens. Verify figures against your source data._');
  return lines.join('\n') + '\n';
}
