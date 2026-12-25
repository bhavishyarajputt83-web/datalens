![DataLens](assets/banner.svg)

# DataLens

A free, open-source, in-browser CSV data explorer for analysts. Drop in a CSV file and get instant column profiling, charts, a correlation matrix and a data-quality report — **entirely on your own machine**. No uploads, no accounts, no tracking.

## Features

- Drag & drop, file picker, or paste CSV (RFC 4180 parsing: quoted fields, embedded commas/newlines, BOM, CRLF)
- Automatic type inference: number, date, boolean, text
- Column profile: missing values, unique counts, min/max/mean/median/stddev, top values
- Charts as inline SVG: histogram (numeric), top-values bar chart (categorical), line chart (date + numeric)
- Pearson correlation matrix for numeric columns
- Data-quality report: completeness, duplicate rows, missing %, IQR outliers
- Sortable, searchable, paginated data table
- Export cleaned CSV (trimmed, de-duplicated) and a Markdown summary report
- Bundled SAMPLE dataset so you can try everything immediately

## Privacy

All parsing and analysis run in your browser. Your data is never sent anywhere. This makes DataLens suitable for a first look at sensitive exports before they go into heavier tools.

## Run locally

```bash
npm run serve        # then open http://localhost:8000
npm test             # node --test, zero dependencies
```

Opening `index.html` via `file://` works for your own files, but the SAMPLE dataset button needs a server (browsers block `fetch` on `file://`).

## Library

The core logic in `src/datalens.js` is a dependency-free ES module usable in Node or the browser:

```js
import { parseCSV, profileDataset, qualityReport } from './src/datalens.js';
const { headers, rows } = parseCSV(csvText);
console.log(profileDataset(headers, rows));
console.log(qualityReport(headers, rows));
```

## Limitations

- Designed for exploratory analysis of small-to-medium CSVs (a few MB). Very large files may be slow.
- Type inference is heuristic (90% rule); always sanity-check column types.
- Correlation is Pearson only and pairwise-complete; correlation is not causation.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Bug reports and feature ideas are welcome via GitHub issues.

## License

MIT © Bhavishya Rajput. See [LICENSE](LICENSE).
