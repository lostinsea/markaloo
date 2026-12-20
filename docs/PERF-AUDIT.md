# Performance Audit

## Authored heading fold context on one physical line

The fold model used to find the next newline in the remaining document before
applying the next-heading and context limits. The direct regression budget is
at most one input length searched for newlines, both on first bind and on an
exact EOF append followed by repaint. The old model failed that budget at all
three sizes, even though its selected section bodies were correct.

Paired comparison of the frozen diagnostic model and the corrected model in
one offline Windows 10.0.26100 Sandbox, Node 24.14.1, AMD Ryzen 9 3900X.
After a 2,000-heading warmup per variant, take five samples per size with
alternating variant order and GC before each sample. Use repeated
`<h2>Same</h2><p>Body</p>` without line breaks and exact authored spans.
Measure first `bind` separately from an exact EOF `advance` plus `bind`;
verify the section bodies and retained identities outside the timing.

| Headings | First bind before / after (p50/p95 ms) | EOF edit + bind before / after (p50/p95 ms) |
|---:|---:|---:|
| 16,000 | 207/297 → 12/16 | 391/537 → 35/48 |
| 32,000 | 787/900 → 24/25 | 1,434/1,562 → 68/94 |
| 64,000 | 2,765/2,890 → 37/39 | 5,873/5,959 → 145/156 |

This isolates the reported section-context scan, not full Electron render
latency or a release-corpus performance gate.

## Windows View → Edit: unchanged source interval

The reported 991-line workload and its exact input were unavailable. The
fallback is the checked-in [`mixed.md` generator](../test/test-editor-scroll.js)
with its `short.svg` sibling: 435 lines, 74,768 bytes, SHA-256
`94bc848af0cc41b941f98f94c06dcbb3ac81367d8395fe7f8ea94f76160e2e6a`.
The 0.14.9 → 0.14.10 median regression did not reproduce on this fallback.

Offline Windows Sandbox, source snapshots, locked Electron 43.4.1, fresh
process/profile per sample, 1440 × 920 outer window (1424 × 881 viewport),
DPR 1, 100% zoom, TOC closed. The trusted Edit click started the renderer
clock. The endpoint was the first ready Split frame confirmed by two more
with unchanged pane geometry and scroll offsets. A separate Range and
textarea mirror admitted only runs with the same near-top occurrence
(`Before diagram paragraph 2.`, Raw line 7) in both panes. These are not
physical paint measurements. p90 is nearest rank; profiling runs are separate.

| Comparison | Build | Median (ms) | p90 (ms) | Accepted / rejected |
|---|---|---:|---:|---:|
| Release sources | 0.14.9 (`5330784`) | 424.90 | 431.80 | 12 / 0 |
| Release sources | 0.14.10 (`594deac`) | 421.35 | 450.10 | 12 / 0 |
| Fix A/B | 0.14.10 (`594deac`) | 428.90 | 435.40 | 12 / 0 |
| Fix A/B | Candidate | 190.30 | 203.00 | 12 / 0 |

Each comparison used six `A B B A` blocks. Four earlier attempts (one 0.14.9,
three 0.14.10) failed setup before the click because the initial position
returned to the top. That earlier batch is separate, not silently pooled.
Both builds in the final A/B reached exactly the same measured pane offsets.

The baseline CPU profiles attributed 204–211 ms inclusive to repeated
`readingCandidates` scans. The paired follow-up sampled 210.5 ms in baseline
and no samples in candidate (below sampling resolution, not zero work).
Unchanged View → Edit now skips runs that cannot contain the saved source
interval. Atom, uniqueness, publication, owner and geometry checks remain
in place; changed-source, Mermaid and Reader history paths keep their old
rules. The largest remaining measured candidate cost was full publication
verification (`currentReadingPublication`, about 114 ms inclusive).

Separate native checks on both builds restored the same table row after Back,
window resize and Forward/Back, and put Preview on the second identical
Mermaid diagram on the first Edit after closing and reopening the document
at 200%. Raw started at line 124 (source offset 16,301); the first diagram
was offscreen. Original captures were viewed. An earlier extended Back
attempt timed out; the successful comparison uses the separate native cases.

### Follow-up: reuse root verification within an Edit restore

The control already includes the interval-pruning change (`96666f4`). The
candidate reuses only the root shape and ordered-element check. A controller
owns the proof, and a mutation, source-authority change, or foreign-attribute
mismatch sends the next check through the full verifier. No proof survives a
native scroll wait; the resumed phase verifies the root again before any reuse.
Group, owner, geometry, native completion, and exact receipt checks remain live.
LF and CRLF use the same normalized textarea comparison; the CRLF file and
exact tab snapshot keep their original bytes.

Offline Windows Sandbox, Electron 43.4.1, the same native click and stable
Split endpoint as above. Each workload used ten `A B B A` blocks, fresh
processes and profiles, identical starting geometry and verified Preview/Raw
endpoints, with 20 accepted samples per build and no rejects in the final
batches. Median, p90, p95, and max are in milliseconds; the percentiles use
nearest rank. The 435-line substitute still stands in for the unavailable
991-line original. The large files were the pinned Operations Atlas and
Field Manual stress fixtures (1,561,544 and 1,550,246 bytes respectively).

| Workload | Median, control → candidate | p90 | p95 | Max |
|---|---:|---:|---:|---:|
| Mixed LF | 194.00 → 170.15 | 205.10 → 177.90 | 206.70 → 179.00 | 220.40 → 183.60 |
| Mixed CRLF | 193.75 → 173.45 | 200.60 → 177.50 | 200.60 → 177.80 | 201.10 → 181.90 |
| Operations Atlas | 5,123.85 → 4,936.45 | 5,449.90 → 5,299.60 | 5,675.70 → 5,386.00 | 5,759.30 → 7,021.90 |
| Field Manual | 5,013.95 → 4,826.55 | 5,140.50 → 4,973.40 | 5,451.20 → 5,253.60 | 6,231.50 → 5,438.60 |

Both canonical medians clear the predeclared 16 ms floor, and neither large
workload regressed at median or p90. The valid Atlas outlier is retained: the
first observed Split layout was already late (5,374.40 ms), while the interval
from there to the stable endpoint was in line with slow control runs. This
does not identify the cause of the outlier or establish a worst-case bound.
Separate canonical CPU profiles sampled `currentReadingPublication` at
112.06 → 97.43 ms inclusive, with `readingElements` at 16.70 → 9.66 ms.
The regression suite separately counts full root checks on the restore path.

On both builds the bounded native resize and 200% reopen checks preserved
the table destination and the second Mermaid fence (Raw line 124). The three
stress documents also restored a saved text position after a tab switch and
reflow, jumped through their TOCs, and preserved the Edit destination in
both panes. All three reproduced the same two control failures: resizing
while at the deep wrapped-table Back stop and returning to that row after
resize. Those cases are not qualified. The original images were viewed;
the assertions, not the captured TOC highlight, establish exact position.

Separate instrumented native runs exercised queued and delivered mutations,
foreign attributes before and after the proof was sealed, ancestor detach,
publication replacement, resize and supersession. The scoped reverts for
CRLF admission, observer retirement and foreign attributes each added only
their expected failure and kept independent controls passing. The official
revert harness still stops at the same formatter self-check on both builds;
the scoped runs do not constitute an official proof. The maintainer waived
the confirmed baseline failures for integration only, with suite repair
tracked separately. This is not a full-suite or release qualification.

Evidence: `D:\Devs\Marakaloo\poc-evidence\20261125\view-edit-production`.
Replay with `run-generation.ps1 -Phase timed -Blocks 10` (use separate run
IDs for repeats), `-Crlf` for CRLF, and `-Fixture operations-atlas` or
`-Fixture field-manual` for the large files. `-Phase profile` is deliberately
outside the timing batches. The earlier unseeded timing attempt rejected
both builds before the click and is kept separately from the valid batches.

## Search readable viewport - bounded scroll-work check

- Search now occupies its own naturally sized row. Reader and Split use the
  remaining height; no scroll-handler code or JavaScript offsets were added.
- The same owned offscreen Electron document ran before and after the change,
  at 100% and 200% zoom in each mode. During twelve settled scroll updates per
  case, both versions made zero `getBoundingClientRect()` calls and zero
  viewer `querySelectorAll()` calls.
- This checks those two kinds of repeated scroll work only. It is not a
  frame-time, layout-cost, startup, full-app or cross-platform performance result.
- Evidence: session `16aa6ad3`, `files\search-viewport\proof-results.json`;
  `baseline` and `restored` contain the per-case measurements.

## On-demand release notes - defined compositor-surface gates qualified

- New post-correction R3 pair: exact released `8fe` reference 30/30 and frozen
  cumulative candidate 30/30. All five samples per source pass the unchanged
  zero-provider controls and added p50/p95 budget `max(reference * 20%, 50 ms)`.
  This measures daily updates, baseline repairs and notes together.
- The identical reviewed common driver is
  `8affa47035847c2a846ad23193b787c306578b8ff7532f1a66dec92cd0a113a0`.
  Receipt, prerequisite and verification times are kept separately.
  The endpoint is `verifiedAt`, never the earlier retained-frame receipt.
- Both source freezes stayed unchanged during execution. Owned Electron
  processes exited; the native slot is released. Runtime remains Node 24.18.1
  and Electron 43.4.1 on Windows x64, with matching seeded state.
- Every new original capture was viewed: all required notice/About surfaces
  are present. About logos are absent in reference 2/3 and candidate 4.
  **No resource-complete About claim:** image readiness was not measured, and
  panel/button/backdrop pixels do not prove all assets. Earliest natural paint,
  physical display, build/install and native macOS/Linux are not qualified.
- R3 raw samples, frame timestamps, image hashes/views, budget arithmetic and
  postflights are in session `94a712c9`, `files\release-notes-unit`,
  `popup-performance-comparison-r3.json` and `corrected-pair-freeze-r3.json`.
  Final independent Sol/Luna evidence rechecks are clear. Both agree on source
  identity, workload controls, verification order, arithmetic and actual surfaces;
  no blocking disagreement remains. All R1/R2/D1 data remain intact; nothing
  is pooled, dropped or replaced.

| R3 journey | Released `8fe` p50 / p95 (ms) | Candidate p50 / p95 (ms) |
|---|---:|---:|
| Startup readiness | 1162.0702 / 1259.9679 | 1271.0830 / 1309.8592 |
| Prose admission | 182.7393 / 184.6628 | 181.3946 / 185.1706 |
| Verified notice surface | 1474.5772 / 1543.9889 | 1584.0845 / 1624.3586 |
| Verified About surface | 87.1774 / 97.4017 | 94.8505 / 101.1155 |

### Retained failed evidence and reproduced measurement defect

- D1 reproduces a measurement defect in one controlled slow case. A notice
  frame at 1615.88 ms already matches the final witness, but is discarded before
  witness readiness at 1638.41 ms. The observer waits for later provider-driven
  callbacks and reports 5527.80 ms. This endpoint measures observer waiting,
  not first appearance at 5.5 s; it does not explain every earlier R2 case.
- The fixture correction retains only the latest invocation-local frame.
  After the real prerequisites, it checks current owner/state/geometry and
  pixels, then timestamps `verifiedAt`. It never uses the earlier callback
  time as the endpoint. Stale/negative frames cannot fall back to older images.
- A new complete released-`8fe`/frozen-candidate pair is authorized after
  correction and independent review, with the same sample counts and budgets.
  It will use a new dataset, not reuse D1 or replace selected R2 samples.
  Resource-complete About remains unproved without image readiness and logo
  pixels; panel/button/backdrop witnesses alone support only that narrower view.
- The retained R2 results and earlier authorization limits below are historical.
  R3 above is the accepted new defined shared-surface comparison.

- Reference fixed before the corrected pair: exact released
  `8fe8239d2b2351414e2f5ae56e1be3950221fa0c`, versus the frozen dirty notes
  candidate on `12bb7dab`, identified by its full product/fixture hashes.
  This measures the cumulative daily-updater, baseline-repair and notes change,
  not separate performance effects of those units. The revised common driver
  is separate from the archived product. Navigation's residual timeout stays open.
- Keep the existing five-sample actual notice/About journeys, pinned runtime,
  matching settings and identical measurement bytes on both products.
- Keep the existing added p50/p95 budget: at most
  `max(reference * 20%, 50 ms)`. Do not replace popup paint with prose admission.
- Notes parsing is lazy and separately bounded by input/output policy limits.
  Those limits do not prove parsing speed or interrupt synchronous Markdown
  work. Actual native notes pass 27/27, including the exact Markdown limit,
  isolated real sanitization and action/layout checks; selected captures viewed.
  No expanded-panel timing acceptance is claimed.
- The first `12bb`-reference pair fits its numerical budgets, but candidate
  About capture 0 shows only the document. DOM-open/opacity/two-frame
  checks did not prove the captured presentation. **About is not accepted.**
  Its delay/capture cause is not yet established; do not call it a product
  regression or harmless screenshot race. A direct bitmap check corrected the
  initial image identification: candidate 4 does contain About and its backdrop.
- Raw samples/captures and source/common-driver identities are preserved in
  session `94a712c9`, `files\release-notes-unit`, `perf-reference-r1`,
  `perf-candidate-r1` identities and `popup-performance-comparison.json`.
  That JSON's `allPass` means numerical comparisons only, not qualification.
  No samples are removed, replaced or pooled.
- The corrected common fixture uses Electron presentation-frame callbacks,
  actual panel/button/backdrop pixels and a document-only negative control.
  The R2 driver saved the same frame whose callback ended the timer. One scheduled repaint
  is included; this is verified compositor presentation under the common driver,
  not physical-monitor scan-out or an independently proved earliest natural paint.
- The single corrected pair is complete: reference 30/30, candidate 28/30.
  Candidate samples 0 and 4 each reached one controlled provider check before
  completion, failing the existing zero-provider workload control. This is
  the injected provider, not evidence of real network traffic.
  **The R2 comparison is not accepted.** The new post-correction pair above
  is separate; no replacement sample, product workaround or original-timeout
  probe is authorized.
- Every new notice/About PNG was viewed. All show the required panel/text/
  buttons and About backdrop. Some first About frames omit the logo:
  reference 0/2 and candidate 1. The narrow pixel witnesses do not establish
  completion of every image asset.

| Retained metric | Released `8fe` p50 / p95 (ms) | Candidate p50 / p95 (ms) | Arithmetic only |
|---|---:|---:|---|
| Startup readiness | 1376.1644 / 1586.1250 | 1277.2098 / 1416.6488 | Fits budget |
| Prose admission | 201.1485 / 205.4553 | 200.4179 / 203.0636 | Fits budget |
| Verified notice frame | 1673.5516 / 1912.4309 | 1709.6973 / 5496.0523 | p95 exceeds budget |
| Verified About frame | 95.8007 / 96.1481 | 93.9365 / 123.8204 | Fits budget |

- Keep all five samples per source. Candidate notice samples 0/4 end at
  5424.6665/5496.0523 ms; the other three end at 1709.6973/1688.1463/1600.3414 ms.
  The receipts do not yet distinguish product display delay, subscription/
  repaint waiting or a witness mismatch. Do not infer a product regression.
  About arithmetic is not separate acceptance of a comparison with failed
  workload controls.
- Bounded Astra source/API review finds an observer gap: subscription starts
  after cached-notice DOM readiness and ignores callbacks before witness
  readiness. Ordinary-window `invalidate()` schedules native repaint, not a
  direct subscriber refresh. The startup check supplies a possible later
  visual change near that boundary, but no callback/rejection timing was kept.
  No persistent disabled-button style mismatch or five-second cached-display
  gate is established by R2. The subsequently authorized D1 supplies the narrow
  reproduced observer-wait diagnosis above, not proof about every R2 sample.
- Common driver SHA256:
  `1de56e57822f49b1b222a8a562a7f6735d7910dcb889b1fa9e19f41772cd9c5e`.
  Same pinned runtime, seeded settings, separate owned profiles and unchanged
  budgets/watchdogs. Product/fixture hashes stayed frozen through both runs.
  That batch left no owned Electron; its slot was released. The current grant
  covers the new complete post-correction pair after clear review.
- Raw launch-order samples, both postflights, image hashes/views and failed
  controls: `files\release-notes-unit\popup-performance-comparison-r2.json`,
  `corrected-pair-freeze-r2.json`, `reference-product-identity-r2.json`,
  `perf-reference-r2.log` and `perf-candidate-r2.log`, same session.
  Earlier samples/captures remain intact. Candidate-only expanded-notes
  checks have no released-version timing baseline.
- Final independent Sol/Luna evidence reviews agree on the identities,
  failed controls, arithmetic and retained limits. Clear for evidence handoff,
  not feature completion or performance acceptance; no blocking disagreement.

## Nested-wheel baseline repair - current candidate

- Retrospective reference: exact `86526c11` product exported from Git.
  Git-filtered source/lockfile blobs match; archive CRLF bytes are recorded.
  Both products use the same extended measurement fixture and pinned runtime.
- Owned Windows x64, Electron 43.4.1, AMD EPYC 7763, DPR 1.25, zoom 1.
  Existing alternating mixed/plain fixture, three samples each, separate
  writable profiles. Nearest-rank p50/p95; these sample p95 values are maxima.
- Unchanged open/Split budget: added p50/p95 must not exceed the larger of
  20% of reference or 50 ms. Every measured comparison fits that budget.

| Journey | Reference p50 / p95 (ms) | Candidate p50 / p95 (ms) |
|---|---:|---:|
| Mixed open | 148.51 / 554.82 | 135.95 / 538.79 |
| Mixed Split entry | 123.70 / 125.20 | 92.80 / 124.20 |
| Plain open | 91.48 / 96.57 | 79.05 / 85.58 |
| Plain Split entry | 92.60 / 2999.70 | 92.40 / 92.90 |

- Keep the noisy reference Split sample; do not infer a speedup or population
  tail from these small samples. No sample was removed or rerun for a pass.
- Separate settled-scroll controls pass: callback sample p95 0.10 ms against
  4 ms, no geometry rebuilds or source Range reads, bounded follower writes.
- **User accepted resuming with the earlier timeout open.** That full scroll
  run reached its unchanged 180 s watchdog. A bounded diagnostic passed
  full 313/313 on both reference and candidate in 87.103/87.771 s, using one
  reviewed logging-only overlay and the unchanged watchdog. This is diagnostic
  evidence, not a new performance acceptance sample.
- The diagnostic's empty-case save spans were 13.852/14.056 s versus 95.983 s
  in the original timeout. The hidden oracle/frame chain completed in both.
  No candidate-specific stall reproduced; the old delay mechanism is still
  unproved. Passing reruns do not automatically explain or waive that timeout.
  The explicit user disposition reopens navigation/mode work, not the
  timeout investigation. Future assertions/watchdogs/budgets stay unchanged.
  Diagnostic receipts: `files\v013-full-scroll-timeout-r1`, same session.
- Raw samples, source/common-fixture identity and comparison:
  session `94a712c9`, `files\v013-baseline-repair-candidate-r1`,
  `performance-identity.json`, `performance-comparison.json`, `perf-reference`,
  `perf-candidate`, `cost`. Captures were viewed. No build/install or native
  macOS/Linux qualification.

## Remaining expensive edits - bounded diagnostic, 2026-10-24

- Baseline: locally adopted `572f3744`; mirror retention and 400 ms unchanged.
  Two identical fresh-process journeys on the existing 1 MiB prose fixture,
  Windows x64, AMD EPYC 7763, Node 24.18.1, Electron 43.4.1.
  No candidate, comparison, extra smoke, retry, replacement or old-data pooling.
- Snapshot-only sparse spans record rebuild/source-geometry entry/exit,
  committed identity, counters and binding/text-group/sort boundaries.
  No new DOM reads, source copies, per-Range timing or IPC in those taps.
  Exact reversal recovers adopted source `4aff2f9c`.
  Sol/Luna approved the corrected executable before either launch.

| Run | First / final light render (ms) | First / final whole rebuild (ms) | First / final text-group pass (ms) | Final input receipt -> current readiness (ms) |
|---|---:|---:|---:|---:|
| 1 | 264.3 / 251.6 | 281.4 / 227.6 | 156.4 / 141.9 | 1075.4 |
| 2 | 253.8 / 264.0 | 240.4 / 249.0 | 154.2 / 155.7 | 1115.6 |

- Rebuild counters were 3 -> 4 -> 5 for distinct committed source revisions
  6 -> 9. No duplicate same-source rebuild was observed. Light contains the
  patch; rebuild contains source-geometry setup. That separately timed span
  ends when it returns a lazy reader; later source Range reads run inside the
  binding/text-group loops. These nested spans are not added.
- First-light return to input seven: 493.9/438.1 ms. Rebuilds cover
  281.4/240.4 ms of those intervals; 212.5/197.7 ms remains unattributed.
  Text-group processing includes source and preview Range reads and may
  flush shared layout. The span does not isolate removable JavaScript CPU.
- Nine Main-clock submission-to-notification intervals per run are retained.
  The first six took approximately 5.1-6.3 ms. The final three were
  724.4/670.3/585.1 ms and 663.4/603.5/518.3 ms.
  These are not physical key-to-paint times. Earlier revisions were superseded
  without observed current readiness; the final source reached complete
  current presentation/mapping in both runs.
- Both journeys qualified: exact source, caret, owner/generation, complete
  output, mapping, native input/wheel, error-sentinel and restoration controls.
  Both final captures were viewed. Each receipt decoded and passed the
  diagnostic-span controls before qualification; owned-process absence passed
  before advancing. The host sampler stopped cleanly.
- Source inspection found display-sample memoization within each text run
  and source-offset memoization within each rebuild.
  Adaptive sampling checks both panes' wrapping;
  unchanged text or retained nodes alone do not certify unchanged geometry.
  No safely dispensable subset was identified by these measurements.
- **Disposition: no additional implementation from this investigation.**
  Keep adopted mirror retention and 400 ms. Evidence does not yet justify a
  small change's preservation, validation and maintenance costs. This is not
  a rejection of all geometry optimization or a claim of exhausted options.
  Source-aware Astra and independent Sol/Luna agree; no unresolved disagreement.
  No further instrumentation campaign follows automatically.
- Limits: observer frame/listener/notification totals cover only named
  scopes; instrumentation overhead is uncalibrated. Two baseline observations
  are not a new SLO, p95 certificate, regression comparison or adoption gate.
  No CPU/memory saving, exclusive attribution, physical-paint or smooth-input
  claim. Historical Prism failures and release exceptions are unchanged.
- Evidence: session `301ba72b`, `files\remaining-edit\r1`,
  `result.json` SHA-256
  `f259c71ef4c88fe46ff7272c5524a73438ef9e11b8128d16b13e306a46c238dd`.
  All raw outcomes and unlaunched review/preparation failures remain separate.
  Retained layout: `files\remaining-edit-retained\r1`; immutable manifest/seal:
  `files\remaining-edit-closure\r1`. Original paths resolve through
  `files\remaining-edit\r1\layout-map.json`.
  Product/test/dependency bytes and all closed mirror/200 ms evidence remain
  unchanged. No push, main integration, publication or release.

## Hidden-mirror retention - local adoption, 2026-10-24

- Released `f5d38078` versus the same source with whole-span mirror retention;
  both keep the 400 ms preview wait. Only hidden-mirror mutation changes.
  Binding partitions, current source/owner, UTF-16 offsets and fresh Range
  geometry stay intact. No cached coordinates or second renderer.
- Same Windows x64 host, AMD EPYC 7763, Node 24.18.1 and Electron 43.4.1.
  One existing 1 MiB prose workload, two untimed admissions and three
  alternating matched pairs. All eight launches qualified; every receipt
  decoded and owned-process absence passed before advancing.

| Pair | Whole edited build, released -> retention (ms) | Primary current-output gain (ms) | Final burst-readiness gain (ms) |
|---|---:|---:|---:|
| 1 | 346.4 -> 256.9 | 94.6 | 98.7 |
| 2 | 352.3 -> 258.4 | 96.5 | 112.3 |
| 3 | 364.5 -> 251.4 | 120.5 | 142.5 |

- Exactly one edited build was observed per sample. Whole builds improve
  about 26-31%; practical current output also arrives earlier. This is not
  an exclusive mirror/layout CPU attribution.
- All current text, caret, owner, output, mapping and partition controls passed.
  Admissions prove substantive node retention and identical source partitions.
  Render-call counts were unchanged. Final input notifications still took
  hundreds of milliseconds; this does not establish smooth typing.
- Separate original full editor-scroll qualification: 238/238 in each variant,
  with an owned-profile path adapter and otherwise unchanged test source.
  All mixed/plain open/split median and observed-maximum budgets passed.
  Largest added median was plain Open at 5.60 ms, below its 50 ms allowance.
  Original settled callback, no-rebuild/Range-read and bounded-write checks
  passed. Four qualification captures were viewed.
- Separate source-revert proof: retention passed 29/29; released source failed
  only insert/delete/append attached-span reuse. Exact source, independently
  defined partitions, UTF-16, EOF and shifted offsets pass in both.
  Its assertion labelled "owner" checks source matching, not `diagnostics.owner`;
  actual owner checks belong to the separate practical comparison.
  Width changes remeasure geometry without replacing unchanged spans.
  Six proof captures were viewed; both independent process fences passed.
- Separate startup/prose regression screen: three fresh alternating pairs,
  six launches, all stock assertions and process fences passed. Original
  median/observed-maximum allowances passed:

| Original endpoint | Released median / maximum (ms) | Retention median / maximum (ms) | Allowed increase, median / maximum (ms) |
|---|---:|---:|---:|
| Startup | 1007.29 / 1078.99 | 990.91 / 1017.37 | 100 / 200 |
| 64 KiB prose Open | 183.54 / 183.62 | 182.91 / 183.85 | 30 / 60 |

- These are regression checks, not additional speedup claims. Startup starts
  after test imports/isolation, before product Main loading, and ends after
  reader availability plus two renderer frames. Open uses the actual Open
  action, heading/overlay and two frames.
- An earlier separate startup unit stopped after one successful baseline
  because the collector additionally required native window visibility.
  The stock endpoint records that flag without requiring it. The repaired
  unit retains the flag and requires visible renderer frames; focus was
  observed true, not required. It does not force-show windows. All six native
  flags were false, with renderer visibility/focus true.
  The native flag remains unexplained. No samples from
  the stopped unit enter the comparison.
- Editor-scroll Open means the original heading/overlay endpoint, before Mermaid
  settling; Split waits for current geometry and stable layout frames.
  Three observations per fixture/variant do not certify a population p95.
  Original language-feature native-edit and token/copy first-open endpoints
  remain unqualified here; no historical release exception is transferred.
- Final combined functional invocation passed 260/260, including the existing
  scenarios and new mirror checks. Its six stock measurements are raw context,
  not another performance comparison. Process absence passed; nine captures
  were viewed. An unlaunched draft was closed after review found inaccurate
  failure bookkeeping; the corrected declaration consumed one launch.
- R1115 is bound to the executed proof by complete reverted-file byte
  equivalence and exact test/route/assertion controls. The harness itself was
  not newly executed; its read-only anchor check passed.
- **Decision: adopt locally at 400 ms.** The measured practical gain warrants
  a small span-matching branch and its durable tests. There is no new cache,
  pipeline, scheduler or dependency. Sol/Luna and source-aware Astra support
  this narrow scope; no broad performance qualification is claimed.
  No retry, replacement, exclusion,
  old-sample pooling, CPU/memory/physical-paint or universal-speedup claim.
- Evidence: session `301ba72b`, `files\mirror-trial\r1` and
  `files\mirror-qualification\r1`. Qualification result SHA-256
  `eba3a89c6893415a4bc8547853e1e92cafec5ae92fb55134ef076fcc07622d5c`;
  gate result `d9fdc0e441b3fba6d893ee8f536bc5f8d3ecfd4f8253728fc23b7388d7b21f4b`.
  Proof: `files\mirror-proof\r1`, result SHA-256
  `2721b5dd4fe261f2622af0d41b4073a30541db29acb2a8951a3b325df1daeac3`.
  Startup/prose: `files\mirror-startup\r2`, result SHA-256
  `556d3e8bb010b3f43190288b03520cb391aea841d1de1fa80d54fdd3c98f0b56`;
  gate result `6f22ce6546f4a1a7131412260363f22e2cd74e8c6cd6dda98a21c3e0fa6124c5`.
  Combined functional: `files\mirror-integration\r2`, result SHA-256
  `f4588219422e7ee898db4bf612166639e9c6a4519de32b88b03bdec4db8b27b7`.
  Retained layouts and immutable evidence: `files\mirror-retained-layout\r1`
  and `files\mirror-closure\r1`; frozen paths resolve through `layout-map.json`.
  Global 200 ms rejection and sealed R7 are unchanged.

## Preview wait 400 -> 200 ms - valid heavy-edit comparison, 2026-10-24

- Baseline: released `f5d380786fb895bf783e263f79aea6316f303ad1`.
  Candidate: `538f6eea44bde19e595370df4c555bf811b2ea18`.
  Only runtime change: shared trailing preview wait, 400 -> 200 ms.
- R7 completed two code admissions and four alternating matched pairs:
  two pairs each on corpus-derived 1 MiB prose and 64 KiB code.
  Original corpus bodies and fixed native actions were preserved.
  All ten launches qualified; no retry, replacement, exclusion or pooling.
  Admissions are not comparison samples. Earlier incomplete units remain separate.
- Same Windows x64 host, Node 24.18.1 and Electron 43.4.1. Native bursts:
  `q/u/i` at 0/90/180 ms, `c/k/space` at 420/510/600 ms,
  `f/o/x` at 1050/1140/1230 ms; four separately validated editor wheels.
  Main registered all timers in advance, without waiting for previews.
- The table reports each pair, not pooled percentiles. Preview/mapping is
  renderer input receipt to current preview and mapping. Notification is
  Main submission to the marker-correlated renderer input notification,
  using only Main's clock. Neither is physical key-to-paint latency.

| Pair | Preview/mapping ms, 400 -> 200 | Within-sequence notification median ms, 400 -> 200 | Sequence maximum ms, 400 -> 200 |
|---|---:|---:|---:|
| Prose 1 | 1283.4 -> 1065.0 | 5.6 -> 147.8 | 812.0 -> 812.6 |
| Prose 2 | 1283.5 -> 1059.1 | 5.4 -> 162.2 | 797.7 -> 825.9 |
| Code 1 | 735.4 -> 538.7 | 3.3 -> 105.6 | 271.1 -> 270.6 |
| Code 2 | 740.3 -> 524.1 | 3.1 -> 114.3 | 273.5 -> 276.1 |

- Preview/mapping improved by 196.7-224.4 ms. Follower movement also arrived
  earlier. Final-input receipt to current burst readiness improved by
  183.4-235.3 ms. Shorter requested waiting is not faster rendering.
- Similar maxima hide the broader input cost. Baseline's first six text
  notifications took about 3-6 ms each; with 200 ms, only the first three
  stayed similarly quick (about 3-9 ms). Delays extended into both later bursts.
  All nine intervals and their three largest values remain in each raw receipt.
- Prose ran two light renders in both variants; code ran two with 400 ms and
  three with 200 ms. Prose gained an additional observed current-ready revision.
  Code did not, but that does not prove no earlier content was visible.
  Light-render entry-to-return spans were 264-280 ms/prose and 98-135 ms/code.
  These are elapsed spans, not CPU measurements or exclusive phase costs.
- Exact text, selection/caret, source revision, owner, final output, mapping,
  highlighted code, copy-button presence, trusted input, wheel effects and
  error controls passed. R7 did not exercise clipboard actions.
  Every receipt decoded and every post-exit process check passed before the
  next launch. Both fixtures predicted no large-document warning; the real
  open/tab flows confirmed its absence without disabling the guard.
- All 161 host rows remain; sampler shutdown was clean. Representative
  baseline/candidate prose/code captures were viewed. Measured observer frame
  totals were 80-89 ms/prose and 248-265 ms/code, over their recorded scopes.
  They overlap other observations and exclude some instrumentation; do not
  subtract or sum them as exclusive costs.
- Limits: two samples per variant/workload are not p95 certification or a
  median-of-three performance gate. No new notification SLO, identical-wheel
  RTT, causal render-queue claim, CPU/memory saving or global gate pass.
  Original Prism R2/R3 failures and release exceptions retain their own scope.
- Evidence: session `301ba72b`, `files\pause-trial\r7\result.json`,
  SHA-256 `22c552e0cd19842cf497d06862c7b1683af7e8e282115c677087e93365b2e20d`,
  with pinned per-launch raw receipts and the predeclared assessment plan.
- **Decision: reject global 200 ms; retain released 400 ms.** More consistently
  responsive source entry outweighs earlier preview for this global default.
  This is a product/ROI judgment from valid measurements, not a new input
  budget or an inference from earlier collector failures. Passing additional
  startup/open/split gates would not remove this tradeoff; those new comparisons
  remain unknown. No adoption, gate waiver, integration or publication.

## Edit preview with unchanged Mermaid fences, 2026-12-02

- Baseline `7ebc8fe023ef1bb8c640011a61cd1eb35f84703e` and the editor-preview
  candidate ran serially in the same offline Windows Sandbox, Electron
  43.4.1. Same 1200×800 window, 100% zoom, and fixed 50/50 ratio for the
  timings; the clean split ratio was measured separately before that override.
- Both used the same 46,559-byte Markdown file (155 sections, 31 tables,
  20 highlighted code blocks, six local images, three Mermaid diagrams).
  Electron inserted a single character over the selection in Section 2's
  paragraph through the real textarea input path. Each leg had two warmups,
  then 14 accepted samples and no rejections. An earlier calibration used
  a different caret landmark and was rejected for changed position; it is
  not included. Earlier prototype comparisons are also kept separately.
  Accepted samples required correct rendered text and source,
  a settled generation and diagrams, and stable Preview scroll and landmark.

| Renderer elapsed time | Baseline median / p90 / p95 | Candidate median / p90 / p95 |
|---|---:|---:|
| Input to completed render | 600.8 / 628.2 / 641.0 ms | 588.4 / 599.1 / 616.4 ms |
| Render dispatch to completion | 190.5 / 210.7 / 232.7 ms | 177.5 / 185.0 / 198.4 ms |
| Loading overlay active | 130.0 / 151.6 / 177.9 ms | 0 / 0 / 0 ms |

- Percentiles use nearest rank, so p95 is the maximum at this sample size.
  The 400 ms debounce, parse and sanitize remain. This is a bounded fixture
  comparison, not a general latency improvement or release performance waiver.
- Full → light-format on every accepted edit. Both paths reused 532 of 533
  logical blocks and replaced the edited paragraph; all three SVG objects
  survived every candidate edit (none survived the baseline full path).
  Clean editor width measured 50.0% → 40.0%.
- Both endpoint captures were opened and show the intended Section 2 in
  Raw Markdown and Preview. They are not frame-by-frame paint evidence.
  Overlay exposure is the renderer's active interval, not a physical display
  measurement. Raw receipts, images, fixture builder and commands are in
  `D:\Devs\Marakaloo\editor-ux-evidence-7ebc8fe` (`round3` for this pair).

### Final product comparison

- Compared `7ebc8fe` with `fa9af6b` in baseline/candidate/candidate/baseline
  order in one offline Windows Sandbox (Ryzen 9 3900X, Electron 43.4.1).
  Each variant supplied six completed samples per open/Split operation and
  28 accepted typing samples, with no rejected samples. Open checks the
  intended heading and inactive overlay; timed Split checks settled geometry
  on the current source, with separate mixed-document correspondence checks.
  Open/Split uses each build's default divider; typing holds it at 50/50.

| Elapsed time, ms | Baseline median / p90 / p95 | Candidate median / p90 / p95 |
|---|---:|---:|
| Mixed open | 138.7 / 501.0 / 501.0 | 124.1 / 528.5 / 528.5 |
| Mixed Split entry | 157.1 / 182.4 / 182.4 | 158.1 / 191.4 / 191.4 |
| Plain 50 KiB open | 75.4 / 81.7 / 81.7 | 69.2 / 79.4 / 79.4 |
| Plain 50 KiB Split entry | 92.9 / 92.9 / 92.9 | 92.8 / 93.4 / 93.4 |
| Input to completed render | 595.3 / 622.5 / 627.8 | 581.5 / 602.3 / 606.4 |
| Typing overlay active | 128.2 / 150.7 / 155.5 | 0 / 0 / 0 |

- No gate exceeded its predeclared median/p95 budget: the larger of 20%
  or 50 ms for open/Split, 10% or 25 ms for typing. With six samples,
  open/Split p90 and p95 are both the maximum; no cold samples were removed.
  Every accepted candidate edit held the Section 2 position and reused all
  three diagram SVGs. All four viewed typing endpoints showed the expected
  Section 2 source and Preview; they are not per-sample paint evidence.
  Raw receipts and the verifier are under `block-edit-poc`,
  `release-check-receipts\run-43` and `verify-release-preview-gates.cjs`.

## Localized visual table Update and Raw Mermaid Preview

- Compared `eed8fbb9a9ba36068a10a79781705d7f87fb8ec8` with the combined
  prototype in the same offline Windows Sandbox, running Electron 43.4.1.
  Both used the same 46,581-byte document, 1200×800 window, 100% zoom and
  40/60 split. For each action, the first two iterations warmed up the
  renderer; ten timed iterations were accepted and none were rejected.
  Acceptance checked final source and displayed content, a completed render,
  the same heading node and unchanged top-of-document Preview position.

| Renderer elapsed time | Baseline median / p90 / p95 | Prototype median / p90 / p95 |
|---|---:|---:|
| Table Update click to completion | 266.6 / 287.9 / 295.1 ms | 246.4 / 255.0 / 260.3 ms |
| Table Update loading overlay active | 198.3 / 216.6 / 218.9 ms | 0 / 0 / 0 ms |
| Raw Mermaid input to completion | 585.7 / 588.6 / 606.2 ms | 585.8 / 589.1 / 590.3 ms |
| Raw Mermaid loading overlay active | 172.2 / 175.1 / 190.6 ms | 0 / 0 / 0 ms |

- Visual Update kept all four diagram SVG objects; the Raw edit kept the
  other three. Neither baseline operation retained any SVG objects. Both
  versions hit the Mermaid cache on the measured iterations, so this is not
  a measurement of uncached Mermaid rendering. Median Raw latency did not
  improve; the 400 ms debounce, whole-document parsing and sanitization
  remain. Overlay exposure describes renderer state, not paint timing.
- A second matched comparison used different diagram source on every Raw
  iteration to miss the SVG cache (ten accepted, no rejections per leg).
  Both versions called Mermaid once per edit. Raw input-to-completion was
  628.1 / 646.4 / 647.3 ms baseline versus 627.5 / 651.6 / 675.9 ms prototype
  (median / p90 / p95). Overlay time fell from 207.7 / 232.6 / 235.1 ms to
  zero; the prototype retained three of four SVGs, versus none on baseline.
- A run on the subsequent reviewed candidate used that same cold fixture
  and method. Both actions still showed zero overlay and retained the same
  SVGs. Table Update was 338.0 / 419.8 / 475.4 ms versus 278.4 / 290.9 /
  328.0 ms on the cold baseline; Raw input was 607.5 / 662.0 / 680.9 ms
  versus 628.1 / 646.4 / 647.3 ms. These timings do not establish an overall
  speedup. The consistent result across runs is removal of the loading
  overlay and preservation of unaffected diagrams.
- Reproduction and raw samples: `block-edit-poc\probe.cjs` and
  `block-edit-poc\receipts` (`run-1` and `run-4` warm; `run-11` and
  `run-12` cold; `run-23` subsequent candidate), under
  `D:\Devs\Marakaloo\editor-ux-evidence-7ebc8fe`. These samples do not qualify
  arbitrary reading positions, other platforms or release performance.
- The expanded-demo replays (`run-24` and `run-29`) exercised the 48-row
  Dependency tracker and the documentation-pipeline diagram. The cell edit,
  diagram edit and subsequent typing all saved. The table endpoint showed the
  edited row in one capture and the top of the same table in the other, so
  these replays do not establish that Update keeps the same row in view.
- The Raw Mermaid prototype is not enabled. Independent review reproduced a
  PDF-readiness race when another edit superseded the render that export was
  waiting for. The prototype remains in `block-edit-poc\raw-mermaid-preview-poc.patch`;
  Raw fence changes continue to use the established renderer.
- The final table-only commit `fa9af6b` cleared the matched Table Update gate
  against `eed8fbb` in the same offline Sandbox. Runs 37–40 used a
  baseline/candidate/candidate/baseline sequence with fresh profiles, the same
  Electron 43.4.1 fixture and window, and 20 accepted samples per variant
  (zero rejected). Update median / p90 / p95 was **278.6 / 365.0 / 383.0 ms**
  baseline versus **254.6 / 269.5 / 274.3 ms** candidate. Overlay median/p95
  went from **211.5 / 290.8 ms** to **0 / 0 ms**, and all four unchanged
  diagrams stayed mounted. The predeclared regression limit was an increase
  of both 10% and 25 ms at either median or p95. Evidence is in
  `block-edit-poc\release-check-receipts` and `release-table-budget.json`.
  The viewed captures show the table editor still on screen and do not
  independently verify the post-Update frame; completion and position were
  checked by the source and DOM observations.
  This clears the matched Table Update gate, not broader release performance.

## Offline language coverage - scoped 0.10.0 release exception, 2026-10-23

- User accepted the original twelve-language Prism feature's known first-open
  regression for release 0.10.0. This exception does not change any budget,
  waive correctness/security/packaging, or prove responsiveness.
- Original-feature R3: twenty matched pairs, alternating order, separate fresh
  processes/profiles. Representative first-open observed p95 is
  **151.8 -> 203.1 ms: +51.3 ms against the 50 ms allowance, FAILED**.
  Nearest-rank p95 is rank 19 of 20, not a tail guarantee.
- R2 below remains failed at +52.3 ms. Neither batch is discarded or pooled.
  No timing rerun is authorized to obtain a pass.
- R3 evidence: session `5850f9b8`,
  `files/language-perf-r3-20pairs/results.json`, including its declaration,
  raw observations and gate results.
- Release source is original feature `c6ad6dfa` plus independent TOC/search
  restore fix `8f79aefa` and release metadata. Staged/async/header PoCs remain
  unadopted; their results are not the original feature's release cost.
- No loading/scheduling redesign or new packaged/cross-platform performance
  claim. Architecture work is a discussion after release.

### R2 retained measurement, 2026-10-22 UTC

- Adds official Prism 1.30.0 grammars for the requested languages; no dependency
  upgrade, autodetection or loading redesign. Dockerfile is excluded.
- Same Windows x64 desktop, AMD EPYC 7763, Node 24.18.1 and Electron 43.4.1.
  Three fresh isolated profiles per variant, alternating baseline/candidate.
  The baseline is canonical `bb78080f`'s unchanged Prism bundle.
- Fixed budgets: startup +100 ms p50 / +200 ms observed p95; new document
  open/split/edit +max(20%, 50 ms); settled scroll callback p95 <=4 ms.
  The separate existing 64 KiB prose +30/+60 ms budget was not measured or changed.
- Startup runs from Main-script entry through Welcome, fonts and two frames;
  it excludes Electron binary bootstrap. Document open waits for actual token
  markup and copy buttons. Native textarea edits wait for updated preview and
  current scroll geometry. These are app timings, not Node string benchmarks.

| Measurement | Baseline p50 / observed p95 (ms) | Added languages p50 / observed p95 (ms) |
|---|---:|---:|
| Empty-reader startup | 1437.72 / 1475.38 | 1401.26 / 1568.28 |
| Representative first open | 138.70 / 156.20 | 185.70 / 208.50 |
| Representative warm open | 65.80 / 68.60 | 62.50 / 63.10 |
| Code-heavy first document open | 166.90 / 172.60 | 158.90 / 188.30 |
| Code-heavy warm document open | 73.60 / 74.50 | 78.60 / 81.90 |
| Code-heavy native edit | 451.90 / 454.20 | 466.00 / 475.10 |
| Mixed first document open | 82.90 / 85.00 | 87.60 / 88.00 |
| Mixed native edit | 443.60 / 446.80 | 449.70 / 455.00 |

- **Not performance-accepted:** representative first-open observed p95 adds
  52.30 ms against the fixed 50 ms limit. Its median adds 47.00 ms and passes.
  All other measured open/split/edit/startup gates pass. The scoped release
  exception above leaves this result failed; no observation was discarded.
- With three process samples, observed p95 is the maximum, not a reliable tail
  estimate. Later workload first opens are not cold grammar contexts.
- Separate isolated Chromium measurements: bundle compile/registration median
  17.40 -> 27.20 ms; first highlighting of all requested sample languages
  0.00 -> 22.60 ms. The baseline renders those missing grammars plain, so this
  measures added coverage cost, not equivalent-output engine performance.
- Candidate warm highlighting takes 0.60-3.80 ms across fifteen observations
  of the same sample set. CPU measurements exclude DOM insertion and paint;
  native open/edit timings include the app path. Timer zeros are resolution
  limits, not proof of zero work.
- Settled scroll callback p95 is 0.20 -> 0.10 ms, without geometry rebuilds or
  source Range reads. No speedup claim: small samples and desktop scheduling
  limit comparisons. No packaged, installed or cross-platform certification.
- Bundle size: 98,270 -> 130,330 bytes; gzip growth 9,947 bytes. Size is separate
  from measured startup/render cost. Existing grammar prefix bytes are identical.
- Evidence: session `5850f9b8`, `files/language-perf.js`,
  `language-perf-r2/declaration.json`, `language-perf-r2/results.json`,
  per-process logs and `bundle-provenance.json`. All raw observations and
  earlier setup failures remain preserved. Independent Sol/Luna source and
  measurement reviews agree the gate remains blocked; neither found a
  measurement mismatch or a justified targeted product correction.

## Combined feature gate - bounded check, 2026-10-21

- Includes About/update state, default TOC, document editors, content-aware
  scrolling and grouped TOC toolbar on the same final product source.
- Same shared Windows x64 desktop, AMD EPYC 7763, Node 24.18.1 and Electron
  43.4.1. No other local suite runs during these measurements.
- Existing About harness: five fresh profiles against canonical `4d614ee2`.
  Startup includes Main load, reader observation and two animation frames.
  Prose open uses the existing 64 KiB fixture and painted-DOM wait.
- Existing scroll harness: three matched observations per mixed/plain fixture
  against reviewed TOC `02108b98`; identical fixture and harness hashes.
- Original budgets stay fixed: startup p50/p95 +100/+200 ms, prose +30/+60 ms;
  scroll open/complete split p50/p95 +max(20%, 50 ms).

| Measurement | Baseline p50 / p95 (ms) | Combined p50 / p95 (ms) |
|---|---:|---:|
| Empty-reader startup | 1337.84 / 1621.94 | 1144.71 / 1264.04 |
| Prose open through painted DOM | 182.12 / 187.58 | 182.25 / 214.21 |
| Mixed open/render | 101.99 / 3204.35 | 146.54 / 519.24 |
| Mixed complete split entry | 93.40 / 94.10 | 92.90 / 96.20 |
| Plain open/render | 65.16 / 76.43 | 73.45 / 75.58 |
| Plain complete split entry | 94.10 / 94.10 | 92.30 / 93.60 |

- Every listed budget passes together in this one source-frozen batch.
  This is not a speedup claim: startup remains sensitive to shared desktop
  scheduling. Nearest-rank p95 is the maximum of these small samples.
- The mixed baseline includes a 3204.35 ms observation. It is retained, not
  discarded; its p95 comparison has little tail-certification value. Mixed-open
  median adds 44.55 ms against the unchanged 50 ms allowance.
- Startup uses documented `semver/functions/valid` and `semver/functions/gt`,
  the exact functions exported by the package. It does not load unused range
  utilities. Required validation and cached-state initialization are not deferred.
- Actual startup-stage diagnosis measured full semver load at 57.06 ms inside
  an 80.63 ms Main require. That identifies unnecessary synchronous work, not
  the whole cause of startup variance. Positive module-cache controls and an
  exact eager-import revert protect the correction.
- Metadata reuses successful unchanged-tree verification and builds physical
  row descriptors only for tables. Exact work-count controls reject both
  redundant operations without weakening DOM/text/template validation.
- Settled scroll retains its separate <=4 ms p95, zero-rebuild and zero-source-
  Range-read acceptance checks. This batch does not certify extreme documents,
  high-refresh displays, packaged startup, installed upgrades or other platforms.
- On the same product bytes, the final standard scroll suite measured 0.20 ms
  settled callback p95: 40 driver frames, 40 writes, no rebuilds or source Range
  reads. Its separate first mixed open took 3309.04 ms. That observation is
  retained, not substituted into R5, and reinforces the first-open tail limit.
- Evidence: session `7c3d5e2b`, `files/performance-r5/combined-performance.json`,
  matching About/scroll samples and source/harness hashes. Failed R1 prose
  (+30.77 ms median) and R2 startup (+114.29 ms median) receipts remain preserved;
  neither is mixed into the final passing batch.
- R5 includes native disabled-state, admitted-owner command guards and corrected
  refused-admission rollback. Earlier passing R3/R4 snapshots remain preserved;
  neither is substituted for this final product source.

## Content-aware editor scrolling - bounded check, 2026-10-21

- Same Windows x64 machine, AMD EPYC 7763, Node 24.18.1, Electron 43.4.1.
- Baseline: reviewed TOC `02108b98`. Candidate includes document-owned editing
  and separate, verified scroll metadata. Disposable files and profiles only.
- Same harness and fixture hashes; three sequential observations per fixture.
  Mixed content includes a tall Mermaid, images, table, code and wrapped prose.
  Plain content uses the existing 50 KiB prose corpus generator.
- Disposable test windows disable background frame throttling. Production
  window throttling is unchanged. Neither timeouts nor budgets were enlarged.
- Open runs from chooser dispatch to the matching painted heading and inactive
  loading indicator, polled every 30 ms. Split entry includes layout and current
  geometry, then two stable animation frames. Diagnostics, captures and settle
  waits are outside the interval on both sides.
- Fixed budget: each p50 and p95 increment <= the larger of 20% or 50 ms.

| Measurement | Before p50 / p95 (ms) | After p50 / p95 (ms) |
|---|---:|---:|
| Mixed open/render | 109.42 / 490.78 | 140.25 / 503.74 |
| Mixed complete split entry | 93.60 / 93.90 | 93.10 / 93.40 |
| Plain open/render | 69.12 / 74.89 | 76.28 / 86.28 |
| Plain complete split entry | 92.70 / 92.90 | 92.20 / 92.50 |

- All measured gates pass. Mixed open median adds about 31 ms; it is not free.
  Nearest-rank p95 is the maximum with this small sample. These measurements
  do not establish a speedup or a reliable cold-tail result.
- This shared desktop is not an exclusive benchmark machine. These fixtures
  do not certify extreme files, high-refresh displays or other platforms.
- Parsing, sanitizing and verifying separate metadata add linear render work.
  Editor entry reuses that metadata; it measures layout rather than parsing.
- Settled scroll coverage separately requires p95 <= 4 ms, no geometry rebuilds
  or source Range reads, and bounded writes without follower feedback.
- Measured settled p95 is 0.1 ms, with no rebuilds or source Range reads:
  40 driver frames cause 40 follower writes.
- A 1,200-line paragraph uses 6,011 short geometry reads and no suffix-rectangle
  enumeration. The exact rejecting control produces quadratic rectangle work.
- Named editor-to-preview and preview-to-editor landmark errors fall from
  3,941.74 / 4,721.66 pixels to 0.14 / 0.06 pixels on the mixed fixture.
- `npm run test:editor-scroll` runs the production-preload behavioral/work-count
  checks. Matched comparison remains separate from ordinary CI.
- Session `bcd79899`: `files/scroll-accepted-performance.json`, matched
  `scroll-accepted-baseline/receipt.json` and `scroll-accepted-candidate/receipt.json`
  retain samples, fixture/harness hashes, source hashes and fixed limits.

## Default TOC - bounded first-open check, 2026-10-21

- Same Windows x64 machine, AMD EPYC 7763, Node 24.18.1, Electron 43.4.1.
- Three sequential fresh disposable profiles per version. Baseline is canonical
  main `4d614ee2`; candidate changes only the reading-panel fallback.
- Existing production-preload reading fixture: Welcome Open to matching admitted
  heading and inactive loading indicator, polled every 50 ms. The fixture has
  three headings and scrolling prose. Screenshots and settle waits are excluded.
- Budget fixed before sampling: p50 and p95 may each rise by at most the larger
  of 20% or 50 ms.

| Measurement | Before p50 / p95 (ms) | After p50 / p95 (ms) |
|---|---:|---:|
| Welcome to first heading document | 112.96 / 113.11 | 116.99 / 117.71 |

- Both clear the budget. With three samples, nearest-rank p95 is the maximum.
- Coarse, small-fixture check only; not a speedup, large-file or cold-start claim.
  This shared desktop was not a controlled exclusive benchmark machine.
- Session `f9bc2d56` retains `files/panel-open-performance.json`, source hashes,
  sample arrays, logs and `measure-panel-open.cjs`. No product source remained
  mutated after sampling.

## Daily updater scheduling — local comparison, 2026-11-03

- Source baseline: released `8fe8239d2b2351414e2f5ae56e1be3950221fa0c`,
  before this unit's product/test edits. Existing command:
  `node test\test-about-updates.js --perf`, five fresh-profile samples on the
  same Windows x64 machine, AMD EPYC 7763 64-Core Processor, Node launcher
  v24.18.1 and Electron 43.4.1. The unchanged functional update baseline was
  pure state 42/42 and the real controller 143/143.
- Method: startup is measured from before requiring Main through the empty
  reader's two animation frames. `open` is real file admission of the existing
  generated 64 KiB prose fixture through painted DOM and two frames, polled at
  30 ms. **This runner does not measure About-open latency.** The handoff's
  “open About” metric label does not match the retained runner or JSON; do not
  reinterpret document-open samples as an About measurement.
- Startup samples (ms): 1293.0667, 1546.1368, 1679.9831, 1339.6203, 1350.3599.
  Prose-open samples: 211.7970, 214.0622, 214.6537, 212.7360, 211.0833.
  Quantiles use nearest rank; with five samples p95 is the maximum.

| Original workload | Baseline p50 / p95 (ms) | Declared increase p50 / p95 (ms) | Use |
|---|---:|---:|---|
| Empty reader from Main load | 1350.3599 / 1679.9831 | 270.0720 / 335.9966 | Retained original observation |
| Admitted prose through painted DOM | 212.7360 / 214.6537 | 50.0000 / 50.0000 | Retained original observation |

- Acceptance was declared before edits: for each quantile, allow at most
  `max(20% of baseline, 50 ms)` increase. Keep the same runner, machine,
  runtime and profile method for candidate comparison. An actual About-open
  measurement would need its own baseline; none is claimed here.
- Approved measurement correction: the common `--perf-ui` driver separately
  times the initial visible cached offer and the first actual About opening.
  Both wait for finite animations and two frames, then verify opacity and
  viewport bounds. Both sources use identical driver bytes, pinned runtime,
  cached offer, packaged policy, prose workload and separate owned profiles.
  Five samples per source use the same predeclared quantile budget above.
- The reference product was archived directly from Git object `8fe`, with
  canonical Git source identities and exact lockfile identity verified.
  This is a retrospective reference after implementation. The extended driver
  is an external common overlay, not code claimed to exist in the release.
  Do not compare this seeded packaged-policy run with the older unseeded
  development-policy startup/prose samples.
- Retained receipts: session `94a712c9-29eb-4489-8a13-748ebdce9daf`,
  `files/v013-baseline/updates-perf-receipts/performance.json` and per-launch
  JSON/stdout/stderr, plus `files/v013-baseline-contract.json`. That contract
  retains its original label rather than being rewritten after measurement.
- The candidate adds a bounded Main calendar timer, sibling settings records,
  stable presentation snapshots and private modal observation.

### Retrospective common-driver popup comparison

- Command: `node test\test-about-updates.js --perf-ui`, reference then candidate,
  five fresh owned profiles per source. Same machine/runtime as above.
  Reference product uses `MARKALOO_UPDATE_SOURCE_ROOT`; both use the same
  current-worktree external driver bytes. Each source passes 25/25 workload
  controls. This desktop is shared; no exclusive-CPU or speedup claim is made.
- Common driver SHA256:
  `4ac77c1737d6ab6c975288cdd39cac79f69ccf1cad90815086eab0efcb1e6edb`.
  The measured driver is retained separately. Later platform/mock/artifact-
  control corrections change only non-performance fixture paths; measured
  production source bytes remain the final candidate's bytes.
- Retained method: Main load through empty-reader readiness, cached-notice
  renderer readiness, real 64 KiB prose admission and first About renderer
  readiness. The popup DOM/animation/two-frame endpoint does not independently
  certify compositor presentation. These remain separate numeric observations.

| Metric | Reference p50 / p95 (ms) | Candidate p50 / p95 (ms) | Allowed increase p50 / p95 (ms) |
|---|---:|---:|---:|
| Startup | 1310.0233 / 1624.3947 | 1215.0972 / 1376.0974 | 262.0047 / 324.8789 |
| Painted prose admission | 177.5443 / 178.3837 | 174.5280 / 177.3100 | 50 / 50 |
| Initial cached notice | 1591.2220 / 1905.4078 | 1527.6757 / 1689.0097 | 318.2444 / 381.0816 |
| About renderer-ready proxy - acceptance withdrawn | 62.0340 / 63.0399 | 62.6633 / 63.0014 | 50 / 50 |

- Every numeric quantile fits its budget; **the earlier About presentation
  acceptance is withdrawn**. Candidate captures 2 and 3 contain no About or
  backdrop; all five reference captures show them. The identical old/current
  predicate is insufficient. Preserve every image/sample, including candidate 3.
- Initial-notice numbers also use that DOM endpoint; keep their arithmetic
  result separate from the corrected shared popup-presentation acceptance.
  Startup/prose observations and functional 177/177 are not withdrawn.
  The single corrected cumulative `8fe` comparison above replaces the shared
  popup gate; it does not retroactively validate these old timing endpoints.
- Reference samples, in launch order (ms):
  startup `[1310.0233,1203.1799,1624.3947,1200.2402,1434.9013]`;
  prose `[178.3837,177.5443,177.6561,173.9973,175.4014]`;
  notice `[1591.2220,1515.3701,1905.4078,1512.6346,1748.0914]`;
  About `[62.2061,61.2339,61.8681,63.0399,62.0340]`.
- Candidate samples:
  startup `[1376.0974,1215.0972,1160.4320,1238.8636,1213.6354]`;
  prose `[174.5280,175.4561,171.5333,173.3143,177.3100]`;
  notice `[1689.0097,1527.6757,1472.8240,1550.7914,1495.1932]`;
  About `[62.8212,62.6633,62.1336,62.5736,63.0014]`.
- Min/max spreads, reference -> candidate (ms): startup
  `1200.2402..1624.3947 -> 1160.4320..1376.0974`; prose
  `173.9973..178.3837 -> 171.5333..177.3100`; notice
  `1512.6346..1905.4078 -> 1472.8240..1689.0097`; About
  `61.2339..63.0399 -> 62.1336..63.0014`. No separate spread budget was declared.
- Raw samples/stages/runtime/source hashes and captures: the same session's
  `files/daily-r4-reference/`, `files/daily-r4-candidate/`,
  `files/daily-common-perf-driver-r4.js`,
  `files/daily-popup-performance-comparison-r4.json` and
  `files/v013-updater-reference-identity.json`.
- Initially viewed reference/candidate `perf-ui-0-notice.png` and `perf-ui-0-about.png`,
  plus the native fixture's light/dark narrow 150% About and normal/narrow 125%
  dirty-Split captures. Actions and text remain visible within the popup.
- Ordinary final updater acceptance passes state 43/43, scheduler 123/123 and
  real Windows controller 177/177. Keep the original 175/176 negative receipt:
  a fixture mistook pre-existing unchanged fake artifact bytes for a download
  failure; corrected with before/after SHA256 and sensitive proof.
  No installer ran. Source packaging passes with two built-asar skips.
- Both functional fixture/evidence reviews are clear; daily functionality
  is qualified locally on Windows, with shared popup timing requalification
  pending. The later all-About capture audit is retained separately in
  `files\release-notes-unit`; it supersedes the earlier About acceptance.
  No built-asar, install or native macOS/Linux
  acceptance is claimed.

## About and updater state - bounded check, 2026-10-20

- Command: `node test\test-about-updates.js --perf`, five fresh-profile launches
  per source on the same Windows x64 desktop and Electron 43.4.1.
- Baseline: canonical main `4d614ee2`, archived inside this worktree's `tmp`.
  Baseline and candidate share the same installed dependencies and vendored assets.
  Runs are sequential; no other suite runs in this worktree during measurement.
- Startup starts immediately before Main is required and ends after the empty
  reader paints. It excludes process launch, module imports in the harness,
  and OS-cold-cache qualification.
- Open uses the existing 64 KiB prose generator, real file-open admission and
  the painted document, followed by two animation frames. Polling is 30 ms.
- Budgets fixed before measurement: startup p50/p95 at most +100/+200 ms;
  representative prose open p50/p95 at most +30/+60 ms.

| Measurement | Baseline p50 / p95 (ms) | Candidate p50 / p95 (ms) |
|---|---:|---:|
| Empty reader from Main load | 1076.6 / 1603.4 | 1144.5 / 1249.1 |
| Admitted prose through painted DOM | 153.4 / 164.9 | 146.4 / 165.9 |

- Both bounded measurements stay within budget. With five samples, p95 is
  the maximum. These results do not establish a speedup or zero added cost.
- Functional fixtures count provider calls: opening/reopening About and
  restoring cached availability make no network check or download.
- Receipts: session `4d62cd4c`, `files/perf-final-baseline.log`,
  `perf-final-candidate.log`;
  per-launch JSON and `performance.json` remain in `tmp/about-updates`.
- This is not a packaged-app, full cold-start, large-document or cross-platform
  performance certificate. No full-suite or installed-upgrade claim.

## Reading zoom preference - 2026-10-16

- Command: `node test\test-reading-zoom.js --perf`, before and after on the
  same Windows x64 machine, AMD EPYC 7763, Node 24.18.1 and Electron 43.4.1.
- Baseline: canonical `main` at `54b8ddd8`. Only `renderer.js` product bytes
  changed. Each run checks that product source stayed frozen.
- Five launches per version use fresh disposable profiles, seeded at 100%.
  Startup includes test setup and waits for the empty production reader;
  it is not a large-document startup measurement.
- Existing 50 KiB prose and table corpus generators supply admitted files.
  Each mode has 50 handler samples, after two warm-up clicks per launch.
  The handler sample includes synchronous button dispatch, not later layout.
- Budgets fixed before measurement: p50 may increase by at most the larger of
  20% or 2ms for handlers, 20% or 50ms for startup. The p95 limits are the
  larger of 25% or 5ms for handlers, 25% or 100ms for startup.

| Measurement | Before p50 / p95 (ms) | After p50 / p95 (ms) |
|---|---:|---:|
| Empty-reader startup | 1154 / 1227 | 1124 / 1391 |
| Prose, normal-mode handler | 0.4 / 0.5 | 0.4 / 0.6 |
| Prose, split-mode handler | 0.3 / 0.5 | 0.4 / 0.6 |
| Tables, normal-mode handler | 0.7 / 1.1 | 0.8 / 1.0 |
| Tables, split-mode handler | 0.7 / 1.0 | 0.8 / 1.0 |

- All measured changes stay within the fixed budgets. With five startup
  samples, nearest-rank p95 is the maximum; the startup tail rose by 164ms.
- Diagnostic two-frame table timings were 59.5 / 80.1ms before and
  49.5 / 76.4ms after in normal mode; 68.4 / 89.4ms before and
  69.1 / 92.4ms after in split mode. These are not handler times.
- Runs were sequential, with no other suite in this worktree running.
  This shared desktop was not a controlled exclusive benchmark machine.
- JSON receipts retain sample arrays, corpus hashes, source hashes and runtime.
  Later functional-only test additions do not change the measured perf route.

## Executive summary

| ID | Issue | Measured impact | Estimated fix effort | ROI |
|---|---|---:|---|---|
| PERF-01 | **[FIXED]** `main.js` eagerly loads heavy optional modules on startup | `require("html-to-docx")` = **370.1ms**; `require("electron-updater")` = **174.7ms**; **544.8ms** total main-thread startup blocking before the window loads | Low | High |
| PERF-02 | **[FIXED]** Search rewrites the entire rendered DOM on every keystroke | On a **2.0MB / 2001-heading** doc, `highlightSearchTerm()` took **316.0ms** JS time for a common term (3591 matches) | Medium | High |
| PERF-03 | **[FIXED]** Mermaid is eagerly loaded at startup even for plain markdown | Shipped `libs/vendor/mermaid.min.js` is **3259.3KB**; measured against the real shipped build, launches that open no diagram went from **473ms to 348ms** (about **125ms** saved) | Medium | High |
| PERF-04 | **[FIXED]** Any doc containing Mermaid is forced down the full render path for small text edits | On a **225KB / 20-diagram** doc, a 1-line edit still ran `renderMarkdownFull()` for **93.9ms** even though `mermaid.run()` was **not called** | Medium | High |
| PERF-05 | **[FIXED]** Code-heavy updates still re-highlight and re-wrap all code blocks | On a **1.46MB / 200-code-block** doc, a small edit still spent **48.5ms** in Prism highlighting + **9.9ms** adding copy buttons | Medium | High |
| PERF-06 | **[FIXED]** TOC + collapsible-section rebuild runs on every render | On a **2.0MB / 2001-heading** doc, `buildTableOfContents()` + `makeHeadersCollapsible()` cost **27.1ms** on full render and about **30ms** on changed renders | Medium | Medium |
| PERF-07 | **[FIXED]** Mermaid theme changes synchronously re-render every diagram | Toggling theme on a **20-diagram** doc spent **423.7ms** in `mermaid.run()` and **431.6ms** total in `updateMermaidTheme()`; visible-first rendering cut the blocking toggle to **~85ms** | Medium | Medium |
| PERF-10 | **[FIXED]** The shutdown approval scan recomputed every open document's dirtiness | Closing after editing every tab, at **25 tabs x 2MB**: raw p95 **22.4936ms** (LF) and **98.1947ms** (CRLF) against a predeclared **16.7ms** budget; maintaining the answer at the edit instead brought the same observations to **1.002ms** and **1.2792ms** | Medium | High |
| PERF-11 | **[FIXED ON INTEGRATION BRANCH; UNRELEASED]** Closing with an active 2 MB editor rebuilt newline spelling and repeated whole-document comparisons | At **25 tabs x 2MB**, active-editor raw p95 **90.654ms** (LF) / **117.275ms** (CRLF), versus **9.6951ms** / **11.7335ms** on the latest product bytes; predeclared budget **16.7ms**, final matrix **42/42** within budget | Medium | High |

## Protected reload dialog — bounded ordinary-reload check

- Local, unreleased; production preload, disposable files and profile.
- Same small markdown fixture and nine sequential external writes before and
  after the dialog change. Time runs from reload dispatch to updated DOM,
  observed every 40 ms. The nearest-rank p95 is the largest sample here.
- Baseline median/p95: **45.890 / 55.040 ms**.
  Candidate median/p95: **48.300 / 54.410 ms**.
- The median difference is about **+2.4 ms**. These coarse, small-sample results
  do not establish a speedup, zero cost, startup performance or large-file
  responsiveness. User decision time is outside this ordinary-reload check.
- Raw samples: session `f908fe61` evidence, `reload-final\baseline-times.json`
  and `reload-final\candidate-times.json`; execution `reload-targeted-r10.log`.
  The test command is `npm run test:reload-dialog`.

## Measurement methodology

- Original audit machine: **AMD EPYC 7763**, 16 vCPU exposed / 32 logical processors, **127.9GB RAM**, **Windows 11 Enterprise 26200**
- Original audit runtime: **Electron v41.7.1**, **Node v20.18.3**; later experiments specify their own environment below.
- Harness: copied the `test-tab-refresh.js` pattern:
  - `require("./main.js")`
  - wait for `BrowserWindow.getAllWindows()[0]`
  - run probes inside the renderer with `webContents.executeJavaScript(...)`
- Safety:
  - killed stale `electron.exe` first (`Get-CimInstance Win32_Process ...` + `Stop-Process -Id <pid>`)
  - replaced `alert()` / `confirm()` in the renderer so `executeJavaScript` could not hang
  - added a 10-minute watchdog
- The scratch harness was `perf-bench-temp.js` in repo root and wrote fixtures/results under `tmp\perf-audit\`.
- Instrumentation wrapped these real functions to get per-function timings:
  - `marked.parse`
  - `DOMPurify.sanitize`
  - `renderMarkdownFull`
  - `renderLightFormat`
  - `mermaid.run`
  - `Prism.highlightAll` / `Prism.highlightElement`
  - `buildTableOfContents`
  - `makeHeadersCollapsible`
  - `CustomTabs.switchToTab`
- Important interpretation note: end-to-end `totalMs` numbers included a conservative post-render “settle” window so async idle work could finish. For ranking, I used the wrapped function timings above, not the settle-inclusive totals, whenever those diverged.

### Fixtures used

| Fixture | Size | Headings | Code blocks | Mermaid diagrams |
|---|---:|---:|---:|---:|
| plain50k | 70,451 B | 101 | 0 | 0 |
| plain500k | 705,852 B | 1001 | 0 | 0 |
| plain2m | 2,097,550 B | 2001 | 0 | 0 |
| code10 | 86,685 B | 121 | 10 | 0 |
| code200 | 1,457,212 B | 2001 | 200 | 0 |
| mermaid5 | 92,249 B | 121 | 0 | 5 |
| mermaid20 | 225,380 B | 301 | 0 | 20 |

### Repro harness outline

```js
const { app, BrowserWindow } = require("electron");
require("./main.js");

app.whenReady().then(async () => {
  const win = BrowserWindow.getAllWindows()[0];
  const exec = (code) => win.webContents.executeJavaScript(code, true);

  // install wrappers for marked.parse, DOMPurify.sanitize, mermaid.run,
  // Prism.highlightAll/Element, renderMarkdownFull, renderLightFormat,
  // buildTableOfContents, makeHeadersCollapsible, CustomTabs.switchToTab

  // generate fixture files under tmp\\perf-audit\\
  // call window.renderMarkdown(...) / window.updateMermaidTheme(...)
  // measure with performance.now() inside the renderer
  // record results as JSON
});
```

## Sticky table-header scrolling

- Baseline: `66ac16ea`; candidate uses the same locked dependencies and fixture.
- Runtime: Windows, Electron 43.4.1. Open TOC, narrow 850 x 800 window,
  two long tables, a horizontally overflowing table, prose and five diagrams.
- Three serial runs per version, interleaved baseline/candidate. Each run uses
  an isolated profile and 90 bidirectional/jump frames per scroll owner.
- Normal view uses 100% zoom; split view uses 200%.
- Median of the three frame-p95 samples: normal 32.1ms baseline / 32.3ms
  candidate (+0.2ms); split 32.2ms / 32.3ms (+0.1ms).
- Candidate table callback p95: 0.10ms in each run. This is a real added cost,
  not a zero-overhead claim. Settled scrolling reads no table/heading geometry
  and performs no viewer scans. No 50ms long tasks were recorded.
- These are local programmatic-scroll measurements, not a 60fps certificate
  or a measurement of cache rebuilds. Native-wheel behavior has a separate
  functional check.
- Repeat the bounded probe with `MARKALOO_READING_PERF=1` and
  `node test\test-reading.js`. Raw paired samples are retained in the reading
  feature session's `reading-performance.json`.

## Dark Mermaid boundary styling

- These measurements cover product commit `18dd44b8` and its 2px/3px widths.
  The later user-selected 1.5px/2px revision keeps the same styling path, but
  has not been separately benchmarked. Do not relabel these samples as new bytes.
- Machine: Windows, AMD EPYC 7763, 32 logical processors.
  Runtime: Electron 43.4.1, Mermaid 11.17.0.
- Baseline: `cf12589ebf5b664e98185ed7f7e3413b8c5fc3e4`.
  Both versions use the same dependencies and isolated profiles.
- Method: the existing reading fixture, with long/wide tables, prose, an open
  TOC and five diagrams. Run baseline/candidate/candidate/baseline/baseline/candidate
  serially, with no other suite running. Each process measures three forced
  uncached full renders and 90 scroll frames per scroll owner.
- Reparsing every diagram adds a measured render cost: median 161.8ms to 193.2ms
  (+31.4ms); mean 170.1ms to 198.1ms (+28.0ms). This is not accepted as noise.
  The current code avoids that redundant parse for configuration-free source.
- Before the optimized run, the budget was at most 16.7ms added fresh-render
  median/mean, 1ms added scroll p95, 0.1ms added callback p95, and no settled-scroll
  geometry/scans or 50ms long tasks.
- Optimized fresh renders: median 165.8ms baseline / 162.9ms candidate; mean
  173.1ms / 172.8ms. Sample ranges are 155.9-196.5ms / 150.3-203.1ms.
  No fresh-render regression was observed; the spread does not support a speedup claim.
- Settled-scroll medians remain 16.6-16.7ms. Optimized frame p95 ranges are
  17.7-18.1ms baseline and 17.6-18.3ms candidate. Both record zero viewer geometry
  reads, viewer scans and 50ms long tasks; callback p95 is about 0.1ms.
- Styling still scans and reads/writes boundary styles once on a new dark SVG.
  Configured sources still require the public parser; their added cost is not
  separately measured here. Cache hits and scrolling do not repeat that work.
- Normal view uses 100% zoom; split view uses 200%. These local measurements
  do not prove all document sizes, rebuild costs or native-wheel frame rates.
- Evidence: the reading session's `mermaid-boundary-performance-final.json`
  (unconditional parse) and `mermaid-boundary-performance-fast.json` (2px/3px source).
  The bounded probe uses `MARKALOO_READING_PERF=1 node test\test-reading.js`.

## Left TOC tracking

### Method and scope

- Baseline: `c0d41f284f013e1982971dfa4ed70f1ffffb4cb2`, frozen from Git into the feature session, not the primary checkout.
- Runtime: Windows, AMD EPYC 7763, Electron 43.4.1. Both sides use the same locked dependencies, 1280 x 850 window, 100% reader zoom and an open TOC.
- Test both the normal `.content-wrapper` scroller and the actual split/edit `#viewer` scroller. Split view is entered through the real edit toggle.
- Workloads: 1,001 headings / 1,083,194 bytes, and 241 headings / 262,926 bytes with eight real Mermaid diagrams and local SVG images. Include long gaps between headings.
- Per workload and view: three 240-frame bidirectional/jump sweeps, then three native-wheel runs. Run baseline and feature serially, with isolated profiles.
- Record animation-frame intervals, long tasks, heading geometry reads and Chrome script/style/layout/task counters. Time the frame-coalesced tracker separately. Keep opening, reopening, resizing and image-reflow callback samples outside settled-scroll measurements.
- Check the current heading against live geometry, not the tracker's cached positions. View captures with the active row visible in the left drawer.
- This remote display reports about 31.3ms between frames. Unchanged cadence here is not a 60fps result and cannot prove behavior on every machine or display.
- The prospective engineering checks were tracker p95 below 1ms, frame-p95 increase no greater than the larger of 2ms or 10%, and no tracker-related long task of 50ms or more. These checks do not redefine the user's no-noticeable-slowdown requirement.

### Investigation and separate PoC

- The initial baseline attempt had the TOC closed. Its results are retained but excluded from the comparison.
- The first working candidate read sidebar rectangles during scrolling and changed active-row font weight. It caused about 232 layouts per 240-frame sweep and a 1.6ms tracker p95; it was rejected.
- Caching sidebar bounds and keeping active styling metric-stable removed that layout work. The refined PoC's tracker p95 was about 0.4ms, with no settled heading geometry reads or layouts.
- PoC cache-refresh samples were 6.2-9.7ms for 1,001 headings and 1.6-4ms for the mixed document. They are not final-product opening measurements.
- The product uses passive, frame-coalesced scrolling, cached geometry and binary search. Dynamic content can still require a full geometry refresh; there is no claim of zero overhead.
- An earlier product run recorded a 27.1ms initial split-view tracker callback for 1,001 headings. Retain this cost separately from settled scrolling: opening an extreme outline can consume more than a 60Hz frame.
- Arbitrary CSS animation that moves headings without a DOM or observed size change is not continuously tracked. Tracking every animation frame was not added.

### Final-source results

- All measured settled-scroll windows had zero heading rectangle reads, zero layouts and no long tasks of 50ms or more.
- Frame p95 is pooled across the three sweeps. Native-wheel p95 shows the range across the three repetitions; keep the observed 0.1ms differences.

| Workload / view | Sweep frame p95, baseline -> feature | Native-wheel frame p95, baseline -> feature | Tracker p95 |
|---|---:|---:|---:|
| 1,001 headings / normal | 31.3 -> 31.3ms | 31.3 -> 31.3ms | 0.5ms |
| 1,001 headings / split | 31.3 -> 31.3ms | 31.3 -> 31.3-31.4ms | 0.5ms |
| Mixed / normal | 31.3 -> 31.3ms | 31.3 -> 31.3-31.4ms | 0.5ms |
| Mixed / split | 31.3 -> 31.3ms | 31.3 -> 31.3-31.4ms | 0.4ms |

- There is real extra CPU/style/paint work. These Chrome counters are milliseconds accumulated per roughly 7.5-second sweep, not frame times. Ranges include every repetition.

| Workload / view | Script, baseline -> feature | Style, baseline -> feature | Total task, baseline -> feature |
|---|---:|---:|---:|
| 1,001 headings / normal | 28.7-28.8 -> 60.6-65.2 | 0 -> 83.7-89.8 | 778-794 -> 1,019-1,165 |
| 1,001 headings / split | 27.4-29.0 -> 62.5-67.2 | 0 -> 87.1-95.1 | 780-805 -> 1,193-1,507 |
| Mixed / normal | 27.5-29.9 -> 52.6-57.4 | 0 -> 69.6-80.5 | 447-514 -> 711-774 |
| Mixed / split | 26.1-27.4 -> 52.6-54.9 | 0 -> 69.9-72.0 | 480-542 -> 708-769 |

- Separate opening/reflow checks recorded these largest tracker callbacks. They include any layout paid by the callback; they are not isolated cache-loop timings or end-to-end opening times.

| Workload / view | Initial layout | Reopen | Resize | Image grow/restore |
|---|---:|---:|---:|---:|
| 1,001 headings / normal | 8.3ms | 5.3ms | 6.2ms | N/A |
| 1,001 headings / split | 26.3ms | 4.9ms | 5.7ms | N/A |
| Mixed / normal | 3.0ms | 1.7ms | 1.2ms | 1.1ms |
| Mixed / split | 2.3ms | 1.1ms | 1.1ms | 1.1ms |

- Conclusion: no observed scrolling-cadence regression in these workloads/runtime, with measurable additional work. Initial opening of the extreme split-view outline remains a cost, not a hitch-free-opening or high-refresh-display guarantee.

### Evidence

- Nonshipping runner, frozen baseline, source/fixture hashes, raw samples, excluded attempts and viewed screenshots are retained in session `e4dc74e3-37ed-4a60-8879-1bb617017e84`, under `files/`.
- Runner: `toc-poc-runner.cjs`; excluded attempt: `toc-baseline-a`; rejected candidate: `toc-poc-c`; refined candidate: `toc-poc-d`.
- Final comparison: `toc-baseline-normal-r1.json`, `toc-baseline-split-r1.json`, `toc-production-normal-r3.json`, `toc-production-split-r3.json` and `toc-final-comparison.txt`. Earlier product runs are retained, including the 27.1ms initial callback.
- Fixture SHA256: headings `ba32e4f068c3d799d46b14903dc5c52ac744067c1f38e660e248c1b806f9a3b9`; mixed `eb9ce720151ac3cf71708737eebb6511de3c367e03dbb97c338dc01200aca3b6`.
- Focused behavior coverage is `npm run test:toc`; the related table and theme suites cover drawer geometry and native-button styling. Revert records in `scripts/prove-table-fixes.js` name the exact failing assertions and independent passing controls.
- The real H1-H6 fixture checks each child heading's exact identity during normal/split 100/200% scrolling, skipped levels, long nested sections and clicks. Excluding H4-H6 from the cache makes those checks fail while the hierarchy and existing scroll controls still pass.
- Existing focused browser-isolation and empty-Prism overlay controls pass 40/40 on the same final product source. Evidence: `toc-isolation-prism-controls-r2.log`; its generated captures and native-read records are retained in `toc-isolation-controls-captures/`.
- The render-patch suite remains 105/109, matching its pre-change baseline failures around external-open instrumentation. Its existing normal/split 100/200% TOC navigation checks pass; this is not a claim that the full application suite is green.

## Findings

### PERF-01 — Eager main-process `require()`s block startup

> **Status: fixed** (commit `2416fc3`). `html-to-docx` and `electron-updater` are now
> loaded through `getHTMLtoDOCX()` / `getAutoUpdater()` on first use. Guarded by
> `test-startup-perf.js`, which reads the real `require.cache`.
>
> **Superseded in part.** Word export and `html-to-docx` were later removed from
> the product entirely, which retires the larger half of this finding by deletion
> rather than by deferral: the 370.1ms is no longer merely deferred to first
> export, it cannot be paid at all. `electron-updater` is now the only production
> dependency and is still lazy-loaded, so the assertion that survives in
> `test-startup-perf.js` covers it alone. The measurements below are left as
> recorded — they were taken when both modules were present, and rewriting them
> would falsify the audit rather than update it.

- **File:line:** `main.js:49-50`, `main.js:66`
- **Code:**
  ```js
  const { exec } = require("child_process");
  const HTMLtoDOCX = require("html-to-docx");
  ...
  autoUpdater = require("electron-updater").autoUpdater;
  ```
- **Why it is slow:** both modules are parsed and executed on the main process before the BrowserWindow starts loading. `html-to-docx` pulls in a large `xmlbuilder2` tree; `electron-updater` also loads a substantial dependency graph. This is pure startup tax even when the user only opens a plain markdown file and never exports or checks for updates.
- **Measured cost:**
  - `require("html-to-docx")`: **370.1ms**
  - `require("electron-updater")`: **174.7ms**
  - Combined avoidable startup blocking: **544.8ms**
  - Window first paint after `loadFile()`: **594ms**
- **Specific proposed alternative:** lazy-load `html-to-docx` inside the export handler, and lazy-load `electron-updater` only when packaged and after the first window is shown (or on first manual update check). *(The `html-to-docx` half is no longer applicable — the package was uninstalled with the Word export feature, so its 370.1ms is not deferred but gone. Only the `electron-updater` half of this proposal is still live, and it is implemented.)*
- **Estimated gain:** roughly **0.5s off cold startup**.

### PERF-02 — Search does full-document DOM surgery on every input event

> **Status: fixed** (commit `acd59ce`). Highlighting is debounced at 150ms, with an
> explicit flush before any action that depends on the highlights being current.
> `normalize()` is now called once per parent instead of once per match, and
> current-match tracking is O(1). Two bugs surfaced while fixing it were fixed in
> the same commit: nav buttons went dead for the debounce window, and search state
> was never invalidated when the document re-rendered underneath it. Guarded by
> `test-search.js` (25 assertions).

- **File:line:** `renderer.js:2126-2189`, `renderer.js:2253-2254`
- **Code:**
  ```js
  searchInput.addEventListener('input', (e) => {
    highlightSearchTerm(e.target.value);
  });
  ...
  const walker = document.createTreeWalker(viewer, NodeFilter.SHOW_TEXT, ...);
  ...
  textNodes.forEach(textNode => {
    const matches = [...text.matchAll(searchRegex)];
    ...
    textNode.parentNode.replaceChild(fragment, textNode);
  });
  ```
- **Why it is slow:** every keystroke walks the entire rendered document, allocates an array of text nodes, finds matches, replaces text nodes with fragments, and then later clears them again. Complexity is proportional to the whole rendered tree, not the delta since the previous search character.
- **Measured cost (plain2m fixture, 2.0MB / 2001 headings):**
  - Common term (`perfneedle`, 3591 matches): `highlightSearchTerm()` = **316.0ms**
  - Clearing previous highlights: `clearSearchHighlights()` = **21.4ms**
  - Rare no-match term: `highlightSearchTerm()` = **14.3ms**
- **Specific proposed alternative:** debounce search while typing, or switch to a find-in-page/indexed model that does not mutate the whole rendered DOM on every keystroke. If highlight overlays are needed, apply them only after debounce/Enter, not per character.
- **Estimated gain:** remove roughly **250-300ms per keystroke** on very large docs.

### PERF-03 — Mermaid is eagerly loaded on every launch

> **Status: fixed.** `index.html` no longer carries a `<script>` tag for mermaid;
> `ensureMermaid()` in `renderer.js` injects it on first actual need. Re-measured
> with `bench-mermaid-startup.js` against the shipped build, 7 interleaved
> cold-cache runs with a discarded warm-up pair: **473ms eager vs 348ms lazy**
> (minimum; medians agreed), so about **125ms off every launch** that does not
> open a diagram — which is most of them.
>
> The audit's 178.6ms figure above was measured by re-evaluating the payload in
> an iframe in the same process, and is not reliable: V8's code cache makes a
> repeat in-process eval roughly 10x cheaper (113ms -> 9.6ms when checked), so
> that method understates a genuinely cold load. The 125ms figure comes from
> real application launches instead.
>
> Prism was deliberately left eager. It is 96KB against mermaid's 3.2MB, it is
> needed by almost every document rather than a minority, and the loading screen
> is already gated on its `requestIdleCallback` completing.
>
> Making the load lazy introduced a new suspension point inside
> `renderMarkdownFull`, which opened a race the eager build could not have: a
> superseded render would resume after the load and keep editing the document
> that had replaced it - resetting the scroll position, rebuilding the table of
> contents, and, if its draw failed, overwriting the winning document's diagram
> source with an error card (the winner's own draw then rendered mermaid's
> "Syntax error in text" graphic). Three generation checks around the mermaid
> block close it; `test-mermaid-render.js` sections 11, 11b and 11c cover them
> individually, and each was confirmed to fail with its own check removed.

- **File:line:** `index.html:22-26`
- **Code:**
  ```html
  <script src="libs/vendor/marked.min.js"></script>
  <script src="libs/vendor/mermaid.min.js"></script>
  <script src="libs/vendor/purify.min.js"></script>
  <script src="libs/prismjs/prism-bundle.js"></script>
  ```
- **Why it is slow:** the app parses/evaluates Mermaid and Prism at startup even when the opened document has no diagrams and no code blocks. Mermaid is especially large.
- **Measured cost:**
  - `libs/vendor/mermaid.min.js` size: **3259.3KB**
  - `libs/prismjs/prism-bundle.js` size: **96.0KB**
  - Fresh load/eval of equivalent Mermaid 10.6.1 payload in a clean iframe: **178.6ms**
  - Fresh Prism bundle load/eval in a clean iframe: **16.7ms**
  - Startup first paint after `loadFile()`: **594ms**
- **Specific proposed alternative:** lazy-load Mermaid only when a document actually contains a Mermaid block or a `.mmd/.mermaid` file is opened. Prism can also be delayed until the first code block is encountered.
- **Estimated gain:** about **180-200ms** on plain-document startup, plus lower startup memory pressure.

### PERF-04 — Mermaid documents miss the light-format fast path for tiny edits

> **STATUS: FIXED** (see "Incremental patching root cause" below). Mermaid
> documents still route through `'full'`, but that path is no longer expensive:
> `patchViewerDOM()` now preserves the drawn diagram, so the cost that made the
> fast path desirable is gone.
>
> The code quoted below is the snapshot as audited and is left unedited as a
> dated record. Two of the features it names have since been removed from the
> fork: OmniWare (`7b`) and the image slider (`8c2`). `detectRenderMode` now
> tests `hasMermaid` alone, and the proposed alternative's reference to
> "Mermaid / OmniWare / slider blocks" should be read as "Mermaid blocks".

- **File:line:** `renderer.js:2888-2898`, `renderer.js:3077-3385`, `renderer.js:3241-3263`
- **Code:**
  ```js
  function detectRenderMode(oldContent, newContent) {
    if (!oldContent) return 'full';
    const hasMermaid = /```mermaid/i.test(newContent) || /```mermaid/i.test(oldContent);
    ...
    if (!hasMermaid && !hasOmniware && !hasSlider) {
      ...
      return 'light-format';
    }
    return 'full';
  }
  ...
  if (mermaidSvgCache.has(src)) {
    el.innerHTML = mermaidSvgCache.get(src);
  } else {
    toRender.push(el);
  }
  ```
- **Why it is slow:** the presence of *any* Mermaid block forces `renderMarkdown()` onto `renderMarkdownFull()` for every later edit, even when the diagram text itself did not change. The cache successfully skips `mermaid.run()`, but the rest of the full pipeline still runs.
- **Measured cost (mermaid20 fixture, 225KB / 20 diagrams, 1-line text edit):**
  - `renderMarkdownFull()`: **93.9ms**
  - `marked.parse`: **7.8ms**
  - `DOMPurify.sanitize`: **4.9ms**
  - `patchViewerDOM`: **8.0ms**
  - `mermaid.run`: **0 calls / 0ms**
  - End-to-end settle time: **264.4ms**
- **Specific proposed alternative:** detect diagram-block stability separately. If Mermaid / OmniWare / slider blocks are byte-identical, allow the same light-format path plain markdown uses and preserve the existing rendered diagram nodes.
- **Estimated gain:** likely **2-4x faster small edits** in diagram-heavy docs.

### PERF-05 — Code-heavy updates still re-highlight every code block

> **STATUS: FIXED.** The full render path called `Prism.highlightAll()`, which
> ignores the `.prism-highlighted` marker the light path honours, so every code
> block was re-tokenised on every render. Replaced with
> `highlightNewElements()` (document-scoped, so it keeps `highlightAll`'s reach
> into dialogs). Measured span preservation went 0/540 -> 540/540.

- **File:line:** `renderer.js:3047-3055`, `renderer.js:3375-3383`, `renderer.js:3577-3635`
- **Code:**
  ```js
  highlightNewElements();
  addCodeBlockCopyButtons();
  ...
  viewer.querySelectorAll('pre code:not(.prism-highlighted)').forEach(el => {
    Prism.highlightElement(el);
  });
  ...
  Prism.highlightAll();
  ```
- **Why it is slow:** even in the light-format path, code blocks are re-highlighted and re-wrapped with copy-button containers after changes. On large docs that turns non-code edits into O(number of code blocks) work.
- **Measured cost (code200 fixture, 1.46MB / 200 code blocks):**
  - Full render: `Prism.highlightAll()` = **49.6ms**, `Prism.highlightElement()` total = **48.4ms**, `addCodeBlockCopyButtons()` = **11.8ms**
  - Small changed render: `Prism.highlightElement()` total = **48.5ms**, `addCodeBlockCopyButtons()` = **9.9ms**
  - So unchanged-code updates still spend about **58ms** in code-block post-processing
- **Specific proposed alternative:** preserve unchanged `<pre><code>` subtrees during patching, or track a per-block hash so only changed code blocks get re-highlighted / re-wrapped.
- **Estimated gain:** about **60ms per edit** on code-heavy documents.

### PERF-06 — TOC and collapsible sections are rebuilt every render

> **STATUS: FIXED, and it was far worse than this entry estimated.**
>
> Investigating the ~30ms rebuild uncovered that the incremental-patch
> optimisation was defeated *entirely* on any document containing a heading.
> `makeHeadersCollapsible()` restructures `#viewer` into
> `[h1, div.collapsible-section, ...]`, while the freshly parsed HTML is flat,
> so `patchViewerDOM()`'s positional diff misaligned from the first heading
> onward and `_getBlockHash()` returned null for every wrapper. Measured on a
> 60-heading document: **1 of 1263 nodes preserved (0%)** — a one-word edit
> rebuilt the whole document.
>
> Fixes, in the order they were found:
> 1. `flattenCollapsibleSections()` before diffing (0% -> 52%)
> 2. `Prism.highlightAll()` -> `highlightNewElements()` (52% -> **100%**,
>    1201/1202 — the one replacement is the block that actually changed)
> 3. Content-derived slug ids replacing positional `header-${index}`, so
>    collapse state and anchors survive an inserted heading
> 4. One delegated click listener instead of per-heading listeners (they
>    stacked, and *parity* of the count decided whether sections responded)
> 5. `_mermaidNode()` so a drawn diagram wrapped in `.mermaid-container` is
>    still matched — found by looking at a screenshot, not by any assertion
> 6. LCS (keyed) diff instead of index-to-index comparison, so inserting or
>    deleting a block no longer rebuilds the entire tail below it
> 7. `omniware-container` / `img-zoom-container` added to the wrapper list
>
> Guarded by `test-render-patch.js` (`npm run test:patch`), 49 assertions, each
> proven to fail when its fix is individually reverted.

- **File:line:** `renderer.js:2275-2366`, `renderer.js:3043-3044`, `renderer.js:3365-3368`
- **Code:**
  ```js
  buildTableOfContents();
  makeHeadersCollapsible();
  ...
  indexList.innerHTML = '';
  headers.forEach((header, index) => { ... });
  ```
- **Why it is slow:** every render re-queries all headings, clears the TOC container, rebuilds TOC nodes/listeners, and rebuilds collapsible wrappers. That is O(number of headings) work even when no heading changed.
- **Measured cost (plain2m fixture, 2.0MB / 2001 headings):**
  - Full render: `buildTableOfContents()` = **9.7ms**, `makeHeadersCollapsible()` = **17.4ms**
  - Isolated TOC rebuild: **12.3ms**
  - Changed renders on the same doc were in the same **~30ms** range for TOC + collapse work
- **Specific proposed alternative:** cache heading metadata and only rebuild TOC / collapse wrappers when heading blocks actually changed.
- **Estimated gain:** **20-30ms per render** on heading-heavy docs.

### PERF-07 — Theme toggle re-renders every Mermaid diagram synchronously

- **File:line:** `renderer.js:1168-1197`
- **Code:**
  ```js
  async function updateMermaidTheme(isDark) {
    mermaidSvgCache.clear();
    mermaid.initialize(getMermaidConfig(isDark));
    ...
    await mermaid.run({ nodes: toRender, suppressErrors: false });
  }
  ```
- **Why it is slow:** toggling theme restores source text into every `.mermaid` node, invalidates the cache, and re-runs Mermaid for the whole document synchronously.
- **Measured cost (mermaid20 fixture, 20 diagrams):**
  - `mermaid.run()`: **423.7ms**
  - `updateMermaidTheme()`: **431.6ms**
- **Specific proposed alternative:** rerender visible diagrams first, defer offscreen ones with `requestIdleCallback`, or keep the theme toggle responsive and progressively refresh SVGs afterward.
- **Estimated gain:** removes a **~0.4s hitch** on theme changes in diagram-heavy docs.

### Status: FIXED — `renderer.js:1495-1660`

`applyMermaidTheme()` now splits `.mermaid` nodes into on-screen (plus one
viewport of margin) and the rest. The on-screen batch renders inline and the
toggle resolves; the remainder is caught up in chunks of 4 under
`requestIdleCallback`, re-sorted by visibility at every chunk so that scrolling
during the catch-up promotes whatever the user just brought into view.

Off-screen nodes are deliberately left showing their **old SVG** until their
chunk runs. The previous code restored `data-mermaid-src` into every node up
front, which would now mean the whole document showing raw diagram source for
the duration of the pass — correct, but far uglier than a stale colour.

**Measured on the same 20-diagram document, same session, after warm-up:**

| | blocking toggle | full settle |
|---|---|---|
| Old (single batch) | 398.8ms / 402.7ms | same |
| New (visible-first) | **84.0ms / 86.5ms** | 422.0ms / 449.6ms |

So the user-visible hitch drops **~4.7×** and the total work is unchanged — the
tail simply moved into idle time. The idle deadline is 100ms rather than the
250ms first tried, which shortened the tail from ~1.4s to ~0.45s and so shortened
the window in which scrolling could reveal an un-retimed diagram.

**New correctness hazard this introduces, and how it is handled.** Work now spans
several queued jobs, so a superseded update *can* exist — which the previous
comment in this file explicitly said could never happen. `mermaidRunSeq` is the
generation token: a chunk whose seq is stale renders nothing and writes nothing
to `mermaidSvgCache`. Note that `scheduleMermaidCatchUp()` also cancels the
pending idle callback, which **masks** the token end to end; the token covers the
window the cancel cannot — a chunk already queued on the mermaid mutex, whose
`.then()` would otherwise re-arm the abandoned chain and clobber the live one's
handle.

**Coverage:** 5 assertions in `test-mermaid-render.js`. Revert-proof: removing
the generation guards makes "a catch-up pass from a superseded generation
renders nothing" fail with `{"count":14,"changed":4}`. The end-to-end supersede
assertion alone does **not** fail — it is protected by the cancel — which is why
the guard is also tested directly.

### PERF-08 — `applyTableBreakout()` forced one full-document layout per table

- **File:line:** `renderer.js`, `preferredTableWidth()` — since split into `tablePreferredBegin()` / `tablePreferredRead()` / `tablePreferredRestore()`
- **Why it is slow:** the function wrote `table.style.width = 'max-content'` and then read `table.getBoundingClientRect()`. A write followed by a read forces a synchronous layout, so doing it once per table costs **one full-document layout per table** — O(n²) in table count.
- **Diagnostic signature:** the *per-table* cost rises with table count — **3.3 → 5.7 → 12.2 ms** from 0.25 MB to 1 MB. That is layout thrash, not an expensive measurement. A pass that were merely slow would show a flat per-table cost.
- **Fix:** four batched passes (read all containers, write all tables, read all tables, restore all tables), taking the pass from ~1 forced layout per table to **~4 in total**.
- **Why batching is layout-equivalent, not an approximation:** `.table-container` is `width:100%; overflow-x:auto`, so a table at `max-content` is contained by its own scroller and cannot change what any other table measures; and `max-content` is an *intrinsic* size, so it does not depend on available space either. This argument is written into the code, because a stylesheet change could invalidate it.
- **Measured:** `applyTableBreakout` at 1 MB **35.5 s → 2.3 s**. The residual is consistent with ~4 full-document layouts of an 82k-node tree — the floor, not remaining thrash.

### PERF-09 — `patchViewerDOM()` drained the viewer one child at a time

- **File:line:** `renderer.js`, `patchViewerDOM()`
- **Why it is slow:** in Blink, removing a child costs time proportional to the **container's** size, so draining a container child-by-child is O(n²). Measured: **24.2 s for 29,055 blocks**.
- **Fix:** bulk drain with `replaceChildren()` (no arguments) before the insert loop, plus a bulk `viewer.replaceChildren()` when nothing at all was matched. Linear — **16 ms** for the same 29k — and it genuinely detaches (`parentNode === null` afterwards, references stay valid).
- **Measured:** **23,687 ms → 36.2 ms** (654x).
- **Counter-intuitive, and the reason this needs a permanent guard rather than a comment:** batching the *insert* side does **not** help. `viewer.append(...nodes)`, DocumentFragment-then-append and `replaceChildren(...nodes)` were all measured and are all just as slow (**22.9 / 33.9 / 34.0 s** at 1 MB), because each still detaches every argument from its current parent first. **The detach is the cost, so the detach is what must be batched.** An "optimisation" that replaced the insert loop with any of those would look obviously better and buy nothing.
- **The incremental path deliberately keeps per-node removal**, and the bulk clear is gated on `!pairs.length` for exactly that reason: a bulk clear would detach and reattach *reused* nodes, discarding state that lives in their layout objects — inner scroll offset, a loaded `@@@html` sandboxed iframe (detaching an iframe destroys and reloads its document), focus, running transitions. Event listeners, Prism highlighting, copy buttons and `<img>` decode state all survive a detach; the layout-object state does not.
- **Scroll preservation was measured, not assumed:** a bulk clear plus re-append in one task with no intervening layout read gives `before=4000, after=4000`, because layout — and therefore `scrollTop` clamping — is deferred.

### PERF-08/09 combined effect

Same synthetic dense document (~135 nodes/KB), end to end:

| Document | Before | After | Speedup |
|---|---:|---:|---:|
| 1 MB | 41.3 s | 5.0 s | 8.2x |
| 2 MB | 187.1 s | 7.8 s | 24x |
| 5 MB | 445.6 s | 60.9 s | 7.3x |

Per-phase at 1 MB: total render **45.6 s → 3.8 s**; `applyTableBreakout`
**35.5 s → 2.3 s**; `patchViewerDOM` **8.45 s → 0.25 s**. Scaling across
0.25 / 0.5 / 1 MB is now near-linear (1174 / 1978 / 3812 ms).

**The main thread was completely wedged, not merely busy** — and that was
measured rather than inferred. `executeJavaScript` queues on the renderer's main
thread, so its round-trip time *is* the block: firing `renderMarkdown()` without
awaiting it and polling from the main process, only **2 polls** got through an
entire 187 s render at 2 MB.

**Oracles are structural, not timed** — a timing assertion is how this suite
would become flaky, and it would not say what broke. `test-table-display.js` §18
patches `getBoundingClientRect` and counts how many tables are at `max-content`
on each *table* read (batched ⇒ N, thrashing ⇒ 1). `test-render-patch.js` §16
patches `insertBefore`/`remove` and asserts every new block is already
parentless when inserted. R227 is deliberately a **geometrically correct**
revert — `preferredTableWidth()` is the same measurement taken one table at a
time — so its `mustPass` list requires the geometry assertions to keep passing;
the only difference between the two versions is *when* the layouts happen.

**Still open:** the partial-reuse removal path (many removals *with* some reuse)
has not been measured and is likely still quadratic. The 5 MB leg remains
super-linear, so something else becomes quadratic at that scale; the render-cost
guard covers it rather than a fix.

### PERF-10 — The shutdown approval scan recomputed every open document

**Different harness, different runtime — do not read this against the
methodology block at the top of this file.** PERF-01 to PERF-09 were measured
with the scratch render harness on Electron v41.7.1 / Node v20.18.3. This finding
was produced by `npm run bench:f22` (`bench/run-f22-shutdown.js`), a
process-isolated parent/worker gate on the Electron pinned in this repository at
the time of the run. Full method, all three runs and the durability limitation of
the second are recorded in `bench/BASELINE.md`, *The F22 shutdown-approval gate*.

**The defect.** The F22 shutdown protocol asks the renderer whether anything is
unsaved, and the renderer answered by comparing each tab's `content` against its
`originalContent`. That answer was memoised — but the memo was keyed on the
**values**, so its own validity check was itself a full document comparison.
A close that followed an edit therefore re-read every byte of every open
document, and for CRLF documents re-normalised both sides of every comparison as
well.

**Measured, against a budget fixed before the run:** p95 <= **16.7ms**, one frame
at 60 Hz. At 25 tabs of 2MB with every tab freshly edited:

| Observation | Raw p95 before | Raw p95 after |
|---|---:|---:|
| All-dirty, LF endings | **22.4936ms** | **1.002ms** |
| All-dirty, CRLF endings | **98.1947ms** | **1.2792ms** |
| Single dirty tab, CRLF | 1.048ms | 0.7076ms |
| Cold close, worst of nine points | 2.538ms | 2.5902ms |
| Warm close, worst of nine points | 0.993ms | 1.0375ms |

The two all-dirty rows are the finding; the other three are there to show the
change did not buy the worst case at the expense of the common one.

**The fix — `src/custom-tabs.js`.** The comparison belongs to the **edit**, not
to the close. `content` and `originalContent` are now accessor properties whose
setters settle dirtiness once, at the moment the text changes; the shutdown scan
reads one boolean per tab. Accessors rather than a convention, deliberately:
`custom-tabs.js`, `renderer.js`, the suites and the benchmark all assign those
properties directly, so an update rule that had to be invoked by hand would be
one refactor away from a stale flag — and a stale flag here reads as "nothing
unsaved" and discards the document. `setCleanDocument()` states the clean case
(disk refresh, completed save, reload takeover) atomically instead of comparing
twice on the way to an answer already known.

**Why this is the ordering that matters.** The work is not removed, it is moved
to where it is already paid for — one comparison per edit, on the tab being
edited, instead of a comparison per tab on every close. The close path becomes
O(number of tabs) plus at most one active-tab reconciliation.

**Non-vacuity.** Each all-dirty observation is verified against an exact filename
oracle: every open document must be named, in tab order. The observation is
recorded **before** the oracle is checked, so a mismatch does not erase the
timing — it marks the run **failed**, which means the number is **not accepted as
a gate result**, though raw diagnostic timing may remain in the output and in the
durable artifact. Without the oracle a scan that found nothing would report an
excellent number and be entirely wrong about it.

### PERF-11 — An active editor reintroduced whole-document close work

The PERF-10 shutdown scan fix did not eliminate the separate **active editor
fold** before the scan. The later file-lifecycle reconstruction added newline
spelling preservation, and reconciling a 2 MB textarea on close repeated
semantic comparisons and constructed a per-character newline array even for
uniform endings. It failed the *same predeclared* raw-p95 **16.7 ms** frame
budget: **90.654 ms** for LF and **117.275 ms** for CRLF at 25 tabs. The
initial failure comes from the predecessor handoff; no new raw-sample artifact
is claimed for it. Intermediate attempted fixes and their honest failures are
retained in `bench/BASELINE.md`.

**The correction — `src/custom-tabs.js`.** Enumerate newline boundaries
instead of every document character; take the uniform LF/CRLF/bare-CR path
without running mixed-ending alignment; reuse the already computed
byte-inequality and known dirty state rather than recompare large strings
while folding the active tab. Keep mixed endings on the alignment path and
preserve the document's original disk spelling when its semantic text has
not changed.

The latest product-source benchmark, after the separate failed-Save
tab-switch and accepted-background-adoption corrections, records raw
active-editor p95 **9.6951 ms LF** and **11.7335 ms CRLF** (20 samples each),
**42/42 observations** at or below the budget and **zero failures**. The
worker asserts the active edit and checks the exact dirty filenames; a fast
empty scan cannot pass. Raw arrays are in the machine-local
`f22-p3-background-disk-adoption-benchmark.json`, with its console
transcript beside it. The measured F22 product bytes have since landed on
the integration branch; this remains performance evidence for that source,
**not** a passing combined suite, full revert inventory or release gate.

### SEC-08 test-only preload selection — bounded startup check (unreleased)

The first SEC-08 harness unit conditionally selects a test-only preload
at main-window creation. Production and unmarked development launches
do not select it; the main window is still Node-privileged. Before
measurement, the regression budget was set to **both >10% and >25 ms**
at either p50 or p95 for either startup-to-first-contentful-paint
(FCP) or main-window `did-finish-load`. All comparisons used Electron
**43.4.1** on the same Windows machine, seven fresh isolated-profile
processes per variant, with the preload marker absent.

The first real-file, strictly before/after-interleaved comparison
used the integration checkout and a *different-path* SEC-08 worktree.
It crossed the budget at p50: entry-to-FCP **805.3 to 906.9 ms**
(+101.6 ms, +12.62%) and entry-to-load **843.0 to 940.3 ms**
(+97.3 ms, +11.54%). The p95 changes were **+15.2 ms** and
**+26.7 ms**. Individual paired deltas changed sign, with median
paired FCP delta about **+17 ms**; these observations are retained,
not relabelled as a pass or attributed to the new gate on code
inspection alone.

A second, **same-path** attribution check ran the unchanged HEAD and
candidate `main.js` program sources under the same candidate-worktree
filename, helper paths and renderer URL, with alternating AB/BA order.
A staged-source check verified that the sole program difference was
the test-preload selection block and its `webPreferences` spread.
Both variants loaded a real Folia window; all samples had valid
Chromium FCP entries. Entry-to-FCP p50/p95 were **1168.0/1203.0 ms**
for HEAD and **1161.6/1190.5 ms** for the candidate; entry-to-load
were **1203.3/1234.5 ms** and **1193.9/1230.7 ms**, respectively.
Neither metric regressed in this controlled comparison. Raw records,
positive controls, sample spreads and the predeclared budget are in
the machine-local `sec08-browser-window-fcp-results-20261005.json`
and `sec08-attribution-results-20261005.json`.

This bounds the **unmarked startup gate** on an initially empty,
`show:false` main window. The FCP clock begins when the probe script
runs (not at Electron process creation); the same-path comparison
uses in-memory `Module._compile`, not a normal disk `require`. It
does not measure representative file-open rendering, packaged
startup, the eventual isolated preload, or the full SEC-08 benchmark
set. The initial path-confounded result remains unexplained; the
same-path result does not license a claim that all SEC-08 performance
gates have passed.

### SEC-08 utility-loader preparation — real-file startup check (integration branch)

This SEC-08 unit loads the existing `utils.js` as a local classic
script before `renderer.js`, keeps its CommonJS API and uses a
browser global without a Node fallback. The main window is still
Node-privileged. Before measurement, the material-regression budget
was fixed at **both >10% and >25 ms** at p50 or p95 for either
entry-to-FCP or entry-to-`did-finish-load`. Within each run, A/B
uses one identical disposable app path and real files, Electron
**43.4.1** / Chromium **150.0.7871.224** on the same AMD EPYC
Windows 11 host (release **10.0.26300**), fresh profiles, and
alternating AB/BA order (V2: four AB/three BA; V3: seven each).
The pooled observations span two disposable app roots, balanced
within each variant. Chromium's original buffered paint entry
timestamp supplies FCP; the wait for that entry is not part of
its timestamp. This is a startup probe, not the full SEC-08
benchmark set.

The first run stopped at pair 3B: `did-finish-load` had fired but
the FCP entry was not yet buffered when queried immediately.
Its three baseline and two candidate samples cannot establish
the seven-pair p50/p95 gate. The corrected runner waited up to
1.8 seconds for the actual entry and completed **seven A and
seven B** observations, all with valid FCP entries. Baseline
to candidate entry-to-FCP p50 was **1214.2 to 1221.0 ms**
(+6.8 ms, +0.56%); p95 was **1601.0 to 1812.4 ms**
(**+211.4 ms, +13.20%**), crossing the fixed budget.
Entry-to-load p50 was **1210.76 to 1239.56 ms**
(+28.80 ms, +2.38%) and p95 **1790.43 to 1814.80 ms**
(+24.37 ms, +1.36%), neither crossing it. Paired FCP
candidate-minus-baseline deltas were -317.9, +6.8, +102.7,
+69.6, +674.5, -453.2 and -250.0 ms: large outliers
occurred on both variants, but the failed p95 cannot be waived
by inspection. Original candidate source hashes matched after
the run, the disposable app was restored and no probe-owned
process remained. Raw samples, snapshots and logs are retained
in session artifacts `files/sec08-loader-fcp-probe-20261005`
and `files/sec08-loader-fcp-probe-v2-20261005`.

After that run the unit was **blocked**. Before another measurement,
one machine-exclusive confirmation was predeclared: add 14 balanced
pairs and judge the pooled 21-per-variant p50/p95 against the
unchanged budget, retaining the failed observation regardless of
the outcome. No further retry or load-only substitution was
authorized.

The single predeclared confirmation completed **14 additional
balanced pairs** with no excluded samples. V3 entry-to-FCP
p50/p95 baseline to candidate was **1202.1/1660.9 to
1167.9/1534.6 ms** (deltas -34.2/-126.3 ms); entry-to-load
was **1216.47/1893.38 to 1198.64/1585.58 ms**
(-17.83/-307.80 ms). Pooling the immutable V2 observations
with V3 gives **21 samples per variant**: entry-to-FCP p50/p95
**1213.8/1601.0 to 1211.9/1534.6 ms**
(-1.9/-66.4 ms), entry-to-load
**1216.47/1790.43 to 1218.36/1585.58 ms**
(+1.89/-204.85 ms). **No pooled metric crosses the unchanged
both >10% and >25 ms budget.** With nearest-rank p95, seven
observations select the maximum, while 21 select the
second-highest: B's failed **1812.4 ms** sample is retained
in the pooled data but not selected by pooled p95
(**1534.6 ms**). The pooled maxima, a descriptive
cross-check rather than the predeclared decision statistic,
are **1660.9 ms A** and **1812.4 ms B**
(+151.5 ms, +9.12%); this comparison also stays below
the >10% part of the fixed budget. Pooled p95 A came from
V2 and B from V3, so this is a balanced-across-runs
comparison, **not** one common app-path run. V3 paired FCP
deltas ranged from **-178.4 to +104.0 ms**, well above
the budget's 25 ms component in either direction; the
probe cannot exclude a small cost from the extra script.
The raw observations, all paired deltas, source hashes, fixed
pooled rule and complete Electron/Chromium versions are retained in
`files/sec08-loader-fcp-probe-v3-20261005/results.json`.
The initial seven-pair FCP p95 failure remains in the record;
larger balanced sampling did not reproduce a material
regression, rather than proving that the original result
was impossible or that the module has zero cost. The reviewed
worktree's candidate bytes and the disposable app's candidate
sources were restored, and the probe left no child processes.
This clears only the bounded empty-window real-file startup
comparison, not packaged startup, file-open/render, Electron
bootstrap before the probe entry, compositor presentation or
the complete SEC-08 performance matrix.

### SEC-08 Mermaid-config loader — real-file startup check (integration branch)

The next loader unit publishes the existing `mermaid-config.js`
as a local classic script before `renderer.js`, keeping its
CommonJS API and using a browser global without a Node fallback.
The main window remains Node-privileged. Before measurement
the material-regression rule was fixed: candidate worse by
**both >10% and >25 ms** at p50 or p95 of entry-to-FCP or
entry-to-`did-finish-load`. One disposable real-file app path
was used for both variants, with only `mermaid-config.js`,
`index.html` and `renderer.js` swapped from immutable baseline
`839e1f8` and reviewed candidate snapshots. On the same AMD
EPYC Windows 11 host (release **10.0.26300**), Electron
**43.4.1** / Chromium **150.0.7871.224** launched **21 fresh
isolated profiles per variant** in alternating AB/BA order
(11 AB, 10 BA). All 42 launches produced an actual buffered
Chromium FCP entry within a bounded 1.8-second wait after
`did-finish-load`; each metric uses the original paint entry
timestamp rather than wait time, with no load-only fallback,
excluded outlier or repeated collection.

| Entry-to metric | Baseline A p50 / p95 | Candidate B p50 / p95 | B-A p50 / p95 |
|---|---:|---:|---:|
| FCP | 978.300 / 1141.800 ms | 988.800 / 1089.100 ms | +10.500 ms (+1.073%) / -52.700 ms (-4.616%) |
| `did-finish-load` | 999.989 / 1125.363 ms | 1005.036 / 1127.190 ms | +5.046 ms (+0.505%) / +1.827 ms (+0.162%) |

**No p50 or p95 crosses the predeclared material-regression rule.**
The A/B FCP maxima were 1302.6/1152.2 ms, but individual
paired FCP differences ranged **-213.5 to +231.5 ms**
(load **-336.346 to +266.412 ms**). The paired FCP
median/mean were **-11.40/-19.63 ms** (11/21 pairs faster
for B), opposite the unpaired p50's +10.5 ms. With
nearest-rank p95 and 21 samples, each p95 is just the
second-highest single launch, not a stable tail estimate.
This probe is too noisy to establish zero added cost or
exclude a small regression.
Its clock begins when the probe runs, not at Electron process
creation. It measures an initially empty, nonpackaged window,
not file-open/render, OS compositor presentation or the
complete SEC-08 performance matrix. Source hashes in the
review worktree matched the pre-run candidate, and disposable
sources were restored to those candidate bytes. Raw ordered samples,
source snapshots, logs and the fixed rule are in session
artifacts `files/sec08-mermaid-loader-fcp-20261005/results.json`.

### SEC-08 context-menu loader — real-file startup check (integration branch)

This unit loads `context-menu-utils.js` as a local classic script
before both `renderer.js` and `custom-tabs.js`; both consumers now use
its browser global rather than a Node fallback. The main window
remains Node-privileged. Before measurement, the material-regression
rule was fixed as candidate worse by **both >10% and >25 ms** at
p50 or p95 of entry-to-FCP or entry-to-`did-finish-load`. Each
comparison used one disposable app path for both variants, swapping only
the four changed product files from immutable baseline `97e66cc`
and the reviewed candidate snapshot. On the same AMD EPYC Windows
11 host (release **10.0.26300**), Electron **43.4.1** / Chromium
**150.0.7871.224** launched **21 fresh isolated profiles per
variant** in each run, alternating AB/BA (11 AB, 10 BA).
Chromium FCP entries use their original timestamps rather than
the later observation time. No sample was excluded or retried
within a run.

The first run passed the numeric threshold but did not monitor
competing processes throughout; it is **not** the acceptance run:

| Entry-to metric | Baseline A p50 / p95 | Candidate B p50 / p95 | B-A p50 / p95 |
|---|---:|---:|---:|
| FCP | 936.5 / 1026.0 ms | 943.4 / 1124.0 ms | +6.9 ms (+0.737%) / +98.0 ms (+9.552%) |
| `did-finish-load` | 938.171 / 1064.835 ms | 960.077 / 1115.381 ms | +21.906 ms (+2.335%) / +50.546 ms (+4.747%) |

**No percentile crossed the predeclared numeric regression rule.**
The FCP p95 moved close to its 10% limb, and the candidate's
1979.0 ms maximum FCP (baseline maximum 1301.3 ms) remained in
the results. In pair 20 (BA), candidate FCP was **1979.0 vs
979.4 ms** baseline and load **2004.706 vs 970.593 ms**;
with nearest-rank p95 over 21 samples, that maximum does not
determine p95. Paired FCP differences spanned
**-302.6 to +999.6 ms** with median **-15.2 ms** (12/21
candidate launches faster); load differences spanned
**-458.238 to +1034.113 ms**, median **+25.791 ms**.
Its ordered samples and source hashes remain in
`files/sec08-context-loader-fcp-20261005/results.json`.
A second retained comparison also passed numerically, but
its monitor classified Electron helpers without following
parentage, so it could not establish exclusivity
(`files/sec08-context-loader-fcp-exclusive-20261005/`).
Neither prior run was discarded to improve percentiles.

**Acceptance repeat.** The third run used the same baseline,
candidate bytes, fixed threshold, balanced 21-pair method and
fresh profiles. The integration owner scheduled no other
Folia harness, Electron suite, screenshot or benchmark work
during the run. Preflight saw zero Electron processes; an
ancestry-based monitor took **78 process samples over 70.2
seconds**, recording 206 observations of the probe's own
Electron processes, **zero** unrelated Electron processes and
**zero** other Folia test or benchmark Node processes. All
**42/42** launches produced actual buffered FCP entries within
the 1.8-second bound, with no retry or excluded sample.

| Entry-to metric | Baseline A p50 / p95 | Candidate B p50 / p95 | B-A p50 / p95 |
|---|---:|---:|---:|
| FCP | 1010.4 / 1104.8 ms | 1023.8 / 1120.9 ms | +13.4 ms (+1.326%) / +16.1 ms (+1.457%) |
| `did-finish-load` | 1033.097 / 1140.885 ms | 1037.735 / 1117.770 ms | +4.638 ms (+0.449%) / -23.115 ms (-2.026%) |

**The machine-exclusive per-unit startup gate passes on the
monitored repeat**, within the repository's no-competing-Folia-work
scope. Baseline had a **1755.8 ms** maximum FCP (candidate
maximum **1153.1 ms**), showing how one outlier can move
between variants. Paired FCP differences spanned **-671.0
to +158.1 ms**, median **0.0 ms**; load differences spanned
**-759.486 to +128.575 ms**, median **+5.056 ms**.
Nearest-rank p95 is still the second-highest of only 21
launches; this does not establish zero cost or stable tails.
The process monitor sampled, rather than continuously traced,
process lifetimes: a brief competitor between samples or
unrelated CPU work was not instrumented. Its overhead applied
to both variants. The probe clock starts after process creation;
the nonpackaged, initially empty window does not cover document
rendering, compositor presentation, packaged startup or the
full SEC-08 matrix. Candidate source hashes matched before
and after, and the disposable app was restored to its candidate
bytes. Ordered samples, snapshots and the monitor summary are
in `files/sec08-context-loader-fcp-lineage-20261005/`.

### SEC-08 emoji dependency-chain loader — real-file startup check

This unit loads `emoji-map.js` then `emoji-parser.js` as local
classic scripts before `renderer.js`, removing the renderer's
last non-builtin local CommonJS import. It does not change the
main window's Node privileges. The predeclared material rule
was candidate worse by **both >10% and >25 ms** at p50 or
p95 of entry-to-FCP or entry-to-`did-finish-load`. One
disposable real-file app path alternated immutable baseline
`b039eb7` and the reviewed candidate's four changed product
files. On the AMD EPYC Windows 11 host (10.0.26300),
Electron **43.4.1** / Chromium **150.0.7871.224** launched
**21 fresh isolated profiles per variant**, alternating
AB/BA (11/10). All **42** produced a buffered Chromium FCP
entry within the 1.8-second bound; its original timestamp,
not collection time, is reported. No sample was excluded
or retried.

| Entry-to metric | Baseline A p50 / p95 | Candidate B p50 / p95 | B-A p50 / p95 |
|---|---:|---:|---:|
| FCP | 1288.9 / 1571.1 ms | 1224.2 / 1431.5 ms | -64.7 ms (-5.020%) / -139.6 ms (-8.885%) |
| `did-finish-load` | 1321.728 / 1624.677 ms | 1266.897 / 1475.644 ms | -54.831 ms (-4.148%) / -149.033 ms (-9.173%) |

**No material regression under the fixed rule.** The
integration owner scheduled no competing Folia Electron
suite, mutation harness, screenshot or benchmark run.
Preflight found no Electron process; an ancestry-based
monitor took **76 process samples over 82.7 seconds**,
finding 210 observations of the probe's own Electron
processes, no unrelated Electron and no other Folia test
or benchmark Node process. Paired FCP differences ranged
**-384.0 to +130.7 ms**, median **-37.7 ms** (15/21
candidate launches faster); load ranged **-573.985 to
+150.769 ms**, median **-32.081 ms**. These noisy
observations do not establish that the loader made startup
faster. Nearest-rank p95 is the second-highest of only 21
launches; process sampling may miss brief competitors and
does not instrument unrelated CPU activity. The probe
clock starts after Electron process creation and measures
an initially empty, nonpackaged window, not file rendering,
compositor presentation or the full SEC-08 matrix.
Candidate source hashes matched before and after; disposable
sources were restored. Raw ordered samples, snapshots and
monitor summary are in
`files/sec08-emoji-loader-fcp-20261005/`.

### SEC-08 browser-safe file-helper core — real-file startup check

This unit extracts the pure shared normalizers and render-cost
estimator into `file-helpers-core.js`, loaded before the renderer
and tabs; the original main-process `file-helpers.js` retains
its Node I/O. The main window remains Node-privileged. The
fixed material-regression rule was candidate worse by **both
>10% and >25 ms** at p50 or p95 of entry-to-FCP or
entry-to-`did-finish-load`. One disposable real-file app path
alternated immutable baseline `04e1d14` and the reviewed
candidate's four changed source files. The baseline did
**not** contain `file-helpers-core.js`, so that file was
absent from each A launch and restored for B. Both variants
used the candidate `package.json` (its changed `build.files`
list does not run at startup). On the AMD EPYC Windows 11
host (10.0.26300), Electron **43.4.1** / Chromium
**150.0.7871.224** launched **21 fresh isolated profiles
per variant**, alternating AB/BA (11/10). All **42**
reported actual buffered FCP entries within the 1.8-second
bound; timestamps are the original paint events, not their
collection time. No retry or excluded sample.

| Entry-to metric | Baseline A p50 / p95 | Candidate B p50 / p95 | B-A p50 / p95 |
|---|---:|---:|---:|
| FCP | 932.1 / 1193.8 ms | 960.0 / 1004.7 ms | +27.9 ms (+2.993%) / -189.1 ms (-15.840%) |
| `did-finish-load` | 962.334 / 1489.661 ms | 987.720 / 1033.688 ms | +25.385 ms (+2.638%) / -455.973 ms (-30.609%) |

**No metric crosses both limbs of the predeclared regression
rule.** The integration owner scheduled no competing Folia
test, screenshot, mutation or benchmark work; preflight
found no Electron process. An ancestry-based monitor took
**69 process samples over 59.5 seconds**, finding 192
observations of the probe's own Electron processes and
zero unrelated Electron or Folia test processes. Paired
FCP differences spanned **-619.8 to +108.7 ms** with
median **+17.8 ms** (6/21 candidate launches faster);
load spanned **-626.804 to +104.591 ms**, median
**+17.574 ms**. The unpaired p95 improvements reflect
noisy baseline tails, not demonstrated speedup. Nearest-rank
p95 uses the second-highest of 21 launches. The monitor
samples rather than continuously traces process lifetimes,
and unrelated CPU work is not instrumented. This clock
starts after process creation; an initially empty,
nonpackaged window cannot establish document-render,
compositor, packaged startup or full SEC-08 performance.
Original candidate and disposable sources were restored
and source hashes matched. Raw samples, snapshots and
process-monitor evidence are in
`files/sec08-file-helpers-core-fcp-20261005/`.

### SEC-08 dialog-selected extra reads — multi-open latency check

This unit replaces the renderer's synchronous read of each
additional file selected by the native multi-select dialog
with a main-owned, one-use grant and an asynchronous stable
read. The fixed material-regression rule, declared before
the run, was candidate worse by **both >10% and >25 ms**
at p50 or p95. A disposable real-file Folia app alternated
immutable baseline `cbe233f` and the reviewed candidate's
`main.js` and `custom-tabs.js` bytes at the same path.
The host was Windows 11 (10.0.26300), AMD EPYC, Electron
**43.4.1** / Chromium **150.0.7871.224**. For each
**50 KiB, 500 KiB and 2 MiB** plain extra file, one
fresh-profile launch of each variant made **21 timed
multi-open repetitions**. Launch order was AB for 50 KiB,
BA for 500 KiB and AB for 2 MiB; these are six launches,
**not** 21 independent process pairs per size.

The native dialog's selected-path result was stubbed
deterministically, but the real `open-file-dialog` IPC,
main-process read/delivery and renderer tab path ran.
Each repetition measured renderer `performance.now()` from
sending the dialog request to the extra tab's DOM creation.
After that endpoint, the extra tab was activated and its
unique fixture marker verified in the rendered document,
then the fixture tabs were closed and hidden leftover DOM
nodes cleared before the next request. Every repetition
created and verified its extra tab. The baseline had no
`read-dialog-extra` handler or invokes; the candidate made
exactly one successful invoke per repetition.

| Extra | Baseline p50 / p95 | Candidate p50 / p95 | B-A p50 / p95 |
|---|---:|---:|---:|
| 50 KiB | 40.1 / 48.8 ms | 42.0 / 61.7 ms | +1.9 ms (+4.7%) / +12.9 ms (+26.4%) |
| 500 KiB | 45.2 / 65.5 ms | 51.2 / 67.4 ms | +6.0 ms (+13.3%) / +1.9 ms (+2.9%) |
| 2 MiB | 53.6 / 102.2 ms | 68.1 / 108.4 ms | +14.5 ms (+27.1%) / +6.2 ms (+6.1%) |

**No p50 or p95 delta crosses both limbs of the predeclared
material-regression rule.** The 2 MiB p50 increase is
real in these samples and is not a speedup claim or a
no-cost claim. Process monitoring took **52 samples**,
including **40** that observed the probe's own Electron
processes and none that found an unrelated Electron
process. Monitoring is sampled, not continuous,
and does not enumerate Node-only Folia test processes;
other CPU work was not instrumented. A first diagnostic
attempt timed out on hidden-tab cleanup before a valid
comparison and was retained, not incorporated into these
samples. Each size has only one process per variant, so
launch-to-launch noise and within-process repetition drift
remain visible rather than corrected. This measures
extra-tab arrival before content rendering and disk-owner
completion, not packaged startup or the full SEC-08
benchmark matrix. The disposable candidate and review
worktree hashes matched after the run. Raw ordered samples,
fixture manifests, process monitors, failed diagnostic
and restoration evidence are under
`files/sec08-dialog-ipc-perf-20261006/`.

### SEC-08 clean-tab refresh — practical diagnosis (isolated, not integrated)

**2026-10-11: performance acceptance remains inconclusive/blocked.** Under
the maintainer's revised ordinary-case validation contract, the isolated
stream used established Node/Electron tooling, fresh profiles/fixtures and
successful native runner outcomes rather than continuing recursive launcher
qualification. Stronger historical assurance requirements remain unmet; no
old stage, E attempt or contaminated P6 namespace was replayed or qualified.

Product bytes are unchanged: baseline `790c1bc` and candidate `main.js`
`5F636290...` / `custom-tabs.js` `EC72BDD9...`. A focused, symmetrically traced
2 MiB/10-tab ABBA diagnostic completed four workers/168 timings. Changed
pooled median was **425.2 -> 431.8 ms**; unchanged **402.3 -> 404.1 ms**.
Chromium Layout event durations totalled **11.18-11.29 seconds per worker**
in both arms; these nested durations are not additive wall-clock accounting.
The large historical candidate slowdown was not reproduced, and no
candidate-specific defect supporting a product fix was established. This
focused traced block is **not acceptance evidence** or proof of the old cause.

One complete untraced A/A matrix retained the original nine cells, AB/BA
schedule, 21 changed/unchanged samples per arm/cell, heading endpoint and
nearest-rank statistics. All 18 workers/756 timings completed with native
runner exit 0 and the common coordination lock released. Identical baseline
inputs nevertheless crossed the retained **absolute unchanged p95 noise
limit of 2 ms**: 500 KiB/1, /10, /25 differed by **2.7, 2.7, 8.1 ms**;
2 MiB/1, /10 by **7.5, 3.5 ms**. This is measured calibration variability,
not demonstrated external-load causation or a candidate regression.

The already-started untraced A/B matrix completed normally with all
18 workers/756 timings, native runner exit 0 and the common lock released.
Its raw numbers crossed no regression thresholds, but it is explicitly
**diagnostic/nonacceptance in every cell** because A/A failed its prerequisite.
No noise subtraction,
threshold waiver, traced-ABBA substitution or repeat-until-green is allowed.
All seven historical refresh-performance failures remain **FAILED/OPEN**.
The ordinary tab/refresh suite returned **500/500, native exit 0**; correctness
success does not clear performance. Raw runs, native execution records and
the bounded diagnosis are retained under session
`b0e6dcc1-20b9-4d91-8e8b-f8069c36b9ac`,
`files/sec08-practical-performance-20261011/`. No integration/release claim.
Independent latest Sol/high and Luna/high method/result assessments agree
with the blocked conclusion. They identified two small DATA-reader issues
(both: A/A filename; Luna additionally: exact candidate/source checks);
these were corrected and confirmed without a benchmark rerun.

**2026-10-12: existing-data tail-noise follow-up; no new benchmark.**
The five A/A failures do not have one common distribution shape:

| Cell | B-A unchanged p50 / p95 ms | Retained distribution |
|---|---:|---|
| 500 KiB / 1 | -0.9 / +2.7 | Faster B centre, slower upper tail. |
| 500 KiB / 10 | +1.3 / +2.7 | Small centre shift and upper-tail spread. |
| 500 KiB / 25 | +0.1 / +8.1 | Nearly equal centres, multiple early high B values. |
| 2 MiB / 1 | -9.1 / -7.5 | Broad faster B shift, not one isolated extreme. |
| 2 MiB / 10 | -3.4 / +3.5 | Faster B centre, early slower upper tail. |

With 21 samples, nearest-rank p95 is the **second-largest** observation.
At 500 KiB/25 the maxima differ by only 0.7 ms, but the second-largest
values differ by 8.1 ms; removing the maximum would not explain away
the retained failure. At 2 MiB/1 the quartiles and mean also shift:
B is faster at 19 of 21 same repetition indices. These are descriptive
sequential-worker comparisons, not randomized concurrent pairs.

Exact initial fixture bytes, source/worker/static assets and per-repetition
A/A setup/measured I/O and watcher counts match; the measured ledger spans
the switch through post-heading completion/quiescence checks, not only the
heading timer. The timing predicate requires the distinct heading in the
active viewer's DOM, not loading-overlay removal or compositor presentation.
The timer includes observer setup before the click; this unmeasured
interval is not a demonstrated cause of these tails. Full `innerText`/layout
cost belongs to the frozen endpoint. Counter stability is not a CPU-idle/GC/
compositor witness, and no per-leg focus, load or A/A trace was retained.
The existing traced A/B block cannot identify the causes of individual
A/A tails. No verified material product or measurement defect justifies
rerunning unchanged benchmarks. The decision required is to retain/defer
the blocker, or separately approve a revised precision/experimental contract
before new measurements; this entry adopts no such change. All samples,
numerical rules, diagnostic-only A/B status and seven **FAILED/OPEN** gates
remain unchanged. Bounded analysis is retained in the same session under
`files/sec08-tail-noise-analysis-20261012/`.

### Prospective repeated-worker calibration (2026-10-12): attempted, invalid/incomplete

The user subsequently authorized a prospective redesign, not another rerun of
the old method. The fixed declaration uses eight fresh-worker pairs per cell,
four AB/four BA orientations, all original 21 changed/21 unchanged observations,
and the original cells, fixtures, heading endpoint and material thresholds.
Inference is over paired empirical worker-quantile material margins, with
conditional extrema bounds and all-cell/observed-pair/pooled vetoes. It is not
a population-p95 or rare-regression certificate. The original 2 ms precision
goal is explicitly nonblocking under this new policy; a missed goal is reported,
not described as the old prerequisite passed. The phase budget is 60 minutes
admissibility, one attempt, no outcome-driven extension/replacement.

Independent current-policy Sol/high and Luna/high reviews supported that
limited model. Before data, corrections closed strict floating-boundary,
complete/continuous freeze, bounded-command and composed-cleanup defects.
Actual premeasurement declaration: SHA-256
`356f402a806c4c419f438a5b2d9aac753ace618987554ea33cfb06b0b4144a4d`.
The worker and product bytes were unchanged.

The one AA attempt ran from 05:27:52.308 to caller return 05:29:23.828 UTC.
Three complete workers retained 126 successful worker timings; the fourth,
baseline 2 MiB/1 A, returned native worker exit 1 on changed repetition 1.
Its heading appeared at 521 ms, but the required completion returned false and
the tab was protected as dirty/conflicted. That leg is not a successful sample.
Observed file metadata changed between recorded checks; the precise reason
for the completion rejection and the metadata change is not established.
No candidate execution, candidate regression or external actor is inferred.

The only completed 500 KiB/10 BA pair had no material predicate crossing;
unchanged p95 was 134.4/137.0 ms (2.6 ms difference), missing the original 2 ms
goal for that pair. It cannot qualify the incomplete eight-pair/all-cell phase.
Separately, the caller recorded native runner exit as null/capture false:
its local LASTEXITCODE reset shadows the status scope. The outer tool/caller
exit 1 is not retroactively substituted for the missing Node runner exit.
Readback found no Electron process or common lock. No complete AA result,
acceptance AB, replacement attempt or product fix followed.

This is **invalid/incomplete calibration**, not statistical non-regression or
regression evidence. Seven historical gates remain **FAILED/OPEN** and SEC08
**INCOMPLETE**. Frozen tooling/data/review pins and the concrete completion/
capture blockers are retained under the same session at
`files/sec08-prospective-calibration-20261012/`; no old evidence was requalified.

### Concrete capture correction and completion diagnosis (2026-10-12)

A separately authorized corrective unit used a **new** ordinary PowerShell
wrapper with explicit global `LASTEXITCODE` capture; the frozen executed wrapper
and old invalid AA were not changed. Real benign Node controls captured exits
0/7 and an owned worker-7/runner-23 distinction. Under `-Command`, captured Node
7 and enclosing PowerShell caller 1 were kept distinct. A local-variable
mutation captured zero under `-File` but lost the known benign zero under
`-Command`, supporting an invocation-dependent scope mechanism. It does not
recover the old Node status, which stays **UNKNOWN**.

Exactly one new **nonacceptance** baseline 2 MiB/1 diagnostic retained the
original schedule, heading endpoint, comparisons, completion/protection and
watcher behavior. The caller ran 06:03:59.848-06:04:08.868 UTC (8.996 s):
captured Node exit 1, capture success true; worker exit 1, no signal, no timeout.
Known native status was recorded before cleanup; ordinary cleanup settled and
released its exact shared lock. No process was killed. After three accepted
changed and three accepted unchanged legs, changed repetition 4 reached the
heading at 444.3 ms but its completion was correctly refused.

The per-leg trace identifies the refusal: paths still matched and the active
sequence/generation agreed, but the late disk mtime was **1791785044783.797**
against approved **1791785047497.6616**, with identical dev/inode/size and finite
ctimes. Tabs' post-render source-version check returned false and protected the
tab; renderer completion then refused the same mtime mismatch. The older value
exactly matched the producer's repetition-2 write. Later readback still matched
all changed-4 bytes while retaining that older mtime. This is observed metadata
rollback, **not** ctime-only drift or proof of who changed the metadata.

No timestamp setter was found in the inspected staged app/worker route, but
that is not an exhaustive writer/OS proof. The actor/provenance and the old AA's
unrecorded decisive predicate remain unknown. No product fix or relaxation of
mtime/approval/dirty-state guards is justified. Fresh independent Sol/Luna
reviews converged after targeted capture-retention and per-leg attribution
corrections; native controls and narrowly scoped DATA guard/cursor/cleanup
controls are retained at
`files/sec08-capture-completion-correction-20261012/` in the continuation session.
No further reproduction, AA/AB or statistical claim followed. Seven gates
remain **FAILED/OPEN**, SEC08 **INCOMPLETE**; capture is corrected, but the
baseline runtime completion prerequisite remains blocked.

### Corrected private-OS-temp AA (2026-10-12): performance acceptance DEFERRED

A separately authorized prospective attempt reused the selected eight-pair
method and original worker/product bytes, with corrected native-exit capture
and fresh measured fixtures **and profiles** under a new physical OS-temp root.
Both arms used baseline `790c1bc`; no diagnostic renderer instrumentation was
timed. The new fixed 90-minute phase budget was declared before data, not an
extension of the closed invalid attempt.

The caller ran 07:16:25.986-07:23:18.608 UTC (412.627 s). Actual Node,
wrapper and caller exits were **0**, capture succeeded and ordinary cleanup
released the lock. The first round retained **18 workers / 9 pairs / 756
accepted legs** (378 changed, 378 unchanged), not the planned complete
144-worker / 72-pair matrix. Native success is not calibration qualification.

The predeclared first material veto stopped AA at **50 KiB / one tab, BA**:
unchanged p50 was **27.7 -> 33.0 ms**, **+5.3 ms / +19.13%**, exceeding
the unchanged **>2 ms AND >10%** boundary. Both arms were identical baseline
source, so this is observed calibration variability, not candidate causation.
AA was incomplete/nonqualified; **AB did not start**. The original unchanged-p95
2 ms precision goal was also missed in four observed cells (worst 8.1 ms).
No current non-regression, global typical-pair or population-p95 certificate
was established; no external actor or impossibility under other conditions
is inferred. Raw outcome and method details remain in the continuation session
at `files/sec08-corrected-prospective-20261012/handoff.md`.

**Closeout decision: performance acceptance is DEFERRED on the current setup.**
No more local benchmark, method-redesign or tracing campaigns; no threshold
waiver or green reclassification. Historical sections and consumed attempts
remain unchanged. Product-correctness evidence is retained, the seven
historical gates remain **FAILED/OPEN**, and SEC08 remains **INCOMPLETE**.
No delivery or release is authorized.

### SEC-08 conditional clean-tab version gate — performance still unqualified

The 2026-10-13 continuation replaces the renderer's synchronous version/physical
gate with one fixed conditional Main request. On the unchanged branch Main
performs asynchronous binding checks around one retained-target metadata stat,
then returns only status, path key and finite disk-version fields. No descriptor,
body, adoption or document-sized string crosses that branch. Changed content
uses the existing pinned stable reader through the same conditional request,
not a second metadata-plus-body round trip. Functional counters and exact raw
receipt shape are pinned in `conditional-refresh-exact-proofs-r2.log`; they
measure operation/receipt behavior, not latency.

This intentionally supersedes the former synchronous, zero-IPC fast-path claim.
The new IPC and asynchronous probes have **not** been qualified against the
user's no-visible-regression requirement or the existing numerical contracts.
Neither functional passes nor the earlier frozen/skipped comparison certifies
these bytes, much less future final isolated sources. Comparable startup/open/
reload/tab-switch/Save/scroll/Mermaid measurements remain a release gate.
The later user direction authorized continuing release work while retaining
isolation responsiveness as mandatory; it does not waive thresholds or erase
the historical failed/open observations above.

### SEC-08 adoption metadata fence — responsiveness still unqualified

The bounded adoption migration removes renderer physical/version probes only
inside `verifyDiskAdoption`. It retains Main's body/digest preparation and
transactional commit/completion, adds a pre-dialog metadata fence in Main and
uses one small synchronous committed-capability check after approval. No body
is serialized by that new check, and the unchanged conditional-refresh branch
does not enter adoption. Remaining selection/post-completion helpers still
use raw renderer metadata; this staged change does not certify isolation.
The IPC and relocated/additional metadata work have not been measured against
the final-source responsiveness contracts. Native-backed core 109/109 and exact
R852-R857 controls (`adoption-fence-exact-proofs-r2.log`) pin actual grant/
refusal behavior, not latency. No literal zero-overhead claim is made.

### SEC-08 settled native reopen — unchanged normal operation count, not latency

The pending-Save consumer removes only its legacy renderer fallback. A normal
native reopen still waits for Save and makes the same existing one-use Main
ticket request, whose body is read behind the existing queue/revision/epoch
fences. No normal-path IPC, digest, read or large-string transfer is added by
this change. Actual resolved receipts and explicit missing-ticket refusal are
covered by the focused 28/28 and exact R858-R860 controls, not by a timing run.
Unchanged operation count does not qualify final-source responsiveness; the
remaining renderer metadata migrations and isolation flags still require the
already-defined representative final measurements.

### SEC-08 post-render metadata port — latency unqualified

`completeFileOpen` now batches its owner/source binding checks into one fixed
synchronous Main metadata request with one target stat. It carries only native
owner/source strings and finite version metadata, not content or a new
capability; distinct paths retain separate binding fences. Ordinary completion
without an approved adoption and the clean-tab unchanged fast path do not take
this port.
Replacing renderer metadata probes with this small RPC is not a timing verdict.
Native success/refusal and authority controls are green on corrected r2 source;
these are functional evidence only, not latency measurements.
Actual final isolated-source journeys and their existing numerical gates remain
required; no measurement in the earlier frozen comparison qualifies these bytes.

The source-diff-verified historical comparison reference is
`f87aa779b4d402c5c3b398880dd1c2adb313dd26`, immediately before `c44308c` moved
production dialog-extra reads from renderer stat/read/stat to Main-owned
one-use grants. It already includes browser-loader preparation, but not that
production reader-authority migration. Its application source/package/assets
match the historically exercised `cbe233f8c679d49cf7cd8aa89523ee6fff7d6d3f`
reference; it has now been freshly launched through the native-action harness.
Compare the real historical
application rather than disabling flags on the final architecture. Disclose
later Mermaid rendering/wrapping (`8e075ad`), diagnostic logging (`d553f22`),
menu layout and label changes: this is not isolation-only causal attribution.
The corpus runner loads production Main but times direct `renderMarkdown`
after warmup, excluding native admission/IPC and startup/reload/tab/Save/scroll
journeys. Its render measurements remain useful only within that scope.
Minimal real-action timing in the existing harness is still required after
final wiring; no timing, threshold change or synthetic backport is claimed.

The renderer boundary migration reuses the committed-capability check
before an approved selection and the retained-owner metadata check afterward
and on each side of delegated reload rendering. No new endpoint, body read or
body serialization is added. Other paths are not migrated by this unit and no
latency comparison has yet qualified the additional small metadata RPCs.
The corrected native combined controls reach 119/119 with source packaging
390/0 and converged independent Sol/Luna review. These prove function and
authority ordering, not responsiveness. The source-only fixture abort and
actual renderer-destruction barrier do not add shipped RPCs or rendering work.
The original combined timeout remains unexplained; a diagnostic pass despite
contaminated cleanup is not timing evidence, and the parent GUI launch with
lost stdout is retained as unusable rather than a latency sample.

### SEC-08 custom-tab authority consumers — responsiveness still unqualified

The tab migration reuses the existing committed/retained metadata ports around
staging and completion. Nonapproval creation/restore and successful Save add
bounded ref-bound metadata queries; receipt version fields travel on existing
messages, without a new endpoint or body read. The unchanged-switch controls
prove zero additional approval/adoption queries or body reads, not zero total
IPC. Rejected frozen/superseded render continuations perform no late native
metadata/authority checks; their local relevance/freeze guards still run.
Parent reproduces creation 55/55, reload/Save 120/120, background 20/20 and
extras/restore 24/24, with source packaging 390/0 and matching source hashes.
These are functional controls, not latency samples. Exact reverts and viewed
captures do not establish no visible performance effect.

The corrected fixture retains its private inputs through native process death
because observed handles do not prove all queued Main continuations ended.
Its deliberate delayed continuation is a sensitivity control, not observed
production stall duration. The historical intermittent issuance delay remains
unexplained. Low-ROI retarget/capacity permutations and the explicitly deferred
Save-alias/shutdown/ordinary-CI campaigns are not timing certificates.
The real `f87aa77` reference's locked-version-matched vendor bytes and tracked
fonts are prepared, recorded with hashes/provenance and `RuntimeVerified: false`
in `.context-viewport-evidence/performance-reference-f87aa77/runtime-preparation.json`.
That stopped preparation record remains unchanged. Subsequent successful R6
historical/current smokes are retained under
`native-actions-fixtures-r1/small-reference-smoke-r6` and
`native-actions-fixtures-r1/small-candidate-smoke`: actual open, multi-open,
tab click, changed reload, editor Save/accepted Main ACK, moved scroll and
added/repeated Mermaid at 150%, then 100%, complete with a live error sentinel
and no remaining Electron. Their captures were actually viewed; historical
100% clips the representative labels, whereas current labels wrap and the
decision diamond is compact and centered. The first failed sentinel/witness
attempts remain retained and do not establish product failures.
The single smoke startup is 905.68 ms historical versus 1283.93 ms current.
That observed difference is not dismissed or attributed to environment;
smoke is not the paired p50/p95 comparison. Final source still needs the
agreed action comparison and applicable contracts. The fixed comparison plan
uses fresh profiles, alternating AB/BA, identical library/font bytes and
complete source pins; no retries, trimming, overhead or threshold waiver.

The original `native-action-paired-r1` command survived the reported session
error and stopped at its declared 45-minute between-launch ceiling. It completed
73 of 84 planned launches, all exit 0: all 21 small pairs, 15 large pairs and
the large-16 candidate. The exact 11 unexecuted jobs remain in
`native-action-comparison-r1/phase-outcome.json`; no continuation or replacement
comparison was dispatched. Shipping sources remained frozen and owned Electron
processes exited. A transient diagnostic edit to the unloaded tab test during
two small candidate launches was byte-exactly restored and disclosed without
excluding samples.

This partial comparison does **not** qualify responsiveness. Raw small native
open/tab-switch medians change by +2.64/+0.93 ms; changed Refresh changes by
+8.37 ms at p50 and +20.61 ms at p95. Partial large edited-body Save changes
from 371.18 to 814.26 ms at p50 and from 749.80 to 8576.12 ms at p95
(45 historical versus 48 current samples, repeated within launches).
Current large Save reaches 17,605 ms with Main-loop maximum 16,836 ms;
historical Save also reaches 12,827 ms with Main-loop maximum 12,709 ms.
Cold Mermaid reload reaches 10,699 ms historical and 18,689 ms current,
with renderer Long Tasks 10,509/18,471 ms and Main-loop maxima below 25 ms.
These distinguish observed blocking channels, not their causes. No
environmental explanation or isolation-only attribution is established.

Fresh independent Sol/Luna analysis review agrees that module-entry-to-usable
startup is not the historical FCP/load endpoint, and explicit Native Refresh
is not conditional clean-tab switching. The analyzer reports raw deltas and
clearly labeled borrowed-budget diagnostics, not renamed historical gates.
It also preserves absent Long-Task instrumentation as unknown and counts only
qualified executed jobs. Existing gates remain unchanged and unqualified by
these distinct endpoints. Bounded separate Main/renderer CPU profiling of the
already-observed Save/Mermaid stalls is the next diagnostic step; it is neither
a retry nor acceptance evidence. Packaging/publication remains blocked on
actual responsiveness qualification.

The separate historical CPU diagnostic did not reach production readiness:
2026-10-13 21:35:23.478-07:00 to 21:35:48.581-07:00, exit 1,
no action samples and no live error-sentinel witness. It was executed by the
Luna reviewer after an ambiguous owner instruction; this is not owner execution.
The candidate was not launched. Retained profiles cover pre-readiness work,
not Save or Mermaid, and do not establish environmental or profiler causation.
Evidence remains unchanged under `stall-diagnostic-r1/reference`.
The user subsequently authorized only the owner to execute one distinct
current-only 1MiB Save diagnostic: normal startup and readiness before either
profiler attaches, one actual Save through correlated accepted Main ACK and
complete disk-body equality, then stop. Existing action guards and the
300-second outer launch bound remain. Readiness failures retain component and
resource state; no reference retry or acceptance claim is authorized.

That owner-only current diagnostic completed 2026-10-13
21:57:21.891-07:00 to 21:57:39.634-07:00, exit 0, with the live sentinel,
exact complete saved disk body, matching accepted Main ACK and no remaining
Electron. A PowerShell Boolean-literal error before any process dispatch was
corrected and separately retained; it was not another app launch.
The single Save was 152.57 ms command-to-usable, 116.80 ms renderer-to-usable
and 68.67 ms Main receipt-to-accepted ACK. Selected truncate/write/fsync
durations were 0.334/1.065/14.965 ms; inclusive outgoing dispatch was 2.01 ms.
The Main queued-Save callback's inclusive sampled stack was about 37 ms;
the custom-tabs `handleSaveResult` inclusive stack about 28 ms and the UTF-8
scan sampled self-time about 7.7 ms. Inclusive stacks overlap and cannot be
summed into a wall-time decomposition. These are sampled stack
durations, not isolated CPU utilization or independently measured bridge,
serialization or async-queue cost. Both profiles begin after observed
did-finish-load and positive production readiness, and include post-ACK
full-body verification. Evidence: `current-save-diagnostic-r1` beneath
`native-action-comparison-r1`.

This fast singleton does not reproduce or explain the paired large-Save
median/tail. A separate setup-control-tab stall in the same launch was
11,047.88 ms, renderer Long Task 10,661 ms and Main-loop maximum 10,670 ms,
before CPU collection; its cause remains unknown. The current and actual
historical source both retain truncate/write/fsync and stable post-write
readback. No newly dominant isolation bottleneck or justified product
correction is established by these profiles. The earlier unqualified
comparison and user-visible stalls remain release blockers. No further
profiling, historical retry or missing-job continuation is automatically
dispatched; a distinct next diagnostic or changed acceptance needs an
explicit decision.

The subsequent coordinator-authorized current-only tab diagnostic executed
once, owner 22:33:23.407-22:33:30.016 -07:00, native exit 0 with no Electron
survivors. Both CPU collections started after normal readiness but before the
same setup-control-tab action and stopped after its usable endpoint. The
observed command-to-usable interval was 342.306 ms, renderer interval 341.2 ms,
renderer Long Task 245 ms and Main-loop maximum 20.283 ms. Main sampled mostly
idle; renderer renderMarkdownFull was 242.834 ms inclusive / 132.556 ms self.
Marked (~47.195 ms) and sanitization (~27.18 ms) are overlapping nested sampled
stacks, not additional elapsed costs. Selected stat calls were 0.062-0.140 ms.
No multi-second stall or concrete costly NEW isolation implementation was
captured, so these observations justify no product correction. Independent
read-only Sol/Luna evidence checks agree with this limited conclusion, with no
disagreement. Frozen product hashes match after cleanup.

Evidence: `current-tab-diagnostic-r1` beneath `native-action-comparison-r1`.
The faster singleton does not clear the original partial paired comparison
or explain the earlier 11-second setup stall. No-visible-slowdown remains
unqualified; no further performance launch or publication follows automatically.

The first ordinary packaged correctness smoke subsequently found a genuine
startup diagnostics caller/registration mismatch, separate from performance.
The narrow R3 fix keeps diagnostic IPC development-only and makes the
production preload return explicit false without invoking an absent handler.
Main/preload source identities therefore advance beyond profiled R2. Neither
the older partial comparison nor either fast singleton is acceptance for
these changed final bytes; no additional performance run is dispatched.

## 2026-10-14 retained Save evidence and corrected proposal

- Read-only investigation uses every completed launch and Save sample from
  the stopped comparison; no replacement run or profiler was launched.
- Historical `f87aa779` and current setup do not schedule work identically.
  `bench/native-actions.js:500-517` uses bare `crypto.subtle.digest` after
  editor input. Historical classic-script `crypto` resolves to Node crypto;
  current resolves to browser crypto. The normal 400 ms preview and 800 ms
  history callbacks are not explicitly awaited before the Save clock.
- Large Save 371.18 -> 814.26 ms remains a real observed interval difference,
  but is **not an isolated Save, durability or bridge-cost delta**.
  Different excluded setup intervals may move preview work across its
  boundary. Do not subtract those intervals or estimate an explained share.
- Every completed large pair has a worse candidate median. Long
  ingress-to-ACK stalls remain unexplained; unchanged dispatch cost does not
  exclude other isolation overhead. Low CPU or overlapping pauses do not
  establish an environmental cause. Fast singleton diagnostics clear neither.
- Both sources already write, fsync and verify the saved body. Current adds
  a synchronous metadata request; its individual cost was not measured.
  Keep that guard. ACK, renderer tab/store adoption, visible preview and
  asynchronous session-layout durability are different endpoints.

**One proposed correction to the existing harness; not authorized execution**

- Use identical `window.crypto.subtle.digest` calls, input bytes and encoding
  in both apps. Do not let historical lexical globals select another API.
- Preserve the same real tab selection and changed/unchanged Reload setup.
  Those actions perform adoption, ownership/tracking and layout work;
  retain their whole intervals and any failures, not just Save samples.
- For **settled-editor -> Save**, dispatch normal input; observe the natural
  preview of those exact draft bytes in the DOM, completed rendering/frames
  and that edit's history update. Settle prior layout work separately using
  the existing current layout promise; historical layout writes are
  synchronous. Require the same owner/editor/dirty/nonpending state.
  Then use the unchanged native Save-to-usable endpoint.
- Separately preserve **immediate input -> Save** on an equivalently prepared
  clean document: start before input and click Save with no digest or preview
  wait between them. Report both the existing usable endpoint and the edit's
  eventual preview/history/Save settlement, so waiting cannot hide a stall.
- Retain Main ingress, write/fsync/verification, ACK and renderer/store/view
  timings separately. Keep the metadata guard inside Save; distinguish its
  cost if a future authorized measurement can observe it. Report final layout
  settlement separately from ACK, which does not certify that async tail.
- No new statistical framework, historical-results replacement, uncertainty
  waiver or promise of performance qualification follows from this proposal.

Evidence: `final-verification-20261014/retained-save-analysis.json` beneath
`.context-viewport-evidence/`. No source-supported isolation root fix was
established. Actual no-visible-slowdown acceptance remains unmet.

## 2026-10-14 corrected Save phase stopped before its first pair

- Later coordinator authorization allowed one new large-document phase:
  the original 21 matched pairs, 42 launches maximum, and a fixed 60-minute
  ceiling. The closed 73-of-84 comparison was not continued or overwritten.
- The corrected existing harness uses explicit browser SHA-256/UTF-8 in
  both apps. Normal input drives actual preview/render/history callbacks.
  Settled Save waits for those callbacks and prior layout; immediate Save
  clicks in the same input action without an intervening wait.
- First natural-view observation is independent of ACK and preserved.
  Store, post-Save view, layout barriers and full setup intervals remain
  separate. Main receipt/ACK and observed layout replies are recorded;
  isolated metadata, serialization, fsync and future-layout costs remain
  unknown. No guard or durability behavior changed.
- Fresh Sol/Luna feedback converged. Both required actual runtime identity,
  not the CLI's assumed resolution. Direct verified Electron and installed
  dependency bytes are frozen. Sol's timestamp, failure-preservation and
  process-ownership corrections were applied. Luna withdrew two findings
  after checking the actual readiness bound and VM source slices.
- **Fixed outcome: one reference launch completed; no candidate launched;
  zero matched pairs.** All six reference Saves passed normal mode, exact
  disk/store, natural preview/history and accepted-ACK controls.
- The supervisor stopped after 43.38 seconds when its second
  `Set-Content progress.json` failed with a Windows file-sharing exception.
  The file holder is unknown. This is a private result-journal failure,
  not evidence of an application defect or its performance cause.
- The reference's first natural-draft setup took 14,330.77 ms and recorded
  14,235.47 ms maximum Main-loop delay. Its natural draft was observed at
  867.90 ms; its later Save endpoint took 169.44 ms. Keep all these distinct
  observations; do not subtract them into an explained share or infer an
  environmental cause.

| Reference-only observations, three per mode | Save-to-usable median | Input-to-natural-draft median |
|---|---:|---:|
| Settled editor | 116.63 ms | 867.90 ms |
| Immediate input | 454.16 ms | 851.60 ms |

- These are **not comparative results**. Candidate controls remain
  unexecuted, so overhead persistence or removal cannot be concluded.
  All remaining 41 jobs are unexecuted; no retry, replacement, profiler or
  second campaign followed. No owned app process survived.
- Source apps were actual `f87aa779` and current `41389fe` with shipping
  implementation `668d17f3`, not a mismatched private asar. The frozen plan
  also records shared runtime/dependencies and later Mermaid/logging/menu
  differences; it is not a pure isolation experiment.
- Evidence: `.context-viewport-evidence/corrected-large-save-comparison-r1/`
  (`declaration.json`, `plan.json`, `phase-outcome.json`, `analysis.json`,
  `review-outcome.json`, and the first reference's raw logs/result).
- The original worse candidate medians and long ingress-to-ACK stalls remain
  relevant. No-visible-slowdown acceptance remains unmet; publication stays
  held. Further comparative execution is not automatic.

## 2026-10-14 Save syscall diagnosis and guarded writer correction

- The user authorized end-to-end completion, including necessary tooling
  repairs, real product fixes and their revalidation. Earlier no-retry stops
  do not override that direction; isolation and no-visible-slowdown still apply.
- Supervisor checkpoints now use exclusive immutable files. Actual app
  outcomes and reporting failures remain separate. Local controls exercise
  the real parsing/checkpoint handlers; focused Sol/Luna feedback converged.
- Corrected R2 stopped at a natural-draft watchdog. A separate candidate
  diagnostic observed a hidden document after one successful normal Save.
  The actor now has an independent natural-draft deadline and the same normal
  visible-window precondition in both apps. Neither correction weakens the
  exact preview/history/layout predicates or Save deadline.
- Corrected R3 completed both modes on both actual revisions in one matched
  pair, then failed on the next candidate's session-manifest rename: `EPERM`.
  Its 229.54-second outcome leaves 39 jobs unexecuted. The reference's settled
  median was 11,468.29 ms; candidate partial Saves reached 12,654.16 and
  16,527.39 ms. One skewed pair cannot qualify responsiveness or isolate
  architectural overhead. The manifest holder/cause remains unknown.
- A separate, bounded candidate I/O/CPU diagnostic completed six normal Saves.
  `ftruncateSync` took 10,627.56 and 12,860.50 ms; corresponding Saves took
  10,905.57 and 13,093.05 ms. A setup `stdout.write` took 10,750.19 ms.
  These measured calls blocked Main; their underlying OS causes are unknown.
  `fsyncSync` reached 14.26 ms and async manifest rename 27.06 ms in that
  diagnostic, not proof that either is always fast. The earlier instrumentation
  attempt lost `realpathSync.native` and failed before open; it remains separate.
- Save now writes UTF-8 bytes at explicit descriptor offsets, handles partial
  writes, rejects zero progress and truncates only when the new body is shorter.
  It retains the same checked descriptor/inode, final owner/path/version/lifecycle
  and deletion guards, no-yield critical section, fsync and stable readback.
  This removes unnecessary truncate-to-zero calls; it does not make all writes
  asynchronous or claim multi-writer atomicity.
- Actual-code controls cover growth, equal size, UTF-8 shrink, empty bodies,
  partial writes and no progress. Source packaging is 414/0. R922 is individually
  exact PROVEN, with its three intended failures and semantic controls passing;
  Main was restored byte-for-byte. Sol caught an overly specific shrink control;
  the corrected control still requires exact bytes and durability. Both
  independent final reviews found no product blocker.
- A twelve-write local probe preserved all exact bodies, but did not reproduce
  a long truncate stall. It supplies no quantified speedup. Post-fix comparison
  R4 freezes Main `25DDE236FF113CC398E9410473C86E4D50D4C301DB47BBD7C4C6B18C86153E06`,
  the original 21-pair large-only schedule and unchanged deadlines. R4 stopped
  after 109.99 seconds: reference completed, then the harness's fixture reset
  failed on truncate-on-open with `UNKNOWN`, after three accepted candidate
  Saves. Zero full pairs and 40 unexecuted jobs remain; this is not a Save failure.
- The corrected fixture reset uses an existing `r+` descriptor in both arms,
  positioned exact UTF-8 writes, conditional shrink truncation and fsync.
  Its inode and complete successful/failed setup intervals are retained;
  errors are not retried or swallowed. Actual helper controls pass with the
  corpus at 332/332; independent Sol/Luna feedback found no blocker.
- R5 stopped after 1,393.67 seconds: 22 launches, 21 normal validated launches,
  10 complete matched pairs and 20 unexecuted jobs. Both actual apps exercised
  both normal Save modes. The next candidate's `setup-primary-tab` timed out
  with a hidden-document witness, after its initial visible precondition.
  The same launch had a 13,931.73 ms open interval and 13,547.60 ms Main-loop
  maximum. The failure and pause causes are not attributed to the environment.
- All observed R5 settled-Save medians are 187.17 -> 217.16 ms; immediate
  medians are 354.94 -> 406.37 ms. Median completed-pair deltas are +29.96 and
  +53.81 ms; eight of ten pairs are slower in each mode. Preserve the whole
  distribution and failures: incomplete/unbalanced data is not acceptance,
  and removing unnecessary truncation has not cleared responsiveness.
- The PC-restart pause preserved all source/evidence. Resume verified HEAD
  and all seven dirty identities. A separate two-launch, ten-minute diagnostic
  uses the existing CPU/I/O tooling, actual synchronous metadata-handler spans
  and visibility events. It is not a replacement cohort or performance gate.
- That diagnostic completed both declared journeys in 67.38 seconds, with six
  accepted Saves per app and no owned app survivor. Both documents stayed
  observed visible. Its `qualified` flags cover exact source/runtime and native
  action controls only, not comparative or performance acceptance.
- Current metadata guards ran 98 times during open/reload/setup, reaching
  4.98 ms per callback; none ran within the six measured Save windows. This
  does not measure full synchronous IPC wait/transport cost or prove guards
  always fast. Current fsync reached 17.87 ms and manifest rename 7.13 ms.
- Profiled settled-Save medians were 209.55 -> 216.60 ms; immediate medians
  were 346.37 -> 332.60 ms. These two singleton journeys do not erase R5's
  worse paired medians or qualify responsiveness. No multi-second stall was
  reproduced; its earlier underlying causes remain unresolved. No guard,
  logging policy, deadline or durability change follows from these samples.
- Evidence: `.context-viewport-evidence/corrected-large-save-comparison-r2/`,
  `natural-draft-diagnostic-r1/`, `corrected-large-save-comparison-r3/`,
  `save-io-diagnostic-r1/`, `save-io-diagnostic-r2/`,
  `truncate-order-diagnostic-r1/`, `corrected-large-save-comparison-r4/`,
  `corrected-large-save-comparison-r5/` and `save-postrestart-diagnostic-r2/`.
  R1's pre-runtime staging/instrumentation defects remain separately retained.
  The prior private 407-check archive matches the older `668d17f3` Main,
  not this writer. No final-version package, integration or release is claimed.

## 2026-10-15 actual default-package Save comparison and viewed preparation

- Compare actual `f87aa779b4d402c5c3b398880dd1c2adb313dd26` against
  `d52fd0aa62f506fd0240f2a2a666698d2fb9b19d`, both ordinary private
  0.4.0 packages on this Windows host with Electron 43.4.1 / Node 24.18.1.
  Current Main SHA-256 is
  `25dde236ff113cc398e9410473c86e4d50d4c301db47bbd7c4c6b18c86153e06`.
  Keep later Mermaid, menu and logging changes in scope: this is not a
  pure isolation experiment.
- Default packaged Main naturally excludes development newline reporting;
  the actor does not disable it or replace the production preload.
  The synchronous disk-adoption query remains mandatory. Its separately
  observed current callback spans were 0.827-1.161 ms; these exclude
  transport, scheduling and renderer synchronous wait.
- The declared large-only, balanced 21-pair schedule stopped after 25
  launches in 1,088.513 seconds: 24 control-qualified launches, twelve
  complete pairs, 144 accepted exact Saves. Reference 13 timed out during
  natural-draft setup before any Save; candidate 13 and both arms of pairs
  14-21 remain unexecuted. No replacement samples or selected green subset.
- The failed stage lasted 237,277.086 ms before the original 240-second
  Main watchdog. Native exit 1, no survivors or reporting errors. It is a
  reference readiness/liveness failure, not a supervisor write failure
  or demonstrated candidate regression. Its count-only visibility event
  establishes neither hiding nor continued visibility; cause remains unknown.
- Standard medians average both middle observations when the count is even.
  All 36 retained observations per mode/arm are included below.

| Endpoint median (ms) | Reference | Current |
|---|---:|---:|
| Settled Save, renderer action to usable | 122.60 | 122.65 |
| Immediate input/Save, renderer action to usable | 247.80 | 247.80 |
| Settled Save, Main command to usable | 186.047 | 185.917 |
| Immediate input/Save, Main command to usable | 315.661 | 316.436 |
| Settled Save, ingress to accepted ACK | 41.679 | 42.779 |
| Immediate input/Save, ingress to accepted ACK | 181.452 | 183.756 |
| Settled mode, input to natural draft | 899.80 | 895.15 |
| Immediate mode, input to natural draft | 897.75 | 896.55 |
| Settled mode, input to layout tail | 1211.25 | 1206.40 |
| Immediate mode, input to layout tail | 958.10 | 957.30 |

- Median twelve-pair renderer deltas are +0.2 ms settled and +2.1 ms
  immediate; seven pairs are slower in each mode. Renderer maxima are
  246.7 -> 153.1 ms settled and 306.2 -> 304.4 ms immediate.
  Input-to-layout maxima are 1337.5 -> 1635.6 ms settled and
  980.5 -> 973.1 ms immediate. The current settled maximum includes a
  separately observed 433.5 ms layout wait after the visible draft;
  historical layout has no equivalent async tail API.
- The approximately 248 ms immediate Save endpoint does not include
  completed natural preview/history. Intervals and medians are not additive.
  Completed packaged observations do not reproduce the earlier typical Save
  penalty, but this incomplete declared phase is **not acceptance**, a
  whole-app responsiveness certificate or a pooled p95 qualification.
  Earlier failed/partial phases and startup/Mermaid stalls remain retained.
- One separate reference-only liveness diagnostic completed six Saves in
  51.931 seconds. Its sparse read-only 30-second observer never fired;
  all 53 observed visibility events were `visible:true`. That successful
  run does not establish the failed run's visibility state or explain it.
  No missing comparison jobs, profiler or deadline change followed.
- Current ordinary portable/NSIS preparation passed strict actual-asar
  checks 414/0 and every shipped source/resource identity; private/test
  evidence roots are excluded. Archive SHA-256:
  `506e057ba3917f3bcbdf42d6312e2bff68a968b2e1061832e9c0870216fd574e`.
  Assets are unsigned private 0.4.0, not installed or published evidence.
- Ten current-package visual scenes were actually opened. Eight R2 views
  were accepted: six schemes with table/list/code/inline styles, Search,
  and complete Mermaid decision/answer labels at 150%. TOC and Insert Table
  were rejected as transition-time captures despite passing native controls.
  A distinct two-scene correction waited for the actual 300 ms TOC slide
  and 200 ms dialog animation. Both new images were opened and accepted:
  full readable TOC and opaque dialog within the short window. R3 completed
  in 8.549 seconds, exit 0/no survivors; no product change or rebuild.
- Evidence beneath `.context-viewport-evidence/`:
  `save-packaged-default-r1/`, `packaged-large-save-comparison-r1/`
  (including `retained-standard-median-analysis.json` and exact unexecuted
  list), `save-packaged-stage-witness-r1/`, and `final-wave-visuals-r1/`
  through `final-wave-visuals-r3/`. Both viewed-assessment files preserve
  the accepted/rejected distinction. All earlier outcomes stay unchanged.

**Enclosing setup deadline correction**

- Source analysis found a real actor gap, not the failed run's cause:
  successful `observeDraft()` clears its timer, then the caller awaits
  another double animation frame outside that timer. Main previously
  awaited the whole execution without a stage deadline.
- Main now bounds that existing setup execution to 30 seconds after the
  unchanged visible-window precondition. Timeout remains failure and reaches
  the existing bounded failure capture; no frame, preview, history or
  durability requirement is removed. Failure witnesses retain input-return,
  natural-draft, layout and final-frame progress markers.
- Existing deterministic corpus controls extract the actual setup and callback:
  completed natural observation with withheld final frames, silent execution,
  and healthy two-frame completion. Corpus 335/335; R923 is exact PROVEN
  with healthy controls and byte-exact actor restoration. Independent
  Sol/Luna source feedback is clear.
- Both repaired authentic-package controls completed in 56.705 seconds,
  three settled and three immediate Saves per app, opposite first modes,
  exit 0/no survivors. This verifies normal actor wiring, not comparative
  acceptance or the old failure's cause. Evidence:
  `save-packaged-bounded-setup-r1/`; old phases remain closed and unchanged.

**Complete corrected packaged Save comparison**

- A distinct, frozen R2 ran the original balanced 21-pair / 42-launch
  large-document schedule after the concrete setup-deadline repair.
  Actor, driver and controls match the successful repaired two-app controls.
  Same f87/d52 packages, fresh ordinary profiles, explicit browser UTF-8
  crypto, natural preview/history and real frame requirements; unchanged
  240-second job / 300-second launch deadlines and 60-minute phase ceiling.
- Complete in 1,125.210 seconds: 42 launches, 21 matched pairs, 252 exact
  accepted Saves, 63 observations per arm/mode. No failed or unexecuted
  launches, reporting errors or owned survivors. Earlier phases are not pooled.
- Medians use every declared observation. p95 below is nearest-rank within
  these samples, not a population guarantee. Values are reference -> current.

| Endpoint (ms) | Median | Sample p95 |
|---|---:|---:|
| Settled Save, renderer action to usable | 123.3 -> 123.2 | 124.3 -> 124.2 |
| Immediate input/Save, renderer action to usable | 236.5 -> 238.2 | 295.8 -> 279.9 |
| Settled Save, Main command to usable | 186.558 -> 186.438 | 187.815 -> 187.455 |
| Immediate input/Save, Main command to usable | 303.332 -> 305.946 | 364.016 -> 347.758 |
| Settled Save, ingress to accepted ACK | 40.702 -> 39.652 | 55.019 -> 48.159 |
| Immediate input/Save, ingress to accepted ACK | 171.932 -> 172.592 | 225.828 -> 221.089 |
| Settled mode, input to store | 1016.5 -> 1018.2 | 1037.0 -> 1035.6 |
| Immediate mode, input to store | 190.0 -> 194.9 | 244.4 -> 243.2 |
| Settled mode, input to natural draft/history | 893.6 -> 895.8 | 909.6 -> 914.1 |
| Immediate mode, input to natural draft/history | 896.5 -> 899.4 | 914.8 -> 915.8 |
| Settled mode, input to post-Save view | 1205.0 -> 1206.6 | 1225.8 -> 1224.1 |
| Immediate mode, input to post-Save view | 957.2 -> 960.1 | 974.6 -> 976.3 |
| Settled mode, input to layout tail | 1205.3 -> 1207.0 | 1226.2 -> 1224.5 |
| Immediate mode, input to layout tail | 957.6 -> 960.5 | 975.0 -> 976.6 |
| Settled mode, full setup through tail | 2899.534 -> 2958.023 | 3032.110 -> 3033.093 |
| Immediate mode, full setup through tail | 2664.052 -> 2685.108 | 2823.105 -> 2808.314 |

- Per-action Main Save timing starts **after** its visible-window precondition;
  that precondition is recorded separately and included in full setup.
  Setup-stage timing includes its own visibility wait. Do not mix those clocks
  or subtract their medians to assign dispatch, serialization or disk cost.
- Median paired renderer deltas: -0.2 ms settled, +5.4 ms immediate.
  Current is slower in 6/21 settled pairs, with two ties, and 13/21 immediate
  pairs. Full-setup median increases remain +58.489 / +21.056 ms.
- Current's largest immediate Save is real: 406.2 ms renderer, 666.062 ms
  Main command, 320.146 ms ingress-to-ACK, 298.582 ms Main-loop maximum and
  a 209 ms renderer long task. Its input-to-layout tail is 968.5 ms.
  Reference's settled maximum is 466.5 ms renderer, 398.005 ms ingress-to-ACK
  and 373.031 ms Main-loop maximum. No multi-second individual Save/setup
  operation stall reproduced; accumulated setup still takes about 2.7-3.0 seconds.
- Independent Sol/Luna reviews agree: this complete frozen packaged workload
  does not demonstrate a consistent noticeable Save median/p95 penalty.
  Neither review establishes practical equivalence, pure isolation attribution,
  cold-start/Mermaid readiness or whole-app responsiveness. No causal stack
  attributes the retained spikes; no guard or durability shortcut followed.
- Evidence: `.context-viewport-evidence/packaged-large-save-comparison-r2/`,
  including `plan.json`, `phase-outcome.json`,
  `complete-standard-median-analysis.json` and
  `complete-stage-maxima-and-outlier.json`. Raw-result hashes are retained.
  Earlier failures and the user's no-visible-slowdown requirement stay intact.

**Packaged cold-path comparison and no-op idle overlay**

- Separate ordinary f87/d52 package controls first verified existing pre-actor
  Chrome navigation/paint entries, actual process birth and the original
  native Mermaid journey. A distinct balanced 21-pair / 42-launch phase then
  completed in 330.558 seconds, all observations retained, no failures,
  unexecuted jobs, reporting errors or survivors. Fixed 20-minute phase ceiling;
  unchanged action / 240-second job / 300-second launch guards.
- Fresh process/profile and genuinely unloaded Mermaid library, not a cold
  OS/file-cache claim. No Save, profiler, replacement preload, fake readiness,
  extra screenshot or product change during data. Same original large open,
  multi-open, empty Mermaid tab, 150% zoom, newly added exact diagram,
  cold/warm reload and return-to-100% reload. Later app differences still
  preclude pure isolation attribution.
- Standard medians and sample-local nearest-rank p95, reference -> current;
  one observation per endpoint/arm in each matched pair:

| Endpoint (ms) | Median | Sample p95 |
|---|---:|---:|
| Process birth to contentful paint | 762.0 -> 692.7 | 809.6 -> 749.4 |
| Navigation to contentful paint | 392.0 -> 324.0 | 420.0 -> 364.0 |
| Navigation to DOMContentLoaded end | 393.7 -> 341.7 | 420.6 -> 369.4 |
| Navigation to load end | 394.2 -> 342.0 | 420.9 -> 369.7 |
| Large open, renderer usable | 463.9 -> 463.8 | 464.9 -> 494.1 |
| Multi-open, renderer usable | 373.3 -> 403.5 | 404.6 -> 435.9 |
| Cold Mermaid at 150%, renderer usable | 360.1 -> 363.2 | 391.5 -> 394.7 |
| Warm Mermaid at 150%, renderer usable | 153.8 -> 153.6 | 154.5 -> 154.5 |
| Return-100% reload, renderer usable | 124.2 -> 154.1 | 154.6 -> 154.9 |

- Do not hide adverse paired results behind pooled medians: cold Mermaid's
  paired median is +20.1 ms, current slower 19/21; multi-open +30.6 ms,
  slower 18/21; return-100% +30.0 ms, slower 17/21. The last crosses the
  retained diagnostic >25 ms AND >10% median rule. No tolerance change or
  performance acceptance follows. Contentful paint is not final app usability;
  startup long tasks before actor attachment remain unobserved, not zero.
- Independent Astra analysis reproduced all raw hashes and endpoint summaries.
  Return-100% settlement worsens in every pair, median +6.5 ms; most remaining
  endpoint difference is after notification, before renderer completion.
  Main observation/verification overhead does not explain that tail. Reference
  has two distinct endpoint levels; orientation alone does not explain them.
  This does not establish an environmental or IPC cause.
- A separate two-app boundary witness completed in 16.006 seconds. At actual
  return-100% notification, both overlays were active with zero pending code.
  Reference/current notification: 36.9/42.7 ms; overlay first observed clear:
  60.5/92.1 ms; final existing frame: 123.0/155.2 ms. These are observed
  boundaries, not exact overlay-hide timestamps or a paired qualification.
- Source shows an unnecessary dependency: every full render with Prism waited
  for an idle callback to hide the click-blocking overlay, even with no code
  left to highlight. The narrow fix queues highlighting only when the same
  document-wide pending-code selector finds work. Empty and already-highlighted
  documents take the existing immediate cleanup path. New/external code keeps
  its bounded idle callback, generation/overlay ownership, tokens and buttons.
  No authorization, metadata, durability or real-frame guard is removed.
- Actual isolated native controls pass 40/40. Exact R924 restores unconditional
  idle scheduling: only the empty/already-highlighted no-op assertions fail;
  new-code, external-code and isolation controls pass. Renderer restored
  byte-for-byte. The initial legacy patch-suite attempt remains failed on its
  Node-only trap/raw-IPC actor; it is not a full-suite pass. The new controls
  now use the existing isolated browser suite, not a new harness.
- Independent final Sol/Luna reviews agree the product fix is sound. Sol also
  found an older idle-deadline test still rendering plain text while expecting
  deferred highlighting. It now renders real code and proves that setup;
  the timeout outcome is unchanged. Both focused follow-ups found no blocker.
  Final native controls remain 40/40 and R924 is exact PROVEN/restored.
  Authentic package revalidation remains; the older d52 archive is not
  post-fix evidence.
  Evidence beneath `.context-viewport-evidence/`:
  `packaged-cold-mermaid-controls-r1/`,
  `packaged-cold-mermaid-comparison-r1/complete-analysis.json`, and
  `packaged-mermaid-tail-witness-r1/` including positive/proof/failed-actor logs.

**Post-fix ordinary 0.5.0 package**

- Product fix `676e274f`; version/lock preparation `e2909a95`. The ordinary
  Windows build passes strict actual-asar checks 414/0. All frozen shipping
  files match source; only the renderer changed from d52, plus version metadata.
  Runtime/dependencies, Main, preload and tabs are unchanged. Both executables
  are unsigned. Local update-feed SHA512/size checks pass; private evidence is
  excluded. This initial build record does not itself verify installation or
  publication; the installed follow-up is recorded below.
- A separate post-fix phase completed all 42 launches / 21 matched pairs in
  323.861 seconds, without failures, missing jobs, reporting errors or survivors.
  Same successful method modules, balanced order, fixtures, endpoints and fixed
  20-minute / 240-second job / 300-second launch guards. No competing runtime,
  source, proof or build changes. All earlier phases remain separate.

| Endpoint (ms), reference -> current | Median | Sample p95 | Paired median delta |
|---|---:|---:|---:|
| Process birth to contentful paint | 767.4 -> 683.3 | 816.6 -> 743.4 | -56.2 |
| Navigation to contentful paint | 376.0 -> 328.0 | 432.0 -> 376.0 | -60.0 |
| Large open, renderer usable | 463.7 -> 390.8 | 494.9 -> 404.5 | -73.4 |
| Multi-open, renderer usable | 373.5 -> 406.4 | 404.7 -> 419.8 | +16.8 |
| Empty Mermaid tab, renderer usable | 123.0 -> 60.2 | 123.8 -> 61.4 | -62.9 |
| Cold Mermaid at 150%, renderer usable | 332.2 -> 275.9 | 362.4 -> 304.8 | -59.7 |
| Warm Mermaid at 150%, renderer usable | 153.1 -> 85.6 | 154.4 -> 96.9 | -58.0 |
| Return-100% reload, renderer usable | 123.6 -> 91.8 | 154.4 -> 92.8 | -31.9 |

- Open and all three Mermaid reload endpoints improve in every pair.
  Multi-open remains slower in 17/21 pairs: +32.9 ms / +8.8% pooled median,
  paired median +16.8 ms. It is a measured residual cost, not erased or
  established as human-visible. None of the declared app/Main-loop endpoints
  crosses the retained >25 ms AND >10% diagnostic rule.
- Keep setup outliers separate: the actor's synchronous fixture-write interval
  has reference/current median 8.731/7.071 ms, sample p95 17.640/220.446 ms,
  maximum 20.027/328.478 ms. These actual writes/fsyncs are retained, not app
  action timings or evidence of an environmental cause. Other setup/zoom
  observations remain in the raw records.
- Independent Sol/Luna evaluations reproduced the complete endpoint results.
  Both found no remaining evidence of a noticeable slowdown in these
  representative release journeys and support the remaining delivery checks
  without a performance waiver. Both retain the multi-open cost and setup
  outliers. This is not global equivalence, a population-p95 certificate, pure
  isolation attribution, or proof that earlier multi-second stalls never occur.
- The earlier complete Save comparison remains scoped evidence on unchanged
  Main/preload/tabs/dependencies, not a new post-fix timing cohort. A separate
  final-package functional smoke completed six exact settled/immediate Saves
  and real code highlighting/copy-button/input-unblocked controls. All three
  necessary captures were actually viewed: readable highlighted code, settled
  TOC, and opaque short Insert Table with usable controls. Unchanged earlier
  schemes/Search/Mermaid views are reused, not called newly captured.
- New evidence beneath `.context-viewport-evidence/`:
  `postfix-cold-mermaid-comparison-r1/complete-analysis.json`,
  `release-050-preparation-r1/artifact-manifest.json`, and
  `release-050-native-smoke-r1/`. A Windows ASAR-path preparation failure
  occurred before any launch and is retained separately. No samples were
  replaced. This comparison is separate from the installed follow-up below;
  it does not supply final delivery.

**Installed 0.5.0 verification**

- User approved installation and handled Windows elevation; no warning or
  administrator prompt was bypassed. Windows registers machine-wide Folia
  0.5.0 under `C:\Program Files\lostinsea\Folia`.
- Installed executable and asar match the verified ordinary build byte-for-byte.
  The same successful native functional method completed in 19.955 seconds:
  six exact settled/immediate Saves, code/token/copy-button/overlay controls,
  three fresh code/TOC/short-dialog captures actually viewed, no errors or
  survivors. Fresh private profile and owned copies; normal user files untouched.
- This verifies the installed app's tested paths, not updater/association
  behavior or the deferred shutdown/Save-alias campaigns. Evidence:
  `.context-viewport-evidence/release-050-installed-smoke-r1/`.
  Copied generic-method "NOT installed" / "viewed-pending" labels remain
  unchanged in raw outcomes. Actual deployment/path identities and the
  separate owner-viewed assessment establish this scoped installed follow-up.
  Final integration and published artifact verification remain.

**Published artifact follow-up**

- v0.5.0 is published from `f5b219818a9846a3ca2ddcc3ad7d79fe27c6d744`;
  release workflow 38676428597 completed all platform builds and attestations.
- Actual downloaded Windows portable runtime matches the measured ordinary
  build completely, including the executable/asar already tested installed.
  No timing cohort or installed-app run is fabricated for the downloaded copy.
- All published download SHA256/sizes, updater SHA512/sizes and exact tag-bound
  runtime attestations verify. Windows remains unsigned; macOS app signing
  was skipped. Provenance is not OS signing or a broader performance guarantee.
- The comparison limits, residual multi-open cost, setup-write outliers and
  earlier failed phases above remain unchanged. Published evidence:
  `.context-viewport-evidence/release-050-published-verification-r1/`.

## Measured and found already fast
- **Custom tab sync I/O is not the current bottleneck.**
  - `custom-tabs.js:69-111,640`
  - `statSync()` on a 2MB file: **0.05ms avg**
  - `existsSync()`: **0.08ms avg**
  - `readFileSync()` on a 2MB file: **3.95ms avg**
  - `CustomTabs.switchToTab()` with **25 tabs**: **3.4ms** JS time on the measured small-doc case
  - Conclusion: the renderer-side sync file checks are real, but they are low ROI compared with render/search/startup work.

- **Scroll handling did not show the classic O(n)-per-frame scroll-spy problem.**
  - I did not find a heading-activation scroll spy in `renderer.js`; TOC work is click-driven.
  - A 160-step scroll stress test on the 2001-heading document averaged **16.65ms/frame** with **0 long tasks** attributed by the Long Task API.

- **Mermaid caching is already working for unchanged diagrams.**
  - On the 20-diagram fixture, initial `mermaid.run()` cost was **493.3ms**.
  - On the 1-line changed render of the same document, `mermaid.run()` was **not called at all**.
  - The performance problem is the fallback to the full non-Mermaid pipeline, not redundant diagram rerendering.

- **No obvious tab/memory leak showed up in the measured open/close cycle.**
  - 12 Mermaid-heavy tabs opened/closed across 3 GC-stabilized cycles returned to baseline within **0.0-0.2MB** of `heapUsed`.
  - `rendererErrors` stayed empty during the loop.

- **D2 and KaTeX are not active runtime paths in this fork.**
  - D2: repository search found only comments mentioning D2, not a renderer implementation to benchmark.
  - KaTeX: found in `package-lock.json`, but not in the actual `renderer.js` / `index.html` runtime path.

## Visual Markdown POC 2

Run `node_modules\.bin\electron.cmd poc\wysiwyg\markaloo-check.cjs --profile`
in Windows Sandbox after the two locked dependency installs in the
[POC README](../poc/wysiwyg/README.md). Offline Windows 11 build 26100,
Electron 43.4.1 / Chromium 150.0.7871.224, foreground at the final probe.
The real Markaloo open and tab owner loaded the 1,049,279-byte dense corpus.
The runner inserted `z` (local) and `!` (whole-document fallback) near the
start and asserted the resulting rendered text and selected validator.
Each typing probe retained seven edits after one warm-up; the idle two-frame
control retained 21 samples after three warm-ups.

| Path | Input to source commit, p50 / p95 (ms) | Input to second frame, p50 / p95 (ms) |
|---|---:|---:|
| Idle, no edit | — | 62.5 / 62.9 |
| Local validation | 53.9 / 57.9 | 331.0 / 332.6 |
| Whole-document fallback | 1064.2 / 1367.4 | 1348.4 / 1649.7 |

Commit is observed through the DOM marker after exact adoption; the second
animation frame is a paint opportunity, not observed pixel presentation.
These are diagnostic single-location runs, not a comparison on identical
runtimes with standalone POC 1. The idle control lacks headroom, and even
local adoption alone missed the 50 ms shipping criterion. In the earlier
integration trial, before the app-specific opaque-source check, whole-path
p95 was 335.8 ms to commit and 659.7 ms to the second frame. This comparison
is a profiling lead, not causal attribution. Do not subtract the idle
control from edit timings. Keep the original typing, idle and fallback
gates for shipping qualification.

### Hardening: retain the admitted opaque-source witness

The same corpus's raw-table protected-range reader returned no ranges but
took roughly 475–616 ms per isolated scan over five repetitions each on the
original, a one-character variant, and a variant with a raw HTML fence
(Node 24.14.1; Windows host; no UI). POC 2 ran it on both strings for every
whole-validation edit. The follow-up retains the baseline keyed to exact
source, scans every whole candidate, and advances the witness only after
the tab adopts it. Certified interior word splices shift verified ranges
without rescanning and refuse overlap. The original source oracle is
unchanged.

Under the same Windows Sandbox procedure as above, the hardened run measured:

| Path | Input to source commit, p50 / p95 (ms) | Input to second frame, p50 / p95 (ms) |
|---|---:|---:|
| Idle, no edit | — | 62.5 / 62.7 |
| Local validation | 54.6 / 58.0 | 328.5 / 334.9 |
| Whole-document fallback | 583.3 / 619.8 | 860.2 / 900.0 |

This removes a repeated full scan from fallback edits but does not qualify
either edit path for shipping. The next performance experiment should first
distinguish a real raw table fence from the dense corpus's false-positive
admission to that remaining scan, then isolate the native view/layout cost
still visible after fast commits. Qualifying frame latency requires an idle
control with headroom; these results do not relax that constraint.

### Hardening: skip irrelevant raw-table protection scans

Ordinary fenced code near pipe-led rows matched the coarse raw-table admission
check on the dense corpus. The protected-range scan now additionally needs
either a pipe followed by a possible inline opener, or a possible column-zero
closing fence followed by whitespace and a pipe. The source reader can protect
an unfinished inline cell, but never recognizes a vertical opener without a
closer. A positive preflight still uses the unchanged lexer and exact-offset
mapping. `TABLE-PROTECTED-RANGE-PREFLIGHT` proves ordinary dense source skips the
lexer while malformed inline and real padded cells retain protection.

Same freshly provisioned offline Windows Sandbox, corpus and procedure as
above. Baseline `821c2d7` and candidate each ran in a fresh profile with seven
scored local and whole-path edits and 21 idle samples. The diagnostic budget
was lower whole-path p95 with no local p95 regression; the 50 ms production
endpoint was unchanged.

| Path | Baseline commit / second frame p50; p95 (ms) | Candidate commit / second frame p50; p95 (ms) |
|---|---:|---:|
| Idle | — / 62.5; — / 62.9 | — / 62.5; — / 62.8 |
| Local validation | 56.1 / 338.8; 59.1 / 342.2 | 53.8 / 330.3; 58.3 / 334.5 |
| Whole-document fallback | 605.3 / 885.7; 736.2 / 1018.5 | 115.1 / 392.7; 166.5 / 446.5 |

This removes a synchronous scan from the measured fallback; it does not
isolate the local frame cost or qualify either edit path. Documents with
plausible raw cells still pay for the full protection scan.

### Hardening: contain paint within the editable surface

With `--profile-detail --trace`, the uncontained renderer spent 240.2 ms
(local) and 240.0 ms (whole) in `RunPaintLifecyclePhase` between the two frame
markers of the unscored edits. Local tab-cache adoption and ProseMirror
`updateState` were only 2.8 and 2.3 ms p50 in the scored samples. Removing or
batching either call would not remove that paint interval. Containing the
outer scrolling shell alone did not help (347.7 ms local frame p95).

`contain: paint` on the editable root drops the corresponding sampled paint
phases to 5.3 and 4.2 ms. It keeps all nodes and does not estimate heights or
skip layout. `--geometry` toggles containment off on the same loaded
document and checks equal scroll dimensions and rectangles of the first,
middle and last blocks. Scroll height was 486,575 px in both states. This
is a bounded geometry check, not full selection and viewport qualification.
The final Visual, Advanced and two-owner captures were inspected.

Before and after use the same offline guest, corpus, typing probes, sample
counts and endpoint described above. The ordinary `--profile` run above
gives the uncontained baseline; the geometry check completes before the
contained run's timing samples.

| Path | Uncontained commit / second frame p50; p95 (ms) | Contained commit / second frame p50; p95 (ms) |
|---|---:|---:|
| Idle | — / 62.5; — / 62.8 | — / 62.5; — / 63.6 |
| Local validation | 53.8 / 330.3; 58.3 / 334.5 | 54.5 / 85.0; 59.9 / 90.5 |
| Whole-document fallback | 115.1 / 392.7; 166.5 / 446.5 | 119.9 / 152.0; 255.4 / 296.2 |

Paint containment does not speed up source validation. The whole-path commit
tail was noisy: the separate traced runs scored 269.8 ms uncontained and
243.4 ms contained. An uninstrumented four-run check alternated containment
off/on/on/off in the same guest. Local second-frame p95 was 340.3-349.6 ms
off and 90.1-122.9 ms on; whole-path p95 was 555.1-576.6 ms off and
261.3-312.5 ms on. These are ranges of run-level p95s, not pooled samples.
Idle p95 was 62.7-63.6 ms. Neither path meets the unmodified 50 ms criterion.

The ordered-list gutter was widened in Visual after review identified that
outside markers could cross the new paint clip. A Windows fixture measured an
88 px marker with 88 px available, and both nine-digit numbers were visible
in the inspected capture. Reverting only the gutter left 48 px and failed the
marker check. With the wider gutter, the same-corpus geometry comparison still
matched and the final traced diagnostic measured p95 commit / second frame of
58.1 / 90.3 ms for local and 297.4 / 337.0 ms for whole validation, with
62.7 ms idle. That run does not change the production conclusion.

### Hardening: measure start, middle and end of the contained editor

Run `--profile --location=start`, `--profile --location=middle`, and
`--profile --location=end` in separate guest runs. The runner locates an
eligible plain paragraph in the requested region and checks that it maps to
one unique source slice. It centers the target before measuring, then checks
that each real text insertion keeps the caret in the target, advances it one
character, and leaves its viewport-relative vertical position and the
scroll offset unchanged at the post-edit sample. It does not measure
intermediate-frame caret positions. A run with any focus or visibility loss is
rejected. The final owner draft must
match the original except for that one edited paragraph. In these runs the
target offsets were 40, 523,764, and 1,048,079 UTF-16 code units. The inspected
captures show the typed text near the start, block 372, and block 744.

| Location | Idle second frame p95 (ms) | Local commit / second post-commit frame p95 (ms) | Whole commit / second post-commit frame p95 (ms) |
|---|---:|---:|---:|
| Start | 62.8 | 60.1 / 88.8 | 243.6 / 285.9 |
| Middle | 62.7 | 65.4 / 94.2 | 269.5 / 312.7 |
| End | 63.5 | 73.5 / 104.7 | 241.2 / 279.9 |

Same 1,049,279-byte corpus, sample counts, guest and POC 2 diagnostic clock
as above. This clock starts at `beforeinput` and queues animation frames
after observing the commit marker. The standalone benchmark queues them at
`beforeinput`; the clocks are not interchangeable. In
separate instrumented runs, local `adoptExactEditorContent` and `updateState`
remained about 3.1–3.4 and 2.0–2.7 ms p50 across those locations. The local
near-end commit cost was higher in both runs; these measurements do not
isolate a cause or establish that the higher whole-path tails at earlier
locations are repeatable. Caret and scroll are geometry checks, not a TOC
or physical keyboard qualification. The original 50 ms production endpoint
is unchanged and remains unqualified: even source commit p95 exceeds it at
each location, and the same guest still has no idle headroom.

A separate temporary guest probe attributed about 15 ms p50 to synchronously
mirroring the exact draft into the hidden textarea and 8.4–10.6 ms p50 to
dirty-state handling on local edits at start/end. Tab-cache adoption and view
updates each remained near 3 ms or less. Neither measurement explains the
whole near-end increase, and neither permits skipping writes to the hidden
textarea: existing snapshot, history, and contextual readers still rely on it.
A separate isolated hidden-textarea probe compared full `value` assignment
with `setRangeText` on the LF-normalized corpus. Both mirrored each edit
exactly, but the interleaved two-block runs did not establish a consistent
gain: p50 was 15.7 ms for assignment and 17.8 ms for the range write (14
retained samples each). This is only the native write cost, without Visual
adoption, mixed-EOL offset mapping, or undo. No mirror changes were made.

An isolated Node replay put the existing pure local source submission at
0.5–0.8 ms p50 across the three offsets. A separate dirty-comparison replay
found that a hypothetical cached folded-length mismatch could avoid about
1 ms on LF inserts and 2.2 ms on mixed-EOL inserts; equal-length edits and
returning to the baseline still needed the existing comparison. These
isolated results do not account for the full native dirty-handling cost.
No new baseline cache or dirty-state shortcut was introduced.

An exploratory Node 24.14.1 worker-thread run on the Windows host passed the
same dense source with an interior punctuation insertion to the existing
`scan` function. It returned packed offsets, token kinds and the edited
token (one warm-up, seven scored, no GUI). Worker lexing was 101.5 / 124.6 ms
p50/p95. Building the compact result and moving it between threads did not
lower the 103.4 / 126.8 ms round trip below the typing budget. This is not a
browser-worker integration or a complete fallback receipt. A worker could
improve responsiveness, but cannot publish provisional Markdown: it needs
an exact owner/source/revision check on the reply and a policy for input,
Save, and Undo while validation is pending. No worker or delayed adoption
was enabled by this change.

The selected-card toolbar correction resolves the current ProseMirror
selection only when Table or Mermaid is activated. It adds no work to
typing, validation, or view updates. The Windows Sandbox keyboard and
contextual checks verify behavior, not latency; the 50 ms production typing
gate is unchanged and remains unqualified.

On a candidate combining toolbar theme changes with the unmerged selection
lifetime patch, a middle-location diagnostic on the same 1,049,279-byte
corpus measured idle two-frame p95 at 62.7 ms.
Local and whole paths measured 66.5 and 130.8 ms p95 to commit, and 97.0
and 169.1 ms p95 to the second post-commit frame, respectively. All selected
source-slice, caret, and scroll checks passed. This single run is not a
matched improvement comparison or an alternate shipping clock.

The multiline fenced-code exit guard runs for toolbar Text and H1-H6
commands only. It adds no work to typing or source validation. In offline
Windows Sandbox (Electron 43.4.1, Chromium 150.0.7871.224), native keyboard
activation of Text and H2 showed fresh Advanced guidance while preserving
both literal code lines, the exact draft, and populated Undo and Redo
history before and after the Advanced round trip. Single-line conversion,
list editing, and exact Save still worked. Restoring the old command failed
the Text guidance check; skipping H2 activation failed its separate
freshness check. The original code capture was viewed. The default Visual
integration and `--advanced-save` scenarios also passed. This is behavioral
evidence, not a new performance measurement or a shipping qualification.

The separate Korean IME repair changes Visual's refusal boundary, not the
cost or scope of source validation. In the same offline guest, a Windows
WinForms control with Microsoft Korean IME (`0x04120412`) established
`G, K, S, Enter` for completion and `G, Backspace` for cancellation.
With the old Visual module (`4c01d8c`), the completion sequence sent
trusted `deleteContentBackward` and `insertText` with `isComposing=false`
and no trusted `compositionend`. It changed `Sozme words.` to
`Soz하e words.`, grew Undo from one entry to three, and cleared Redo; disk
was unchanged. The fixed Visual guard retained the same exact draft, Undo,
Redo and disk for both OS sequences, refused Save and Advanced before
recovery, and accepted ordinary input, Undo, Advanced and exact Save
after a real focus move. A second native episode followed window-blur
recovery and was retired by switching tabs; both owners retained their
own exact source and history. The separate Chromium test reproduces
missing ends on this runtime and confirms ordinary input and synthetic ends
do not release a guarded view. Host Undo/Redo also honor the guard; a
non-composing native keydown can reach the document even when the editor
prevents the default action. With two eligible navigation directions,
neither arrow key can navigate away during the refusal. If focus returns
before the recovery frame, the remount preserves it; if it stays on
another control, recovery leaves it there. Individual reverts triggered
the guarded Undo, unwanted navigation, and lost-focus checks after the
earlier controls passed. In Advanced, the Hangul toggle after
`G, K, S` settled `한` without Enter's newline. The final `compositionend`
was untrusted; the preceding Korean preedit events were trusted and the
exact source, Undo/Redo, correlated Save and Visual return proved the edit.
The original refusal, recovery, tab-switch and Advanced captures were
viewed. The keyboard follow-up verified that delivered Tab and Shift+Tab
reach and retain focus on the stable Advanced button without opening it.
Native Tab after Korean completion passed the same focus check, then
ordinary editing, Undo, and exact Save. The original captured focus ring
and unchanged paragraph were viewed. Removing only the focus transfer
failed `Tab must reach a stable recovery control` after the setup checks
passed. The one authorized final round (`gpt-6.2-sol`, `gpt-6-luna`,
`claude-sonnet-5.5`) cleared the isolated tree `56052a1` without blockers.
Sol and Sonnet noted that the test does not directly exercise composing
or Ctrl/Alt/Meta Tab; those exclusions were reviewed by inspection.
The IME slice was committed separately as `ec0f094`. None of these checks
changes the 1 MiB typing gate or establishes a latency result.

### Hardening: correlate source commit with compositor output

On the IME review candidate, a separate `--profile --location=middle`
run on the unchanged 1,049,279-byte corpus measured a 62.9 ms idle
two-frame p95. The local and whole-document commit markers were 68.7 and
128.8 ms p95; their second post-commit frame measurements were 101.5 and
159.4 ms p95. This ordinary run had no screencast instrumentation.

A separate ten-edit calibration used the same middle source offset
(523,764 UTF-16 code units). It recorded trusted `beforeinput`, the
authoritative source adoption callback, and the first observed Chromium
compositor sample whose caret-excluded text crop matched the edited
reference. It checked the exact edited source, focus and scroll, and
undid each edit back to the same authored source. The original compositor
capture was viewed. The clock joins the renderer epoch clock to the
screencast swap timestamp; it does not prove that the stream delivered every
frame, or measure physical display latency.

| Span | p50 (ms) | p95 (ms) |
|---|---:|---:|
| Beforeinput to exact adoption | 48.5 | 60.8 |
| Exact adoption to observed edited frame | 32.8 | 51.4 |
| Beforeinput to observed edited frame | 85.3 | 112.2 |
| Synchronous tab-strip rebuild inside adoption | 1.6 | 2.1 |

These are paired spans measured during the same ten local edits; their
percentiles are not additive. The calibration does not establish a
production paint clock, but even its exact-source p95 exceeds the 50 ms
budget. The measured tab rebuild alone is not large enough to close this
gap. No changes were made to mirroring, source validation, document
geometry, or the release allowlist.

Two earlier 20-edit local runs hit the 100 s watchdog and were not scored.
A retry on the final keyboard candidate extended only the diagnostic
watchdog to 240 s and completed all planned samples. It verified that the
live stream matched the pre-edit reference and that every timed edit
matched the edited frame, kept focus and scroll, and undid to the exact
starting draft. The three original edited compositor captures were viewed.
The dirty runs started from a draft with an existing interior letter
insertion. The local edit inserted a second letter; the whole path inserted
punctuation at the same caret. All cases used the same dense corpus, target
paragraph and viewport.

| Case | Edits | To exact adoption p50/p95 (ms) | To observed edited frame p50/p95 (ms) | Adoption to observed frame p50/p95 (ms) |
|---|---:|---:|---:|---:|
| Clean draft, local | 20 | 51.5 / 60.8 | 103.2 / 119.0 | 52.5 / 59.2 |
| Dirty draft, local | 20 | 49.9 / 252.6 | 91.5 / 310.1 | 44.6 / 57.5 |
| Dirty draft, whole | 10 | 118.4 / 414.7 | 158.8 / 470.9 | 43.0 / 59.1 |

These are nearest-rank p95s from each run, not pooled results; the
whole-path p95 is that run's maximum. The longer tails were visible before
exact adoption, not confined to the subsequent paint interval. The
measurements do not identify their cause. The clean-path adoption p95
matches the calibration and still exceeds the unchanged 50 ms
`beforeinput`-to-first-accepted-frame budget. Visual stays dev-only.

A separate UI-free Node replay on the dirty midpoint draft alternated
the interior letter and punctuation edits (two warm-up rounds; twelve
scored pairs; exact adoption and Undo checked each time). Local source
submission took 0.6/1.2 ms p50/p95; whole-source submission took
92.3/126.5 ms. Separate calls to the stock Markdown lexer on the same
punctuation candidate took 81.3/95.8 ms. The host opaque-range witness
took 1.1/1.3 ms and never invoked its raw-table parser on this corpus.
This isolates the primary fallback cost on the dense sample; it does not
qualify documents with raw-cell syntax or include renderer or paint work.

The next performance candidate needs a smaller proof of edit locality or
a faster full validator; moving the same full parse to a worker would
not, by itself, reduce the accepted-edit latency to 50 ms. Any later
worker design must reject replies for retired owners or revisions and
leave exact draft, Save and Undo unchanged until validation succeeds.
Even the existing local path needs less renderer work before paint.
Neither switching the measurement to a commit marker nor removing the
hidden source mirror without replacing its readers qualifies the feature.

### Dev-only release readiness

**Canonical dev-only stack.** Rows and commits within each row are in
dependency order. The first Visual commit is `c1cac31`, on parent
`adf9825`; commits through that parent are pre-existing, not part of this
delivery. Do not merge a whole branch into a target missing that unrelated
ancestry without first agreeing how to bring in its prerequisites.

| Branch | Commits in order | Integration role |
|---|---|---|
| `lostinsea-wysiwyg-core-poc-1` | `c1cac31`, `8e1fbe1`, `6886c35`, `8114391` | Exact-source core, local validator, and standalone performance evidence. `6886c35` and `8114391` are diagnostics/documentation, not shipping optimizations. |
| `lostinsea-wysiwyg-poc-2-integration` | `5803c4e`, `821c2d7`, `6208f71`, `55d389e`, `2312b51`, `669309d`, `768560b`, `88a7f9d` | Host ownership, validation, containment, dialog safety, and Save. `669309d` and `88a7f9d` are timing evidence, not product optimizations. |
| same POC 2 branch | `2f5fbf9`, `93aff01`, `3545dbd`, `d68bfeb`, `f03d0be`, `3d24a9f`, `a099440`, `4c01d8c` | Underline and early IME evidence, empty input, contextual toolbar, theme/keyboard, list Backspace, multiline code, and packaging exclusion guard. The guard checks the existing allowlist; it does not enable Visual. |
| same POC 2 branch | `ec0f094c6234e772f5f980a7e4b767a0e170756b` | Independently reviewed fail-closed IME behavior and keyboard escape; parent `4c01d8c`. |
| `lostinsea-wysiwyg-dialog-focus-repair` | `09bf94a0aecb86c0764585ea65e7be57673206ac` | Separate Table/Mermaid focus repair; sole parent `3d24a9f`. Serialized last for the verified combination. |

Use the integration owner's clean disposable worktree and agreed target.
First verify the prerequisite ancestry; on the recorded base `adf9825`,
the POC 1 and POC 2 product line can be fast-forwarded through `ec0f094`.
On a different compatible target, cherry-pick only the listed commits it
does not already contain, in order, and stop on conflicts or unexplained
diffs. Apply only `09bf94a` from the focus branch, not the original staged
focus trial, and keep the two repairs as separate commits. Apply this
documentation separately. The preflight
`git merge-tree --write-tree ec0f094 09bf94a` gives the no-conflict product
tree `6ea548467ac1e336d91e204a50486b49f8f68029`, the exact combination
tested below. This is not a guarantee about another integration target;
rerun the impacted checks after each integration. No merge was performed
in the delivery worktree.

Roll back combined integration by reverting the applied focus repair
first, then IME, then any affected POC 2 slices in reverse order. Remove
POC 2 before its POC 1 foundation if withdrawing the entire experiment.
Use revert commits, not a history rewrite, and keep the packaging guard
and allowlist exclusion in place while any Visual code remains.
Do not roll any scratch probe, generated test runner, mutation archive,
reduced-surface experiment, or staged focus trial into the tracked product.

**Validation matrix.** Native cases used offline Windows Sandbox with
Electron 43.4.1 on tree `6ea548467ac1e336d91e204a50486b49f8f68029`,
unless noted otherwise. `check` below abbreviates
`node_modules\.bin\electron.cmd poc\wysiwyg\markaloo-check.cjs` from the
repository root; the guest used the equivalent staged Electron binary.

| Command or receipt | Verified result and boundary |
|---|---|
| `check --dialog-focus`, `--owners`, `--context-toolbar` | Pointer Table and keyboard Mermaid update only the intended duplicate and return focus to its editor. Each change is one exact Undo step; stale/background completions do not change another owner or steal focus. Original Table and Mermaid captures viewed. |
| `check --composition`, `--advanced-save`, and `check` with no flags | Chromium cancellation/completion and Tab/Shift+Tab recovery; exact mixed-EOL/BOM drafts, Undo/Redo, owner isolation, exact no-op Save, and Save while the Advanced preview is stale. CDP input is not OS IME. |
| `wysiwyg-combined-verify.ps1`: generated `markaloo-os-ime-check.cjs --os-ime --ime-short=complete`, `cancel`, `repeat-owner`, `advanced` | Microsoft Korean IME `0x04120412`: `G,K,S,Enter` followed by trusted Tab; `G,Backspace` cancellation; repeated episodes across owners; Hangul-toggle composition in Advanced with exact Undo, Redo, and Save. Recovery and Advanced originals viewed. US-layout attempts are not evidence. Composing and Ctrl/Alt/Meta Tab are reviewed-only. Shift+Tab was exercised with Chromium composition, not the Korean sequence; other OS IMEs are unqualified. |
| `npm --prefix poc\wysiwyg test`; `npm run test:editor-history` | 29 source/integration and 44 history checks passed, run via their underlying Node entry points in the guest. |
| Local unpublished Windows x64 NSIS build; `$env:PACKAGING_STRICT = '1'; npm run test:packaging` | 569 passed, 0 failed, no skips. Direct archive inspection found no Visual POC paths, ProseMirror or OrderedMap. The packaged renderer matched the staged trial, **not** the combined tree. A clean combined-tree build, strict packaging checks and direct ASAR inspection remain outstanding, as do signing and installed launch. |
| `check --profile --location=middle`; session `wysiwyg-paint-stage.ps1` and `wysiwyg-paint-retry.ps1` | Timestamps and matched compositor frames from the isolated IME candidate, not the combined tree. The 1 MiB gate remains unmet: clean-path exact adoption was 60.8 ms p95; the first observed edited sample was 119.0 ms p95. A compositor sample is not a guaranteed first presented frame. |

Evidence locations are host-local, not release inputs. The combined
`visual-ime-focus-combined-proof.zip` is in Sandbox run
`20261210-212551\out\files`; its `combined-batch.txt` records all 12
successful exits. `combined-korean-positive-control.txt` beside the ZIP
records the active Korean layout and `G,K,S,Enter` composition in a
separate owned control.
Sandbox run `20261210-193917\out\files` holds
`visual-ime-final-proof.zip` (isolated final candidate, including the
keyboard negative control) and `wysiwyg-ime-round3-proof.zip` (earlier
isolated negative controls). This delivery session's `files` directory
holds `wysiwyg-combined-offline.tar` (tracked contents match the exact
proof tree after line-ending normalization), `wysiwyg-combined-runtime.tar`
(runtime overlay), `wysiwyg-combined-verify.ps1`, `wysiwyg-native-ime-probe.cjs`,
`wysiwyg-ime-keys.ps1`, `wysiwyg-ime-control.ps1`, and
`wysiwyg-paint-final-proof.zip`.

The strict packaging receipt is `wysiwyg-packaging-strict.log` in the
same session directory. The worktree build used `electron-builder
--win nsis --x64 --publish never`, with `--config.electronDist` pointing
to local Electron 43.4.1, `--config.npmRebuild=false`, and
`--config.win.signAndEditExecutable=false`. The inspected output was
`dist\win-unpacked\resources\app.asar`, SHA-256
`64c51971f530dc393ebc9b7580a3bec6b26f55dc1fbf9bdfdb4738cb69d2818f`.
The strict log is separate from the direct archive check; to reproduce
the latter from the retained worktree artifact, this listing returned
`[]`:

```powershell
node -e "console.log(require('@electron/asar').listPackage(process.argv[1]).filter(p => /wysiwyg|prosemirror|orderedmap/i.test(p)))" .\dist\win-unpacked\resources\app.asar
```

**Next release work.** Keep Visual unpackaged and opt-in. First bound the
synchronous validation and rendering cost while preserving exact source,
opaque ranges, owner and revision checks, Save, and Undo. Qualify any
incremental proof or geometry-preserving rendering change against the
same 1 MiB corpus and the original **50 ms p95 from `beforeinput` to the
first frame showing the accepted edit**. Remeasure the actual integrated
tree; do not promote a commit marker or a second animation frame into a
substitute endpoint. Reader/TOC parity and broader input/accessibility
coverage remain UX follow-ups; production vendoring/notices and
fresh signed and installed artifact verification remain separate gates.

### Visual stress fixture: localized paragraph projection (unqualified)

**Input.** The offline Windows Sandbox reused the read-only, guest-exported
`wysiwyg-stress-baseline.md` from the session files: 526,366 bytes, SHA-256
`ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300`.
The comparison ran with Electron 43.4.1 on `991bdbf` and the uncommitted R2
projection candidate. It used a separate guest process, file and user profile,
not the manual demo. This fixture does not replace the 1 MiB release corpus.

**Baseline.** One traced insertion reached the changed DOM at 1,068 ms, the
first animation-frame callback at 6,191 ms, and compositor feedback for that
frame at approximately 6,429 ms. The trace attributed approximately 5.09 s to a
split-pane scroll `flush` callback and 1.03 s to synchronous render dispatch.
Exact source adoption was about 3–5 ms and history push about 0.1–0.5 ms.

**Candidate.** Keep split-pane scroll sync in Advanced, not the rendered-only
surface. For a certified isolated plain-paragraph splice, patch the same live
text node only after exact source adoption and the shared Undo entry. In the
two varied runs, every measured edit matched the expected exact source and
retained the paragraph, table and Mermaid SVG without a full render. Three
paragraphs near the start, middle and end were exercised with letters, spaces
and punctuation; the second run also had 18 trusted Backspaces. It did not
qualify arbitrary Markdown delimiters, IME, bursts, or structural edits.

| Sandbox workload | Samples | To changed DOM p95 | To edited frame p50 / p95 / max |
|---|---:|---:|---:|
| Insertions with varied timing | 36 | 14.0 ms | 73.7 / 89.0 / 89.1 ms |
| Insertions and Backspace with varied timing | 36 | 14.8 ms | 72.9 / 88.9 / 89.1 ms |
| Paint-only control: same paragraphs, no source transaction | 36 | 0.8 ms | 74.0 / 88.8 / 89.2 ms |

DOM p95 excludes the first sample in each series; presentation statistics
include all 36. Chromium traces join the changed viewer paint to its main-frame
draw, submitted surface ID, Viz aggregation and presentation feedback. All
36 frames were matched in each series. The earlier, fixed-timing run joined
29 of 30 frames (88.95 ms p95 for matched frames only); the trace stopped
before the final frame's feedback. No animation-frame callback is counted as
presentation. The retained harness, decoder and decoded summaries are in
the session files; original traces are in Sandbox run `20261211-144821`.

**Open gates.** The candidate removed the seconds-long stall in these measured
paragraph edits, but did not meet 50 ms p95 on this guest. Even the color-only
control, with no source edit, missed that threshold. Repeat on an approved
Windows Sandbox setup where the same control can meet the target before using
it to qualify editor latency; do not lower or substitute the endpoint. Code
Apply still performs a full render and replaces existing Mermaid SVGs: two
visible conversions reached the first animation-frame callback at about
0.94–1.04 s with the typing trace stopped. In the profiled series, the two
conversions incurred about 471 and 577 ms of layout before the changed DOM;
the exact edited paint was not independently joined to presentation in those
traces. A separate long conversion near EOF failed the viewport witness. The
candidate is not reviewed or ready to hand back; broader ownership, Undo/Redo,
Save, exact-EOL, IME and contextual command qualification remain open.

**Code Apply follow-up (R3).** An accepted one-block plain-paragraph conversion
or writable fence relabel can replace its single mapped root using the existing
sanitizer, Prism and Copy decoration. All other shapes keep the normal render
fallback. The scroller reveals the restored caret line only when needed. Under
the same traced Sandbox method, three conversions and one relabel reached the
changed DOM in 75.4–100.4 ms and the first animation-frame callback in
82.2–107.3 ms. None advanced the document render generation or replaced an
unchanged table or Mermaid SVG. The same near-EOF action that had drawn the
caret below the viewport on R2 kept it visible on R3. Exact source was checked
after each command and after relabel Undo and Redo. These figures are not
presented-frame percentiles and do not close the typing gate.

On the same candidate, a combined run passed 36 insertions and Backspaces
before the Code cases, with 14.8 ms changed-DOM p95 and 55.7 ms presented-frame
p95 (36/36 frame joins). A repeat paint-only control measured 88.1 ms
presented-frame p95 (36/36 joins); the same guest still does not qualify the
display path. The forced offscreen EOF probe started with the target outside
the editor viewport. The restored caret reached y=737.9 in the 755 px viewport;
removing just the localized reveal left it at y=1305.9. The other two cases
remained visible, and every case retained exact source, all tables and all
diagrams without a whole-document render. Both the normal EOF and the forced
offscreen screenshots were viewed. The existing contextual Code, Image and
Table cases and rendered acceptance/context suites passed. This guest only
has the `en-US` input profile; the Korean native IME suite was not rerun here.

**Review corrections (R4).** Before adopting a Code change, compare the
full renderer's prepared Mermaid matches at their exact source positions.
This rejects a new fence that would complete an earlier unmatched Mermaid
opener, even if the local fenced block would parse correctly. Also reveal the
caret inside the code block's horizontal scroller, without moving unrelated
content. Native Sandbox runs exercised the Mermaid rejection and the caret at
offset 1,800 in an unwrapped fence near EOF, including a relabel plus exact
Undo/Redo. Across the two focused four-command stress runs, changed-DOM
latency remained below 100 ms and first rAF below 106 ms, with no full
render or changed table/diagram identities. Both R4 captures were inspected.
Removing the Mermaid equivalence veto or horizontal reveal independently
failed only the corresponding native assertion; the runtime files were
restored and their hashes verified. The focused Code, Image, Table, rendered
acceptance, and rendered context suites passed against the restored runtime.

The final combined R4 run used the same 526,366-byte fixture. All 36 typing
samples retained exact source, the edited paragraph, all tables and all
Mermaid SVGs without a full render: 17.2 ms changed-DOM p95 and 88.449 ms
presented p95 with all 36 frame joins. The four localized Code commands in
that run measured 96.8 ms median and 145.9 ms maximum to changed DOM, and
106.3 ms median and 155.0 ms maximum to first rAF. Those are not Code
presentation measurements. The 50 ms typing gate remains unmet.

**Zoom correction (R5).** In the second review round, `gpt-6.2-sol` (high)
found that the caret rectangle and the `PRE` client bounds mixed viewport
pixels and local CSS pixels. `gpt-6-luna` and `claude-sonnet-5.5` reported no
blockers. R5 converts both the viewer and `PRE` scrollports and scroll deltas
using their own effective CSS zoom. The native regression uses the app's 50%
zoom, opens the language picker and applies a relabel at a deliberately
clipped caret. On R4, the source and caret offset were correct, but the
caret was at x=972.89 past the visible right edge x=948, with `scrollLeft=0`.
R5 put the same offset inside the visible `PRE`; exact source and both Undo
steps passed, and the original capture was inspected.

The five focused native cases passed again on R5. On the exact stress fixture
at 100% zoom, the horizontal-offset and forced-offscreen EOF cases passed:
the caret was visible, relabel Undo/Redo was exact, and no document render
or table/diagram replacement occurred. Code reached changed DOM in at most
95.6 ms and first rAF in at most 105.8 ms across these two focused runs.

The third correction review cleared with no blockers from fresh
`gpt-6.2-sol` (high), `gpt-6-luna`, and `claude-sonnet-5.5` reviewers.
The host run of `test:rendered-table-code` is not native evidence: the
script starts its own Electron child. The subsequent Windows Sandbox run
passed all 31 checks. The control and editor endpoint still need
qualification on an approved alternate Windows Sandbox display path.

**Display qualification and Visual toolbar.** An offline vGPU-disabled guest
with only Microsoft Remote Display Adapter at 32 Hz joined all 36 unchanged
paint-only samples: 63.303 ms presented p95 and 1.0 ms changed-DOM p95. It did
not qualify the 50 ms presentation endpoint, so no editor measurement was
taken there. The user accepted continuing functional work despite this
limitation, not shipping or reporting the target as met.

The dev-only toolbar removes the nonfunctional Underline button, centers its
icon groups, and shows separators only within a row. The real Style and Code
select pickers take the app palette before their first open frame; their
horizontal arrow keys no longer reach file-history navigation. The final
native Sandbox toolbar, contextual Code and Image, rendered acceptance, and
default suites passed. Individually reverting centering, picker palette,
row-start separator suppression, or picker arrow handling failed the
corresponding native assertion; the runtime files were restored and their
hashes matched the checkout. The light/dark picker, wrapped toolbar, and
stress EOF capture originals were viewed. Independent correction review
cleared with `gpt-6.2-sol` (high), `gpt-6-luna`, and `claude-sonnet-5.5`.

The combined 36-edit toolbar run on the 526,366-byte fixture reached
14.8 ms changed-DOM p95 and 86.859 ms actual presented p95. A final
12-edit repeat after the separator and keyboard corrections joined every
typing presentation: 14.1 ms changed-DOM p95 and 89.010 ms actual
presented p95. Code Apply reached changed DOM in at most 101.7 ms and
its first rAF in at most 109.1 ms; its trace did not yield a verified
edited-viewer paint, so no Code presentation value is reported.
The source and untouched tables/diagrams remained exact with no full render
in these measured paths. Neither run qualifies the 50 ms typing target.

**Partial multi-paragraph selection baseline.** The short mixed-EOL and
526,366-byte canonical fixtures both accepted trusted forward/backward
interior mouse drags and exact Bold, bullet, and numbered results. Selection
direction and endpoints survived formatting, and each command was one
exact Undo. Reverting only the partial-list command produced the old
whole-paragraph wrap and failed the bullet assertion while the mark and
Undo controls still passed. The unmutated guest module was restored and
hash-verified, and the same check passed again.

Before local projection, canonical traced Bold, bullet, and numbered
commands took 924.2, 993.1, and 1125.4 ms to changed DOM. First rAF was
950.5, 1018.6, and 1154.0 ms. Each dispatched one document render and
retained only five of the eleven mounted table and Mermaid SVG nodes; the
vertical viewport remained at 317 px. There were no verified edited-viewer
paint joins, so no presentation latency is reported for that baseline.

The independent partial-selection reviews found two source fidelity
problems in later edits (literal edge spaces were normalized during
formatting and joins) and quadratic regex work for large edge runs.
The corrections preserve raw edge spellings and use direct edge scans.
Host source-only append medians after 10k, 20k, and 40k trailing spaces
were 1.06, 0.85, and 1.54 ms after the correction. These are not native
keystroke measurements.

**Local range projection.** Following source validation, Markaloo stages
only the selected paragraphs and their replacement paragraphs or flat list
using the normal Markdown renderer and sanitizer. It patches only the
verified mounted siblings and rebinds their directional selection. A
projection refusal renders the already-admitted draft once; it never
replays the command.

On the canonical 526,366-byte fixture in the offline Windows Sandbox,
the final Bold, bullet and numbered runs each used zero full renders,
retained all 11 tables and Mermaid SVGs, all four image/object nodes and
all 27 headings and TOC rows, and kept scrollTop at 317 px. Exact source,
selection direction and one-step Undo/Redo passed on the short mixed-EOL
fixture and the canonical fixture. Three traced commands, one per action:

| Action | Changed DOM (ms) | First rAF (ms) | Verified presentation (ms) |
|---|---:|---:|---:|
| Bold | 67.7 | 70.2 | 96.607 |
| Bullet | 49.5 | 60.1 | 133.170 |
| Numbered | 43.3 | 51.7 | 106.471 |

All three presentations joined. These are individual command samples,
not a typing p95 or a pass against the 50 ms typing-presentation target.
Disabling only the projection still applied the exact Bold source and
selection but failed the zero-render assertion (one render); restoring
the renderer reproduced its original hash. Short bullet and canonical
numbered screenshots were inspected. Raw traces, metrics and originals
are recorded in the session's pre-handoff acceptance checklist.

The R3 source correction verifies that a cross-paragraph join keeps the exact
retained source bytes in the final inline mark context. It can keep one
continuous bold span through the seam, but must refuse a join if preserving
an untouched entity would make the result read-only on reopening.
The targeted follow-up covers entities inside bold markup, retained suffixes
that begin with punctuation, and typed joins whose result matches an
original paragraph. Each regression failed against the frozen R3 candidate.

The final punctuation correction distinguishes a retained prefix inside a
join from the same fragment serialized as a standalone paragraph. The prior
guard rejected literal `#`, `##`, `-`, `+`, `1.`, and `1)` prefixes before a
marked space entity; all six regressions failed on the frozen source and
pass with the correction. A retained backslash still cannot be discarded.
In Windows Sandbox, the prior source passed the adjacent selection and
same-text join controls but rejected the exact `#**Right&#32;**` join.
The corrected run verified the caret, Undo/Redo, and real Save; the
punctuation, short bullet, and canonical numbered originals were inspected.
Independent reviews with `gpt-6.2-sol` (high), `gpt-6-luna`, and
`claude-sonnet-5.5` found no blockers for this correction.

The corrected canonical replay reached changed DOM in 50.1/36.5/38.0 ms,
first rAF in 52.4/43.7/45.5 ms, and verified presentation in
85.721/108.167/109.829 ms (Bold/bullet/numbered, 3/3 joined). All preserved
the same DOM identities and scroll position above with zero full renders.
Evidence: offline Sandbox run `20261211-173634`, `visual-prose-r5-canonical`
trace and metrics, `visual-prose-r5-punctuation-join.png`, and session
`visual-prose-r5-sha256.txt`. This is not a typing-presentation qualification.

The same 526,366-byte fixture also exercised applying and removing inline
code with the shared Code button, using a trusted reverse drag into the first
of two identical paragraphs. The R3 replay reached changed DOM in 22.9/22.5 ms,
first rAF in 25.4/24.7 ms, and attributable presentation in 46.790/45.105 ms
(both trace joins verified). Each operation kept scroll at 317 px with zero
full renders and retained all 11 table/diagram nodes, 4 images/objects, and
27 headings and TOC rows. The short mixed-EOL fixture and canonical fixture
both retained the exact reverse selection through Undo and Redo. Disabling
only the inline projection left exact Apply intact but failed the render
count assertion. A separate native revert let ordinary typing grow an inline
delimiter and reinterpret neighboring Mermaid source; the intact guard kept
both source paragraphs unchanged. The short and canonical originals and
the light and dark fenced-code dialogs were inspected.

Evidence: offline Windows Sandbox run `20261211-190259`, `visual-inline-r3-canonical`
trace and metrics, `visual-inline-r3-short`, `visual-inline-r3-context.log`,
`visual-inline-viewport-negative.err`, and `visual-inline-r2-veto-negative.err`;
session `visual-inline-r3-presentation.json`.
These are command samples, not a typing p95 or a full handoff qualification.

The final Code boundary replay preserved inline formatting when native text
input replaced a selection through the right edge, kept collapsed typing at
that edge outside the span, and unwrapped literal opening punctuation and
overlapping URL/email triggers without changing their meaning. Replacing a
selection that crosses two code spans inserts prose and preserves both surviving
fragments. Unwrapping a span that adjoins a URL suffix uses the full paragraph
to choose its literal spelling, but refuses if that would change outside
bytes. Matching active autolink triggers one at a time leaves unselected npm
scope paths untouched; a scanned-character budget permits nested redirect links
without unbounded retries. Disabling the replacement mark rule lost the final
selected character's code formatting while the ordinary Code command control
still passed; the prior revision also failed source seams and two-span replacement.

On the canonical fixture, Apply/remove reached changed DOM in 26.1/34.7 ms,
first rAF in 28.8/37.2 ms, and attributable presentation in 46.671/69.601 ms.
Both edits retained the same viewport and unaffected nodes with zero full
renders. Evidence is under `visual-inline-final-budget-*-proof` in Sandbox run
`20261211-190259`; the session retains `visual-inline-final-budget-presentation.json`,
`visual-inline-final-budget-sha256.txt`, and `visual-inline-seams-source-negative.tap`.

The canonical contextual media baseline at `2208015` exercises trusted
Table Update and Mermaid Ctrl+Enter against the second of two identical
rendered blocks. Both actions changed only the exact target and passed
Cancel, exact Undo/Redo, focus recovery, and unchanged on-disk fixture
checks. Table opened at a viewport offset of 253.906 px and settled at
the newer submission offset of 157.906 px. Invalid Mermaid input left
the draft and history unchanged.

| Action | Changed DOM | First rAF | Full renders | Untouched diagrams retained |
|---|---:|---:|---:|---:|
| Table Update | 1177.5 ms | 1217.9 ms | 1 | 0/6 |
| Mermaid Update | 1182.2 ms | 1214.1 ms | 1 | 0/5 |

These are individual samples, not percentiles. Neither trace joins an
edited-viewer paint to presentation. Both runs retained the unrelated table,
image, heading and TOC nodes, but the SVG replacement and command delay
block handoff. Evidence: offline Windows Sandbox run `20261211-190259`,
`visual-canonical-media-r1` logs, raw traces, metrics and originals;
session `visual-canonical-media-r1-sha256.txt` and
`visual-canonical-{table,mermaid}-r1-decoded.json`. The updated views
and settled Mermaid dialog were inspected. The captures labeled Table
Cancel-dialog and Mermaid error did not show those surfaces and do not
qualify their appearance.

The bounded R6 path replaces only the mapped Table or Mermaid target.
On the same fixture in the offline vGPU Windows Sandbox (Electron 43.4.1,
Chromium 150.0.7871.224, Windows build 26100), the trusted replay measured:

| Action | Changed DOM | First rAF | Full renders | Untouched diagrams retained |
|---|---:|---:|---:|---:|
| Table Update | 296.9 ms | 321.8 ms | 0 | 6/6 |
| Mermaid Update | 401.7 ms | 406.1 ms | 0 | 5/5 |
| Mermaid wide fence to Gantt, canonical LF | 252.9 ms | 257.7 ms | 0 | 5/5 |
| Mermaid wide fence to Gantt, one CRLF fence | 273.0 ms | 277.8 ms | 0 | 5/5 |

These are individual command samples. All retained the unrelated tables and
images, 27 headings and 27 TOC rows. Exact target source, Cancel, Undo/Redo
and on-disk fixture preservation passed. Table settled at the latest
submission offset (157.906 px, rather than its opening offset 253.906 px).
Both Gantt runs settled at the latest submission offset (334.438 px, rather
than 358.438 px); each new SVG's viewBox width was 386, matching a genuinely
fresh uncached full render rather than the previous breakout width. The
CRLF run used a separate 526,482-byte derivative with only the target fence's
line endings converted; it kept the authored CRLF bytes and matched the live
LF cache key.

The normal updated Table and Mermaid views and both updated Gantt originals
were inspected. The normal-path traces still provide no attributable viewer
paint join; neither first rAF nor a post-update screenshot measures
presentation. Restoring whole-document redraw, stale viewport renewal,
unprepared Mermaid emoji, a raw CRLF cache key, or the previous breakout
width failed the corresponding guest-only controls. R731 and R732 each
failed only their intended assertion with green controls and restored bytes.
Independent final runtime reviews (`gpt-6.2-sol` high, `gpt-6-luna`, and
`claude-sonnet-5.5`) cleared the bounded candidate.

Evidence: offline Windows Sandbox run `20261211-190259`, exports
`visual-context-projection-r6`, `visual-context-geometry-r6-{canonical,crlf}`,
`visual-context-short-r6`, `visual-context-short-r6-originals`,
`visual-context-r6-proof`, and `visual-context-r6-mermaid-{green,R731,R732}`;
the session's native command log records the pinned diagnostic and fixture.
This closes the bounded Table/Mermaid redraw check, not the pre-handoff
matrix or the 50 ms typing-presentation gate.

The canonical Image Apply baseline still reached changed DOM in 1437.5 ms
and first rAF in 1467.4 ms, with one full render and none of the six
unaffected diagram SVGs retained. Exact source and history alone did not
catch the redraw. The bounded Apply and Remove paths reuse the viewer
sanitizer and the image zoom decorator and replace or remove just the
mounted image paragraph. Unsupported local projection falls back on the
already admitted source, with no second history step.

| Action | Changed DOM | First rAF | Full renders | Untouched diagrams retained |
|---|---:|---:|---:|---:|
| Image Apply, controlled picker R8 | 129.4 ms | 142.8 ms | 0 | 6/6 |
| Image Remove, controlled picker R8 | 116.5 ms | 122.7 ms | 0 | 6/6 |
| Image Apply, real Windows picker R4 | 150.3 ms | 168.7 ms | 0 | 6/6 |
| Image Remove, real Windows picker R4 | 115.4 ms | 121.0 ms | 0 | 6/6 |

These are individual Windows Sandbox samples on the same canonical bytes.
Both paths kept the other three images, five tables, 27 heading nodes and
27 TOC rows. Apply kept 145.094 px at the newer submission offset rather
than the 225.094 px opening offset. Remove kept the following heading at
145.281 px as the document shortened, and kept the focused gap visible
when the removed image filled the viewport. The real chooser's Cancel and
Open left the draft unchanged until Apply. The exact duplicate target,
path/title/alt, zoom control, Undo/Redo, and untouched disk fixture were
verified. The local-render negative still applied the exact source but
requested a full render; the tall-image negative preserved exact source
but left the focused gap offscreen.

R4 controlled Apply/Remove traces did not join the edited viewer to a
presented frame. The visual evidence shows the updated image and visible
gap, not presentation timing. The pending-image controls also verify that
fallback binds the newly rendered image, and that newer focus or viewport
input, including Tab during fallback redraw, invalidates a delayed restore.
With Mermaid deliberately held pending, trusted Tab or pointer input kept
focus on the intended link. With a collapsed section, Tab skipped the hidden
link, and the fresh Gantt rendered at the same width as the visible control.
That agreement also held after a window resize during the pending render.
The R9 raw HTML width probe kept a fixed 400 px Gantt at the correct
366 px viewBox, but resolved percentages against the wrong containing
block. R10 measures raw HTML in its real containing block and ignores
the previous SVG's generated breakout width during that measurement.
The nested `width: 100%` Gantt went from 634 to 394 px and the ordinary
fence from 786 to 546 px; both collapsed viewBoxes matched newly drawn
expanded controls. The fixed diagram remained at 366 px, and the
collapsed-Tab control still passed. R9 reproduces the nested failure;
disabling only R9's constraint probe reproduces 126 px for the fixed case.
R11 adds the capped-column case: a raw `50vw` Gantt went from 558 to
438 px and matched its expanded control while the viewer width stayed
fixed. R10 reproduced the stale width.
On the earlier revisions, late wrapping dropped focus, the pending Image
restore reclaimed pointer focus, and Tab reached the temporarily exposed
link. Holding only the old Gantt width reproduced the geometry failure.
An Undo after each corrected fallback restored the exact source.

Canonical Insert's original fallback took 1427.1 ms to changed DOM
(1455.9 ms first rAF), recreated all six SVGs in one full redraw, and
left the focused image below the viewport after jumping to the top. A
second baseline with explicit newer viewport intent preserved that
viewport and the exact source/history, but still took 1556.4 ms to changed
DOM (1600.0 ms first rAF) and recreated all six SVGs.

Bounded Insert stages only the new image paragraph. It proves the exact
source splice and the mounted neighbors before inserting; an unmapped
opaque seam still redraws once from the already-admitted draft.

| Canonical Insert, controlled picker | Changed DOM | First rAF | Full renders | Untouched SVGs retained |
|---|---:|---:|---:|---:|
| Insertion visible at Apply | 128.7 ms | 144.7 ms | 0 | 6/6 |
| Newer viewport at the middle checkpoint | 129.4 ms | 138.8 ms | 0 | 6/6 |
| Nearby insertion below the fold | 129.8 ms | 138.6 ms | 0 | 6/6 |

These are individual Windows Sandbox samples on disposable copies of the
526,366-byte canonical file. All three kept five tables, four other images,
27 headings and 27 TOC rows; exact Save, Undo, Redo and Advanced round trips
passed. The visible anchor stayed at 144.609 px. At the middle checkpoint
the scroll position compensated for 559 px of inserted height, keeping
the anchor within 0.391 px and the new image offscreen. Near the fold, the
focused image was visibly revealed. All three originals were inspected;
none of the traces joined an edited-viewer Paint, so there is no measured
presentation result. Short prose, heading, Table/Mermaid and EOF seams
projected locally; the opaque seam took the expected fallback. Removing
only the Insert projection, the latest-viewport descriptor or the reveal
step reproduced the corresponding failure in separate guest runs. Two
short controls passed: a tall paragraph's visible start no longer
authorizes a scroll to its offscreen end, and an uncached Mermaid fallback
does not reclaim focus after a trusted wheel gesture. Both failed on the
earlier candidate despite admitting the exact splice. A separate leading
HTML fixture proved that a visible mapped block across opaque source cannot
authorize a jump to the beginning. The prior candidate still jumped after
the exact splice; the corrected fallback preserves the visible anchor. A
trusted Page Down from the focused Image toolbar button also preserves the
newer scroll and focus while Mermaid is pending. On the prior revision,
the same accepted splice reclaimed focus when that redraw finished.
Fresh `gpt-6.2-sol` (high), `gpt-6-luna`, and `claude-sonnet-5.5` reviews
cleared the corrected candidate.

Evidence in Sandbox run
`20261211-190259`: `visual-image-r8-final`, `visual-image-r7-calibrated`, `visual-image-r7-focus`,
`visual-image-r6-focus-negatives`, `visual-image-r9-fixed-negative`,
`visual-image-r9-canonical`, `visual-image-r10-nested-negative`,
`visual-image-r11-resize`, `visual-image-r11-viewport-negative`, `visual-canonical-image-insert-r6-*`,
`visual-image-insert-probe-baseline-r2-metrics.json`, `visual-image-insert-projection-r7`,
`visual-image-insert-proofs`, `visual-image-insert-r5-old`, `visual-image-insert-r6-old`,
`visual-image-insert-r7-old`,
`visual-canonical-navigation-r3-fallback-tab-before`,
`visual-canonical-image-real-picker-owned-r4`,
`visual-image-projection-negative-r4`, and
`visual-canonical-image-tall-negative-r4`; the session command log records
the fixture, raw traces, originals, and the isolated load controls.

### Visual heading typing and composition near EOF

On the 526,366-byte canonical document, TOC navigation and the trusted End
key both left the caret visible at scrollTop 131817. Typing one letter
admitted the correct Markdown, but the old redraw moved scrollTop to 131453
and left the focused caret below the viewport. The same heading's plain ATX
edits now keep its mounted text node, ID and TOC row. Ordinary typing,
Backspace and partial selection replacement use no full viewer renders; an
uncertified spelling or boundary still takes whole-source validation and
the normal redraw. Short duplicate headings with terminal LF and CRLF
also retain their viewport at 100% and 50% zoom.

The canonical replay exercised eight headings beside prose, tables,
Mermaid, lists, images, opaque markup and code. At EOF, typing and
Backspace held scrollTop at 131817 at 100% and 56313 at 50%; exact source
and keyboard Undo/Redo passed. Browser-delivered Korean preedit changed
no source. The old repair moved the same heading from 534.72 px below the
viewport top to 911.72 px. The corrected repair kept the heading at
534.72 px (623.44 px at 50%) and left focus on Advanced when Tab was used
to finish the guarded episode. IME repair still requires one redraw;
the ordinary typing result does not imply a measured paint time.

Windows Sandbox run `20261211-190259` contains `visual-eof-heading-stage-6cdded2`,
`visual-heading-caret-r6-direct`, `visual-heading-caret-r7`, and the integrated
`visual-heading-integrated-r10` replay; the corresponding wrapped layout
cases are in `visual-heading-layout-r10`. The positive EOF caret and IME
originals at both zoom levels and the old offscreen result were inspected.
The source-level handoff replay also checks that trusted Page Down,
pointer, Space, and wheel input retire an unanchored repair's pending
caret rather than letting it steal focus.

On the final EOF product revision `6b8a218`, a new paired canonical run
joined all 36 edited and 36 paint-only control samples to Chromium's
presentation reporter. Edited/control p95 was 17.8/1.1 ms to changed DOM,
27.8/27.8 ms to first rAF and 88.312/88.548 ms to presentation. The
edited arm used six trusted inserts and six Backspaces per position
(start, middle and end), with no full viewer renders and all guarded
identities retained. The control also exceeds the 50 ms production
threshold; the run does not qualify that gate.

The same revision's integrated canonical selection and media traces
reported the following single-operation timings. A missing presentation
means the captured trace lacked an attributable viewer Paint, not that
the operation did not become visible. Every command below used zero
full viewer renders and retained all expected unrelated media, headings
and TOC rows.

| Canonical command | Changed DOM (ms) | First rAF (ms) | Presentation (ms) |
|---|---:|---:|---:|
| Bold | 57.5 | 59.8 | 86.798 |
| Bullet list | 38.2 | 45.7 | 107.667 |
| Numbered list | 40.7 | 49.4 | 109.279 |
| Inline Code Apply / Remove | 18.5 / 22.1 | 20.6 / 24.1 | 57.687 / 50.030 |
| Table Update | 193.7 | 207.4 | Not attributed |
| Mermaid Update | 279.6 | 284.2 | Not attributed |
| Image Apply / Remove / Insert | 125.4 / 117.2 / 127.2 | 139.0 / 123.1 / 144.1 | Not attributed |

Use the `visual-typing-6b8a218` and `visual-heading-integrated-r10` exports
from Sandbox run `20261211-190259` for raw traces and originals. The
session's `visual-pre-handoff-acceptance.md` indexes exact commands,
SHA-256 receipts, per-position measurements and the inspection limits.

### Visual held selection across editable paragraphs

On the same 526,366-byte fixture in offline Windows Sandbox (Electron 43.4.1),
36 trusted cross-paragraph moves were interleaved with 36 native same-paragraph
moves. Cross-paragraph p95 was 29.8 ms to the highlight registry write and
30.7 ms to first rAF; the native control reached first rAF in 30.6 ms.
All moves in both arms joined a viewer Paint issued before mouseup to a
presented Chromium compositor frame: cross-paragraph/native p95
was 59.558/59.200 ms. That is above 50 ms in both arms; it does not qualify
the production presentation gate. Exact source and all 15 media nodes
were retained without a full render.

Short and canonical native runs passed, including reversal and exact
directional release; the canonical originals were inspected. Removing the
pointer position captured on mouse-down made only the press-then-scroll case
land in the original duplicate paragraph. The crossed and within-paragraph
scroll controls still passed. Logs, screenshots, timing samples and trace are
in `visual-feedback-r4` from Sandbox run `20261212-005307`.

### Visual Style keeps the active block in view

A trusted H3 click in the canonical 526,366-byte document moved the active
block by 369.6 px and lost caret focus on the old path. The local Style
path now retains unrelated media, headings and TOC rows and updates the
affected fold hierarchy without a full viewer render. After Chromium's
native picker returns focus to its select, the editor restores the caret
only if the source, focus and viewport still belong to that transaction.
Formatted text that cannot use the local path retains its caret through
the normal redraw.

The isolated Style snapshot passed the short and canonical `--style-anchor`
replays at 100% and 50% zoom (active block within 2 px of its prior viewport
offset), and `--style-edgecases` covered closed folds, formatted fallback
and a backward selection. The canonical originals were inspected. The
pre-fix control lost the active caret despite the exact H3 change. See
`visual-feedback-r11` in offline Sandbox run `20261212-005307` for the
isolated replay and originals.

An earlier combined-candidate profile reached changed DOM in approximately
18–21 ms and first rAF in approximately 28 ms, versus roughly 396–550 ms
to changed DOM on the old path. This was not a repeated paired measurement
of the isolated snapshot and does not qualify the 50 ms presentation gate.

### Visual formatting in a selected table cell

The 526,366-byte canonical fixture exercised Bold, Italic, Inline Code,
bulleted and numbered lists on the second of two identical tables. The
bounded path updates the selected cell without rerendering the document.
The paired replay (`visual-feedback-r22-table-paired-control`, offline
Sandbox run `20261212-005307`, Electron 43.4.1) joined every edit and
same-cell color-only control to the first attributable presented frame.
There were eight samples for each command in each arm.

| Command | Changed DOM p95 (ms) | First rAF p95 (ms) | Presented p95 (ms) | Control presented p95 (ms) |
| --- | ---: | ---: | ---: | ---: |
| Bold | 45.5 | 47.2 | 91.654 | 57.859 |
| Italic | 40.4 | 41.9 | 60.797 | 57.939 |
| Inline Code | 38.5 | 40.1 | 60.627 | 58.035 |
| Bulleted list | 41.7 | 49.1 | 122.739 | 58.060 |
| Numbered list | 42.1 | 49.3 | 122.892 | 57.995 |

These timings precede the final contextual caret and reference-cache fixes.
Changed DOM and first rAF met 50 ms in this replay; presentation did not.
Both list medians were about 122 ms, so the roughly 58 ms display floor
does not explain away the list cost. Earlier traces showed a list edit
repainting an unrelated 24,069 px table. A Visual-only `contain: paint`
experiment initially looked promising but did not repeat: on the same
functional snapshot as R22, R20 still measured 122.449/122.513 ms list
presentation p95. R17 timed out and is not a result; its override was
explicitly restored. No containment ships with the functional slice.

The final short, canonical and edge replays are in
`visual-feedback-r28-table-functional`. They cover exact cell source and
history, cross-cell refusal, stale and duplicate context, and retention of
the selected row, media, headings and TOC. The edge replay also exercises
reference links and a neighboring emoji after prose, Style and Image edits,
and preserves a backward selection that includes an authored line break.
The inspected originals show the selected list text, disabled toolbar,
structural Table dialog, fully visible Image dialog and focused Text gap.
`visual-feedback-r25-table-negatives` and
`visual-feedback-r29-table-edge-negatives` retain the isolated revert results:
each required its named failure and an independently passing witness.

### Visual formatting inside one prose paragraph

The two canonical R34 seeded replays hit the last duplicate paragraph under
End checkpoint. Bullet and Bold each changed the intended source and added
one history entry, but both bypassed the paragraph-range projection. The full
render moved the target about 364 px below its previous position and out of
view. R35 reproduced the defect in offline Windows Sandbox: changed DOM took
855.4 ms for Bullet and 840.3 ms for Bold (one sample each).

The same-paragraph commands now use the existing bounded projection when it
can prove the replacement. In R36, seeds `12345` and `7193` each exercised
15 commands on both a short fixture and the unchanged 526,366-byte stress
document. All 30 canonical edits retained a focused, visible target without
a full render. The largest canonical sample was 41.5 ms to changed DOM and
43.9 ms to first rAF (Bullet; two samples per command, not a qualification
p95). List formatting added a 13 px line-box offset without moving the
viewport. No presentation claim follows from these measurements.

R37 checked the final duplicate at exact source offsets for Bold, Italic and
both lists. All four retained selection direction, viewport, media and TOC
identity and had one exact keyboard Undo. All four original captures were
viewed. R37 also checked that a local prose mark leaves the source-reference
map available for formatting an unrelated table cell. The R38 negative
controls separately removed the one-paragraph projection and link-map
retention; each failed its named assertion while its preceding exact-edit
witness still passed. The canonical file stayed byte-for-byte unchanged.

R39 paired each trusted command with an out-of-viewer CSS rule changing only
the same paragraph's background. Every edit joined the matching viewer Paint
to its first attributable presented frame. One numbered-list control could
not be joined; its matched-only result is not a complete percentile.

| Command | Changed DOM p95 (ms) | First rAF p95 (ms) | Presented p50 / p95 (ms) | Control presented p50 / p95 (ms) |
| --- | ---: | ---: | ---: | ---: |
| Bold | 50.4 | 53.3 | 63.939 / 150.532 | 57.964 / 149.076 |
| Italic | 40.9 | 43.8 | 58.036 / 58.484 | 57.307 / 58.245 |
| Bulleted list | 39.8 | 42.4 | 57.755 / 58.538 | 57.392 / 89.054 |
| Numbered list | 46.7 | 50.1 | 87.206 / 149.757 | Incomplete (7 of 8) |

There were eight samples per command per arm; with eight samples nearest-rank
p95 is the maximum. Presentation still misses 50 ms. The controls show that
the display floor alone can miss the gate, not that it explains every edit
tail. Trace and raw samples are in `visual-feedback-r39-prose-paired` from
Sandbox run `20261212-005307`. These numbers precede the reference-seam
follow-up and are not a production qualification.

R41 proved that an ambiguous reference title spanning a preprocessed raw
fence falls back to the full projection, which resolves the changed
definition, rather than leaving a stale paragraph and reference map.
A blank-bounded final paragraph followed by one CRLF stays local, preserves
the exact newline, and leaves an unrelated table format available. Each
isolated revert failed the matching assertion after passing its exact-source
witness; the launcher restored and verified the candidate bytes. The same
run checked native keyboard focus, the next input after Italic, and list/code
boundary behavior. See `visual-feedback-r41-reference-seams` for the results;
the original reference and list-seam captures were inspected.

R42 reran the integrated matrix on product revision `81cbb7342c5d`.
All 23 cases finished with no unexpected renderer exception and the
canonical fixture hash stayed unchanged. Both seeds ran on both sizes; the
separate cases included held drag, contextual media, Table, Style, TOC,
theme, IME, Save and owner switching. The isolated canonical held-drag run
passed the post-Redo checkpoint where R40's selection witness had thrown.
That earlier failure remains recorded; the rerun does not diagnose it.
Original captures were inspected for held drag during and after selection,
seeded Bullet and H3, the disabled toolbar and ordered list in a table cell,
and H3 at 50%. See `visual-feedback-r42-integrated-reference-seams`.

R43 reran the paired prose trace on the same product bytes and fixture.
All 32 edits and 32 controls joined the matching Paint to their first
attributable presented frame, with no incomplete control. The original
Italic and numbered-list captures were inspected.

| Command | Changed DOM p95 (ms) | First rAF p95 (ms) | Presented p50 / p95 (ms) | Control presented p50 / p95 (ms) |
| --- | ---: | ---: | ---: | ---: |
| Bold | 48.8 | 51.4 | 60.569 / 150.678 | 58.081 / 147.901 |
| Italic | 40.2 | 42.4 | 57.976 / 58.712 | 57.057 / 58.878 |
| Bulleted list | 38.8 | 41.0 | 57.724 / 58.874 | 57.147 / 89.257 |
| Numbered list | 46.6 | 49.8 | 87.649 / 147.018 | 87.846 / 150.358 |

The 50 ms presentation gate remains open: even paint-only controls miss
it, but that does not establish that display scheduling explains every edit
tail. In round zero, the worst Bold and numbered-list edits painted at
51.5 and 50.8 ms, but did not submit until 120.4 and 117.1 ms. Their
paired controls also waited until 117.9 and 120.4 ms to submit despite
painting at 24.4 and 26.0 ms. This is a prose replay, not a final paired
measurement for tables, drag, or Style. Trace, raw samples and hashes are in
`visual-feedback-r43-prose-paired-final` (Sandbox run `20261212-005307`).

A separate Node 24.14.1 experiment retained the entire Marked 18.0.10
block/definition pass but skipped unrelated inline queues that could not
change the lexer state. On the same canonical paragraph, the candidate
block sequence, reference map, and affected token graph matched stock
Marked for all four commands. The prototype parsed 20 of 4,410 top-level
inline calls; alternating order after two warm-up pairs, 12 measured pairs
per command gave 15.0–16.0 ms stock medians versus 4.6–5.2 ms selective.
That is lexer time only, not a native interaction result. The prototype
depends on the current Marked phase ordering and mutable inline state;
it is not integrated. Whole validation remains the exact-source oracle.

R44 tested the other canonical duplicate locations (first, adjacent,
and middle) and an additional short-fixture seed. All 60 isolated edits
retained visibility and focus with no render-generation change, exact
source and history, and an unchanged canonical file. Inspecting the originals
showed the first ordered list, the adjacent Bold selection, and the middle
H3. The R44 runner did not emit per-edit timings; its results are
functional only. See `visual-feedback-r44-seeded-positions`.

R49 reran those four seeds with trusted input-to-DOM and first-rAF
witnesses. All 60 edits again retained focus and visibility without a
full render. H1 at the two early canonical duplicates reached
150.4–156.9 ms to changed DOM and 177.0–184.1 ms to first rAF, one
sample per location. The middle seed's maxima were 47.8 ms to DOM and
51.8 ms to first rAF. The early H1 cost predates presentation and remains
a separate performance blocker. See `visual-feedback-r49-seeded-positions-timed`.

R48 ran four cumulative mixed-EOL/BOM sessions on the same product bytes.
The seeded runs varied both duplicate indices, dialog Apply/Cancel, theme,
and 50%/100% zoom; they preserved exact source/Undo/Redo through Advanced
and disk Save. Chromium's untrusted IME end did not release the guard.
Trusted Tab settled it without taking focus back, then a pointer action
placed the exact heading caret and subsequent typing changed only that
heading. The inspected originals include the heading, table, and Mermaid.
Two relabels of the second read-only code fence left it offscreen at both
zooms and left focus on the document body despite the correct source.
That viewport defect is separate from the passing fidelity results.
See `visual-feedback-r48-mixed-trusted-reentry`.

R50/R51 replayed the same trusted Code Apply on a BOM/mixed-EOL duplicate,
a homogeneous-EOL control, and the pristine 526,366-byte stress document.
R50 (before the fix) changed the correct label at both mixed-fence zooms,
but performed one full render, focused `BODY`, and moved the target
2,466 CSS viewport pixels at 100% and 1,052 at 50%. Its exact Undo, Redo,
Advanced and disk controls still passed, as did the writable and stress
controls. R51 retained exact `CODE` focus, original body editability, and
unrelated PRE/media/TOC identity at every endpoint. The mixed targets
stayed at their original viewport positions; all relabels avoided a
document redraw. The mixed-fence originals at both zooms were viewed.

| Fence and zoom | Old changed DOM / first rAF (ms) | Bounded relabel changed DOM / first rAF (ms) |
| --- | ---: | ---: |
| Mixed-EOL duplicate, 100% | 40.3 / 42.4 | 15.4 / 26.7 |
| Mixed-EOL duplicate, 50% | 42.7 / 45.6 | 13.9 / 26.1 |
| Homogeneous-EOL duplicate, 100% | 19.6 / 20.7 | 15.0 / 31.0 |
| Stress fence, 100% | 146.6 / 153.1 | 70.3 / 75.5 |
| Stress fence, 50% | 123.7 / 129.8 | 72.0 / 77.6 |

Each cell is one sample, not a percentile or a presented frame. The
ordinary nonempty bare-label path checks only the fenced slice and
rebases the admitted record and protected-span offsets. Other spellings
continue to use whole-source validation. The stress results still miss
50 ms before presentation; no presentation qualification follows from
these measurements. See `visual-feedback-r50-fence-baseline` and
`visual-feedback-r51-fence-candidate`.

R54 uses the focused native suite on the follow-up candidate, after
preserving PRE horizontal scroll and removing duplicate normalization
for the dirty-state check. The shared flat source and textarea still
materialize the candidate. The two native cases use a backward drag in
a horizontally scrolled, read-only duplicate. The viewed originals show
the same selected text in the same viewport at both zooms. R1600 removed
the focus handoff; only the two situated-focus assertions failed. R1601
forced the same exact relabel through a redraw; only the local-projection
assertions failed, proving the redraw fallback still restored directional
selection, both scroll axes, and focus. R1122 continued to detect the
loss of exact mixed-newline spelling at the tab adoption boundary. The
harness restored all mutated source bytes. See
`visual-feedback-r54-fence-reverts`.

R55 passed the contextual Code scenario, render-patch and visual-utils.
R56 replayed all five fence cases before the final selection and dialog
corrections. Canonical 100%/50% reached changed DOM in 69.1/71.3 ms and
first rAF in 74.2/77.3 ms (one native interaction per case, not a
percentile or presented frame). Both retained the exact target and
render generation. See `visual-feedback-r55-fence-final-checks` and
`visual-feedback-r56-fence-pre-r3-replay`.

Independent review found that selecting another read-only fence could
reuse the previous Code target, and an emoji-shortcode redraw could
discard the directional selection. Native R57 verifies exact bound
endpoints and unchanged rendered text; R58 detects each regression
independently. A further review found that temporary focusability was
lost when reopening the picker and pressing Escape. R60 reproduced the
focus loss; R62 passed both Escape and unchanged Apply without source or
history changes and retained all prior checks. The mixed-EOL originals
and the emoji redraw original were inspected. The isolated dismissal
correction cleared fresh `gpt-6.2-sol`, `gpt-6-luna`, and
`claude-sonnet-5.5` review. The final proof run (`R1600` through `R1605`
and `R1122`) detected only each mutation's named failures and verified
that all source bytes were restored. See `visual-feedback-r62-code-picker-fixed`
and `visual-feedback-r64-code-exact-proofs`. None of this qualifies
the 50 ms gate.

The broader Code replay in R65 stopped at the next file open because
the new emoji case left its fixture dirty. R66 undoes both exact
relabels before continuing and passes the contextual Code suite; no
product code changed between those runs.

### Visual early H1: fold layout, not a full render

R59 and R67 reproduced the early-duplicate slowdown on the exact
526,366-byte canonical fixture at 100%. Each position has three trusted
Style-to-H1 runs and three same-position paint-only controls, joined
from viewer Paint through the submitted surface to a presented frame.
The edit replaces the selected duplicate only, leaves render generation
unchanged, keeps unrelated media and TOC row identities, preserves the
viewport and caret, and undoes to the exact input. R71 adds real collapse,
expand and TOC clicks, checks the new fold's ownership, and retains
anchor and scroll geometry receipts.

| R71 position | Edit p95 DOM / first rAF / presented (ms) | Paint-only p95 presented (ms) |
| --- | ---: | ---: |
| First | 176.3 / 204.9 / 273.1 | 85.1 |
| Adjacent | 162.4 / 191.3 / 242.6 | 131.4 |
| Middle | 43.0 / 49.9 / 149.4 | 148.8 |

With three samples per arm, p95 is the maximum, not a production-tail
estimate. TOC work was under 1 ms in R59; source adoption was about
4-5 ms. R69 measured 18/17/11 existing-node moves in 8.5/7.4/1.1 ms
in the first round. The `collapsed` class toggle and heading replacement
were each at most 0.1 ms; reading `::before`'s computed `content` after
the writes cost 139.5/123.1/27.5 ms. The first R67 edit trace shows
39.5 ms to update the layout tree and 93.5 ms in layout, dirtying
12,814 of 13,158 layout objects.

R68 omitted only that computed read in a guest diagnostic. The same
style/layout work ran later in the same event, so first/adjacent p95
changed DOM was still 163.6/157.8 ms versus 166.1/158.8 ms in R67;
presented p95 remained 272.9/242.4 ms versus 273.6/242.3 ms. R72's
fold-wrapper layout containment was rejected before editing: canonical
horizontal scroll extent shrank from 1,254 to 868 px. The overlay was
test-only and no containment or getter removal ships. See the
`visual-feedback-r59-style-stages`, `visual-feedback-r67-style-pseudo-baseline`,
`visual-feedback-r68-style-without-pseudo`, `visual-feedback-r69-style-getter-breakdown`,
`visual-feedback-r71-style-fold-baseline` and `visual-feedback-r72-style-layout-contain`
receipts. The baseline screenshots and containment failure original
were inspected. R73 deferred the pseudo read to rAF and repeated the
R71 fold and TOC checks. The edited geometry ledger matched exactly
(all sampled heading/media rectangles and both scroll extents). But
first/adjacent changed-DOM p95 was 162.4/194.2 ms and presented p95
271.0/302.3 ms. Deferring the getter did not remove the style/layout work
and gave no consistent end-to-end benefit. The guest renderer was
restored and its hash verified after each overlay. See
`visual-feedback-r73-style-deferred-pseudo`. No product optimization
from this experiment ships.

R74 repeats the R71 baseline at 50%. First/adjacent/middle changed-DOM
p95 was 152.5/139.7/49.1 ms; joined presented p95 was
212.3/181.5/87.8 ms versus 56.3/148.9/149.5 ms for the corresponding
paint-only controls. All 18 joins completed, all exact-source, viewport,
fold and TOC checks passed, and all three original captures were
inspected. See `visual-feedback-r74-style-fold-50`. This is a measured
layout cost of the current fold structure, not a universal Chromium
minimum. The next performance design needs fold virtualization or a
different rendering boundary that preserves source authority, fold
behavior and breakout geometry. The 50 ms presentation gate remains open.

### Visual functional replay after the fence fix

R75 ran 31 independent Windows Sandbox cases on the product bytes of
`13392119` (`73112ca` changed only this audit). The launcher verified the
canonical fixture before and after each case and rechecked the hashed
product and harness files at exit. All cases completed with no unexpected
uncaught renderer errors. Focused cases kept the H3 target and caret in
view at 100% and 50%, exercised a closed fold and an inline mark, and kept
main-toolbar formatting on the selected text of the second duplicate
table. Forward and backward held drags reversed the painted range live
and committed the exact selection on release without adopting source or
redrawing. Table edge cases included reference-bearing cells, contextual
Image insertion, and a backward marked selection spanning a line break.

Eight seeded decks each performed 15 edits with exact-source, history,
focus, viewport and render-generation checks. Seeds `12345` and `7193`
ran on both fixtures; `79901`, `10733`, and `92083` targeted the first,
adjacent, and middle canonical duplicates, and `28439` ran on the short
fixture. Four cumulative mixed-EOL/BOM replays (`61399`, `530281`,
`699032`, `699038`) checked duplicate contextual edits, Advanced, and
exact disk Save on disposable copies. The IME replay verifies trusted
Tab exit and pointer re-entry followed by typing, not physical IME input.
Original captures of both H3 zooms, backward held selection, the ordered
list in the second table, seeded H3 and Advanced, and the mixed Mermaid
edit were inspected. See `visual-feedback-r75-post-fence`.

R76 repeated the existing render-patch (370/370) and Visual utilities
selfcheck (156/156) suites in the same guest. The Visual source suites
also passed (100/100). See `visual-feedback-r76-post-fence-existing`.
No product change was needed for these cases. These are functional
receipts, not new attributable-presentation evidence: early H1, table-list
presentation, and the overall 50 ms gate remain unqualified.

### Visual interrupted dialog replay

R87 ran six 18-action offline Windows Sandbox decks (`914203`, `2772181`,
`8179915`, `30711029`, `6632647`, `18077903`) on the R84 Mermaid draft
isolation candidate, before the late-ID correction. A BOM-prefixed file
with mixed CRLF/LF held three duplicate scenes; a second file had an
independent owner. The 108 actions included 83 actual edits, 18 Mermaid
actions with two invalid preview/Apply and valid recovery cycles apiece,
and stale Save refusal and reopen for contextual transactions.
All exact-source, history, disk and
unrelated-media identity checks passed; none of the 108 final actions
incremented render generation. Intentional mode, owner, theme and history
transitions are outside those action-local deltas. No unexpected renderer
errors were reported. Original Mermaid Advanced and owner-recovery screenshots for
`8179915` were inspected.

| Final action | Cases | Max action-to-asserted-settlement (ms) |
| --- | ---: | ---: |
| Fence | 18 | 86.7 |
| Image | 18 | 63.5 |
| IME recovery typing | 18 | 15.2 |
| Mermaid | 18 | 130.2 |
| Bold | 18 | 97.2 |
| Table | 18 | 75.3 |

These are harness timings, not attributed presentation. The held-wheel
check was isolated after R85 stopped five decks on a selection mismatch and
one on missing initial cross-host highlight; R87 provides no wheel credit.
Four R87 Mermaid cancellations ended at BODY. R86 independently reproduced
that result with a trusted Cancel click and unchanged source, history,
dirty state and render generation. The original Cancel and R85 selection
failure captures were inspected. See `visual-feedback-r85-long-recovery`,
`visual-feedback-r86-mermaid-focus` and `visual-feedback-r87-dialog-recovery`.
Host-native reviewer output was excluded.

R88 reproduced a separate race: the real Mermaid draw completed, but its
global cleanup removed a replacement heading published while the scratch
wrapper was live. R89 kept the exact replacement node and its ID, including
after reinsertion at the front of the viewer. The native suite passed
164/164, and `R1606` through `R1611` proved the preview/Apply, host teardown,
ID reservation, late cleanup and generated-slug controls. The rendered
context and owner scenarios also exited cleanly. See
`visual-feedback-r88-mermaid-race-control` and
`visual-feedback-r89-mermaid-race-proof`.

R96 ran the published SVG isolation and flex sizing changes. Mermaid
passed 168/168 and Reading borders 246/246; rendered context and owner
scenarios completed. The original dark sequence preview was inspected:
labels, lifelines and both arrow directions are visible. `R1612` failed
only the published-ID isolation assertion. `R1613` matched the control
at the narrow width but shrank the wider SVG to about 285 px versus
450 px in the same transformed pane; only the sizing assertion failed.
See `visual-feedback-r96-preview-final` and
`r96-boundaries-preview-original.png`. A separate review finding during
this run showed that a lowercase descendant of an in-flight scratch SVG
can still reserve a heading slug; the R96 result does not cover that case.

R102 reproduced the collision with native Mermaid output, not a synthetic
node. The bundled flowchart engine prefixes its node IDs with the draft ID;
sequence lifelines instead expose lowercase IDs such as `actor23`. The test
parks the real draw after the line is connected and before serialization and
teardown. A heading receives the unsuffixed slug when only scratch owns the
ID. It receives `-1` when a durable element of that exact ID is behind the
scratch match, even if the durable element uses the scratch CSS class.
Source, render generation, theme, cache entries and existing SVG identity
stay unchanged. Mermaid still sees the first global match for its own draw;
only the document lookup skips the private scratch subtree.

On renderer `AE62CD71F4F7A5ECEE58CB30D2A463FE33774235EB19DFE11496C40D00061ADA`,
offline Windows Sandbox passed Mermaid 171/171, Reading borders 246/246,
render-patch 370/370, rendered context and owner scenarios. R1611 restored
the scratch slug collision. R1614 kept the slug but lost the durable match
and live heading resolution. R1606 and R1610 also blocked downstream
publication witnesses that require their removed staging route or ordering;
publication isolation and width still proved independently in R1612/R1613.
See `visual-feedback-r102-mermaid-descendant`. The pure Visual source and
integration suites passed 100/100, the Mermaid companion passed 72/72, and
the Reader landmark and history-consumer fixtures passed 499/499 and 69/69.
The separate Reading mode/viewport VM failures were also present on the
unchanged delivery HEAD; they are not credited as passes or introduced by
this slice. No attributable-presentation measurement is established here.

R109 ran the per-stage registry on renderer
`3ACAE996EB8DAEF9EF5DBFFE369E9B2F7FF60AC338AEE2FAA31A8C6F37978636`.
Mermaid passed 176/176, render-patch passed 370/370, and the rendered
context and owner scenarios exited cleanly. Real sequence draws were
parked in both Preview/Apply orders. The older lifeline stayed private
after the other stage attached, and the newer stayed private after the
first stage detached. Closing prevented late Preview publication and
Apply adoption without changing source, history, dirty state, render
generation, theme or SVG cache. R1615 exposed only the older stage;
R1616 exposed only the remaining stage; R1617 republished the closed
preview without adopting source. R1611 and R1614 also proved the slug
and durable-match controls on those bytes.

R110 drove a trusted click on the actual nested TOC row while a native
`actor0` lifeline masked the folded parent. It expanded the parent,
focused the destination and left source and history exact. A Visual
H2-to-H3 edit changed only the marker and retained the heading ID and
mounted TOC row. Replacing only the ancestor lookup with the raw DOM
lookup blocked the intended fold/navigation assertion. The transfer
lookup control passed the navigation and source assertions and failed
at the mounted-row assertion. Both original screenshots were viewed;
the separate manual TOC scenario also passed. The edit-position harness
failed before assertions with `visualHeadingEdit is not defined`; R113
reproduced that failure on the unchanged `9cb77985` inputs.

R109's first Reading borders run never completed: the overlap fixture
called Preview while the dialog was hidden, then waited for a draw that
the visibility guard had refused. Opening a real dialog for each case
and closing it during cleanup fixed the fixture, not the product.
R115 passed 246/246 on the same renderer; the original dark sequence
preview was viewed, with participant outlines, labels and arrows visible.
See `visual-feedback-r109-mermaid-overlap`,
`visual-feedback-r110-mermaid-navigation` and
`visual-feedback-r115-reading-borders`.

Source review also identified two separate baseline risks outside this
proof: legacy non-Visual Insert lacks a captured document owner, and
Mermaid's architecture layout uses a global `cy` lookup for a library-owned
helper outside the scratch stage. The registry proof covers the app-owned
draft stages and published preview, not these independent paths.

R119/R120 used the same native `--dialog-focus` witness against the
registry-only bytes and the dismissal candidate. Without the focus
change, exactly four checks failed: backdrop, Cancel, close after
opening with Space on the Mermaid toolbar button, and Cancel after
Save retired that still-visible button's transaction. The candidate
passed all four. Successful Ctrl+Enter Apply from the same distinct
toolbar opener still focused the viewer, not the button. The duplicate
source, Save bytes, history, owner-switch, background-focus and
single-diagram-update controls passed with no unexpected renderer error.
The original candidate captures were inspected; the focus verdicts use
the exact active element, not screenshot inference. The prior R111/R112
attempt aborted because the fixture had not routed the keyboard flag and
is not credited. See `visual-feedback-r119-focus-control` and
`visual-feedback-r120-focus-candidate`.

### Final Visual dialog replay and held wheel

The first final-byte replay stopped in seed `429208101` on scene 5 Bold:
exact source, no full render, but 35/36 unrelated media retained. The
oracle had sampled while Mermaid's idle retheme was still changing SVG
identity. R121 isolated both causes at the same seed and source offset.
Releasing the parked dark-to-light catch-up without pressing Bold
replaced five SVGs, left the Bold target connected, and kept source,
history and render generation unchanged. Bold with no theme change kept
all 36 unrelated nodes and the same owner. After the oracle explicitly
awaited the theme queue and deferred tail before sampling identities,
the original dark-to-light/Bold sequence kept 36/36. No product change
was needed.

R122/R123 passed all six 18-action seeds and both 36-action seeds on
hash-matched registry and dismissal bytes: 180 actions, 140 edits, no
unexpected renderer error, no final action stranded at BODY, and no
action-local full render or loss of unrelated media. The seeds include
the six R87 decks plus `49266688` and `429208101`. Exact source,
Undo/Redo, owner and final Save assertions completed. The original
Advanced refusal, Bold recovery and live Mermaid update captures were
viewed. See `visual-feedback-r121-replay-attribution`,
`visual-feedback-r122-final-dialog-replay` and
`visual-feedback-r123-long-dialog-replay`. Independent read-only review
used `gpt-6.2-sol` (high), `gpt-6-luna` and `claude-sonnet-5.5`.

Diagnostic max action-to-asserted-settlement times over the 180 actions
were 101.3 ms Fence, 98.5 ms Image, 14.2 ms IME recovery typing,
106.0 ms Mermaid, 83.9 ms Bold and 99.8 ms Table. Theme catch-up before
the identity snapshot is not part of those action timings. These are
not attributed presentation measurements; the 50 ms gate is still
unqualified.

R105 separately delivered a trusted wheel during a held drag in all
six short seeds, with a scroll change from 1426 to 1526 and exact
preservation of the range sampled at trusted pointer-up. Source,
history and render generation did not change. R99's two blocked runs
never reached wheel; an extra setup click was followed by a scroll
reset. Removing that click fixed the fixture, not the product. The
two previously blocked original captures were inspected. These are
six repetitions of one drag geometry, not six different geometries
or a combined replay. See `visual-feedback-r105-held-wheel-revised`.

### Mermaid Insert owner across file changes

On `d567b09`, R125 (Visual off) and R126 (Visual to Advanced) opened an
Insert draft in A, then used Electron-delivered Ctrl+O to admit B. The
draft's exact Mermaid fence, SVG, dirty bit and Undo entry appeared in B
both when the switch preceded submission and while native validation was
parked. A's source/history and both files on disk stayed unchanged. Reader's
diagnostic Undo restored B's source and removed the SVG; it left the Reader
dirty bit set. That diagnostic is not a Reader Undo UI or a new fix.

R129 on the candidate refused both routes, including the same-tab reload
that changed the admitted generation from 7 to 8 without changing the
open sequence. Same-owner Insert and toolbar Undo/Redo still reached exact
source; clean Save after refusal and after Cancel returned the exact
expected bytes. The original Advanced capture showed B without the diagram
and with the reopen instruction. See
`visual-feedback-r125-mermaid-baseline-witnesses`,
`visual-feedback-r126-advanced-insert-baseline` and
`visual-feedback-r129-mermaid-candidate-witnesses`.

### Mermaid architecture layout helper collision

R125 independently drew real architecture Preview and parked Apply on
`d567b09`. Both mounted three Cytoscape canvases inside the exact authored
`#cy`: its height increased from 23.4 to 69.4 px and the next heading
moved 46 px. R127's viewed post-Preview capture showed the extra gap;
some eager captures were stale and are not visual acceptance. No-collision
controls had no mutation. R129 on the regenerated Mermaid bundle rendered
the same preview, retired the idless helper and left the authored node
untouched in both Preview and Apply validation. The heading stayed at
223 px in all four cases, with no canvas leak, source/history change,
dirty flag, owner change, or full render. The architecture preview and
the unchanged document after Cancel were viewed in the original captures.
See `visual-feedback-r127-architecture-captures` and
`visual-feedback-r129-mermaid-candidate-witnesses`. This is functional and
geometry evidence, not qualification of the 50 ms presentation gate.

### Final Mermaid ownership verification

Offline Windows Sandbox R129 passed Reader borders (246/246), rendered
context, two-tab owner isolation and both 36-action decks (`49266688` and
`429208101`) on the combined runtime. This reruns the two long decks; it
does not replace the earlier R122/R123 180-action record. R129's auxiliary
large-fixture lane stopped before exercising the product because its
witness was out of scope in JavaScript. R130 reran that lane successfully
on the same runtime and passed render-patch (370/370).

R130 opened the unchanged 526,366-byte stress fixture
(`BA45A0489FAA969F040E7B33D0699ADD357F4680438586E255F0A81BE2966300`)
in Visual, loaded its six diagrams, and opened a real contextual architecture
preview. The original capture was viewed. Cancel left exact source, history,
owner and disk unchanged, with no scratch stage or unexpected renderer error.
This lane covers Preview and Cancel, not Apply or attributable presentation
latency. See `visual-feedback-r129-mermaid-candidate`,
`visual-feedback-r130-mermaid-large-witness` and
`visual-feedback-r130-render-patch`.

R131 passed the final Mermaid suite (188/188). R129 proved R1618 and R1619
(before submission and after parked validation) and R1620 (architecture
Preview and Apply); R131 proved R1621 (same-tab admitted reload with the
open sequence unchanged) and R1622 (A to B to A with the original admitted
generation). Each revert failed its pinned assertions and preserved its
controls. See `visual-feedback-r131-mermaid-owner-terms`. The pure source
and integration suites passed, and packaging verified the exact generated
vendor bytes; its built-asar checks were skipped because no artifact was
built. Fresh independent review found no remaining blockers with
`gpt-6.2-sol` (high), `gpt-6-luna` and `claude-sonnet-5.5`.

Visual remains dev-only. Attributable 50 ms presentation, physical IME and
release qualification remain open. The architecture fix did not change the
separate `cose-bilkent` lookup; R133 and R134 cover that path below.

### Extended Visual randomized and edge matrix

R132 used offline Windows Sandbox and matched 78 runtime hashes from
`6bccd99` before and after testing. The unchanged replay harness ran four
new 36-action decks (`18631129`, `74503811`, `608439521`, `1677461287`).
All 144 actions completed (123 edits, 21 cancellations). The receipts
recorded 32 owner, 32 Advanced and 32 viewport/Save interruptions.
Table and Mermaid refused save-retired contexts; Image and Code kept
their current contexts. All 24 simulated compositions recovered on
blur after Electron-delivered Tab and resumed at the exact caret. The
decks checked cumulative exact source, Undo/Redo, Advanced round trip
and disk Save. No action-local
full render, unrelated media loss, BODY focus, or unexpected renderer
error was recorded.

Seven targets were offscreen at settlement: six images and one fence.
In each case the replay deliberately scrolled to the top while the
dialog was open and settled at that same scroll position, with IMG or
PRE focus. The other 137 targets overlapped the viewport. Original
captures of a revised Mermaid, Code Cancel, Advanced Save return, and
representative intentionally scrolled-away targets were inspected.

Three separate native controls also passed: Save before the Advanced
preview settled with exact Visual re-entry and Undo; reference-bearing
table formatting and authored break preservation; and six Image Insert
seams from the paragraph gap through EOF and opaque source. The highest
action-to-asserted-settlement sample was 131.8 ms (Mermaid); this is
not an attributable presentation measurement. The dedicated 50 ms,
physical IME and release gates remain open; no product files changed.
See `visual-feedback-r132-visual-extended-matrix` for replay commands,
receipts and original captures.

### Default Mind Map layout mounted inside authored content

R133 matched 78 runtime hashes on `7708d04` in offline Windows Sandbox.
The default Mind Map used Mermaid's separate `cose-bilkent` helper with
no layout override. Both real Visual Preview and parked Apply validation
mounted three canvases into the authored `#cy`, moving the next heading
from 223 px to 292 px in Preview and to 269 px in Apply. No-collision
controls stayed at 223 px. Cancel left exact source, history, owner,
dirty state and disk unchanged. The viewed baseline Preview capture
showed the extra gap.

R134 changed only the generated Mermaid bundle among those runtime
hashes. Mind Map and architecture both rendered and removed their own
idless helpers; no authored node mutation or leftover stage was
observed. The heading stayed at 223 px in every lane. A separate genuine
Mind Map Apply published the new diagram with one exact Undo entry and
working Undo/Redo. On the 526,366-byte canonical file, Mind Map
Preview/Cancel kept all six diagrams and exact source and disk bytes.
The applied diagram and the large preview originals were viewed. An
eager post-Preview frame did not agree with the DOM geometry and is
not visual evidence for the fix.

The targeted Mermaid suite passed 192/192. R1620 and R1623 each restored
their own Preview and Apply collision failures while the other layout
and no-collision controls passed. Packaging independently matched the
exact bundle against installed Mermaid plus both patches; no built
asar was tested. Independent review by `gpt-6.2-sol` (high),
`gpt-6-luna` and `claude-sonnet-5.5` found no blockers. See
`visual-feedback-r134-cose-bilkent-candidate`.

The baseline/candidate collision Preview samples were 471.2/454.1 ms
from starting draft input to observed settled SVG, including debounce and
polling; the parked Apply draw samples were 45.1/55.2 ms. The canonical
candidate Preview sample was 658.4 ms. These single diagnostic samples
do not establish a speed delta or attribute presentation. See
`visual-feedback-r133-cose-bilkent-baseline` and
`visual-feedback-r134-cose-bilkent-witnesses`.

### Final Mermaid detector matrix and legacy State boundary

R135 matched all 78 runtime hashes for `94ea462` in offline Windows
Sandbox and exercised one fixture for each of Mermaid 11.17.0's 38
registered public detector IDs, including beta and legacy renderers
but excluding internal error and malformed-input fallbacks. This is
detector coverage, not coverage of every grammar variant. **37 of 38
passed end to end.** Each passing type had two actual Previews (one
followed by Cancel, one by Apply), exact replacement with one Undo
entry, Undo/Redo, and a settled theme toggle. None of the 37 Applies
triggered a full viewer render. The forced legacy State case failed
at Preview; it did not reach Apply, Undo/Redo or theme in this matrix.

The fixtures authored `cy`, `actor0`, `flowchart-A-0` and `classId-A-0`
in the viewer. Sequence supplied the observed same-ID overlap: the
preview SVG's `actor0` stayed inside the published ShadowRoot, and
the authored node stayed unchanged. The oracles watched the authored
nodes for mutations and checked at settled checkpoints for leftover
dialog stages and new direct-body SVGs or canvases. They do not rule
out transient vendor-owned scratch or cover every generated ID.

On the unchanged 526,366-byte canonical file, architecture, Mind Map
and Sequence Preview/Cancel retained the original six diagrams and
exact source, history, owner and disk bytes. Original captures of
Sequence Preview and its themed result, themed Mind Map, and the
canonical architecture and Sequence Previews were viewed. No
unexpected renderer errors were recorded in the matrix or canonical
lanes.

| R135 input-to-observed-settlement endpoint | Samples | Median | Max |
|---|---:|---:|---:|
| Small document Preview (includes debounce and polling) | 74 | 444.4 ms | 585.9 ms |
| Small document Apply | 37 | 47.0 ms | 91.5 ms |
| Small document theme toggle | 37 | 34.1 ms | 59.4 ms |

The three canonical Preview samples were 646.6 ms (architecture),
514.5 ms (Mind Map) and 500.9 ms (Sequence). These are diagnostics,
not attributable presentation measurements.

R136 compared the exact final bundle with the prior architecture-only
bundle. On both, all four legacy State variants forced through
`state.defaultRenderer: dagre-d3` parsed as `state` but failed during
draw with `TypeError: n.db.getRootDoc is not a function`. This held
with and without the authored IDs, without the initial transition,
and for a single state. Each failed case canceled without changing
source, history, owner or disk. The modern `stateDiagram-v2` control
parsed as `stateDiagram` and rendered on both bundles; it also passed
end to end in R135. The legacy failure predates the final vendor
change and was not fixed here. The final bundle was restored
byte-for-byte and all 78 runtime hashes were rechecked.

R137 confirmed recovery on the same final runtime. Apply of the legacy
draft displayed the draw error and kept the dialog open, leaving exact
source, history, owner and disk unchanged. Replacing that draft in the
same dialog with `stateDiagram-v2` succeeded with one Undo entry; Undo
restored the exact original flowchart. The Apply refusal original was
viewed. A separate Sequence case forced real authored collisions with
both Preview and Apply validation wrapper IDs. Both draws chose new
IDs, the exact authored nodes stayed unchanged, and no dialog scratch
remained at either checkpoint. Apply produced the exact replacement
with one Undo entry and did not write to disk.

See `visual-feedback-r135-mermaid-full-matrix`,
`visual-feedback-r136-state-boundary` and
`visual-feedback-r137-mermaid-boundary` for the exported receipts.

### Windows package and shared editor checks

R138 built Windows x64 portable and NSIS artifacts without publishing
or changing the version in offline Windows Sandbox. The build used
`npm run build-all` with the local Electron 43.4.1 distribution and
matched all 78 frozen runtime hashes at `0bb0730`. Both executables
were verified unsigned. The completed `app.asar` was 11,668,985 bytes
with SHA-256
`D83A08FF90D76F52740C96636E347110E3C34F39431D2BD93471981DB31AB923`.
The first strict oracle run had only the archive, so it correctly
refused the skipped update-feed check. With the unmodified
`app-update.yml` from the same completed build, `PACKAGING_STRICT=1`
passed 576/576 with no skips. Independent archive inspection found no
Visual POC or ProseMirror payload and matched the exact bytes of
the archived source, assets, fonts and vendored libraries to the
checkout.

The smoke run opened the real packaged `win-unpacked/Markaloo.exe`
with `MARKALOO_WYSIWYG_POC=1` and a fresh owned profile. The Reader
showed the table and Mermaid SVG from `app.asar`; Open Editor showed
the ordinary two-pane Source editor with exact text. The Visual
preload flag stayed false, its image picker and toolbar were absent,
and the fixture bytes were unchanged. The verified run waited for all
test app processes to exit; both of its originals were viewed.
This verifies the packaged mode boundary, not NSIS installation,
portable-wrapper startup, upgrade, or live update delivery.

R139 passed the native Document Editor suite (226/226) and Table
cell editor shared partition (184/184) on the same frozen runtime
in offline Windows Sandbox. The restored Alpha two-pane editor
and narrow-toolbar originals were viewed. Separately, the pure
Reading mode and viewport suites still failed (122/138 and
194/201); fixture failures include missing renderer bindings, and
the viewport run additionally threw on a missing `notify` binding.
These are not native failure counts or a full-suite pass.

Evidence: `visual-feedback-r138-windows-package`,
`visual-feedback-r138-packaged-smoke`, `r138-source-oracles` and
`visual-feedback-r139-native-editor`. Visual remains dev-only.
The 50 ms attributable-presentation gate, final-tip physical IME,
full-suite and release qualification remain open. The current
guest exposed only an en-US input profile; neither the native
editor suites nor the packaged Source smoke exercised physical IME.

### Reading VM fixture follow-up

R141 passed Reading mode (138/138) and viewport lifecycle (201/201)
without changing product code or assertions. The Reading mode fixture
now initializes the real patcher's Visual heading state and preserves
the DOM token-list operations used by Prism. The viewport fixture
uses the production render function signature, including its default
for `visualEdit`, instead of reconstructing the argument list. With
the reset path working again, the delayed Discard probe completes
without reaching the error notifier; the fixture does not mute it.

Independent fixture reversions reproduced the missing heading state,
missing token membership check, and missing viewport argument, with
unrelated controls passing in each run. Reading history consumers,
mode producers and navigation controls also passed. Independent
Sol (`gpt-6.2-sol`), Luna (`gpt-6-luna`) and Sonnet
(`claude-sonnet-5.5`) reviews found no blockers. These are controlled
source tests, not additional native Reading coverage or a full-suite
pass. Evidence: `r141-reading-green` and `r141-reading-fixture-proofs`.

### Windows portable and NSIS upgrade smoke

R140 exercised the exact unsigned R138 Windows x64 portable and NSIS
wrappers in offline Windows Sandbox. The portable executable opened
the fixture in Reader and two-pane Source and exited with code 0
after its verified app window closed. It did not change the existing
per-user registration or installed baseline ASAR. Both candidate
launches kept Visual off even with `MARKALOO_WYSIWYG_POC=1`.

The published v0.14.10 NSIS installer ran silently into an explicit,
owned per-user directory. Before upgrading, v0.14.10 opened the
fixture, closed normally and restored it with no file argument.
The R138 v0.15.0 setup then ran silently without a destination
override and reused the same per-user uninstall key and directory,
with no machine registration. The installed executable and ASAR
matched the R138 hashes. The session manifest and fixture were
byte-identical before and after setup; v0.15.0 restored the same
document without a file argument, showed its table and Mermaid
diagram, and opened its exact text in Source. After close, the
manifest and fixture still matched. All eight original Reader and
Source captures were viewed; no test app or installer was left live.

The first attempt reached the portable UI but timed out waiting for
the `Browser.close` reply. The registry check then assumed NSIS
provided `InstallLocation`; it did not, so that attempt stopped
after baseline installation and did not run the upgrade. The retry
used the verified native window close and matched the per-user
uninstall command, registry key and on-disk location.

Evidence: `visual-feedback-r140-first-attempt` and
`visual-feedback-r140-windows-wrappers`. This is a bounded silent
per-user upgrade with one clean document, not a qualification of
the interactive installer, all-users or elevated install, live
updates, dirty drafts, physical IME, 50 ms attributable
presentation, the full suite, or release.

### Remaining Visual release gates

The package checks above qualify the existing Reader and Source editor,
not shipping Visual. The production gate and package exclusions are
unchanged. Use the following boundaries when deciding what evidence
still needs to be collected; do not count source fixtures, screenshots
or settlement timing as substitutes for native behavior or presentation.

| Gate | Verified so far | Evidence still required |
| --- | --- | --- |
| Attributable presentation | On the 526,366-byte canonical file, 36 edited and 36 control typing observations joined Paint to presentation. p95 was 88.312 ms edited and 88.548 ms control; changed DOM and first rAF were faster but are different endpoints. The early-H1 trials traced the stall to 123–140 ms of Chromium style/layout. | Keep the 50 ms p95 criterion. Test fold virtualization or a materially different rendering boundary, with paired controls, exact source/history, and preserved viewport/media. Retain missing viewer-Paint joins for fenced and media edits as unqualified. |
| Physical Korean IME | Earlier scoped Windows runs demonstrated OS-mediated composition, and later Chromium preedit and recovery controls kept source authority. The final offline guest exposed only en-US. | Use a guest with an active Korean IME profile and real key input. Rerun commit, cancellation, focus, owner switch and Advanced recovery on the final tip; keep synthetic composition separate. |
| Native visual matrix | Bounded functional, layout, dialog, media and navigation checks passed across the staged candidates. The packaged Reader and Source captures were viewed. | Final-tip evidence remains missing for first Windows-presented dialog frames and the full native chooser replay. Reuse the recorded canonical fixture and inspect the original captures. |
| Windows installer and updater | R140 verified the exact portable wrapper and a silent per-user v0.14.10-to-v0.15.0 upgrade. R144 read the exact candidate's interactive license page through UI Automation. | The guest refused both capture and invocation as noninteractive, so the wizard stopped before installation; the owned install hashes and registry matched afterward. UAC was disabled and the guest token already high integrity. Complete the wizard and elevated flow in an interactive UAC-enabled guest, separately from live update and signed release checks. |
| Windows aggregate | R148 passed all 25 stages in one offline `npm test` on `8c60878`, including strict Packaging against the freshly built archive. | Closed for this Windows x64 candidate. This does not qualify the dev-only Visual editor for production. |
| Production release | Visual remains dev-only and was absent from the verified archive. The forced legacy Mermaid State renderer failed on both baselines; the supported `stateDiagram-v2` path and exact refusal/recovery were verified. | No production enablement, publication or cross-platform qualification follows from these bounded checks. The legacy renderer result is an existing dependency limit, not a reason to reopen the vendor patch. |

R142 attempted the aggregate at `37a5e45`. It stopped at the pure
Shutdown response companion (4/14): the fixture rejected the real
Visual editor class query. Independent diagnostics found a missing
Notes-list query at deletion-fixture startup, a missing wrapper in the
Table menu fixture, and stale whole-Main teardown hashes after the
image picker change. The repairs in `2fa501b` make no product or
assertion changes. The full source actor chain, Table source
(1013/1013) and teardown source (18/18) passed. The exact `from`/`to`
digests for the existing proof records were independently rederived
and their static anchors resolved. Fresh Sol, Luna and Sonnet reviews
cleared the final diff after limiting the Notes query to startup.

The R142 guest diagnostic also refused strict Packaging because the
imported ASAR predated the new checkout's lockfile timestamp, and
profile entry refused Node 24.14.1 because production pins 24.18.1.
Neither refusal is a passed suite or evidence of a product regression.
The later diagnostic entries were not run after the runner stopped on
its own checkout guard for the Startup report directory.

R143 rebuilt Windows x64 portable and NSIS packages offline on exact
`2fa501b`, with the real Git history required by Theme, verified Node
24.18.1, npm 11.16.0, Electron 43.4.1, and 78 matched runtime hashes.
The fresh `app.asar` matched R138 byte-for-byte, and strict Packaging
passed 576/576 without skips. The rebuilt wrapper executables differed
from R138; the portable and upgrade results above apply only to the
original R138 executables.

The exact R143 `npm test` run exited 1 at Tabs (789/791). Every earlier
stage completed, including the Reading and viewport controls and all
Table partitions. Both failures were in the exact renderer bridge
inventory: it omitted the existing `wysiwygPocEnabled` Boolean. No
later npm-test stage ran. The guest finished with no native test
processes and no tracked changes. The Table, TOC toolbar and
end-of-Tabs captures were viewed; the last records the suite's final
fixture state, not the cause of the failed bridge assertions.

The test-only correction in `1e9d3d0` expects the existing status key
to be exactly `false` in both unmarked windows and still requires
their exact bridge key set, so the opt-in image picker is not allowed.
The normalized Tabs binding and its single R659 variant were
recomputed without changing the proof. R145's focused native lane
passed 92/92 and the corrected source preflight passed. Fresh Sol
(`gpt-6.2-sol`), Luna (`gpt-6-luna`) and Sonnet (`claude-sonnet-5.5`)
reviewed the final fixture and digest changes.

R145 also ran the 15 previously unexecuted stages independently on
the unchanged checkout. Fourteen passed, including Mermaid (192/192)
and renderer security (540/540). Theme was 459/460, missing only the
two historical declarations moved into the Mermaid Preview's shadow
root. The Mermaid companion and native preview sizing controls
passed. The Tabs retry staged before the digest refresh stopped at
the source preflight and never launched Electron. These are separate
results, not a passing aggregate. The original Split/200% TOC and
note Undo captures were viewed.

R146 rebuilt the exact `1e9d3d0` checkout offline, again matching
R138's ASAR and passing strict Packaging (576/576). Tabs passed
791/791, including both bridge inventories. `npm test` reached its
last stage and exited 1 only on the same Theme ledger check (459/460);
no native processes or tracked changes remained.

R147 reran Theme in that checkout with only the ledger correction now
committed as `f1ac4db`. It records exactly the two declarations
removed from document CSS. The Mermaid companion still checks their
replacement in the shadow root, and R146's native Mermaid suite
(192/192) still compares preview sizing at two measured pane widths.
Theme passed 460/460; the guest restored the original test bytes and
closed cleanly. Independent Sol, Luna and Sonnet reviews cleared the
ledger patch. The four original R147 Theme and File overflow captures
were viewed, as were the original R135 Architecture Preview, large
Preview and after-theme captures from the same runtime. No renderer,
CSS or other shipping bytes changed.

R148 ran one uninterrupted `npm test` on exact `8c60878` in offline
Windows x64 Sandbox. The clean build matched the same 78 runtime
hashes and R138's ASAR. All 25 top-level stages ran and the command
exited 0, including strict Packaging (576/576), Tabs (791/791),
Mermaid (192/192) and Theme (460/460). There were no remaining
native test processes or tracked changes. The original returned-wide
Theme and 150% Mermaid Reader captures were viewed. The R148 wrapper
hashes are in the receipt; the executable and silent upgrade smoke
remains scoped to the exact R138 wrappers.

Evidence: `visual-feedback-r142-aggregate`,
`visual-feedback-r142-diagnostic`, `visual-feedback-r143-aggregate`,
`visual-feedback-r144-interactive-wrapper`,
`visual-feedback-r145-suite-tail`, `visual-feedback-r146-aggregate`,
`visual-feedback-r147-theme-fixture` and
`visual-feedback-r148-final-aggregate`.

#### Readiness follow-up (R149–R151)

R149 used `8c60878` in a fresh offline Windows x64 Sandbox; `791be5e`
changes only this audit. The rebuild rechecked the frozen runtime
manifest and matched R138's ASAR (`D83A08FF90D76F52740C96636E347110E3C34F39431D2BD93471981DB31AB923`).
Separately, on the unpackaged development runtime, the real Windows Markdown
chooser returned both Cancel and the exact canonical fixture path; the app
opened that fixture and entered Visual.
The first Table Insert, Mermaid Insert and Image Insert captures show the
light theme and the focused columns field, code textarea and path field,
respectively. Table and Mermaid were canceled. The real Select Image chooser
returned Cancel and then the intended PNG; Apply visibly rendered the image.
Undo was attempted and the original disk hash was unchanged; no post-Undo
image check was retained. These first-open observations were on the source
candidate, not the rebuilt ASAR or the literal first Windows frame.

The exact rebuilt NSIS wrapper (`7D4CCA2FF1CE35CD1572972BDDFB587B0A1ECED1AB32C5500E12510E6419B999`)
completed a real interactive all-users install. Finish opened the installed
app, and a separate launch opened the canonical fixture. The installed ASAR
matched the staged payload, and the expected
HKLM uninstall entry and public desktop shortcut existed. Interactive
uninstall reached Finish and removed the payload, that registry entry, the
shortcut and the uninstall window; `%APPDATA%\Markaloo` was retained and
the fixture hash did not change. The guest token was already high integrity
and `EnableLUA=0`: this covers the interactive machine-wide path, not secure
desktop consent. Builder output alone does not establish Authenticode signing.

R150 ran the candidate source from an exact `791be5e` archive in Debian WSL
x64. Root dependencies and vendored assets were linked from the host checkout.
The actor contracts with simulated ports passed (Main/native not run). The
Linux profile and profile entry checks passed, skipping Windows-only startup
admission. Corpus passed (343/343). The initial Visual source run lacked
dependencies; both suites passed on retry (100/100) after installing the locked
POC dependencies in WSL. Packaging's source-only run passed
558 checks with three skips: two absent-built-ASAR checks and the tracked
checkout EOL sweep. The [published v0.15.0 workflow](https://github.com/lostinsea/markaloo/actions/runs/47958617924)
is a different revision (`1a4d9f0`), not candidate native evidence. It built
on Windows, Ubuntu and macOS. Downloaded NSIS, AppImage, deb and DMG
matched their released manifest sizes and SHA-512 digests; the deb's package,
version and architecture were `markaloo`, `0.15.0` and `amd64`. The published
deb and DMG attestations verified against that workflow. Provenance is not OS
signing, notarization or a live update installation. The published NSIS
returned `NotSigned` (`published-nsis-authenticode.json`). Candidate native Linux
and macOS, signing and a live update remain separate release gates.

R151 reran the paired trace with unpackaged Electron in offline Windows
Sandbox. Candidate and control opened the same `wysiwyg-stress.md` path;
the trace receipts do not separately pin that file's SHA-256. All 36 typed edits and 36
paint-only controls independently joined viewer Paint, compositor submission,
Viz aggregation and presentation. Edited/control presentation p95 was
**88.821/88.651 ms** across all 36 samples. The separate 35-sample timing
summary excludes the first edit per arm: 15.4/1.1 ms to observable DOM and
28.6/27.5 ms to first rAF. Idle second-rAF p95 was 63.3/63.5 ms.
All typing samples stayed visible and
kept target, table and SVG identities with no full render. The 50 ms
presentation gate remains unmet even in the control; the faster intermediate
timestamps do not replace it.

The separate Code tail in that same run exited nonzero: adding a JavaScript
label to a newly created *unlabeled* EOF fence used one full render, replaced
diagram identities, and took 1,261.8 ms to observed DOM. Exact relabel,
decoration, situated caret and Undo/Redo still passed. The strict decoder
could not attribute a viewer Paint for any of the four Code operations.
The older tool's all-local assertion is not satisfied by the current
unlabeled-to-labeled route; it is not evidence that the separate supported
bare-label-to-bare-label path regressed. Neither code nor typing has
production presentation qualification.

An offline repeat pinned the fixture at 526,366 bytes and verified SHA-256
`BA45A0489FAA969F040E7B33D0699ADD357F4680438586E255F0A81BE2966300`
before either arm started. All 36 candidate and 36 control typing
samples joined to actual presentation, with p95 **88.579/89.429 ms**.
The 35-sample DOM and first-rAF p95s were 16.4/1.1 ms and 28.2/28.5 ms;
idle second-rAF p95 was 63.6/63.4 ms. Typing kept the carets visible and
preserved all tracked nodes with no full render. The separate Code tail
again exited nonzero: the same unlabeled-to-JavaScript operation caused one
full render and lost diagram identity (1,279.2 ms observed DOM). No Code
operation had an attributable viewer Paint in the strict decoder. The
repeat does not clear the 50 ms presentation gate.

The relabel fallback is still present in the candidate. A source-session
control on the same closed, blank-bounded EOF fence with a separate Mermaid
block admitted an empty-to-JavaScript label splice with whole validation
and one special-block guard call. The otherwise identical Python-to-JavaScript
control used local validation without that scan. The renderer currently
requires local validation to patch an existing PRE. A targeted follow-up
can try reusing that PRE replacement after whole validation proves the
empty-to-bare splice, leaving the Markdown/raw-table/Mermaid guards intact.
This would address the unnecessary DOM redraw, not establish the 50 ms
presentation budget or justify admitting empty labels to the local proof.

Evidence: Sandbox run `20261212-173345` (`r149-build-and-installer-receipts`,
`r149-chooser-events.jsonl`, `r151-control`,
`r151-candidate` and decoded traces), `r150-platform-evidence`, and repeat
run `20261212-175758` (`r151-hash-bundle-run.txt`, `r151-hash-control`,
`r151-hash-candidate` and decoded traces).

### Visual Undo/Redo for typed edits

The exact-source history already stored references, not cloned documents.
The expensive step was repainting the full viewer and then reopening the
Visual source model on every stop. On the baseline, the large viewer lexer
took about 56–60 ms, the Visual model lexer about 15–16 ms, and creating the
reverse history entry and setting the selection each took under 1 ms. The
lexers account for only part of the full-render cost.

The native probe ran in one offline Windows Sandbox with Electron 43.4.1.
Both arms opened disposable copies of the 526,366-byte Markdown fixture
with SHA-256 `BA45A0489FAA969F040E7B33D0699ADD357F4680438586E255F0A81BE2966300`.
The fixture's relative image assets were not staged for this measurement.
The fixture's existing nested lists are not Visual-editable; the probe
creates a flat list with the Visual toolbar and confirms that undoing the
structural list conversion still renders normally. Results are medians in
milliseconds from trusted renderer keydown to settled DOM and caret (six
first-stop and twelve repeated-stop observations per direction and target,
after one warm-up trial).

| Target | Undo | Repeated Undo | Redo | Repeated Redo |
|---|---:|---:|---:|---:|
| Plain paragraph | 920 → 20 | 937 → 19 | 936 → 19 | 931 → 19 |
| Flat list | 909 → 20 | 921 → 21 | 919 → 26 | 906 → 22 |
| Standard table cell | 926 → 27 | 937 → 29 | 958 → 27 | 912 → 28 |

The baseline (`1308af8c`) ran a full render per stop and did not restore
the table-cell caret, so its table timings end at ready DOM alone. The
candidate triggered neither whole-document lexer, ran no full render, and restored the
caret in all measured cases. The native Save control also restored a
backward cell selection on Undo and the clean saved stop on Redo without
rewriting disk. The selection and Redo images were inspected. These are
event-to-DOM/caret measurements, not compositor presentation or release
qualification. The targeted revert forced the existing render fallback in
`prepareVisualHistory` after staging replay. The first native Undo still
reached the exact draft and caret but failed the zero-full-render assertion
with one render; the candidate renderer was restored byte-for-byte.
Evidence: Sandbox run `20261216-063401`, `item6-baseline.json`,
`item6-candidate.log`, `item6-undo-selection.png`, `item6-redo-caret.png`,
and `item6-mutation.err`.

### Windows Korean input profile follow-up

The offline guest registered the in-box Microsoft Korean input profile
(`0412`) and injected keys only after matching the foreground window, PID and
active layout. Four short cases (completion, cancellation, repeat owner and
Advanced) and three large cases (completion, cancellation and Advanced) exited
0. The large receipts show trusted `ㅎ`, `하`, `한` composition updates and a
trusted empty update on cancellation. Visual blocked the composing text from
source, history and disk, recovered ordinary typing and Undo, and kept the
other document's source and history with its owner. Advanced admitted the
Korean edit, passed exact Undo/Redo, and retained the saved result in Visual.

The captured Visual guard can show transient OS preedit; it is not evidence
that source changed. Original guard, recovery, repeat-owner and Advanced
captures were viewed. Some completion paths recorded an untrusted
`compositionend` from cleanup, so this is not proof of a trusted native end
event on every path. These were OS-mediated keys, not a physical keyboard
qualification. Evidence: run `20261212-175758`, `r149-korean-windows-tip`.

### Rebuilt portable wrapper smoke

The offline x64 rebuild produced the same `app.asar` SHA-256 as R138
(`D83A08FF90D76F52740C96636E347110E3C34F39431D2BD93471981DB31AB923`).
Strict Packaging passed all 576 checks against this build.
The portable wrapper tested here is the unsigned
`AA9DD21427ACB2A59F1C27A2CEBFD7502E70227034BAD15A5680018F76E8E27B`,
verified before and after the smoke. Its own extracted process opened the
exact fixture with the table and Mermaid SVG, showed only the two-pane
source editor even with the dev enable variable set, left disk unchanged,
and exited normally after a native window close. Both original captures were
viewed. This does not cover the different unsmoked R149 portable hash or
qualify secure-desktop UAC, signing or live update. The new rebuild's NSIS
wrapper was not installed; R149's wizard and R140's upgrade receipts apply
only to the hashes they exercised. Evidence: run `20261212-175758`,
`r149-portable-rebuild-smoke` and `r149-portable-strict-packaging.txt`.

### Seeded mixed-content Visual verification

The final opt-in replay ran serially in offline Windows Sandbox with Electron
43.4.1 / Chromium 150.0.7871.224. The guest verified 78 runtime-file hashes
against `8c60878`; only the test runner was overlaid. The same runner
(`0490c5ecc53230e54294eecb73df379b0c86849d19aa74547e482fd8e9519bfe`)
completed all 19 actions in each case:

| Seed | Original bytes | Original SHA-256 |
|---|---:|---|
| 9 (short control) | 16,502 | `48276cab30c51393b03507180385186b242f3474a4281b21dcb4e4bdd419a098` |
| 429208101 | 639,877 | `a7989ec15e1fc4a437d001d1d8946405c9f58f867669e72807ae1ce61f3894ac` |
| 3075113423 | 639,774 | `be6f267d925cd9ddf2e3a1d5aa95eb1c538fa717cd09eb4959bc3658b6c19807` |
| 18631129 | 639,942 | `0f670f42f009f9db0a273d5fe2e3f7b6afa8a36130a637b170c16238c08e735f` |
| 420000007 | 639,893 | `3e410c85c7e79c650b00812b876edcc9305b6e043d96772188c5fcc7f900cb31` |

The decks permute mixed-EOL/BOM prose, editable probes, tables, Mermaid,
images, nested/task lists, HTML and code across three document regions.
They start with six rendered tables, three loaded images and 43 non-error
diagram containers; forced legacy State is a separate literal fixture.
The 95 action rows were independently replayed against the original bytes
to verify their splices, dirty-state and Save transitions, and exact final
files. Actions include Code block creation, TOC traversal, contextual
Cancel/Apply, stale owner, guarded Chromium composition, actual Advanced
editing and Save, and exact Undo/Redo. The reference/HTML Table dialog must
redraw once and preserve the sibling table, link and `<br>`; unrelated media
identities survive projected typing, image and Mermaid edits. The runner
checks semantic media after Undo and Redo; the receipts record the resulting
action status, not separate media snapshots for those transitions. A live TOC click
must reach the exact heading and active row again after theme and zoom,
below the sticky toolbar. The final and outline originals from all five
cases and a capture from the passing existing `--rendered-context` run
were viewed.

An earlier frozen run reproduced the same overspecified zoom assertion with
one retained action. Zoom anchors the viewport center, not the previously
clicked heading, so the final oracle records the settled geometry then
tests a new native navigation. The final runner rejected tampered fixture
bytes and replayed one retained reference/HTML Table action on the original
large deck. The original replay capture was viewed; it shows the updated
cell and unchanged sibling. The old media comparison also treated
generated Mermaid style IDs and the automatic GitGraph commit suffix as
content; the final comparison excludes those generated values while
retaining labels, order and render-success checks. These were harness
corrections, not changes to product behavior. `settledMs` includes runner
polling and is not presentation timing. This is bounded dev-only hands-on
test readiness, not release qualification.

Evidence: run `20261212-175758`, `seed-v6-short`, `seed-v6-large-a` through
`seed-v6-large-d`, `seed-v4-one-action-repro`, `seed-v6-frozen-check`, and
the packaged/IME receipts above. Physical keyboard IME, secure-desktop UAC,
candidate native Linux and macOS, signing/notarization, live update and the
50 ms presentation gate remain open. The unlabeled-to-JavaScript redraw
observed in this run is addressed by the follow-up below.

### Local PRE replacement after whole-source Code validation

The dev-only Code dialog can now add `javascript` to an isolated plain
three-backtick fence without redrawing the viewer. The exact zero-width
label splice still runs whole-source, raw/protected-range and special-block
validation. Only after adoption may the renderer replace the exact mounted
PRE, keeping unrelated DOM and rebasing later source spans. A transformed
body (such as an expanded emoji shortcode) or an unverified target still
uses the original redraw or refusal path.

The offline Windows fence suite passed 26 checks. The LF and BOM/CRLF
controls kept the sibling image and Mermaid SVG nodes, replaced the PRE,
added JavaScript highlighting, and undid the exact source without saving.
The emoji case exercised the redraw and preserved the rendered star.
R1624 independently removed only the new projection permission: the two
media-identity assertions failed, while exact source, Undo, the existing
bare-label path and the emoji fallback still passed. R1601 also retained
its expected failures for the separate read-only bare-label path. The
existing Code dialog and rendered-context scenarios passed.

An offline before/after Code-only run used Electron 43.4.1 and the same
526,366-byte hash-pinned fixture as R151. The one EOF relabel reached
observable DOM in **1,893.5 ms before / 212.1 ms after**. Full renders fell
from one to zero, and unrelated diagram and table identities, the visible
caret, and exact Undo/Redo passed on the candidate. The original short
and EOF result captures were viewed. Neither trace had a strictly
attributable viewer Paint for the relabel; these DOM timings are not
presented latency, and the 50 ms presentation gate remains open.

All five seeded cases also passed on the candidate. Independent replay of
all 95 action rows reproduced the same exact saved files as the earlier
run, and all five new final originals were viewed. The seeded runner hash
was `37f09277bc828710e31be22bd26c45b757a4e584baad43cae8684c661ca3fff0`.

Evidence: Sandbox run `20261212-175758`, `r1624-relabel-evidence` and
`r1624-seeded-rerun`.

### Visual: partial Bold/Italic in ATX headings

The issue-6 base (`e9afaf0a7f092cc1ee4e1337678a0437705c508c`) used both
whole-document lexers and entered the full Visual renderer once per heading
format. The source lexer accounted for about 15 ms and the preview lexer
about 40 ms; those calls alone do not account for the roughly one-second
click-to-ready interval. The change skips both whole-document paths for a
proved partial mark change in an isolated ATX heading. The source session
checks the exact marker and reparses the replacement against the intended
model. The renderer stages the new inline runs and retains the heading
element, TOC target and section state. Noncanonical or ambiguous source and
stale or unmatchable projections retain the existing fallback or refusal.

The Windows Sandbox benchmark uses a real Electron toolbar click, timestamped
in the capture handler, and ends when the exact projection, formatted DOM,
focus and directional selection all agree. It takes five samples after one
warm-up per level and mark. H1-H3 use the untouched 526,366-byte input
(`ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300`).
That input has no H4-H6; for each of those levels it uses a disposable
526,366-byte derivative changing only one heading marker and compensating
for it with the same number of ASCII bytes from that heading's title.
Each candidate median must be at most half its matching control, with the
same mounted heading and neither whole lexer nor redraw in any kept sample.
These are DOM/caret-ready timings, not display-presentation measurements.

On Windows 10.0.26100 with Electron 43.4.1 / Chromium 150.0.7871.224,
the final pair measured the following milliseconds (median [min-max]):

| Heading | Bold: base -> candidate | Italic: base -> candidate |
|---|---|---|
| H1 | 914.9 [912.7-1014.4] -> 28.1 [19.4-29.0] | 898.1 [879.1-923.3] -> 28.6 [18.1-29.0] |
| H2 | 890.1 [885.8-915.1] -> 28.0 [17.7-28.8] | 921.3 [867.0-949.8] -> 28.7 [17.4-29.4] |
| H3 | 866.2 [862.5-898.4] -> 28.0 [18.5-28.8] | 872.0 [869.7-901.9] -> 21.0 [18.0-29.4] |
| H4 | 884.5 [876.8-902.9] -> 27.6 [18.3-27.9] | 898.4 [875.2-1094.1] -> 27.7 [17.5-28.8] |
| H5 | 868.8 [860.5-875.3] -> 28.5 [17.7-29.5] | 887.3 [867.3-899.9] -> 28.4 [17.8-29.1] |
| H6 | 883.7 [866.9-912.6] -> 26.9 [19.0-28.6] | 868.4 [858.7-891.6] -> 28.0 [20.5-28.0] |

Both targeted reverts failed their expected assertions while the behavior
controls kept passing. Removing the downstream binding rebase separately
left the first heading mounted but failed the next heading's no-redraw
check. Native Visual selfcheck, heading typing, composition, partial
selection and exact-fixture history passed, as did source/history with
source stress enabled. The ordinary `--table-main` drag precondition failed
on both revisions; that scenario is not qualified. One earlier baseline
attempt timed out at H4 and produced no eligible report. The H6 original
was viewed and shows the selected italic word. Chromium preedit verifies
the toolbar guard, not physical IME or display latency.

Evidence: Sandbox run `20261216-225845`, `issue7-baseline-r3.json`,
`issue7-candidate-r3.json`, and `issue7-heading-format-h6-italic.png`.

Run the small native controls with `npm run test:visual-heading-format`.
With the canonical file in `MARKALOO_VISUAL_MANUAL_STRESS`, run
`electron poc/wysiwyg/markaloo-check.cjs --heading-format-baseline` on the
pinned base using the same test driver. It checks the baseline source,
controller and renderer Git blobs and requires both document lexers and
a redraw per sample. Point `MARKALOO_HEADING_BASELINE` at that report and
run `--heading-format-stress` on the candidate. Both modes write their
raw samples and medians to `MARKALOO_HEADING_TIMINGS`, or to the printed
evidence directory when that variable is unset.

C07 pins the actual parent, issue-7 and composed source archives and adds a
same-guest receipt with separate DOM/caret and next-RAF measurements. Use the
[C07 replay](../bench/c07/README.md) for the exact fixture, build inputs and
per-cell acceptance limits.

## Existing Visual list edit latency - offline Windows, 2026-12-20

Existing mapped list text used whole-source validation, followed by a document
redraw to restore its caret. The fast path checks the isolated list with its
admitted link definitions, retains the opaque list shape, and updates only the
mounted text run and its exact source ranges. Unproved changes keep the full
validation and redraw path. Writable flat lists and the NO_BULLET gap keep
their own edit paths.

The control was regression-1 commit `d3a1860407436806e2c4ba00665f5d67ae80f919`
(tree `26f98f1e7e59696760e2f7671e497da99e1fea61`). Both runs used a fresh
profile on the same offline Windows 10.0.26100 Sandbox with Electron 43.4.1
and Chromium 150.0.7871.224. The fixture was exactly 526,366 bytes, SHA-256
`ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300`.

`--list-text-perf` times trusted `beforeinput` to exact DOM text and collapsed
caret, then to the next requestAnimationFrame callback (not an observed display
frame). A cycle inserts, Backspaces, Deletes an authored character, then
restores it. Both builds repeat the first row of each category three times;
the candidate also runs one cycle at every remaining row. The terminal-space,
slash, and percent probes are separate. Each candidate sample must retain its
mounted row without a full render or whole-document lex. For each category
and operation the DOM and RAF median must stay within the larger of 100 ms
and four times its matching ordinary-row median. Raw lexer input lengths
distinguish whole-document work (including the normalized projection) from
isolated-list work.

Times are **p50/p95 in ms**; the paired candidate uses the same rows and
operations as the control. The complete candidate matrix checks exact source,
DOM text, caret, and mounted row identity.

| Row category or control | Rows | Paired n | Control DOM | Control RAF | Paired candidate DOM | Paired candidate RAF | Matrix n | Matrix DOM | Matrix RAF |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| bullet | 100 | 12 | 951.4/1118.2 | 952.7/1119.6 | 25.0/39.1 | 25.7/39.8 | 408 | 21.5/25.0 | 22.3/28.6 |
| numbered | 100 | 12 | 940.5/1033.4 | 941.8/1034.8 | 20.9/24.2 | 22.0/29.8 | 408 | 21.3/23.7 | 22.0/28.2 |
| nested | 48 | 12 | 919.1/966.2 | 920.4/968.1 | 21.8/23.8 | 23.3/28.3 | 200 | 21.5/24.9 | 22.4/28.3 |
| task | 3 | 12 | 895.9/976.8 | 897.1/978.1 | 20.0/21.3 | 20.4/26.4 | 20 | 19.7/21.3 | 20.2/22.0 |
| ordinary | 1 | 12 | 19.7/22.1 | 20.4/33.6 | 19.9/24.8 | 20.8/27.2 | 12 | 19.9/24.8 | 20.8/27.2 |
| created | 1 | 12 | 24.9/28.6 | 26.9/29.8 | 26.2/30.3 | 27.4/31.2 | 12 | 26.2/30.3 | 27.4/31.2 |
| terminal | 1 | 6 | 885.4/1025.0 | 886.6/1026.2 | 21.5/23.7 | 22.2/28.0 | 6 | 21.5/23.7 | 22.2/28.0 |
| slash | 1 | 4 | 937.1/977.0 | 938.2/978.3 | 20.1/22.4 | 22.1/27.8 | 4 | 20.1/22.4 | 22.1/27.8 |
| percent | 1 | 4 | 884.5/965.9 | 885.8/967.0 | 21.2/22.8 | 22.7/27.7 | 4 | 21.2/22.8 | 22.7/27.7 |

Every paired existing-list edit in the control made three whole-document
lexer calls and requested one full render. The shortest normalized
whole-document input measured 519,937 characters, above the 95% cutoff.
The ordinary and newly created row controls requested no full render.
For the separate
`--list-gap-timing` run, DOM then RAF p50/p95 were: first: 21.4/35.1, 30.9/43.9; repeat: 15.5/17.2, 22.0/23.2; backspace: 15.6/16.7, 21.0/26.1; delete: 14.7/16.1, 29.5/29.9.

The mounted-patch mutant on the pinned fixture kept exact source and caret
but failed the timing/redraw assertion. Independent native source-lex and
mount mutations also failed their targeted check while history, neighboring
structures, and Save/reopen controls passed. The viewed original candidate screenshot
shows the caret in Bullet 100 with the neighboring nested items and numbered
list intact. This is bounded Windows evidence, not physical IME, display
latency, or release qualification.
