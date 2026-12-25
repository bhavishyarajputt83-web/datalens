import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCSV, toCSV, inferType, columnStats, pearson, correlationMatrix, qualityReport, cleanRows, histogram, markdownSummary, numericSummary } from '../src/datalens.js';

const SAMPLE = 'date,city,sales,active\n2026-01-01,"Delhi, India",120.5,true\n2026-01-02,Mumbai,98,false\n2026-01-03,Delhi,,"yes"\n2026-01-02,Mumbai,98,false\n';

test('parseCSV handles quotes, commas, CRLF and BOM', () => {
  const { headers, rows } = parseCSV('\uFEFFa,b\r\n"say ""hi""","x,y"\r\n1,2');
  assert.deepEqual(headers, ['a', 'b']);
  assert.equal(rows[0].a, 'say "hi"'); assert.equal(rows[0].b, 'x,y'); assert.equal(rows.length, 2);
});
test('parseCSV dedupes headers and pads short rows', () => {
  const { headers, rows } = parseCSV('a,a,b\n1,2\n');
  assert.deepEqual(headers, ['a', 'a_2', 'b']); assert.equal(rows[0].b, '');
});
test('parseCSV empty and unterminated quote', () => {
  assert.deepEqual(parseCSV(''), { headers: [], rows: [] });
  assert.throws(() => parseCSV('a\n"oops'), /Unterminated/);
});
test('toCSV round-trips', () => {
  const { headers, rows } = parseCSV(SAMPLE);
  assert.deepEqual(parseCSV(toCSV(headers, rows)), { headers, rows });
});
test('inferType number/date/boolean/text', () => {
  assert.equal(inferType(['1', '2.5', '-3', '']), 'number');
  assert.equal(inferType(['2026-01-01', '2026-02-01']), 'date');
  assert.equal(inferType(['true', 'false', 'yes']), 'boolean');
  assert.equal(inferType(['Delhi', 'Mumbai', '1']), 'text');
  assert.equal(inferType(['', '']), 'text');
});
test('numericSummary statistics', () => {
  const s = numericSummary([1, 2, 3, 4]);
  assert.equal(s.mean, 2.5); assert.equal(s.median, 2.5); assert.equal(s.min, 1); assert.equal(s.max, 4);
  assert.ok(Math.abs(s.stddev - Math.sqrt(1.25)) < 1e-9);
  assert.equal(numericSummary([]), null);
});
test('columnStats missing, unique, top values', () => {
  const { rows } = parseCSV(SAMPLE);
  const city = columnStats(rows, 'city');
  assert.equal(city.type, 'text'); assert.equal(city.unique, 3);
  const sales = columnStats(rows, 'sales');
  assert.equal(sales.type, 'number'); assert.equal(sales.missing, 1);
  assert.equal(columnStats(rows, 'date').date.min, '2026-01-01');
});
test('pearson and correlation matrix', () => {
  assert.ok(Math.abs(pearson([1, 2, 3], [2, 4, 6]) - 1) < 1e-9);
  assert.ok(Math.abs(pearson([1, 2, 3], [6, 4, 2]) + 1) < 1e-9);
  assert.equal(pearson([1, 1, 1], [1, 2, 3]), null);
  const { columns, matrix } = correlationMatrix(['x', 'y', 'label'], [{ x: '1', y: '2', label: 'a' }, { x: '2', y: '4', label: 'b' }, { x: '3', y: '6', label: 'c' }]);
  assert.deepEqual(columns, ['x', 'y']); assert.equal(matrix[0][0], 1);
});
test('qualityReport duplicates, missing, outliers', () => {
  const { headers, rows } = parseCSV(SAMPLE);
  const q = qualityReport(headers, rows);
  assert.equal(q.rowCount, 4); assert.equal(q.duplicateRows, 1); assert.equal(q.missingCells, 1);
  const big = Array.from({ length: 20 }, (_, i) => ({ v: String(i + 1) })).concat({ v: '1000' });
  assert.equal(qualityReport(['v'], big).columns[0].outliers, 1);
});
test('cleanRows trims and dedupes', () => {
  assert.equal(cleanRows(['a'], [{ a: ' x ' }, { a: 'x' }, { a: 'y' }]).length, 2);
});
test('histogram bins sum to count', () => {
  const h = histogram([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5);
  assert.equal(h.reduce((a, b) => a + b.count, 0), 10);
  assert.deepEqual(histogram([]), []);
  assert.equal(histogram([7, 7])[0].count, 2);
});
test('markdownSummary contains table and counts', () => {
  const { headers, rows } = parseCSV(SAMPLE);
  const md = markdownSummary(headers, rows);
  assert.match(md, /Rows: 4/); assert.match(md, /\| sales \| number \|/);
});
