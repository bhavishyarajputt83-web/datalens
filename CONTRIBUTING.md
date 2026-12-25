# Contributing to DataLens

Thanks for your interest! DataLens is intentionally dependency-free.

## Ground rules
- No runtime dependencies, no CDN assets, no tracking or network calls with user data.
- Every library change needs a test in `test/datalens.test.js` (`npm test` must pass).
- Keep the UI accessible: labels, keyboard focus, sufficient contrast.

## Workflow
1. Fork and branch from `main`.
2. Make your change; run `npm test` and try the app with `npm run serve`.
3. Open a pull request describing the change and how you verified it.
