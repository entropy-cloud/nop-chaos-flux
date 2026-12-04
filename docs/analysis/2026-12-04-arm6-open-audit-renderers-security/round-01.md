# arm6 MA2.2 Open-Ended Adversarial Review — Round 1

- **Date**: 2026-12-04
- **Focus**: Full-repo Security / IO / XSS / SVG / URL / HTML-Injection / CSS-Injection / Prototype-Pollution / ReDoS / JSON-Patch boundaries across all 47 packages.
- **Dedup Baseline**: Checked `docs/references/reopened-design-decisions-and-audit-adjudications.md`, `docs/architecture/security-design-requirements.md` (R1–R10), `docs/analysis/2026-12-03-arm5-open-audit-platform/round-01..04.md`, and arm6 `MA1.3`/`MA1.4` reports. Excluded already-reported items (e.g., `flux-print-core/src/bind.ts`, `nop-debugger/src/path-walk.ts`, `flux-test-server` `replayUrl` P3).

---

## Findings

### R1-01 (P0): Schema-Driven Global `Object.prototype` Pollution & Arbitrary `.set()` Invocation in `flux-renderers-3d` `SceneManager.applyUpdate`

- **Location**: `packages/flux-renderers-3d/src/engine/scene-manager.ts:450-468` (fed directly from `packages/flux-renderers-3d/src/renderer/hooks/use-binding-bridge.ts:142-146`)
- **Perspective**: Malicious Input / R6 Dangerous-Key Guard Violation
- **What**: `useBindingBridge` pushes schema-authored `binding.target.path` directly into `SceneManager.updateProperty(modelId, path, value)` → `applyUpdate(root, path, value)`. `applyUpdate` splits `path` on `.` and walks arbitrary properties of `THREE.Object3D` without checking `DANGEROUS_PATH_SEGMENTS` (`__proto__`, `constructor`, `prototype`) or `Object.hasOwn`:
  ```ts
  private applyUpdate(root: THREE.Object3D, path: string, value: unknown): void {
    const parts = path.split('.');
    let target: unknown = root;
    for (let i = 0; i < parts.length - 1; i++) {
      if (target === null || typeof target !== 'object') return;
      target = (target as Record<string, unknown>)[parts[i]];
    }
    if (target === null || typeof target !== 'object') return;
    const container = target as Record<string, unknown>;
    const leaf = parts[parts.length - 1];
    const current = container[leaf];
    if (current && typeof current === 'object' && typeof (current as { set?: unknown }).set === 'function') {
      const setter = (current as { set: (...args: unknown[]) => unknown }).set;
      if (Array.isArray(value)) setter.call(current, ...value);
      else setter.call(current, value);
      return;
    }
    container[leaf] = value;
  }
  ```
- **Why it matters**: Every `THREE.Object3D` has `root.userData = {}` (a plain object). A malicious or untrusted 3D scene schema binding with `target.path = "userData.__proto__.polluted"` (or `"__proto__.__proto__.__proto__.polluted"`) walks straight onto global `Object.prototype` and executes `container["polluted"] = value`, achieving **full global `Object.prototype` pollution** across the entire browser session. Additionally, any reachable object with a `.set` method can be invoked with attacker-controlled spread arguments. Direct violation of `security-design-requirements.md` R6.
- **Confidence**: Certain.

### R1-02 (P0): SSR `sanitizeHtml` Single-Pass Regex Bypass Reconstructs Live `<script>` and `<img onerror>` XSS Payloads

- **Location**: `packages/flux-renderers-content/src/sanitize.ts:36-39` (consumed by `packages/flux-renderers-content/src/html.tsx:44,53`, `markdown.tsx:140`, `packages/flux-renderers-ai/src/renderers/ai-bubble/renderers/markdown.tsx:105`, `packages/flux-renderers-form-advanced/src/editor-renderer.tsx:67`)
- **Perspective**: Malicious Input / R8 Layered HTML Sanitization Bypass
- **What**: When no DOM is available (SSR / Node render — `typeof window === 'undefined' || !DOMPurify.isSupported`), `sanitizeHtml` falls back to a single-pass tag-stripping regex:
  ```ts
  if (typeof window === 'undefined' || !DOMPurify.isSupported) {
    // Fail-closed when no DOM is available (SSR): drop all markup.
    return html.replace(/<\/?[a-zA-Z][^>]*>/g, '');
  }
  ```
- **Live Proof** (verified via Node against `./packages/flux-renderers-content/dist/index.js`):
  - `sanitizeHtml('<<script>script>alert(1)<</script>/script>')` → **`"<script>alert(1)</script>"`**
  - `sanitizeHtml('<<img>img src=x onerror=alert(1)>')` → **`"<img src=x onerror=alert(1)>"`**
- **Why it matters**: One-pass regex stripping is trivially bypassed by nested/overlapping tag payloads (CWE-79). In SSR, `HtmlRenderer` renders the returned string verbatim into `dangerouslySetInnerHTML={{ __html: html }}`, shipping a live `<script>alert(1)</script>` into the server-rendered HTML response. In `MarkdownRenderer` (`allowHtml: true`) and `AiBubble` (`MarkdownContentRenderer`), the reconstructed markup flows directly into `rehype-raw`. Fix should either HTML-entity-escape `<`/`>`/`&`/`"`/`'` (truly fail-closed plain text in SSR) or loop until fixed point + strip all remaining `<`/`>`.
- **Confidence**: Certain (empirically verified).

### R1-03 (P1): Schema/Data-Bound DOM XSS via Unsanitized `basemap.attribution` Passed to OpenLayers `setAttributions` (`element.innerHTML`)

- **Location**: `packages/flux-renderers-map/src/map-layer-manager.ts:122-124` (called from `packages/flux-renderers-map/src/map-renderer.tsx:432`)
- **Perspective**: Malicious Input / Third-Party Library Sink Audit
- **What**: `setBasemap` passes `config.attribution` verbatim from resolved schema props (`resolved.basemap`) into OpenLayers `source.setAttributions([config.attribution])`.
  - Verified directly in installed `node_modules` (`ol/control/Attribution.js:38, 259`):
    - Line 38 JSDoc: `**Caution:** Attributions are rendered dynamically using innerHTML, which can lead to potential [XSS]`
    - Line 259: `element.innerHTML = attributions[i];`
- **Why it matters**: Any schema or expression-bound `basemap.attribution` containing `<img src=x onerror=alert(1)>` executes arbitrary JavaScript in the host origin as soon as the map renders, bypassing all R8 HTML sanitization gates. Fix must escape HTML (plain-text attribution) or sanitize via `sanitizeHtml` before calling `setAttributions`.
- **Confidence**: Certain (verified in live OL source).

### R1-04 (P1): `rehypeStripUnsafeHtml` Allows SVG/SMIL Executable Elements (`<svg>`, `<animate>`, `<set>`, `<foreignObject>`, `<use>`, `<math>`)

- **Location**: `packages/flux-renderers-content/src/sanitize.ts:54-80`
- **Perspective**: Defense-in-Depth / Parser-Differential & SVG XSS
- **What**: `UNSAFE_HAST_TAGS` only blocks 12 HTML tags (`script`, `style`, `iframe`, `frame`, `frameset`, `object`, `embed`, `base`, `link`, `meta`, `noscript`, `template`). It does not block `<svg>`, `<math>`, `<foreignObject>`, `<animate>`, `<set>`, `<animateMotion>`, `<animateTransform>`, or `<use>`.
- **Live Proof** (verified via Node with installed `rehype-raw` + `rehypeStripUnsafeHtml`):
  - Input: `<svg><animate attributeName="href" values="javascript:alert(1)"/></svg>`
  - After `rehypeStripUnsafeHtml`: the `<svg>` and `<animate attributeName="href" values="javascript:alert(1)"/>` nodes survive completely untouched!
- **Why it matters**: `security-design-requirements.md` R8 mandates `rehypeStripUnsafeHtml` as the authoritative post-`rehype-raw` tree guard against parser differentials (and in SSR, combined with R1-02, an attacker can directly inject `<<svg>svg><a><<animate>animate attributeName="href" values="javascript:alert(1)" />...</a></svg>` through `MarkdownRenderer`/`AiBubble`!). SVG SMIL `<animate>` / `<set>` dynamically mutates `href` or `on*` attributes in browsers without carrying an `href` or `on*` attribute in the static HAST tree.
- **Confidence**: Certain (empirically verified).

### R1-05 (P1): R6 Dangerous-Key Guard Missing in Three Deep-Merge Helpers Consuming Schema/External JSON

- **Location**:
  1. `packages/report-designer-core/src/types.ts:213-238` (`deepMerge`, used by `updateCellMeta`)
  2. `packages/flux-renderers-industrial/src/symbols/compound.ts:43-62` (`deepMergeInstanceProps`, used by SCADA symbol instantiation & engine frame updates)
  3. `packages/flux-renderers-pivot/src/pivot-option.ts:442-463` (`mergeThemeOverrides`, used by schema `theme` merging)
- **Perspective**: Cross-Repo Sibling Sweep (R6)
- **What**: All three iterate `Object.keys` / `Object.entries` over external/schema-authored objects without skipping `DANGEROUS_PATH_SEGMENTS` (`__proto__`, `constructor`, `prototype`), read `target[key]` / `baseRecord[key]` / `merged[key]` without `Object.hasOwn`, and assign `out[key] = ...`.
- **Why it matters**: When input comes from `JSON.parse` (`{"__proto__": {"polluted": true}}`), `key === "__proto__"` is an own enumerable key, `baseRecord["__proto__"]` resolves to `Object.prototype` (which passes `isPlainObject`), causing recursion into `Object.prototype` and writing `out["__proto__"] = ...` (mutating the returned object's `[[Prototype]]` chain). While shallow-copying `{ ...base }` avoids mutating global `Object.prototype` directly, this directly violates `security-design-requirements.md` R6 ("Any code that copies or merges keys from externally supplied data ... must skip `__proto__`, `constructor`, and `prototype`") and corrupts downstream property lookups/prototype chains.
- **Confidence**: Certain.

### R1-06 (P2): CSS `url(...)` Injection in `flux-print-core` `cssSafe` / `safeColor` Allows Outbound Beacon / CSS Exfiltration in PDF Export & Preview

- **Location**: `packages/flux-print-core/src/render-html.ts:24-39, 66-67, 146` (mounted into top document via `packages/flux-print-core/src/export-pdf.ts:17` `container.innerHTML = pageHtml`)
- **Perspective**: CSS Injection / R9 Print Boundary
- **What**: `cssSafe(value)` strips only `[;{}\\"'<>`]`and leaves`(`, `)`, `:`, `/`, `.`intact.`safeColor`delegates directly to`cssSafe`, and its output is interpolated into CSS `background:${background}` (line 67) and `background:${pageBg}` (line 146).
- **Why it matters**: A template or bound style value of `url(https://attacker.example/beacon)` passes `safeColor` unchanged and triggers an outbound HTTP request from the host top-level document during `exportPrintTemplateToPdf` (or same-origin preview iframe). Compare `packages/ui/src/components/ui/chart.tsx:17-18`, which restricts color values with an explicit allowlist regex.
- **Confidence**: Certain.

### R1-07 (P2): ECharts Schema-Driven `option.tooltip.formatter` String Flows Unsanitized to ECharts `el.innerHTML`

- **Location**: `packages/flux-renderers-data/src/echarts-renderer.tsx:306` (verified against `echarts/lib/component/tooltip/TooltipView.js:567-576` & `TooltipHTMLContent.js:316`)
- **Perspective**: Third-Party Library Sink Audit
- **What**: `EChartsRenderer` passes schema/expression-resolved `composedOption` directly to `instance.setOption(...)`. ECharts defaults `tooltip.renderMode` to `'html'`, where `TooltipView` encodes `{a}/{b}/{c}` data substitutions (`formatTpl(html, params, true)`), **but writes the string `tooltip.formatter` template itself verbatim into `el.innerHTML`**.
- **Why it matters**: Untrusted/expression-bound ECharts schemas carrying `tooltip: { formatter: '<img src=x onerror=alert(1)>' }` execute arbitrary JavaScript on chart hover. If ECharts schemas can originate from untrusted tenants, `EChartsRenderer` should either default `tooltip.renderMode` to `'richText'` or sanitize string `tooltip.formatter` values via `sanitizeHtml`.
- **Confidence**: Certain.

### R1-08 (P2): Read-Side Unguarded Prototype Traversal Siblings & `key in obj` Prototype Collision in `page-designer-core`

- **Location**:
  1. `packages/nop-debugger/src/replayer.ts:123-126` (missed in-package sibling of `nop-debugger/src/path-walk.ts` arm5 R1-04)
  2. `packages/flux-code-editor/src/source-resolvers.ts:19-28` (`getDataAtPath`, missed sibling of `flux-print-core/src/bind.ts` P2-MA1.3-007)
  3. `packages/page-designer-core/src/tree-patch.ts:28, 154, 159` (`key in b` / `key in next` / `key in prev` instead of `Object.hasOwn`)
- **Perspective**: Cross-Repo Sibling Sweep
- **What**:
  - `replayer.ts:123-126` and `source-resolvers.ts:19-28` walk dot-separated paths via `(current as Record<string, unknown>)[key]` without `Object.hasOwn` or `DANGEROUS_PATH_SEGMENTS` filtering.
  - `tree-patch.ts:28, 154, 159` uses `key in obj` instead of `Object.hasOwn(obj, key)`. In `diffValue`, if `prev` has an own key matching an `Object.prototype` property (e.g., `toString: "foo"`) and `next` deletes it (`{}`), `'toString' in next` evaluates to `true`, so `diffValue` fails to emit `remove` and instead emits `{ op: 'replace', path: '/toString', value: Object.prototype.toString }`, which subsequently throws `DataCloneError` in `structuredClone(patch.value)` at line 220! Likewise, `deepEqual({ toString: Object.prototype.toString }, { a: 1 })` falsely returns `true` (same key count 1, `'toString' in b` is `true`, values match!).
- **Confidence**: Certain.

---

## Positive Verification (Eliminated Candidates)

- `packages/flux-renderers-ai/src/renderers/ai-feedback.tsx:47`: Confirmed arm5 R1-01 fix is live (`sanitizeSafeSourceUrl(rawUrl)`).
- `packages/flux-renderers-basic/src/page.tsx:60,79`: Confirmed arm5 R1-02 fix is live (`isSafeNavigationUrl`).
- `packages/flux-renderers-content/src/sanitize.ts:69`: Verified empirically via `rehype-raw` that HAST indeed normalizes SVG `xlink:href` to `xLinkHref` (capital `L`) and `formaction` to `formAction`, so those two property names in `URL_HAST_PROPERTIES` are accurate (eliminated false hypothesis).
- `packages/flux-renderers-scheduling/src/barcode-input/barcode-input.tsx:148` & `packages/flux-runtime/src/validation/validators.ts:197` & `packages/spreadsheet-core/src/core/search-operations.ts:11`: All check `isBacktrackingSafePattern` before `new RegExp`.
- `packages/ui/src/components/ui/chart.tsx:15-35`: `ChartStyle` sanitizes `chartId`, `configKey`, and `color` via allowlist regexes before `dangerouslySetInnerHTML`.
- `packages/flux-test-server/src/reporters/html.ts:292-304`: Escapes `</script` and sanitizes embedded JSON.
