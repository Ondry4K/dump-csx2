# dump-csx2

`extract-page-css.js` is a browser-side script meant to be pasted into DevTools on the page you want to export.

What it does:

- Aborts if the page appears to be rendered by React. Framework apps are intentionally unsupported for now.
- Collects readable CSS rules that actually match the current document.
- Fetches external stylesheets when the browser allows it, recursively flattens `@import`, and tries to rebuild a portable bundle that is closer to the website's original CSS structure.
- Attempts to inline CSS `url(...)` assets such as images and fonts as base64 `data:` URLs so the exported bundle is portable.
- Groups likely Tailwind-style output into `theme`, `base`, `components`, and `utilities` segments when those patterns are detectable.
- Writes a computed-style fallback stylesheet, which helps flatten utility-driven setups such as Tailwind into plain CSS when direct source recovery is incomplete.
- Prints a styled console report with warnings, timing, and output summaries.
- Downloads a primary portable bundle plus related files:
  - `dump-csx2.portable.css`
  - `dump-csx2.theme.css`
  - `dump-csx2.base.css`
  - `dump-csx2.components.css`
  - `dump-csx2.utilities.css`
  - `dump-csx2.other.css`
  - `dump-csx2.fallback.css`
  - `dump-csx2.report.json`

Usage:

1. Open the target page in your browser.
2. Open DevTools.
3. Paste the contents of [extract-page-css.js](/Users/ondry/Documents/Dump-csx2/extract-page-css.js) into the console.
4. Allow the downloads.

Notes:

- This is still a browser-side script. It can only fetch and inline resources that the current page is allowed to access. It cannot bypass CORS for blocked stylesheets or assets; those failures are reported in `dump-csx2.report.json`.
- The generated CSS files include a small MIT header so reused dumps stay attributable.
- Large assets are skipped instead of being inlined indefinitely, to avoid turning the output into an unusable blob.
- The fallback stylesheet is intentionally verbose. For Stylus workflows, start with `dump-csx2.portable.css` and only add fallback rules when the source page depends on inaccessible or runtime-generated styling.
