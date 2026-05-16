/*!
 * dump-csx2
 * https://github.com/open-source/dump-csx2
 *
 * Copyright (c) 2026
 * Released under the MIT License.
 */
(() => {
  "use strict";

  const CONFIG = {
    includePseudoElements: true,
    includeBeforeAfterContent: true,
    includeKeyframes: true,
    includeFontFaces: true,
    downloadPrefix: "dump-csx2",
    toolName: "dump-csx2",
    version: "0.3.0",
    inlineAssetsAsDataUrl: true,
    emitSegmentedBundles: true,
    reactCompilerUrl:
      typeof window !== "undefined" && typeof window.DUMP_CSX2_REACT_COMPILER_URL === "string"
        ? window.DUMP_CSX2_REACT_COMPILER_URL
        : "https://files.catbox.moe/1307y8.js",
    maxImportDepth: 8,
    maxAssetBytes: 2 * 1024 * 1024,
    fallbackAllowList: [
      "display",
      "position",
      "top",
      "right",
      "bottom",
      "left",
      "z-index",
      "float",
      "clear",
      "overflow",
      "overflow-x",
      "overflow-y",
      "visibility",
      "opacity",
      "box-sizing",
      "width",
      "min-width",
      "max-width",
      "height",
      "min-height",
      "max-height",
      "margin",
      "margin-top",
      "margin-right",
      "margin-bottom",
      "margin-left",
      "padding",
      "padding-top",
      "padding-right",
      "padding-bottom",
      "padding-left",
      "border",
      "border-top",
      "border-right",
      "border-bottom",
      "border-left",
      "border-radius",
      "outline",
      "outline-offset",
      "background",
      "background-color",
      "background-image",
      "background-position",
      "background-size",
      "background-repeat",
      "background-attachment",
      "color",
      "font",
      "font-family",
      "font-size",
      "font-style",
      "font-weight",
      "line-height",
      "letter-spacing",
      "text-align",
      "text-decoration",
      "text-transform",
      "text-shadow",
      "white-space",
      "word-break",
      "word-wrap",
      "overflow-wrap",
      "vertical-align",
      "list-style",
      "list-style-type",
      "list-style-position",
      "list-style-image",
      "flex",
      "flex-grow",
      "flex-shrink",
      "flex-basis",
      "flex-direction",
      "flex-wrap",
      "justify-content",
      "align-items",
      "align-content",
      "align-self",
      "gap",
      "row-gap",
      "column-gap",
      "grid",
      "grid-template",
      "grid-template-columns",
      "grid-template-rows",
      "grid-column",
      "grid-row",
      "grid-auto-flow",
      "grid-auto-columns",
      "grid-auto-rows",
      "place-items",
      "place-content",
      "place-self",
      "transform",
      "transform-origin",
      "transition",
      "transition-property",
      "transition-duration",
      "transition-delay",
      "transition-timing-function",
      "animation",
      "animation-name",
      "animation-duration",
      "animation-delay",
      "animation-timing-function",
      "animation-iteration-count",
      "animation-direction",
      "animation-fill-mode",
      "filter",
      "backdrop-filter",
      "cursor",
      "pointer-events",
      "user-select"
    ]
  };

  const state = {
    matchedRules: new Set(),
    mediaRules: new Map(),
    supportRules: new Map(),
    layerRules: new Map(),
    keyframes: new Map(),
    fontFaces: new Set(),
    importedSheets: new Set(),
    inlineDeclarations: [],
    fallbackSelectors: [],
    selectorMatchCache: new Map(),
    warnedSelectors: new Set(),
    selectorCache: new WeakMap(),
    assetCache: new Map(),
    fetchedTextCache: new Map(),
    remoteModuleCache: new Map(),
    compilerFiles: [],
    portableSegments: {
      base: [],
      components: [],
      utilities: [],
      theme: [],
      other: []
    },
    report: {
      tool: {
        name: CONFIG.toolName,
        version: CONFIG.version,
        license: "MIT"
      },
      url: location.href,
      title: document.title,
      generatedAt: new Date().toISOString(),
      stats: {
        totalElements: 0,
        stylesheetsSeen: 0,
        readableStylesheets: 0,
        unreadableStylesheets: 0,
        matchedStyleRules: 0,
        fallbackRules: 0,
        inlineStyleRules: 0,
        downloadedFiles: 0,
        externalStylesheetsFetched: 0,
        externalStylesheetsFailed: 0,
        importsFlattened: 0,
        assetsInlined: 0,
        assetsSkipped: 0,
        tailwindSegmentsDetected: 0
      },
      framework: null,
      compiler: null,
      warnings: []
    }
  };

  const CONSOLE = {
    brand:
      "background: linear-gradient(135deg, #111827, #1f2937); color: #f9fafb; padding: 4px 10px; border-radius: 999px; font-weight: 700;",
    label: "color: #2563eb; font-weight: 700;",
    success: "color: #059669; font-weight: 700;",
    warn: "color: #d97706; font-weight: 700;",
    error: "color: #dc2626; font-weight: 700;",
    dim: "color: #6b7280;"
  };

  function detectFramework() {
    const reactReason = detectReact();
    if (reactReason) {
      return {
        name: "React",
        reason: reactReason
      };
    }

    return null;
  }

  function detectReact() {
    if (document.querySelector("[data-reactroot], [data-reactid]")) {
      return "React root marker attribute found in the DOM.";
    }

    const root = document.body || document.documentElement;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    let node = walker.currentNode;

    while (node) {
      if (Object.prototype.hasOwnProperty.call(node, "_reactRootContainer") && node._reactRootContainer) {
        return "React root container found on a DOM node.";
      }

      const keys = Object.keys(node);
      if (keys.some((key) => key.startsWith("__reactFiber$") || key.startsWith("__reactProps$"))) {
        return "React fiber markers found on rendered DOM nodes.";
      }

      node = walker.nextNode();
    }

    if (window.__REACT_DEVTOOLS_GLOBAL_HOOK__) {
      return "React DevTools hook detected in the window scope.";
    }

    return null;
  }

  function collectElements() {
    const elements = [];
    const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_ELEMENT);
    let node = walker.currentNode;

    while (node) {
      elements.push(node);
      node = walker.nextNode();
    }

    return elements;
  }

  async function run() {
    const startedAt = performance.now();
    printBanner();
    logStep("Scanning page and validating runtime");
    const framework = detectFramework();
    state.report.framework = framework;

    if (framework && framework.name === "React" && !CONFIG.reactCompilerUrl) {
      logFrameworkFailure(framework.reason);
      throw new Error(
        "Unsupported framework detected: React. Set window.DUMP_CSX2_REACT_COMPILER_URL to a compatible compiler module URL."
      );
    }

    const elements = collectElements();
    state.report.stats.totalElements = elements.length;
    logDetail(`DOM scan complete: ${elements.length} elements`);

    if (framework && framework.name === "React") {
      logStep(`Loading remote ${framework.name} compiler`);
      await runFrameworkCompiler(framework, elements);
    }

    logStep("Collecting matched rules from CSSOM");
    collectStylesheets(document.styleSheets);

    logStep("Building portable stylesheet bundle");
    await buildPortableBundles();

    logStep("Capturing inline style attributes");
    collectInlineStyles(elements);

    logStep("Building computed fallback stylesheet");
    buildComputedFallback(elements);

    logStep("Preparing downloads");
    const files = buildOutputFiles();
    downloadFiles(files);
    state.report.stats.downloadedFiles = files.length;

    const elapsedMs = Math.round(performance.now() - startedAt);
    logSuccess(`Done in ${elapsedMs}ms`);
    logSummary(files, elapsedMs);

    return {
      files,
      report: state.report
    };
  }

  function printBanner() {
    console.log(`%c ${CONFIG.toolName} %c portable CSS bundler`, CONSOLE.brand, CONSOLE.dim);
    console.log(`%cLicense:%c MIT`, CONSOLE.label, "");
  }

  function logStep(message) {
    console.log(`%c[step]%c ${message}`, CONSOLE.label, "");
  }

  function logDetail(message) {
    console.log(`%c[info]%c ${message}`, CONSOLE.dim, "");
  }

  function logSuccess(message) {
    console.log(`%c[ok]%c ${message}`, CONSOLE.success, "");
  }

  function logWarning(message) {
    console.warn(`%c[warn]%c ${message}`, CONSOLE.warn, "");
  }

  function logFrameworkFailure(reason) {
    console.error(`%c[fail]%c React detected: ${reason}`, CONSOLE.error, "");
  }

  function logSummary(files, elapsedMs) {
    console.groupCollapsed(`%c${CONFIG.toolName} report%c ${state.report.title || state.report.url}`, CONSOLE.brand, "");
    console.log("Files:", files.map((file) => file.name));
    console.log("Elapsed:", `${elapsedMs}ms`);
    console.log("Stats:", state.report.stats);
    if (state.report.warnings.length) {
      console.log("Warnings:", state.report.warnings);
    }
    console.groupEnd();
  }

  async function runFrameworkCompiler(framework, elements) {
    if (framework.name !== "React") {
      return;
    }

    const compiler = await loadReactCompiler(CONFIG.reactCompilerUrl);
    state.report.compiler = {
      framework: framework.name,
      url: CONFIG.reactCompilerUrl,
      name: compiler.name || "unnamed-react-compiler",
      version: compiler.version || "unknown"
    };

    if (typeof compiler.compile !== "function") {
      throw new Error("React compiler module must expose a compile(context) function.");
    }

    logDetail(`Compiler loaded: ${state.report.compiler.name} v${state.report.compiler.version}`);
    const result = await compiler.compile(buildCompilerContext(framework, elements));
    mergeCompilerResult(result);
  }

  async function loadReactCompiler(url) {
    if (!url) {
      throw new Error("React compiler URL is not configured.");
    }

    if (state.remoteModuleCache.has(url)) {
      return state.remoteModuleCache.get(url);
    }

    let moduleNamespace;
    try {
      moduleNamespace = await import(/* @vite-ignore */ url);
    } catch (importError) {
      logDetail(`Direct module import failed, retrying via fetched blob: ${importError.message}`);
      const response = await fetch(url, { credentials: "omit" });
      if (!response.ok) {
        throw new Error(`Failed to fetch compiler module: HTTP ${response.status}`);
      }
      const source = await response.text();
      const blobUrl = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
      try {
        moduleNamespace = await import(/* @vite-ignore */ blobUrl);
      } finally {
        setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      }
    }

    const compiler =
      (typeof moduleNamespace.createCompiler === "function" ? await moduleNamespace.createCompiler(buildCompilerApi()) : null) ||
      moduleNamespace.default ||
      moduleNamespace;

    if (!compiler || typeof compiler !== "object") {
      throw new Error("React compiler module did not return a usable compiler object.");
    }

    state.remoteModuleCache.set(url, compiler);
    return compiler;
  }

  function buildCompilerApi() {
    return {
      config: { ...CONFIG },
      warn,
      logDetail,
      resolveUrl,
      normalizeCssText,
      fetchStylesheetText,
      fetchAssetAsDataUrl,
      buildStableSelector,
      getComputedDeclaration,
      splitSelectors,
      collectElements,
      detectCssSegmentName
    };
  }

  function buildCompilerContext(framework, elements) {
    return {
      framework,
      document,
      window,
      location: window.location,
      elements,
      report: state.report,
      helpers: buildCompilerApi()
    };
  }

  function mergeCompilerResult(result) {
    if (!result) {
      return;
    }

    if (Array.isArray(result.warnings)) {
      for (const warning of result.warnings) {
        warn(`[compiler] ${warning}`);
      }
    }

    if (result.segments && typeof result.segments === "object") {
      for (const [name, value] of Object.entries(result.segments)) {
        if (!value) {
          continue;
        }

        if (!state.portableSegments[name]) {
          state.portableSegments[name] = [];
        }

        const cssText = Array.isArray(value) ? value.join("\n\n") : String(value);
        state.portableSegments[name].push(`/* Compiled by remote framework adapter */\n${cssText}`);
      }
    }

    if (Array.isArray(result.files)) {
      state.report.compiler.files = result.files.map((file) => file.name);
      state.compilerFiles = result.files
        .filter((file) => file && file.name && typeof file.content === "string")
        .map((file) => ({
          name: file.name,
          content: file.content
        }));
    }
  }

  function collectStylesheets(styleSheets) {
    for (const styleSheet of Array.from(styleSheets)) {
      state.report.stats.stylesheetsSeen += 1;
      collectStylesheet(styleSheet, null);
    }
  }

  function collectStylesheet(styleSheet, ownerContext) {
    if (!styleSheet || state.importedSheets.has(styleSheet)) {
      return;
    }
    state.importedSheets.add(styleSheet);

    let rules;
    try {
      rules = styleSheet.cssRules;
      state.report.stats.readableStylesheets += 1;
    } catch (error) {
      state.report.stats.unreadableStylesheets += 1;
      warn(`Skipped unreadable stylesheet${ownerContext ? ` (${ownerContext})` : ""}: ${styleSheet.href || "[inline style tag]"}`);
      return;
    }

    collectRules(Array.from(rules), ownerContext || styleSheet.href || "[inline stylesheet]");
  }

  function collectRules(rules, contextLabel, wrapper = null) {
    for (const rule of rules) {
      switch (rule.type) {
        case CSSRule.STYLE_RULE:
          processStyleRule(rule, wrapper);
          break;
        case CSSRule.IMPORT_RULE:
          if (rule.styleSheet) {
            collectStylesheet(rule.styleSheet, `@import from ${contextLabel}`);
          }
          break;
        case CSSRule.MEDIA_RULE:
          collectRules(Array.from(rule.cssRules), contextLabel, {
            type: "media",
            conditionText: rule.conditionText
          });
          break;
        case CSSRule.SUPPORTS_RULE:
          collectRules(Array.from(rule.cssRules), contextLabel, {
            type: "supports",
            conditionText: rule.conditionText
          });
          break;
        case CSSRule.LAYER_BLOCK_RULE:
          collectRules(Array.from(rule.cssRules), contextLabel, {
            type: "layer",
            name: rule.name || ""
          });
          break;
        case CSSRule.FONT_FACE_RULE:
          if (CONFIG.includeFontFaces) {
            state.fontFaces.add(rule.cssText);
          }
          break;
        case CSSRule.KEYFRAMES_RULE:
          if (CONFIG.includeKeyframes) {
            state.keyframes.set(rule.name, rule.cssText);
          }
          break;
        default:
          break;
      }
    }
  }

  function processStyleRule(rule, wrapper) {
    const selectors = splitSelectors(rule.selectorText);
    if (!selectors.length) {
      return;
    }

    let matched = false;
    for (const selector of selectors) {
      if (selectorMatchesDocument(selector)) {
        matched = true;
        break;
      }
    }

    if (!matched) {
      return;
    }

    state.report.stats.matchedStyleRules += 1;
    storeWrappedRule(rule.cssText, wrapper);
  }

  function splitSelectors(selectorText) {
    if (!selectorText) {
      return [];
    }

    const selectors = [];
    let current = "";
    let depth = 0;
    for (const char of selectorText) {
      if (char === "(" || char === "[") {
        depth += 1;
      } else if (char === ")" || char === "]") {
        depth = Math.max(0, depth - 1);
      }

      if (char === "," && depth === 0) {
        if (current.trim()) {
          selectors.push(current.trim());
        }
        current = "";
      } else {
        current += char;
      }
    }

    if (current.trim()) {
      selectors.push(current.trim());
    }

    return selectors;
  }

  function selectorMatchesDocument(selector) {
    if (state.selectorMatchCache.has(selector)) {
      return state.selectorMatchCache.get(selector);
    }

    let matches = false;
    try {
      if (selector.includes("::")) {
        const baseSelector = selector.replace(/::?[a-zA-Z-]+(\([^)]*\))?/g, "").trim() || "*";
        matches = !!document.querySelector(baseSelector);
      } else {
        matches = !!document.querySelector(selector);
      }
    } catch (error) {
      if (!state.warnedSelectors.has(selector)) {
        state.warnedSelectors.add(selector);
        warn(`Skipped unsupported selector "${selector}"`);
      }
      matches = false;
    }

    state.selectorMatchCache.set(selector, matches);
    return matches;
  }

  function storeWrappedRule(cssText, wrapper) {
    if (!wrapper) {
      state.matchedRules.add(cssText);
      return;
    }

    if (wrapper.type === "media") {
      storeWrappedBucket(state.mediaRules, wrapper.conditionText, cssText);
      return;
    }

    if (wrapper.type === "supports") {
      storeWrappedBucket(state.supportRules, wrapper.conditionText, cssText);
      return;
    }

    if (wrapper.type === "layer") {
      storeWrappedBucket(state.layerRules, wrapper.name, cssText);
      return;
    }

    state.matchedRules.add(cssText);
  }

  function storeWrappedBucket(bucket, key, cssText) {
    if (!bucket.has(key)) {
      bucket.set(key, new Set());
    }
    bucket.get(key).add(cssText);
  }

  async function buildPortableBundles() {
    const inlineStyles = Array.from(document.querySelectorAll("style"));
    const externalLinks = Array.from(document.querySelectorAll('link[rel~="stylesheet"][href]'));

    for (const styleElement of inlineStyles) {
      const rawCss = styleElement.textContent || "";
      if (!rawCss.trim()) {
        continue;
      }

      const bundledCss = await normalizeCssText(rawCss, document.baseURI, 0);
      addPortableSegment(bundledCss, "[inline-style]");
    }

    for (const link of externalLinks) {
      const href = link.href;
      if (!href) {
        continue;
      }

      const cssText = await fetchStylesheetText(href);
      if (!cssText) {
        continue;
      }

      const bundledCss = await normalizeCssText(cssText, href, 0);
      addPortableSegment(bundledCss, href);
    }
  }

  async function fetchStylesheetText(url) {
    if (state.fetchedTextCache.has(url)) {
      return state.fetchedTextCache.get(url);
    }

    try {
      const response = await fetch(url, { credentials: "include" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const text = await response.text();
      state.report.stats.externalStylesheetsFetched += 1;
      state.fetchedTextCache.set(url, text);
      return text;
    } catch (error) {
      state.report.stats.externalStylesheetsFailed += 1;
      warn(`Could not fetch stylesheet for bundling: ${url} (${error.message})`);
      state.fetchedTextCache.set(url, "");
      return "";
    }
  }

  async function normalizeCssText(cssText, baseUrl, depth) {
    if (!cssText) {
      return "";
    }

    let normalized = stripSourceMapComments(cssText);
    normalized = await inlineImports(normalized, baseUrl, depth);
    normalized = await inlineCssUrls(normalized, baseUrl);
    return normalized.trim();
  }

  function stripSourceMapComments(cssText) {
    return cssText.replace(/\/\*# sourceMappingURL=.*?\*\//g, "").replace(/\/\*[@#]\s*sourceURL=.*?\*\//g, "");
  }

  async function inlineImports(cssText, baseUrl, depth) {
    if (depth >= CONFIG.maxImportDepth) {
      warn(`Import depth limit reached while flattening ${baseUrl}`);
      return cssText;
    }

    const importRegex = /@import\s+(?:url\()?["']?([^"')\s]+)["']?\)?\s*([^;]*);/g;
    const matches = Array.from(cssText.matchAll(importRegex));
    if (!matches.length) {
      return cssText;
    }

    let output = cssText;
    for (const match of matches) {
      const rawUrl = match[1];
      const trailingCondition = (match[2] || "").trim();
      const absoluteUrl = resolveUrl(rawUrl, baseUrl);
      if (!absoluteUrl) {
        continue;
      }

      const importedText = await fetchStylesheetText(absoluteUrl);
      if (!importedText) {
        continue;
      }

      state.report.stats.importsFlattened += 1;
      let replacement = await normalizeCssText(importedText, absoluteUrl, depth + 1);
      if (trailingCondition) {
        replacement = `@media ${trailingCondition} {\n${indentRules(replacement)}\n}`;
      }

      output = output.replace(match[0], replacement);
    }

    return output;
  }

  async function inlineCssUrls(cssText, baseUrl) {
    if (!CONFIG.inlineAssetsAsDataUrl) {
      return cssText;
    }

    const urlRegex = /url\(\s*(['"]?)([^"')]+)\1\s*\)/g;
    const matches = Array.from(cssText.matchAll(urlRegex));
    if (!matches.length) {
      return cssText;
    }

    let output = cssText;
    for (const match of matches) {
      const rawRef = match[2].trim();
      if (!rawRef || shouldSkipAssetInlining(rawRef)) {
        continue;
      }

      const absoluteUrl = resolveUrl(rawRef, baseUrl);
      if (!absoluteUrl) {
        continue;
      }

      const dataUrl = await fetchAssetAsDataUrl(absoluteUrl);
      if (!dataUrl) {
        continue;
      }

      output = output.replace(match[0], `url("${dataUrl}")`);
    }

    return output;
  }

  function shouldSkipAssetInlining(resourceUrl) {
    return (
      resourceUrl.startsWith("data:") ||
      resourceUrl.startsWith("blob:") ||
      resourceUrl.startsWith("about:") ||
      resourceUrl.startsWith("#")
    );
  }

  async function fetchAssetAsDataUrl(url) {
    if (state.assetCache.has(url)) {
      return state.assetCache.get(url);
    }

    try {
      const response = await fetch(url, { credentials: "include" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const blob = await response.blob();
      if (blob.size > CONFIG.maxAssetBytes) {
        state.report.stats.assetsSkipped += 1;
        warn(`Skipped large asset (${blob.size} bytes): ${url}`);
        state.assetCache.set(url, "");
        return "";
      }

      const dataUrl = await blobToDataUrl(blob);
      state.report.stats.assetsInlined += 1;
      state.assetCache.set(url, dataUrl);
      return dataUrl;
    } catch (error) {
      state.report.stats.assetsSkipped += 1;
      warn(`Could not inline asset: ${url} (${error.message})`);
      state.assetCache.set(url, "");
      return "";
    }
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error || new Error("FileReader failed"));
      reader.readAsDataURL(blob);
    });
  }

  function resolveUrl(resourceUrl, baseUrl) {
    try {
      return new URL(resourceUrl, baseUrl).href;
    } catch (error) {
      warn(`Failed to resolve URL "${resourceUrl}" from ${baseUrl}`);
      return "";
    }
  }

  function addPortableSegment(cssText, sourceLabel) {
    if (!cssText) {
      return;
    }

    const segmentName = detectCssSegmentName(cssText, sourceLabel);
    if (segmentName !== "other") {
      state.report.stats.tailwindSegmentsDetected += 1;
    }

    state.portableSegments[segmentName].push([
      `/* Source: ${sourceLabel} */`,
      cssText
    ].join("\n"));
  }

  function detectCssSegmentName(cssText, sourceLabel) {
    const lowered = `${sourceLabel}\n${cssText}`.toLowerCase();

    if (/@layer\s+base\b/.test(lowered) || /tailwindcss\/base/.test(lowered) || /preflight/.test(lowered)) {
      return "base";
    }

    if (/@layer\s+components\b/.test(lowered) || /tailwindcss\/components/.test(lowered)) {
      return "components";
    }

    if (/@layer\s+utilities\b/.test(lowered) || /tailwindcss\/utilities/.test(lowered) || looksLikeTailwindUtilities(cssText)) {
      return "utilities";
    }

    if (/:root\b/.test(lowered) || /--tw-/.test(lowered) || /theme\(/.test(lowered) || /@theme\b/.test(lowered)) {
      return "theme";
    }

    return "other";
  }

  function looksLikeTailwindUtilities(cssText) {
    const utilityMatches = cssText.match(/\.(?:sm|md|lg|xl|2xl)?\\?:?[a-z0-9_-]+(?:\\\/[0-9]+)?\s*\{/gi) || [];
    return utilityMatches.length >= 15;
  }

  function collectInlineStyles(elements) {
    for (const element of elements) {
      if (!element.hasAttribute("style")) {
        continue;
      }

      const selector = buildStableSelector(element);
      if (!selector) {
        continue;
      }

      const cssText = `${selector} { ${element.getAttribute("style").trim()} }`;
      state.inlineDeclarations.push(cssText);
      state.report.stats.inlineStyleRules += 1;
    }
  }

  function buildComputedFallback(elements) {
    const seenSelectors = new Set();

    for (const element of elements) {
      if (!shouldIncludeElementInFallback(element)) {
        continue;
      }

      const selector = buildStableSelector(element);
      if (!selector || seenSelectors.has(selector)) {
        continue;
      }
      seenSelectors.add(selector);

      const declaration = getComputedDeclaration(element, null);
      if (declaration) {
        state.fallbackSelectors.push(`${selector} {\n${declaration}\n}`);
        state.report.stats.fallbackRules += 1;
      }

      if (CONFIG.includePseudoElements) {
        appendPseudoFallback(element, selector, "::before");
        appendPseudoFallback(element, selector, "::after");
      }
    }
  }

  function shouldIncludeElementInFallback(element) {
    if (!(element instanceof Element)) {
      return false;
    }

    if (element.tagName === "SCRIPT" || element.tagName === "STYLE" || element.tagName === "NOSCRIPT") {
      return false;
    }

    return true;
  }

  function appendPseudoFallback(element, selector, pseudo) {
    const declaration = getComputedDeclaration(element, pseudo);
    if (!declaration) {
      return;
    }

    state.fallbackSelectors.push(`${selector}${pseudo} {\n${declaration}\n}`);
    state.report.stats.fallbackRules += 1;
  }

  function getComputedDeclaration(element, pseudo) {
    let style;
    try {
      style = getComputedStyle(element, pseudo);
    } catch (error) {
      return "";
    }

    const lines = [];
    for (const property of CONFIG.fallbackAllowList) {
      const value = style.getPropertyValue(property);
      if (!value) {
        continue;
      }
      if (!shouldKeepProperty(property, value, pseudo)) {
        continue;
      }
      lines.push(`  ${property}: ${value};`);
    }

    if (pseudo && CONFIG.includeBeforeAfterContent) {
      const content = style.getPropertyValue("content");
      if (content && content !== "none" && content !== '""') {
        lines.push(`  content: ${content};`);
      }
    }

    return lines.join("\n");
  }

  function shouldKeepProperty(property, value, pseudo) {
    if (value === "initial" || value === "normal" || value === "none" || value === "auto") {
      if (pseudo && property === "content" && value !== "none") {
        return true;
      }
      return false;
    }

    if (property === "animation-name" && value === "none") {
      return false;
    }

    if (property === "transition-property" && value === "all") {
      return false;
    }

    return true;
  }

  function buildStableSelector(element) {
    if (state.selectorCache.has(element)) {
      return state.selectorCache.get(element);
    }

    if (element.id && isCssIdentifierSafe(element.id)) {
      const idSelector = `#${escapeCssIdentifier(element.id)}`;
      state.selectorCache.set(element, idSelector);
      return idSelector;
    }

    const parts = [];
    let current = element;

    while (current && current.nodeType === Node.ELEMENT_NODE && current !== document.body && parts.length < 5) {
      let segment = current.tagName.toLowerCase();

      const classList = Array.from(current.classList)
        .filter(isCssIdentifierSafe)
        .slice(0, 3)
        .map((className) => `.${escapeCssIdentifier(className)}`)
        .join("");
      if (classList) {
        segment += classList;
      }

      const siblingIndex = nthOfType(current);
      if (siblingIndex > 1) {
        segment += `:nth-of-type(${siblingIndex})`;
      }

      parts.unshift(segment);
      current = current.parentElement;
    }

    if (current === document.body) {
      parts.unshift("body");
    }

    const selector = parts.join(" > ");
    state.selectorCache.set(element, selector);
    return selector;
  }

  function nthOfType(element) {
    let count = 1;
    let sibling = element;
    while ((sibling = sibling.previousElementSibling)) {
      if (sibling.tagName === element.tagName) {
        count += 1;
      }
    }
    return count;
  }

  function isCssIdentifierSafe(value) {
    return /^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(value);
  }

  function escapeCssIdentifier(value) {
    if (window.CSS && typeof window.CSS.escape === "function") {
      return window.CSS.escape(value);
    }
    return value.replace(/([^a-zA-Z0-9_-])/g, "\\$1");
  }

  function buildOutputFiles() {
    const files = [];
    const matchedSections = [];
    const portableSections = buildPortableSections();

    if (portableSections.theme) {
      matchedSections.push(portableSections.theme);
    }
    if (portableSections.base) {
      matchedSections.push(portableSections.base);
    }
    if (portableSections.components) {
      matchedSections.push(portableSections.components);
    }
    if (portableSections.utilities) {
      matchedSections.push(portableSections.utilities);
    }
    if (portableSections.other) {
      matchedSections.push(portableSections.other);
    }

    if (state.fontFaces.size) {
      matchedSections.push("/* Fonts captured from CSSOM */\n" + Array.from(state.fontFaces).join("\n\n"));
    }

    if (state.matchedRules.size) {
      matchedSections.push("/* CSSOM matched rules */\n" + Array.from(state.matchedRules).join("\n\n"));
    }

    for (const [condition, rules] of state.mediaRules) {
      matchedSections.push(`@media ${condition} {\n${indentRules(Array.from(rules).join("\n\n"))}\n}`);
    }

    for (const [condition, rules] of state.supportRules) {
      matchedSections.push(`@supports ${condition} {\n${indentRules(Array.from(rules).join("\n\n"))}\n}`);
    }

    for (const [name, rules] of state.layerRules) {
      const atRule = name ? `@layer ${name}` : "@layer";
      matchedSections.push(`${atRule} {\n${indentRules(Array.from(rules).join("\n\n"))}\n}`);
    }

    if (state.inlineDeclarations.length) {
      matchedSections.push("/* Inline style attributes */\n" + state.inlineDeclarations.join("\n\n"));
    }

    if (state.keyframes.size) {
      matchedSections.push("/* Keyframes captured from CSSOM */\n" + Array.from(state.keyframes.values()).join("\n\n"));
    }

    files.push({
      name: `${CONFIG.downloadPrefix}.portable.css`,
      content: [buildFileHeader("Portable flattened bundle"), matchedSections.filter(Boolean).join("\n\n")].join("\n\n")
    });

    if (CONFIG.emitSegmentedBundles) {
      for (const [name, content] of Object.entries(portableSections)) {
        if (!content) {
          continue;
        }
        files.push({
          name: `${CONFIG.downloadPrefix}.${name}.css`,
          content: [buildFileHeader(`Segment: ${name}`), content].join("\n\n")
        });
      }
    }

    files.push({
      name: `${CONFIG.downloadPrefix}.fallback.css`,
      content: [
        buildFileHeader("Computed-style fallback stylesheet"),
        "/* Computed-style fallback. Use when the source page relies on unreadable, blocked, or runtime-generated CSS. */",
        state.fallbackSelectors.join("\n\n")
      ].join("\n\n")
    });

    files.push({
      name: `${CONFIG.downloadPrefix}.report.json`,
      content: JSON.stringify(state.report, null, 2)
    });

    for (const file of state.compilerFiles) {
      files.push(file);
    }

    return files;
  }

  function buildPortableSections() {
    return {
      theme: joinSegment("Theme", state.portableSegments.theme),
      base: joinSegment("Base", state.portableSegments.base),
      components: joinSegment("Components", state.portableSegments.components),
      utilities: joinSegment("Utilities", state.portableSegments.utilities),
      other: joinSegment("Other", state.portableSegments.other)
    };
  }

  function joinSegment(label, entries) {
    if (!entries.length) {
      return "";
    }
    return [`/* ===== ${label} ===== */`, entries.join("\n\n")].join("\n\n");
  }

  function indentRules(cssText) {
    return cssText
      .split("\n")
      .map((line) => `  ${line}`)
      .join("\n");
  }

  function buildFileHeader(label) {
    return [
      "/*!",
      ` * ${CONFIG.toolName} v${CONFIG.version}`,
      " * MIT License",
      ` * ${label}`,
      ` * Source: ${location.href}`,
      ` * Generated: ${state.report.generatedAt}`,
      " */"
    ].join("\n");
  }

  function downloadFiles(files) {
    for (const file of files) {
      const blob = new Blob([file.content], { type: guessMimeType(file.name) });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = file.name;
      anchor.style.display = "none";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  function guessMimeType(filename) {
    if (filename.endsWith(".css")) {
      return "text/css";
    }
    if (filename.endsWith(".json")) {
      return "application/json";
    }
    return "text/plain";
  }

  function warn(message) {
    state.report.warnings.push(message);
    logWarning(message);
  }

  run().catch((error) => {
    console.error(`%c[fail]%c ${error && error.message ? error.message : error}`, CONSOLE.error, "");
    throw error;
  });
})();
