# Markaloo comprehensive manual QA pass

Status: **execution pending**. This is a manual runbook, not a record of passing
tests. It covers the shipping Reader/Advanced surfaces and the opt-in Visual
editor where explicitly marked. The native owner runs it in a disposable
Windows Sandbox; this document does not authorize a release or a native run
from an authoring session.

## 1. Run setup and non-negotiable fixture

- Record operator, date, candidate revision (full SHA), build or preview
  installer path/hash, app version, Electron/Chromium versions, Windows build,
  Sandbox guest ID, profile directory, OS display scale, app zoom, window
  dimensions, input method, display refresh rate, and evidence directory.
  The 140%/100% trials mean **Markaloo's View > Zoom**; set it explicitly
  and verify the displayed zoom. Keep Windows OS display scaling fixed and
  record it separately; it is not a substitute for application zoom.
- Use an isolated disposable profile and installation. Do not point at a
  checkout or a shared profile; keep the canonical fixture read-only and never
  Save it. For private preview builds, use the
  [Preview package handoff](README.md#preview-package-handoff), including its
  source/installer/installed-file provenance and a fresh receipt. For an
  unpackaged opt-in run, follow [POC 2 setup](README.md#poc-2-markaloo-integration-unpackaged-opt-in):
  install dependencies in the disposable guest when needed, set
  `MARKALOO_WYSIWYG_POC=1` before launch, and verify that Edit opens Visual.
  The ordinary installer excludes the experiment; a normal packaged run alone
  cannot qualify Visual.
- The exact original is available to the coordinator at
  `C:\Users\madhu\.copilot\session-state\7bf5defc-871b-4f1a-b5e6-4ae587778a8e\files\wysiwyg-stress.md`.
  Copy it and its adjacent images into the guest as a **single directory**.
  Do not rename them, regenerate them, normalize line endings, download
  substitutes, or use a smaller document for performance qualification.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `wysiwyg-stress.md` | 526366 | `BA45A0489FAA969F040E7B33D0699ADD357F4680438586E255F0A81BE2966300` |
| `markaloo-file.png` | 109363 | `7D0F051CFFE8442F9270826282426E0FB4E882A31F17CD4F10F147CEE96BDD1D` |
| `markaloo-icon.png` | 238151 | `DC9000006510AA46FD5DDDEB6EED1CF1103A6C188DB780131493E0C76823F989` |
| `markaloo-logo.png` | 238151 | `DC9000006510AA46FD5DDDEB6EED1CF1103A6C188DB780131493E0C76823F989` |

The icon and logo deliberately share bytes; that is not a missing fixture.
Verify the guest originals **before** any run (PowerShell):

```powershell
$root = 'C:\qa\canonical'
$fixtureManifest = @{
  'wysiwyg-stress.md' = @(526366, 'BA45A0489FAA969F040E7B33D0699ADD357F4680438586E255F0A81BE2966300')
  'markaloo-file.png' = @(109363, '7D0F051CFFE8442F9270826282426E0FB4E882A31F17CD4F10F147CEE96BDD1D')
  'markaloo-icon.png' = @(238151, 'DC9000006510AA46FD5DDDEB6EED1CF1103A6C188DB780131493E0C76823F989')
  'markaloo-logo.png' = @(238151, 'DC9000006510AA46FD5DDDEB6EED1CF1103A6C188DB780131493E0C76823F989')
}
function Assert-QAFixture($directory) {
  foreach ($name in $fixtureManifest.Keys) {
    $path = Join-Path $directory $name
    $file = Get-Item -LiteralPath $path -ErrorAction Stop
    $hash = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash
    $expected = $fixtureManifest[$name]
    if ($file.Length -ne $expected[0] -or $hash -ine $expected[1]) {
      throw "Fixture mismatch: $name ($($file.Length), $hash)"
    }
    '{0} | {1} | {2}' -f $name, $file.Length, $hash
  }
}
Assert-QAFixture $root
```

Create a fresh copy for every trial below; preserve the originals in `canonical`.
The example `C:\qa` stands for your disposable guest evidence directory;
substitute its actual path. Verify `Get-FileHash` and byte count
again after copying; a copy with changed bytes is a setup failure, not a
product failure. Keep evidence and copies outside the checkout. Reset to a
pristine copy between independent destructive/Save trials and between
timing repetitions unless the trial explicitly calls for a sequence.

```powershell
$root = 'C:\qa\canonical'; $trial = 'C:\qa\runs\example'
New-Item -ItemType Directory -Force $trial | Out-Null
Copy-Item "$root\wysiwyg-stress.md","$root\markaloo-file.png","$root\markaloo-icon.png","$root\markaloo-logo.png" $trial
Assert-QAFixture $trial
```

The hash is setup evidence, not the final disk check: after intentional edits
capture the **new** hash and exact bytes, not the canonical hash. The
canonical bytes are UTF-8 without a BOM and use LF; never compare by normalizing
EOLs or by copying from a text editor that rewrites them. Use separate
disposable BOM/mixed-EOL controls for newline fidelity, not as substitutes for
the canonical performance fixture.

**P0 (setup):** verify all four hashes, the revision, profile isolation and
actual Visual availability; open a disposable copy and confirm Reading plus
the exact title and section anchors. **P1 (trial isolation):** independently
verify each copy, preserve the originals, and confirm the first trial's
unmodified disk hash and correct active tab before timing or editing.

### Fixture navigation anchors (use exact occurrence)

| Anchor | Exact locator |
| --- | --- |
| A | `## Beginning checkpoint`, followed by two identical `Duplicate target: review this block without touching its identical neighbor.` paragraphs; use the **second** if a trial says duplicate. |
| B | `## Tables`, then two identical 3-column tables, each with `Duplicate row 001, field 01, review state pending` through row 003; use the **second** table for occurrence-sensitive edits. The next table begins `Field 01` through `Field 16` and `Intake row 001, field 01, review state pending`. |
| C | `## Diagrams`, followed by two duplicate Mermaid flowcharts; identify the second occurrence before editing. |
| D | `## Middle checkpoint`, containing `Duplicate target...` and links to Beginning/End. |
| E | `## Lists and links`: `Bullet 001` through `Bullet 100`; `Step 001` through `Step 100`; nested bullet `Nested observation` / `Deeper observation`; nested ordered `Nested check` / `Compare the second result`; task rows `Confirm the document opened in Reading.`, `Edit a nested list item and undo the change.`, `Follow the [middle link][middle].`; the blockquote with `jump to images`. |
| F | `## Images`: two `Markaloo logo` images, `Markaloo app icon`, and `Reference-style local file icon`; verify all four occurrences and distinct image roles. |
| G | `## Source-only and sanitized markup`: `Styled span`, `<u>underlined text</u>`, `A raw block for exact-source preservation.`, `Expand this native HTML disclosure`, raw HTML table `Preserve this source`, and `<!-- Preserve this invisible authoring comment. -->`. |
| H | `## Code and prose`: `javascript`, `python` and `custom-dialect` fences, then `Passage 054, checkpoint 01` onward; `## End checkpoint` has another duplicate paragraph and `Return to contents`. |

## 2. Execution order, verdicts and evidence

1. Complete setup, then P0/P1 and S1-S3; if a blocker prevents reaching a
   feature, retain evidence and continue independent cases that can reset
   safely. Do not let a single failure suppress the rest of the run.
2. Run **every** R1-R7 at **140%** and **100%** on fresh copies, using
   the complete five-round cold/warm schedule in section 3 (not a
   two-sample replacement). Add E1-E11, N1-N6 and the H1-H6 history matrix
   below, cross-mode, and the baseline matrix. Section 9 is the growing
   issue-to-test register: append rows there and use affected-ID reruns for
   triage. After a material fix repeat all R1-R7 and latest N/H cases before
   accepting the updated candidate; do not report a prior green as current.
3. **PASS**: exact behavior and all required evidence were observed; timing
   passes its applicable gate. **FAIL**: reproducible mismatch, source loss,
   wrong target, warning, hang, visible stutter or timing threshold breach;
   identify the first failing step and exact occurrence. **UNVERIFIED**: not
   run, dependency missing, input not trusted, wrong revision/fixture, no
   correlated screenshot/paint, or a threshold endpoint unavailable; never
   infer a pass from a DOM-only check, green automated test or screenshot
   existence. A failed prerequisite blocks dependent cases: mark them
   **BLOCKED / UNVERIFIED**, not PASS. The overall pass requires all mandatory
   cases and gates, except only a recorded and explicit owner-approved
   exclusion; report exclusions separately and do not call that a full pass.
   The manual interaction verdict and the companion repository-gate verdict
   are separate; an overall PASS requires both when the gate is in scope.
4. Record `ID, zoom, trial/copy, cold/warm, input method, action and occurrence,
   expected, actual, verdict, timings, screenshot/video, source before/after
   hash, owner/tab, and failure first seen / repeat`. Capture originals (not
   contact sheets) before/after each meaningful action, any refusal or dialog,
   and final visual state. View all originals yourself; capture does not
   qualify. For a failure, preserve a short video or timestamped frames plus
   exact copy and disk bytes before retrying. If native input is not possible,
   label the trial and do not use it for native or frame qualification.
5. For each edit case: confirm current tab/heading and target before editing;
   type a unique marker such as `QA140R3`; inspect visible output; check
   Advanced's exact source and disk via bytes (not just UI). Undo must restore
   the prior source/selection where applicable; Redo restores the edit.
   Save only when requested by that case; ensure neighboring duplicate
   occurrences and unrelated media/TOC remain unchanged. Reopen after Save
   and compare exact disk bytes to the saved previewed value. Do not interpret
   a changed hash after an intentional edit as corruption.
   The Advanced textarea normalizes newlines; do not use its value as the
   exact-draft oracle. In a disposable development/preview driver, use the
   read-only `window.CustomTabs.snapshotExactEditorContent()` and export the
   string to JSON (preserving `\r`/`\n`), then outside timing write it as
   UTF-8 without adding a BOM: `Buffer.from(value, 'utf8')`. If this API is
   not accessible, mark exact-draft verification **UNVERIFIED** rather than
   substituting textarea text or a hash alone. Record original disk bytes
   before Save, exact draft before/after edit and after Undo/Redo, disk
   after Save and after reopen. Compare against `original + the intended
   splice only`: anchor the unique occurrence by section/row and exact source
   offset, and verify unrelated bytes and duplicate occurrences remain equal.
   A read-only byte comparator (arguments are actual evidence paths):

   ```powershell
   node -e "const fs=require('fs'); const a=fs.readFileSync(process.argv[1]); const b=fs.readFileSync(process.argv[2]); if(!a.equals(b)){console.error('different:',a.length,b.length);process.exit(1)}" C:\qa\expected.md C:\qa\actual.md
   ```

## 3. Timing and native evidence gates

The pass distinguishes **repository-defined** gates from **proposed manual
gates**. No general Visual snappiness gate is inferred from an older Reader
or POC benchmark. No single sample is a p95. The operator must not choose a
faster result after seeing the data or silently replace a slow trial.

| Metric / action | Source | Acceptance |
| --- | --- | --- |
| Existing mapped list text: insert, Backspace, Delete | Repository-defined, [existing list latency](../../docs/PERF-AUDIT.md#existing-visual-list-edit-latency---offline-windows-2026-12-20) | For each category and operation, DOM and next RAF medians must each be at most `max(100 ms, 4 x matching ordinary-row median)`; no whole-source lex or full redraw, and mounted row retained. |
| H1-H6 partial Bold/Italic | Repository-defined, [heading formatting](../../docs/PERF-AUDIT.md#visual-partial-bolditalic-in-atx-headings) | Candidate median at most half matching control, no whole lex or redraw, heading/TOC and selection retained; H1-H3 use the canonical file, H4-H6 use separate, explicitly marked same-size derivatives only for this comparison. |
| Eligible Visual history / native `Ctrl+Z` / `Ctrl+Y` | Repository-defined, [Visual README](README.md#visual-editing) and [audit](../../docs/PERF-AUDIT.md#visual-undoredo-for-typed-edits) | Candidate median at least twice as fast as matching control for eligible history; exact history and mounted behavior retained. This does not qualify a full-render fallback. |
| General reported latency / 140% versus 100% | **Proposed manual gate**, not repository-defined | At each zoom, collect 5 retained cold and 5 retained warm samples for R1-R7's timed steps; record median and p95 (nearest-rank; n=5 means p95 is maximum). Proposed target: user-visible p50 <= 100 ms and p95 <= 200 ms for a single input/toolbar action; Advanced entry p50 <= 300 ms and p95 <= 500 ms. These are triage gates, not a certified SLO or a permission to waive the user's snappiness requirement. |
| Cross-zoom and frame quality | **Proposed manual gate**, not repository-defined | 140% must not be more than 25% slower than 100% at either p50 or p95 **and** more than two display-frame periods slower (e.g. 33.3 ms at 60 Hz), if 100% is valid; report either way. No visible multi-frame hitch or unresponsive caret/toolbar in an otherwise passing trial; classify as FAIL if observed, even when a timer is green. |

Companion commands for the repository-defined gates (run by the native owner
only, separate from manual verdicts; preserve stdout and JSON outside checkout):

```powershell
$candidate = 'C:\qa\candidate'
$env:MARKALOO_VISUAL_MANUAL_STRESS = 'C:\qa\canonical\wysiwyg-stress.md'
$env:MARKALOO_LIST_PERF_REPORT = '0'
$env:MARKALOO_LIST_PERF_REPRESENTATIVE = '0'
Push-Location $candidate
node_modules\.bin\electron.cmd poc/wysiwyg/markaloo-check.cjs --list-text-perf
Pop-Location
```

The list probe runs insert, Backspace and forward Delete; retain all mapped
categories plus matching ordinary-row and newly-created controls. It writes
`list-text-perf.json` in the printed evidence directory; record per-category
and operation DOM/RAF medians and mounted/lexer/render observations. It is not
a substitute for R5's first character in a new bullet.

Heading comparison: the pinned baseline is
`e9afaf0a7f092cc1ee4e1337678a0437705c508c`. Run the baseline and candidate in
separate disposable source copies with the same guest and driver; never
change a checkout while it is running. The baseline run verifies its exact
Git blobs. **Overlay the exact candidate driver revision**
`47bc21ab89f720e95e6e825075edb5ba33fe10c9` in the baseline copy: copy
`poc/wysiwyg/markaloo-check.cjs` and `poc/wysiwyg/heading-format.cjs` from a
checkout at that revision, leaving all product files at the pinned baseline.
The baseline runner exists but lacks the heading dispatch and helper; neither
can be omitted. Use `git -C <baseline> status --short` and record that only
the two driver files differ (`markaloo-check.cjs` modified,
`heading-format.cjs` untracked); never overlay product source. Use:

```powershell
$candidate = 'C:\qa\candidate'
$base = 'C:\qa\heading-baseline'
Copy-Item "$candidate\poc\wysiwyg\markaloo-check.cjs","$candidate\poc\wysiwyg\heading-format.cjs" "$base\poc\wysiwyg"
git -C $base status --short
$env:MARKALOO_HEADING_BASELINE = 'C:\qa\heading-baseline.json'
$env:MARKALOO_HEADING_TIMINGS = 'C:\qa\heading-baseline.json'
Push-Location $base
node_modules\.bin\electron.cmd poc/wysiwyg/markaloo-check.cjs --heading-format-baseline
Pop-Location
Push-Location $candidate
$env:MARKALOO_HEADING_TIMINGS = 'C:\qa\heading-candidate.json'
node_modules\.bin\electron.cmd poc/wysiwyg/markaloo-check.cjs --heading-format-stress
Pop-Location
```

History comparison: the audit's baseline is `1308af8cfd02a4339760b50115d29922398bb9ff`.
Run baseline and candidate separately, using the same guest/driver and
disposable copy. Overlay only `poc/wysiwyg/markaloo-check.cjs` from driver
revision `47bc21ab89f720e95e6e825075edb5ba33fe10c9` into that baseline
checkout; it lacks the `--history-stress`/`--history-baseline` dispatch.
Record `git -C <baseline> status --short`: only that runner may differ.
The baseline must report real whole-render and whole-lexer
controls; the candidate must not rely on those paths for eligible history:

```powershell
$candidate = 'C:\qa\candidate'
$base = 'C:\qa\history-baseline'
Copy-Item "$candidate\poc\wysiwyg\markaloo-check.cjs" "$base\poc\wysiwyg"
git -C $base status --short
Push-Location $base
node_modules\.bin\electron.cmd poc/wysiwyg/markaloo-check.cjs "--history-stress=C:\qa\canonical\wysiwyg-stress.md" --history-baseline > C:\qa\history-baseline.log
Pop-Location
Select-String 'HISTORY_STRESS ' C:\qa\history-baseline.log | ForEach-Object { $_.Line.Substring($_.Line.IndexOf('HISTORY_STRESS ') + 'HISTORY_STRESS '.Length) } | Set-Content C:\qa\history-baseline.json
Push-Location $candidate
node_modules\.bin\electron.cmd poc/wysiwyg/markaloo-check.cjs "--history-stress=C:\qa\canonical\wysiwyg-stress.md" "--history-compare=C:\qa\history-baseline.json"
Pop-Location
```

For both baselines, require a zero exit, fresh receipt timestamp and
nonempty expected JSON (heading: five valid samples per case; history:
nonempty `HISTORY_STRESS` object with whole-render/lexer controls) before
starting the candidate comparison. A baseline with ignored flags is not a
comparison, even if its process exits zero.

If a pinned baseline is unavailable, mark that repository gate UNVERIFIED; do
not select a different revision silently. The list-edit control in the audit
is `d3a1860407436806e2c4ba00665f5d67ae80f919`; the current list runner
provides its ordinary-row controls and timing gate without requiring that
historical revision in every candidate run. The 140% manual protocol below
is not that automated comparator and does not replace it.

Timing protocol:

- For each timed scenario/zoom, complete a separate cold process trial and a
  warm trial in that process. **Cold** means quit every Markaloo process, use
  a fresh disposable profile and copy, open the exact document, wait for
  Reading's intended anchor, set/verify app zoom in Reading, then Edit/Visual
  and the stated target. Do not pre-warm with a practice edit. **Warm** means
  repeat in the same live tab
  after the initial action, restoring the same baseline with Undo or a fresh
  copy/reset as stated; do not count a reset or opening as part of the action.
  Run rounds 1-5: `100 -> 140`, `140 -> 100`, `100 -> 140`,
  `140 -> 100`, `100 -> 140`. Each zoom in each round gets one fresh
  process (10 launches total per timed scenario), exactly one retained cold
  sample and one retained warm sample per process, yielding five cold and
  five warm samples at each zoom. Reset to the same baseline between cold and
  warm (Undo or disposable copy) outside timing; do not pre-warm cold. Keep
  one unscored practice per action only if necessary, separately labeled.
- The 10 launches apply **per timed action/variant**, not once for an entire
  R scenario: R2 Delete and Backspace; R3 direct first key and separately
  clicked controls (clicked controls functional-only unless timed); R4 entry
  and Raw edit (Preview shares the Raw trial); R5 new-bullet Enter/first key
  versus mapped final Backspace/first key plus forward Delete; R6 end and
  middle split (each Enter/first key); R7 each of Bullet off/Numbered/Enter/
  key, plus a separate primary chain for handoff. R1 is functional-only.
  For a multi-action chain, record each action separately, but a later action
  is **cold process, post-setup**, not independently cold for that action;
  use the individual action's launch for its independently cold sample.
- R5's last-character setup and R7's three-item setup can be persisted to
  disposable copies; quit after setup and cold-launch those copies to isolate
  the measured action. Also retain a separate R7 in-session chain mirroring
  the user's steps; label it `cold process, post-setup`, not a fresh-action
  cold trial. Never mix the two populations.
- Use actual mouse/keyboard input: pointer click/double-click/drag, Tab,
  Enter, Backspace/Delete, typing and toolbar clicks. Record whether the
  trusted input was Electron-delivered via an approved driver or the guest's
  physical keyboard/mouse; do not imply physical hardware when it was
  simulated. Avoid scripted DOM edits, synthetic selection, sleeps as timing
  endpoints, or posting all text in one burst. Use the same input for both
  zooms; use a single character for first-character probes.
- Start at the input event (or the actual trusted dispatch with its capture
  timestamp); record **user-visible response** separately: the time a real
  observer can first see the caret/text/list marker/Advanced pane at the
  intended target, not when a timer fires. Prefer a synchronized native
  capture/video with the guest display's refresh rate and timestamp; identify
  the exact frame or state when unavailable. For compositor qualification,
  require an observed frame tied to that exact input/target; screenshot
  existence, RAF callbacks and DOM-only readiness are not compositor evidence.
- Independently record DOM/caret readiness and next-RAF time if available;
  identify each endpoint and never add these together or substitute them for
  visible response. Record no full-render/whole-lexer work when available for
  the exact case; absence of instrumentation is UNVERIFIED, not zero. For
  Advanced entry, stop the response timer when Raw is usable **and** the
  preview is correct; also record separate first pane/usable Raw/preview
  endpoints. For an edit, stop at exact visible character/caret/marker; do not
  count a later whole-document loading overlay as a success.
- Save raw samples and timestamped screenshots/video per trial; calculate
  sorted p50 (average of middle two for even counts) and nearest-rank p95
  (`ceil(0.95*n)`), including slow failures. State n explicitly and distinguish
  one cold from a warmed cache. Report visible, DOM, RAF and compositor results
  separately; never relabel an automated DOM receipt as manual acceptance.

| Timed action | Start / stop and required separate observation | Warm reset / mounted or render evidence |
| --- | --- | --- |
| R1 double-click | Functional only (selection and no popup), not timed; inspect visual state. | Reset selection; padding positive control separately. |
| R2 deletion | Delete/Backspace input -> empty exact cell and caret/selection settled. | Undo restores list and neighboring plain text; redo empties it; unrelated duplicate table retained. |
| R3 Bullet off / first key | Toolbar click -> bullet removed and writable caret (no intervening click); first key -> exact visible plain text at that caret. | Undo to empty bullet; no list warning; immediate line click and one-line-lower click are separate reset controls. |
| R4 Advanced entry | Click -> first visible pane, usable Raw, correct Preview; separately record exact mounted Preview at entry. | Return to Visual then reselect same target; record no redraw/reuse of mounted Preview at entry when observable. |
| R4 Raw edit | Trusted key -> exact Raw character (single-action gate); then separately record correct Preview after the existing 400 ms raw debounce. Proposed Preview p50 <= 500 ms, p95 <= 600 ms from final key (debounce plus 100/200 ms); failure is FAIL. | Restore via Undo; require one `renderGeneration` increment for the local edit, mounted target table and unrelated Preview image/TOC reference before/after debounce, and no whole-document render for each eligible edit; missing proof is UNVERIFIED. A stale-map rebuild is separate. |
| R5 Enter / final Backspace / first key | Each separate: input -> exact new empty item; last Backspace -> empty mapped item; first key -> exact character. | Undo/refill or fresh copy; do not include setup. Also run forward Delete plus matching ordinary-row controls for the repository gate. |
| R6 Enter / first key | Enter -> new paragraph caret; then first key -> exact visible character. Run separately at paragraph end and inside text. | Undo to paragraph end or mid-text caret; retain same location, no initial practice key. |
| R7 Bullet off / Numbered on / Enter / key | Four separate samples: each toolbar/key input -> exact marker/caret/text. | Undo conversion/Enter sequence between rounds; R7 conversions must retain mounted list/paragraph where eligible and report any full render/lexer. |

Each timed row records visible, DOM/caret, next RAF and compositor separately
when available. For R4 entry and R7 conversions, capture `renderGeneration`
and mounted references before/after (outside timing); entry expects unchanged
generation, R7 conversions expect mounted identity/no whole render, and R4
Raw local edit expects the one increment above. Any missing endpoint or proof is
UNVERIFIED, never zero; visibly slow action still fails independently.

## 4. The seven 140% reports, with 100% controls

### R1 - Double-click a word in a table must not open the table popup

1. Open a clean trial at B; enter Visual. In the second duplicate table,
   double-click the word `Duplicate` in `Duplicate row 001, field 01,
   review state pending`; leave the selected word untouched for one second.
2. Expect exactly that word selected, caret/selection in that cell, no
   `Edit table` popup, no draft change and no neighboring table edit.
   Double-click unused **padding** in that same cell as a positive control:
   the structural editor should open, cancel must leave source unchanged.
3. Repeat on a wrapped table cell (`Intake row 001, field 01...`) and at
   a zoomed, scrolled duplicate; repeat 100% as control. Check that a single
   text click still places a caret and a drag still selects the intended
   range. Record selection and popup absence/presence separately.

### R2 - Delete the entire content of a table cell containing list items

1. In B's second table, select the complete `Duplicate row 001, field 01,
   review state pending` in one cell; click **Bullet** and type Enter between
   items as needed to produce at least two list items. For the gesture trials
   in step 2, create a separate disposable copy with exactly
   `Alpha <ul><li>Beta</li><li>Gamma</li></ul> Omega` in that cell (using
   an exact Advanced splice if needed); record setup and verify the rendered
   list before testing. Keep this control separate from an unmodified
   canonical input trial.
2. On separate fresh copies use mouse drag forward and backward from
   before `Alpha` to after `Omega`, Shift+arrows from one end to the other,
   and Home/Shift+End where it reaches the cell boundary (not a wrapped
   visual line). Also trial triple-click and Ctrl+A separately: record
   exactly what they select; if Ctrl+A selects the whole document, it is
   not a cell-selection pass, and do not delete from that state. For each
   gesture screenshot the highlight and record selected text before pressing
   Delete; repeat Backspace separately. The forward/backward drag and
   Shift+arrow paths must select exactly all cell content (including the
   rendered inline list and neighboring words) and leave adjacent cells
   untouched. Expected after Delete/Backspace: cell becomes empty, row and table
   remain, no popup, no other cell or duplicate table changes, one undoable
   edit. Undo and Redo restore/clear the exact source; Save and reopen
   preserve empty cell/structure. If partial selection is refused, ensure
   the whole-cell path is not incorrectly substituted for that control.
   As a separate negative, select only `Beta` inside the inline list and
   Delete; record its supported local behavior or explicit refusal, and
   verify exact source if refused. Do not call that whole-cell acceptance.

### R3 - Typing on the immediate post-list line

1. In B's second table select an ordinary cell (row 002, field 01); select
   its text, apply Bullet; split into at least two items with Enter. Press
   Enter to make a new empty bullet. Click the active **Bullet** button to
   turn it off. Expected: new bullet disappears; the prior bullets remain.
2. First type `Q` **immediately after Bullet off, without clicking or moving
   focus**; continue `A140R3`. Expected: `Q` and subsequent text appear at that
   caret, outside the list, immediately; no warning, no lost key, no extra
   paragraph, and no need to click a second line. Measure `Q` from input.
   Then on **separate reset copies**, click the immediate line directly below
   those bullets (not the next blank line), verify its caret and type; also
   click the line *below* the immediate line as a separate control.
3. Repeat Enter on an empty bullet, Bullet off, direct typing, Undo/Redo,
   Save/reopen. Test the document-body list gap separately in E1.

### R4 - Advanced entry and edits inside a table in Raw

1. At B's second table, enter Visual, select the exact row 001/field 01
   target, click **Advanced**. Measure from click to usable Raw, correct
   Preview, and full readiness separately. The same tab, exact draft and
   target/scroll survive; no blank pane or stale duplicate.
2. In Raw place caret within `Duplicate row 001, field 01, review state
   pending` of the **second** table; type a single unique character and
   continue text. Expected: fast exact source edit, correct Preview cell,
   unchanged neighboring table and unrelated media/TOC, no whole-document
   repaint for an eligible isolated edit where observable. Repeat a mid-cell
   edit, select/replace a range, Undo/Redo, then Save and reopen. If a
   structural fallback is required (e.g. changed pipe boundaries), label it
   separately; it is not a substitute for this isolated edit.
3. Repeat entry from an end-of-document position, and at 100%; return to
   Visual without discarding an unsaved draft. Check Raw caret/selection and
   Preview position independently, including at a wrapped line.
4. In separate ready-map and stale-map trials at both zooms, after the local
   table edit settles, wheel/scroll Raw to `## Lists and links` and verify
   Preview reaches that occurrence; then wheel/scroll Preview to `## Images`
   and verify Raw reaches that source. Ready-map: wait for
   `editorScroll.diagnostics().ready` and `matchesSource` before entry.
   Stale-map: enter Advanced immediately after a Visual edit before deferred
   work settles, or a natural owner change; prove `matchesSource` is false
   or a fresh build is required, then type immediately in the second table
   without waiting. Do not call a manual invalidation API as setup. After
   settlement, verify bidirectional synchronization and that deferred work
   cannot move either pane back. A missing ready/stale setup is UNVERIFIED.

### R5 - Slow list operations in "Lists and links"

1. At E, create a new bullet at the end of `Bullet 100` with Enter; type
   one key `Q` immediately. Measure Enter-to-ready and `Q`-to-visible
   separately. Expected: new bullet, first character at its caret, no wait
   or redraw that moves the viewport. Repeat at `Bullet 008` (nested
   children), `Step 008` (ordered), and `Edit a nested list item...` (task).
2. In separate fresh copies, shorten an ordinary bullet to one remaining
   visible character using an exact selection in Advanced **only to set up**
   the fixture (record setup); reopen in Visual. Press Backspace on that
   final character, time it, and expect an empty editable item whose marker
   remains, caret stays on the item, and the next Backspace/typing behavior
   does not silently drop the marker. Undo/Redo preserve the row and caret.
3. On an empty but existing bullet, type the first key `R`; time from key
   to visible character. Repeat a created bullet, a tight nested item, an
   ordered item and a task item with a verified plain text run. Check
   neighboring links/checkboxes and preserved nesting. For a mapped
   list-text lane, the repository-defined timing gate in section 3 applies.
   A first-key delay in a newly created item is **also** a failure even if
   an old mapped-row benchmark is green. Separately, at `Bullet 008`'s
   `Nested observation`, shorten to its final `n`, Backspace it to empty,
   inspect the still-mounted empty row/caret, type `R` to refill, and run
   exact Undo/Redo and Save/reopen. In another reset, select an ordinary
   interior character in a mapped row and press forward Delete; record exact
   change and timing, then repeat at the ordinary-row control. Do not
   substitute a newly created bullet for this mapped nested row.

### R6 - First character after Enter in a paragraph

1. At H, place caret at the end of `Passage 054, checkpoint 01`'s visible
   paragraph. Press Enter; observe the new paragraph caret and type one key
   `T` immediately. Record Enter-to-new-caret and `T`-to-visible separately;
   type `A140R6` afterward. Expect the first character just as responsive
   as subsequent ones; no scrolling jump, loss or delayed burst.
2. Repeat with a short ordinary paragraph at D (duplicate target) and at
   H's final writable `Passage 107, checkpoint 01` paragraph (the last authored prose
   before `## End checkpoint`). Repeat a second Enter (empty lines), arrow between
   authored lines, and text in that gap. Undo/Redo, Save/reopen and exact
   neighboring separators must be retained. Also repeat at 100%; a green
   warm trial does not excuse a cold first-character failure. Separately use
   a verified derivative with a writable final paragraph literally at EOF
   (the canonical document ends in two links); label it a derivative and
   never use it as the unchanged canonical performance run.
3. In a separate timed variant at H, place caret in the middle of
   `Passage 054, checkpoint 01` (between two words, not at the boundary),
   press Enter and immediately type `T`. Use the same cold/warm 140%/100%
   schedule, record Enter and first key separately, and verify exact split
   source, caret in the second half, and that Backspace can join the split.

### R7 - Middle bullet -> plain -> numbered -> Enter

1. At H, use an ordinary writable paragraph gap after `Passage 054` (on a
   disposable copy); add three separate plain text items by making it a
   bullet and pressing Enter twice (e.g. `QA140 left`, `QA140 middle`,
   `QA140 right`). Record setup and use a fresh disposable copy with that
   exact setup for each timed trial; setup is not part of the timed action.
   Select the **middle**
   bullet. Press active Bullet to remove its marker; expect that item plain
   without touching siblings. Now press **Numbered** directly, **without
   clicking or reselecting**; verify focus/selection survives Bullet off;
   expect the selected middle item to be `1.` (the surrounding items stay
   bullets; no unrelated run is renumbered). Press Enter; expect `2.` in the
   new item; type `Q` immediately, then `A140R7`.
2. Expected: no extreme pause, new numbered item, exact caret, and fast
   first character; neighbors and source structure preserved. Measure
   Enter and first key independently, both cold and warm, 140% and 100%.
   Undo/Redo through conversion and Enter; Save/reopen on a fresh trial.
3. Repeat selecting the middle by mouse drag and by caret/keyboard, and
   repeat from an existing list in E on a disposable copy. Keep reselection
   between Bullet off and Numbered as a separate reset control, not the
   primary handoff. Check that
   selection direction, surviving ordered suffix and neighboring nested
   children do not change. Record separately a refusal on protected markup.

## 5. Related edges and no-regression checks

All cases below are manual and may use a separate copy; the canonical large
document remains the primary fixture. Small fixtures are allowed only for
isolated empty/BOM, malformed, or impossible-to-isolate edge cases, never for
performance qualification. For a missing feature, report it as unsupported
only if the current surface really does not expose it; do not invent a menu.

| ID | Manual steps | Expected and evidence |
| --- | --- | --- |
| E1 | At E or a disposable ordinary list, Bullet off on an empty middle item; click the immediate gap and type; repeat at a trailing empty item and between two lists. | Plain caret receives the first character; split list sides remain correctly ordered and nested; no placeholder text saved. Undo/Redo, exact Save/reopen, and two separate reset controls. |
| E2 | At E select `Bullet 008` and its next ordinary row with a backward drag, then apply Bullet/Numbered; select across a protected link/table as a negative control. | Only selected rows touched; suffix numbering, nesting and reference link survive; cross-cell/protected selection refuses without a partial change. Repeat in popup cell formatting. |
| E3 | At B's second table, single-click text, drag across a word, double-click text and padding, and select an entire cell. Select a range in two cells; then use Bold/Italic/Inline Code. | Single click caret; double-click word selection, not editor; padding opens editor. Cross-cell selection cannot silently format one cell. Formatting in a single editable cell remains exact; use popup for paste, complex mixed escaped/formatted content, or unsupported direct edits. |
| E4 | At B, select part of a cell, then select all; apply Bold/Italic/Inline Code in Visual and Edit Table; Shift+Enter and Enter in a supported popup list; paste a fenced Markdown code cell, update, Save/reopen. | Formatting targets the selected exact range; typed Markdown delimiters in popup are literal, Shift+Enter inserts break, Enter continues a supported list (otherwise moves down). Escaped fences stay fenced code, not literal `<br>`/fence text; outside whitespace, neighboring columns/rows and exact source survive. |
| E5 | At B, click Table on second duplicate; edit grid, insert above/below, remove row and confirm/cancel, move row up/down, then column left/right in whole-table edit; repeat selected-row mode. In separate fresh copies, select a data cell and Delete column (confirm/cancel), and Number column (confirm/cancel). | Correct occurrence only; cancel/backdrop leaves draft unchanged; true header cannot be removed; row deletion always confirms; columns cannot move/insert/delete/number in selected-row mode; `Select a cell first` before structure actions. Delete column removes only selected column (cannot remove the last); Number column replaces only data values with sequential `1..n`, not header, and confirmation/Cancel are separate; Update one document Undo, not Save. Resize, scroll and inspect narrow/short window. |
| E6 | At E select text beside a link, at a task checkbox, and at nested list text; type/Backspace/Enter; move focus outside and back; use arrows across editable blocks and protected content. | Link/checkbox/marker remain uneditable; plain runs can be edited; trusted split retains children/checkbox state and caret. Arrow crossing is in document order and does not change source. Use Advanced for unsupported continuation markup. |
| E7 | At H select a partial word in a writable paragraph and in a heading; Bold/Italic; select a whole paragraph; style H1-H6 and Text in separate copies; try multiline code style and Ctrl+U. | One Undo, exact selection direction, no unrelated media/TOC redraw; style choices are `Style`, `Text`, `H1`-`H6`. `Ctrl+U` directs to Advanced without source edit; there is no Visual underline command. Existing `<u>` prose is opaque in Visual; edit it only in Advanced. |
| E8 | At H open a known code fence with Code, choose another bundled label and Apply; Cancel/invalid/stale target must not mutate. At G edit safe inline HTML and a raw HTML block only in Advanced. | Relabel only target fence, not duplicate/neighbor; unknown/custom-dialect code stays read-only in Visual; preserve exact fence/markup and EOLs (and BOM where present in separate control). Check malformed/fenced `raw-html` recovery separately in S3. |
| E9 | At a writable Visual paragraph, press Enter inside its text (not at its boundary); at the start of the second half press Backspace. Repeat in a flat list and after Undo restores the split. At H drag across writable paragraphs, apply Bold/Italic/Bullet; use `Ctrl+U` on a selected word and a protected cross-block selection. | Trusted split joins at exact caret, one Undo restores split; ordinary pre-existing boundaries must not join. Drag formats only the selected part, leaves unselected prose and other blocks intact; protected selection refuses with no partial edit. `Ctrl+U` is a red-tinted banner directing to Advanced, not a source edit; **Dismiss Visual edit warning** clears it without mutation. |
| E10 | At H use the Visual toolbar's Mermaid icon at an empty paragraph gap; choose a template, insert, Undo/Redo; at F select a standalone image and use Image to remove it, then insert a local standalone image at a writable gap. | Insertion is one exact document Undo step, not Save; adjacent media retain their occurrence and position. Cancel leaves gap/source unchanged. Removing an existing standalone image is distinct from deleting its file; the local file must remain. |
| E11 | In a disposable guest with a known IME (record layout), compose text in a writable Visual paragraph; cancel composition, refocus, and recover through Advanced. In Advanced, complete a mixed-script edit, Undo/Redo, Save, then return to Visual. | Visual refuses IME editing without changing exact draft/history/disk; a transient OS preedit is not evidence of admitted text. Focus recovery and Advanced composition work; if the input method is unavailable mark this case UNVERIFIED, not PASS. |

## 6. Application-wide baseline matrix

| ID | Manual steps | Expected and evidence |
| --- | --- | --- |
| S1 - startup / second instance | Launch a fresh profile; view Welcome, version badge and offline **User Guide**; close last tab to return to Welcome. Open a file via `Ctrl+O`, cancel chooser, then open via drag/drop. Launch a second instance with another disposable `.md`/`.mmd` path; repeat with the same existing path. | Current document opens in Reading; a single tab is labeled; no blank welcome/editor. The existing process should hand off to the current window/tab, not duplicate it; record window count, active tab, and file path. A canceled chooser changes nothing. The guide must work offline. |
| S2 - tabs / disk / restore | Open stress plus two separate disposable small sidecars; switch and scroll each. Close/reopen tab; close and relaunch app; change an inactive file externally and activate it. Change active clean file externally; use Reload and Dismiss separately. Edit background tabs, refresh active Reader with Ctrl+R, then revisit them; try reload while active editor is dirty. | Per-tab scroll, drafts and selection survive switches; open tabs restore after restart. Background clean file reloads quietly on arrival; active clean file prompts for refresh (Reload vs Dismiss); wrong tab must not refresh or discard another tab. Active refresh must not revert other tabs to stale content; editing disables reload and must not discard a dirty draft. |
| S3 - conflicts / recovery | In separate copies: edit stress in Visual; externally replace one known line (different length); Save and choose each of Cancel, Use disk version, Overwrite, and merge non-overlapping changes in distinct trials. Repeat disk changes again during review; delete a file externally, retry Save, and restore access; use a missing/invalid path and a broken Mermaid fence. In a separate small copy, place `@@@html` with trailing space, then a safe `<div>QA raw frame</div>` and `@@@` on the next line; repeat with a missing closing fence, then repair it in Advanced. | No silent loss: Cancel preserves both, Use disk adopts exact disk text, Overwrite only if reviewed disk still matches; changed-again must refuse. Merge only non-overlapping edits and leave disk untouched until Save. Deletion/Save failure explicitly refuses or recovers without recreating unexpectedly; unrelated tabs remain intact. Bad Mermaid fence must not block later valid diagrams; the valid trailing-space raw fence renders in its sandboxed frame, not mangled prose; an unclosed fence must not break neighboring Markdown or lose source, and repair recovers. |
| S4 - Save / Save As boundary | Make a unique edit, inspect disk before Save, press `Ctrl+S`, confirm disk hash/bytes, reopen; repeat Advanced Save while Preview is pending. Inspect File menu and context menus for Save As. Test Save while two rapid edits are pending and a second tab is dirty. | Save overwrites active file; pending Preview must not alter saved bytes. No Save As command is exposed in the current File/menu implementation: **do not invent it**; use a filesystem copy beforehand or `Export as PDF` as a separate rendered copy. If a candidate explicitly adds Save As, test chooser/cancel/new-path/draft separately and record it as a new surface. |
| S5 - Reading / modes / position | Open B and scroll to E/H; click a TOC link, use Back/Forward in this document, then Edit -> Visual -> Advanced -> Visual -> Exit. Repeat with a Visual caret, without caret, and after a Raw caret edit. | Modes share exact owner/draft and document position; selected/visible anchor remains correct. Reading stays read-only; visual toolbar is compact; Advanced keeps Raw/Preview splitter (default 40/60, drag, double-click reset); no stale TOC, no position jump or invented caret. |
| S6 - TOC / folds / navigation / scroll | Toggle global TOC; click `Beginning checkpoint`, `Middle checkpoint`, `End checkpoint`; scroll manually, test current row, collapsed heading H1-H6 where present; expand/collapse; Search for a repeated anchor and use Back/Forward/Alt+Left/Right where supported. | H1-H6 are hierarchical, duplicate occurrences stay distinct; current row follows actual scroll; folds preserve exact heading/source and position. Heading text drag must not fold; plain click folds; keyboard links navigate correctly. No hidden target, jump to wrong occurrence, stale selection or clipped sticky header. |
| S7 - Search / selection / clipboard | `Ctrl+F` search `Duplicate target`, `Bullet 100`, and absent term; use Enter/Shift+Enter and Escape; repeat with TOC open. Select rendered prose, use Copy and Copy as Plain Text; select all; copy a code block/image source via context menu. | Live highlight/counter and previous/next wrap correctly; closing restores focus; clipboard preserves expected selection/plain text, code text and exact image source. No search in another tab. |
| S8 - toolbar / history / keys | At H, select forward/backward across ordinary prose; apply B/I, inline Code vs whole-block Code; use lists and style H1-H6; focus toolbar with Tab/Space; test Ctrl+B/I, Ctrl+Z/Y, Ctrl+S, Esc and Ctrl+U. At a code fence, choose Text to add prose. In an unpackaged build, test F12 separately from document editing. | Exact selected text and Undo grouping; redo clears after new typing; no history leakage between tabs. No Visual underline, direct link insertion or indentation button is exposed: use Advanced raw Markdown for links/indent where supported; do not invent toolbar controls. Keyboard focus and refusal are visible. F12 opens development tools only in an allowed unpackaged/development build; never require it in an ordinary package. |
| S9 - Markdown and HTML | In Reading and Advanced Preview inspect H's known/unknown fences, E's numbered/nested/task lists, links and blockquote, G's inline/raw HTML, disclosure and raw table; use Advanced to change a safe span. | Syntax highlighting for bundled languages (unknown remains plain), code copy, full Markdown/HTML fidelity and sanitized safety; safe raw HTML frame/size works, CSS cannot fetch a remote resource, script/iframe/form do not execute/navigate; exact source preserved. Relative links target correct occurrence; external unsafe links do not replace the app. |
| S10 - media / links | At F inspect all four image occurrences in Reading/Visual/Advanced; click a standalone image and edit path/alt/title; choose Open..., then Cancel; edit a separate copy to a relative and absolute image path; test a linked/reference/raw-HTML image. At E activate local heading and reference link. Insert/remove a standalone image as E10, and open the image popup at F. | All three local assets load offline (including repeated logo), with alt/title preserved and correct order. Valid relative paths resolve beside the Markdown; invalid path refuses or explicitly fails, never fetches another file; linked/inline/reference/raw HTML images remain Advanced-only. Click/keyboard link navigation keeps correct heading/target. Popup supports zoom/pan, Reset View, and Save as PNG/JPG to separate disposable paths; Cancel does not write. |
| S11 - Mermaid / tables / popups | At C click second duplicate Mermaid, edit label to `Updated QA` through existing editor, preview valid/invalid, Cancel/Apply; repeat in other tab. At B open/resize table popup and insert a new 3-column/2-row table at a caret; use 0 data rows as separate control. At C open the diagram popup, pan/zoom/reset and Save as PDF; in an empty gap exercise Mermaid templates (Flowchart, Sequence, Class, State, ER, Gantt, Pie, Git Graph, Timeline, Mind Map, XY, Quadrant). | Only exact selected occurrence changes; no stale dialog target after tab/mode change; invalid Mermaid leaves source/history; valid update one Undo and does not Save. New tables default 3 columns/2 data rows with editable header; header-only 0 works. Dialog stays in viewport; Cancel and focus return correct. Popup pan/zoom/reset and PDF export work; templates populate preview and Insert commits only once. |
| S12 - notes | At A in Reading select prose, Add Note, choose color, title/content and Save; test text, image and floating label, six colors, All Notes search by ID/title, Find Note, edit/delete, hide/show, and restart. Create a note and close without editor Save. Check the commands in Visual and opt-in Advanced; test ordinary packaged Advanced separately. | Notes are created/found/edited/deleted in Reading in the opt-in build; they are intentionally unavailable in Visual and opt-in Advanced. Ordinary packaged Advanced is separately checked for its edit-mode note commands, not assumed from the opt-in. Reading confirmation writes immediately. Highlight/tooltip and All Notes list remain correct across reload/restart; deletion and color/search work; exact source and unaffected neighboring notes survive. |
| S13 - theme / zoom / settings | At 100% and 140%, toggle light/dark, choose each scheme if exposed (light Default/Clarity/Parchment; dark Default/Abyss/Ember), follow desktop, reopen. Test zoom -/+/reset, modifier-wheel when supported, min/max, fullscreen F11, TOC, split ratio and note visibility restore. | Correct palette and focus/hover; no hidden control/clipped text at high zoom; zoom anchors target, not wrong document position. Expected actual range is 50%-400% in 10% steps; Welcome copy says 50%-200%. Record that copy discrepancy separately rather than assuming the implementation is capped at 200%. |
| S14 - export / links / security | Export as PDF in dark and light; inspect output and cancel picker; use interactive table sort/filter/page, CSV/JSON when exposed; click a local non-executable, executable and UNC link in safe fixtures; test safe external link policy separately. | PDF is forced light and opens/copies expected rendered document; Markdown stays unchanged. Sort/filter/pagination and CSV/JSON preserve values. Local permitted types follow approval; executable/UNC/unsafe protocols never launch or navigate; never use a real network/unsafe external page as a positive control. |
| S15 - close / unsaved / ownership | With dirty stress and a clean second tab, Exit Edit cancel/discard; close dirty tab and window, choose Cancel and Discard separately (tab label `Discard and close`; window label `Discard changes`). As a separate positive, press Ctrl+S then close without a prompt. While an edit dialog owns fields, try Save/switch/close; restart after a Save. | Dirty dialog asks before loss; Cancel preserves exact text/selection; Discard acts only on the intended tab. Close dialogs do not offer Save; the explicit Save shortcut is the separate case. Existing Visual field edits must settle before owner changes; stale callbacks cannot mutate another tab. No lost drafts; ordinary shutdown leaves no accidental install/launch. |
| S16 - offline / update / About | Open **File > About Markaloo** in an offline disposable profile; inspect version, Check for updates, Later/Download/Restart controls only if actually exposed. Verify known offline rendering with remote image/network disabled; never publish or install a real update during QA. | About shows runtime version and logo; packaged update behavior is separate from private preview (which does not check). Offline rendering of local Markdown, images and Mermaid works; notice state must not masquerade as a successful update. Use controlled updater evidence if required, not a network call. |
| S17 - menus / history / contextual actions | Open recent paths through File > History; right-click recent item to copy path, open containing folder and remove from recent; right-click a tab for copy/open folder. In ordinary edit, use context Edit Text, Make List, Remove Formatting, Delete Table and Delete Mermaid. At B drag a rendered table column divider; repeat in narrow and wide layouts. | History is capped to 100, removal leaves the file intact, copy/open folder target is exact, tab menu never targets another tab. Context actions apply only to their current owner; destructive table/Mermaid removal is undoable and does not Save. Column resize changes presentation only, not source; neighboring content remains reachable. |

Run ownership: S1-S6, S9-S11, S13-S17 are required for the standard
package/Reading baseline as applicable and for the opt-in/private preview
where a Visual surface is explicitly named. E1-E11, R1-R7, N1-N6 and the
H1-H6 history matrix require an opt-in/private preview with Visual available;
N1 and N3 must also record the ordinary packaged Advanced baseline separately
where applicable. S7-S8 are shared controls;
run keyboard/clipboard in both, with Visual-only toolbar actions in the
opt-in. S12 must record Reading/opt-in editing vs ordinary packaged Advanced
separately; S16's shipping updater must be exercised on a standard package
with controlled update evidence (private preview alone is UNVERIFIED).

## 7. Completion and handoff

Use a compact checklist in the evidence folder:

```text
Candidate SHA / package / profile / guest / OS / refresh / zoom / operator:
Canonical fixture and adjacent hashes verified (yes/no, guest paths):
P0 setup / P1 trial isolation / R1-R7 at 140 and 100 / E1-E11 / S1-S17:
N1-N6 / H1-H6 history matrix at 140 and 100:
ID | 140 cold/warm | 100 cold/warm | result | evidence | blocker
For each timed action: n, raw samples, p50/p95, visible/DOM/RAF/compositor,
  exact target, full-render/lexer observations, and gate source.
Screenshots/videos viewed (original paths and what was observed):
Exact disk before/after and Save/reopen evidence:
Failures / repeats / exclusions / outstanding native limitations:
Overall: PASS / FAIL / UNVERIFIED (all mandatory gates, not just green rows).
```

Historical references (not passes): [existing Visual documentation](README.md),
[customizations](../../docs/CUSTOMIZATIONS.md#visual-markdown-proof-of-concept),
[performance audit](../../docs/PERF-AUDIT.md), and parent historical receipts
under `C:\Users\madhu\.copilot\session-state\7bf5defc-871b-4f1a-b5e6-4ae587778a8e\files`
(including `native-receipt.md`, `list-text-perf.json`, `cold-bullet.json`,
`cold-paragraph.json` and `native-eof.json`). The older named
`WINDOWS-VISUAL-ACCEPTANCE.md` reference was not present in this checkout; it
is not a substitute for running this document. Keep historical receipts
separate from new candidate evidence; they do not close current reports.

## 8. Latest report: Advanced locality, list deletion, empty cells and history

These are **additional mandatory cases**, not replacements for R1-R7 or E1-E11.
The product owner executes them; this section does not authorize the document
author to run native UI. Use the exact four-file manifest in section 1 on
every performance trial, including all N/H cases with timing. The report
screenshot is
`C:\Users\madhu\.copilot\attachments\1cadfe2d-2436-4b6c-b7b7-07939dd0d07a-clipboard.png`
(121445 bytes, 1218x774, SHA-256
`42A96F3BA590585942E2CF16DB12682B80B68E944ADB5260CD318BF5972E7BFA`).
It was viewed: red banner says **This Markdown change is ambiguous. Use Advanced
in Markaloo.** The highlighted `Bullet 006: inspect this entry before moving
to the next block.` is followed by ordered items `1. Bindana`, `2. rsDfsadf`,
`3. sdfsdf`, and then `Bullet 007`. The screenshot is a target and a failure
signature, not a pass or a fixture; reproduce its selection and note if a
different spelling is used. Keep the screenshot alongside the trial evidence.

### N1 - Advanced edits in Lists and Links, between/within tables, pictures and Mermaid

1. On fresh copies enter Advanced at `## Lists and links`. At `Bullet 006`,
   click Raw inside the **same** plain text, insert one unique ASCII key
   mid-word, pause past the 400 ms preview debounce, then type a second key.
   Repeat at `Step 006`, `Nested observation`, and in the paragraph between
   the two adjacent list runs, if a writable plain paragraph exists in the
   trial (otherwise add one to a disposable setup and record it separately).
   Check that the edit stays in the exact row/occurrence, not `Bullet 007`
   or a duplicate. Repeat at 100%/140%, cold/warm.
2. At `## Tables`, repeat in the second duplicate table's row 001/field 01,
   in a middle field of the wide Intake table, and in prose **between** the
   two duplicate tables (setup: add a unique paragraph to a disposable copy
   only if there is no authored prose there). At `## Images`, type inside a
   prose gap between the two `Markaloo logo` occurrences; at `## Diagrams`,
   type in a prose gap between the two duplicate diagrams. Keep these as
   distinct setup-backed controls if a gap is created. If no authored prose
   exists between occurrences, first exercise the exact canonical blank
   separator/caret with no source setup, then separately add a marked prose
   paragraph on a disposable copy to exercise editing *between* those blocks.
   Record canonical hash before setup and the exact post-setup hash; never
   relabel a derivative's result as an unchanged canonical timing. For a
   real source edit **inside a picture**, at `## Images` edit the alt text of
   the **second** `![Markaloo logo](markaloo-logo.png "Local logo")` to a
   unique marker in Advanced Raw; separately change its local path to the
   adjacent `markaloo-file.png` (visibly distinct from the logo) and restore
   it. Expect exactly that image to update; verify the second logo's mounted
   `img` `src` and rendered `alt` before/after each edit and restoration,
   while the first logo, app icon and
   reference image keep their original `src`. The logo and app icon are
   byte-identical; do not use the icon as a visible image-path control.
   Record the resolved source and alt attributes; if unavailable, mark the
   Preview assertion UNVERIFIED even when an image appears loaded.
   Record whether this is a local patch or a justified structural fallback. For a
   real source change inside Mermaid, separately edit a label in the
   **second** diagram; this is not an eligible local edit and must redraw
   that diagram, not all unrelated media.
3. Before each edit capture `renderGeneration`, `editorScroll.diagnostics()`,
   mounted target table/paragraph (if any), unrelated table, TOC row and
   unrelated image/Mermaid identities. At each key record Raw text/caret,
   correct Preview text after the debounce, `renderGeneration`, and whether
   a whole-document lex/render ran. For an eligible isolated plain text/table
   edit require no whole-document render or whole lexer, preserved unrelated
   nodes and no jump; the local edit may increment `renderGeneration` once
   (see R4). Actual Mermaid label/structural edits may redraw as needed;
   identify and record that fallback, retain unaffected occurrences, and
   never classify it as a local-edit pass. Missing instrumentation is
   UNVERIFIED; a visibly slow full redraw is FAIL, not waived by Raw speed.
4. After each isolated edit, scroll Raw and Preview independently, verify the
   same occurrence in both panes, and check deferred work cannot move them
   back. In separate trials enter Advanced with ready versus stale scroll map
   (R4), type immediately and repeat both scroll directions.
5. Use the exact-draft evidence in section 2; Undo/Redo must restore/replace
   only the target splice, caret and scroll. Save/reopen once for each
   distinct target family (list, table, gap, image, diagram) and compare
   bytes; image alt/path edits must preserve the adjacent media and exact
   bytes outside the chosen occurrence.
   Proposed timing: Raw key p50 <=100/p95 <=200 ms; correct Preview p50
   <=500/p95 <=600 ms from the final key (includes 400 ms debounce).
   Keep cold/warm and 140/100 samples separate; a later cold redraw or
   multi-second stall is FAIL even if a warm control is green.

### N2 - Empty bullet/ordered line: Enter then toolbar

1. In a disposable ordinary writable paragraph, create a bullet and press
   Enter to create an empty new bullet. At that empty caret press the active
   Bullet toolbar button: expect its marker disappears, prior bullets stay
   and the immediate caret remains writable. Type a single `Q` **without
   clicking**; it must appear on that line outside the list. Repeat with
   empty ordered item / Numbered toolbar, expecting a plain caret and no
   accidental sibling renumbering.
2. From a separate fresh copy, on an empty bullet click Numbered (without
   typing), and on an empty ordered item click Bullet. Verify the empty
   line switches type or explicitly refuses without source change; where
   supported, the next Enter and first key work at the retained caret.
   Repeat from an empty line inside a flat list, in the middle and tail,
   and at the end of a mapped `Lists and links` row in a disposable setup.
   Record any difference between a new empty row and an existing empty row.
3. Also click the same toolbar button twice rapidly at the empty line; record
   the sequence and final marker/caret after each action, not just the last
   state. Undo/Redo must restore marker and exact gap boundaries, with no
   placeholder bytes; Save/reopen must preserve the intended empty/plain
   state. Time Enter, toolbar response, and first key separately.

### N3 - Mixed bullet/ordered deletion: ordinary prose and mapped Lists and Links

1. Ordinary-prose control: on a disposable copy, in a writable paragraph
   at H (not `Bullet 006`), click the Bullet toolbar to make that paragraph
   a bullet, type unique leading-item text, press Enter for a new empty
   bullet, and click Numbered to convert that empty item into
   the start of an ordered run; type `Bindana`, Enter, type `rsDfsadf`,
   Enter, type `sdfsdf`. Record exact source and rendered markers: one new
   bullet followed by    `1. Bindana`, `2. rsDfsadf`, `3. sdfsdf`. Add unselected ordinary
   neighbors before and after the four-item mixed run in a disposable setup;
   identify them by unique text and verify they remain unchanged. If the
   toolbar refuses that empty transition, preserve evidence and separately
   prepare the same shape in Advanced on a fresh copy, label it setup-only,
   and verify rendered markers before deletion; never substitute R7's
   single middle ordered item for this requested shape.
2. In separate copies, select exactly the new bullet plus all three ordered
   texts in that ordinary-prose setup using forward and backward native
   drags. Use `Delete` in one trial, `Backspace` in another. Record selection
   text, marker inclusion, caret after each action, exact draft, and whether
   the existing ambiguity banner appears. Do not combine a mixed selection
   with an unrelated mouse click that could reset it.
3. Reproduce the screenshot at `## Lists and links`: after `Bullet 006`,
   insert the ordered texts `Bindana`, `rsDfsadf`, `sdfsdf` as items 1-3
   (record setup source and verify rendered numbering), then select
   `Bullet 006` plus those three items but not `Bullet 007`. In separate
   fresh copies repeat selection from `Bullet 006` through `sdfsdf` in
   forward/backward directions and Delete/Backspace. The
   screenshot's red text is an existing ambiguity response, **not** an
   acceptance criterion. If current behavior refuses, preserve exact source
   and selection, clear a transient banner only when the control is
   explicitly used, and mark the requested mixed deletion as FAIL or
   UNVERIFIED (not PASS). The desired result is deletion of exactly the
   selected items and preservation of neighboring `Bullet 005`, `Bullet 007`,
   nested content and numbering. If a candidate explicitly supports a safe
   refusal for a protected range, record the exact range and reason, and
   separately test an ordinary writable equivalent; never count refusal as
   deletion success. Undo/Redo must restore/remove precisely those items.
4. Controls: select only `Bullet 006` (no mixed run); select only ordered
   items 1-3; select across a protected nested/task/link range; delete in
   Advanced where Visual explicitly refuses. The ordinary positive controls
   must work, exact bytes must stay unchanged on protected refusal, and
   Advanced must not silently delete neighboring rows. Save/reopen each
   positive case. Record 140% and 100%, cold/warm, and do not qualify this
   from a small document.

### N4 - Global stall after selection

1. From a fresh process, open the exact fixture at 140%; use `## Lists and
   links` and select `Bullet 006` plus the ordered 1-3 setup from N3. Hold
   the selection for 1 second, then perform ordinary mouse movement and
   another click outside the selected text; separately repeat with
   backward selection and selection-only (no deletion). On a fresh copy,
   repeat the sequence in ordinary prose (R7/N3), in a table cell, and in
   a heading; do not time a setup edit as the stall.
2. Start a synchronized capture before selection and keep it running at
   least 25 seconds after mouse release. At 1, 5, 10 and 20 seconds attempt
   a benign action (move pointer, click a safe control that does not mutate
   source, focus toolbar, then a reversible edit); record when the action
   was dispatched, queued and actually presented. If a reported global
   stall occurs, it can include selection, toolbar, scrolling and typing;
   record each separately, avoid blindly sending multiple keys, and preserve
   video plus exact bytes before retrying. If queued actions run later in a
   burst, record their order, not just eventual completion.
3. Proposed gate: no action may remain visibly blocked for 20 seconds; a
   reproduced ~20-second stall is **FAIL** independently of DOM/RAF timing.
   No visible multi-frame hitch in the normal selection-to-control path;
   record p50/p95 for each action at 140%/100%, cold/warm, and compare
   against the section-3 cross-zoom gate. Keep `user-visible / DOM / RAF /
   compositor` distinct; record `renderGeneration` and whole-lexer/render
   counts if observable. Mark missing native/paint evidence UNVERIFIED.
4. Add a separate mandatory trial at **both 140% and 100%**: make the
   trusted mixed drag (`Bullet 006` through ordered `sdfsdf`), press Delete
   **without clicking elsewhere**, record whether it is refused and the
   exact banner/selection/source, and start the 1/5/10/20s probes from that
   attempt. Keep selection-only and successful Delete controls separate;
   neither can clear the refusal-triggered variant. In an exact `U526386`
   trial, preserve the original; if adding screenshot items changes bytes,
   label that separate `S-MIX` derivative and retain its diff/hash.

### N5 - Empty table cells: double-click and list creation, main and popup

1. On disposable copies at B, clear a data cell in the second duplicate
   table and separately clear a header cell (record source setup and retain
   table shape). In the main Visual surface, single-click the empty cell,
   then double-click its interior/center and separately its padding. Expected:
   double-click an empty cell must **not** open the structural popup; a
   single click can place a caret, and the explicit Table toolbar remains
   a positive popup-opening control. Repeat 100%/140%, at a scrolled and
   wrapped table, and in the first and second duplicate occurrence.
2. With a caret in the empty main cell, click Bullet **without typing**;
   reset and click Numbered without typing. Expect an empty list item and
   visible marker (bullet or `1.`), an editable caret, no popup, no other
   cell/row/occurrence mutation, and no placeholder saved. Enter creates
   another empty item or follows the supported list behavior; type `Q`,
   verify it enters the intended item, and Undo/Redo restores the list and
   empty state. If currently refused, record exact warning and source and
   mark requested empty-list creation FAIL, not a pass by fallback.
3. Open Edit Table explicitly, select an empty data cell, and repeat
   Bullet/Numbered **without typing** from its own Cell formatting toolbar;
   repeat in an empty header only if it is editable, and record the exact
   scope when it is not. Expected: same empty marker/caret, no popup nested
   in the current popup; Update must adopt exactly one document Undo step,
   Cancel no mutation, Save/reopen exact bytes. Repeat from an empty cell
   in a newly inserted table and from a separately cleared cell. Test
   popup Enter/Shift+Enter and Undo/Redo behavior without confusing them
   with native cell typing history.
4. Use N5 main and popup separately for timing and screenshots. Use a
   nonempty text-cell double-click as the R1 positive selection control
   and explicit Table button/padding as the popup-open positive control;
   a popup opened explicitly is not a failure of N5's empty double-click.

### N6 / H1-H6 - Exact Undo/Redo history matrix (mandatory)

Use the canonical 526366-byte `wysiwyg-stress.md` and all adjacent media
for **every** H row; do not use a small document for history performance.
At each zoom, run 5 cold/5 warm retained samples per independently timed
route (section 3); alternate 100/140 rounds. Use a fresh profile/process
for independently cold action; for a chain, label subsequent actions
`cold process, post-setup`. Do not mix toolbar and keyboard populations.
For **every H row**, outside timed intervals, use **two independent copies**:
replay through Undo, Save and reopen the first; replay through Redo without
reopening mid-sequence, Save and reopen the second. Byte-compare both
reopened files against the expected
exact source and record each hash, not just the untouched starting disk.
Record `action ordinal, dispatch timestamp, UI acknowledgment, queued
action(s), exact visible completion, DOM/caret, next RAF, compositor
(separate), renderGeneration, whole lex/render, selection anchor/head,
caret and scroll positions, exact draft hash, disk hash`. If an action
does not produce its own visible/DOM result in the expected order, mark
FAIL, except explicitly disabled/no-op boundary clicks as defined in H2;
merely receiving queued input or an eventual final state is not a
pass. Record 100% and 140%, light/dark if a UI symptom differs, and repeat
the failing route after reset without discarding the original failure.

| ID | Manual steps and history order | Expected evidence / timing |
| --- | --- | --- |
| H1 - generic Code picker | At H, place caret in a writable ordinary paragraph, click **Code**, select **Plain text / generic code**, Apply. Verify a generic unlabeled code block, no label or literal `generic` in source. Click toolbar Undo, then Redo; reset and repeat `Ctrl+Z`, `Ctrl+Y`; also repeat from a complete selected paragraph (forward/backward selection) and from an existing fence when its target is editable. | Apply, Undo and Redo each retain correct caret/selection and exact source; generic code is one document history step, not Save. The dialog must close, focus returns to a safe control, no duplicate dialog or stale field; Save/reopen preserves unlabeled fence. Record Apply/Undo/Redo separately; proposed p50 <=100/p95 <=200 ms for each single action (dialog open separately), and use the repository history comparator for eligible history. |
| H2 - rapid repeated clicks | Fresh copy; seed three distinct committed edits (for example two prose edits and generic Code Apply), then 3 toolbar Undo clicks, 3 Redo clicks, then alternating Undo/Redo; repeat rapid double-click Undo/Redo from a stack with at least two distinct prior edits. Separate a single-edit boundary trial: generic Apply, one Undo, then extra Undo clicks; Redo, then extra Redo clicks. Separate pending-response vs UI-acknowledged clicks; include toolbar immediately followed by `Ctrl+Z`/`Ctrl+Y` and inverse. Separately rapid-click Code/open dialog (cancel one, apply another, repeat), then Undo/Redo. | Record each click, enabled/disabled state and exact resulting history step; in the seeded trial each step must appear in order. At a boundary, extra clicks may be disabled/no-op and must retain unchanged draft/history; do not require a new visible result for a disabled action. No lost/duplicated/reordered actions, duplicate fence, stale dialog or focus theft. Record acknowledgment/queue versus completion; retain pending traces and fail an unbounded wait/global stall. |
| H3 - inline history | At H, apply Bold then Italic to distinct text; at B format one standard cell's selected text; test Inline Code on partial prose and a selected cell. For each: toolbar Undo/Redo, keyboard Ctrl+Z/Ctrl+Y, then a new typed character after Undo. | One step per committed action; exact selection direction, mounted target and unaffected media/TOC survive. New typing clears Redo immediately. Save/reopen checks original plus intended splices only; do not mistake a selection-only operation for a history entry. |
| H4 - list and structural history | In separate copies: make an ordinary paragraph a Bullet, convert a middle item to Numbered, Enter/first key, then Undo/Redo the whole chain. At B use popup insert/remove a row or column and Update; at C insert/edit Mermaid; at F insert/remove a standalone image. Include the exact N3 mixed selection and N5 empty-cell list where supported. | Correct marker/numbering, empty caret/gap, child/suffix and neighboring occurrence are restored; popup Update is one document Undo, not Save. Structural fallback may be slower but must retain selection/caret/viewport and exact source; never claim it met the local history comparator. Record a separate manual timing for fallback and missing evidence as UNVERIFIED. |
| H5 - Advanced / Visual / tab history | On the same exact file, type an isolated Raw edit in Advanced, switch Visual, Undo/Redo; repeat edit Visual -> Advanced -> Undo/Redo. On a second disposable tab perform independent edits and switch back; use Save mid-history, Undo/Redo and reopen. | History belongs to the exact owner/tab, not another tab; unsaved dot, caret/selection, viewport and exact newline spelling survive. A Save does not clear the wrong tab or rewrite disk during Undo/Redo. The protected-draft and conflict controls in S3/S15 still apply. |
| H6 - selection/caret/scroll and queued actions | Seed each route with distinct committed edits at H and E (for example two unique text markers in separate paragraphs); verify Undo is enabled before selection/history trials. For queued Redo, first Undo and verify Redo enabled; record exact draft, selection/caret and scroll anchor before each queued command. Select text forward/backward at a scrolled duplicate and wrapped line, then use toolbar vs document focus. Send `Ctrl+Z` immediately after native typing and `Ctrl+Y` while a prior action is pending, capturing each expected intermediate state in order. | Exact selection direction and caret survive where mapped; nearest stable rendered anchor is allowed only when exact caret is unprovable and must be recorded. Scroll must not jump to wrong duplicate or top. Queue order and timing must be visible; repeated/queued Undo/Redo cannot alter a newer draft or another tab. Empty-stack boundary controls are separate and must not count as queued-history evidence. If a global stall recurs, cross-reference N4 and retain raw evidence. |

Completion: N1-N6/H1-H6 are **UNVERIFIED** until executed on the exact
candidate and fixture; a prior pass is not evidence for this follow-up.
No product fix is implied by this document. The native owner should send
fresh failure evidence to the coordinator, not classify a historical
receipt, a DOM-only check or a screenshot as acceptance.

## 9. Growing issue-to-test and performance matrix

This is the durable register for new reports. Preserve prior sections and
append rows; never renumber an issue or overwrite a previous verdict. IDs
`1`-`8` are stable issue numbers from the user reports; `R1`-`R7`,
`N1`-`N6` and `H1`-`H6` remain the detailed manual procedures. `G9.x` is
the growing register's scenario ID for new reports, not a new issue number.
The current native owner is `5da56641-1eaa-4901-bd03-a7ddd9cedc3f`.
An owner-supplied command is labeled **owner branch** until it is present in
the checkout being tested; absence in a particular checkout is not a failed
product test and must not be reported as execution.

### Fixture states and command inventory

| State | Exact fixture / setup | Use |
| --- | --- | --- |
| `C526366` | `wysiwyg-stress.md`, 526366 bytes, SHA-256 `BA45A0489FAA969F040E7B33D0699ADD357F4680438586E255F0A81BE2966300`, plus the four-file manifest in section 1 | Mandatory unchanged canonical baseline for all issue IDs; never overwrite. |
| `U526386` | `user-modified-526386.md`, 526386 bytes, SHA-256 `94AF357AB9FB0F5736FC4C52344160A48FE7CF7D8170A1CF864124F307D8164E`; owner host file `C:\Users\madhu\.copilot\session-state\5da56641-1eaa-4901-bd03-a7ddd9cedc3f\files\user-modified-526386.md`. Use the same three verified adjacent media. | Exact user-modified state, distinct from canonical; mandatory for the failed-selection stall and useful for regressions that depend on the user's state. Preserve the original; copy before editing. |
| `S-MIX` | Start from a disposable copy of `U526386` when available, otherwise explicitly label reconstructed state from `C526366`; add `Bindana`, `rsDfsadf`, `sdfsdf` as ordered items 1-3 immediately after `Bullet 006`. Record exact setup source, resulting hash, selection endpoints and owner. | Screenshot reproduction only; never claim the reconstructed state equals `U526386`. The screenshot is `1cadfe2d-2436-4b6c-b7b7-07939dd0d07a-clipboard.png` (hash in section 8). |
| `D-EDGE` | Disposable derivative of `C526366` (empty cell, ordinary prose, gap or setup explicitly named by the row); save the setup source, diff and resulting SHA. | Feature control or isolation only; never use a derivative as a substitute for canonical performance. |

The native owner supplied the following current owner-branch route; these
commands do not imply it is merged, packaged or run by the documentation
author. Run in the owner checkout only after confirming the harness exists.
Use a disposable guest profile and working copy; preserve originals.

```powershell
$candidate = 'C:\qa\candidate'
$env:MARKALOO_WYSIWYG_POC = '1'
$env:MARKALOO_VISUAL_MANUAL_STRESS = 'C:\qa\canonical\wysiwyg-stress.md'
$env:MARKALOO_USER_MODIFIED = 'C:\qa\canonical\user-modified-526386.md'
Push-Location $candidate
$env:MARKALOO_FOLLOWUP_ZOOM = '140'
node_modules\.bin\electron.cmd --no-sandbox --force-device-scale-factor=1 poc/wysiwyg/markaloo-check.cjs --followup-140
$env:MARKALOO_FOLLOWUP_ZOOM = '100'
node_modules\.bin\electron.cmd --no-sandbox --force-device-scale-factor=1 poc/wysiwyg/markaloo-check.cjs --followup-140
Pop-Location
```

`--followup-140` is in `poc/wysiwyg/followup-140.cjs` on the owner branch
at the time of this handoff; it is not in this documentation checkout.
If unavailable, mark owner-branch/native scenarios UNVERIFIED and ask the
owner for the committed route; do not silently replace it with a small
fixture. The flags above are app zoom plus Electron scale: record both
explicitly and verify app 140%/100%. The comparison holds Electron scale at
1; if combined device 1.4 × app 140 is also needed, label it separately as
the owner’s 196% combined diagnostic, never mix it with 100% comparison
samples. The `--no-sandbox` flag is the guest launcher option, not
permission to launch from the documentation child.

| Native ID / route | Current command or selector | Scope and limit |
| --- | --- | --- |
| `E140-SMALL` | `npm run test:visual-editor-140` | Checked-in source/native probe `editor-140.cjs`; small synthetic fixture, feature/edge control only. App 140 × Electron 1.4 = 196% combined diagnostic, never a 140/100 matched-scale sample. |
| `E140-SOURCE` | `npm run test:visual-editor-source` | Checked-in source/VM regression controls; never native timing or compositor acceptance. |
| `E140-INSTALLED` | Set absolute `MARKALOO_PREVIEW_EXE` and `MARKALOO_INSTALLED_140_EVIDENCE`; explicitly clear `MARKALOO_INSTALLED_140_FIXTURE` (`Remove-Item Env:MARKALOO_INSTALLED_140_FIXTURE -ErrorAction SilentlyContinue`); run `npm run test:visual-editor-installed-140`. | Checked-in installed wrapper; without fixture variable it uses the small control. App 140 × Electron 1.4 = 196% combined diagnostic only; not canonical performance or a matched-scale sample. |
| `P140-CANON` | Set `MARKALOO_PREVIEW_EXE` and `MARKALOO_INSTALLED_140_EVIDENCE` to absolute paths and `MARKALOO_INSTALLED_140_FIXTURE` to `C:\qa\canonical\wysiwyg-stress.md`; run `npm run test:visual-editor-perf-140`. | Checked-in installed route `installed-140.cjs` -> `perf-140.cjs`. Pins canonical bytes but is app 140 × Electron 1.4 = 196% combined diagnostic only and one scripted sequence, not five cold/five warm samples. Never populate matched 140/100 cells from it; it does not qualify compositor or a 526386 derivative. |
| `FOLLOW-N2` | Owner `--followup-140`: `N2 ordinary empty Bullet and ordered`; `N2 mapped empty tail` | Literal lookup ID includes “ordered”, but owner harness currently exercises ordinary **Bullet only** and mapped empty tail; ordered list variants stay UNVERIFIED. |
| `FOLLOW-N5` | Owner `--followup-140`: `N5 empty main and popup list` | Current owner harness exercises Bullet in one main data cell and popup, manually repositioning main caret before the first key; Numbered, headers, direct first key without repositioning and empty double-click stay UNVERIFIED. |
| `FOLLOW-N3` | Owner `--followup-140`: `N3 mixed mapped selection` | Current harness checks only `Bindana`/Bullet 006 gone and Bullet 007 present after forward Delete; exact removal of `rsDfsadf`/`sdfsdf`, unchanged rest of source, backward drag, Backspace, Undo/Redo and Save/reopen stay UNVERIFIED. |
| `FOLLOW-N1-H` | Owner `--followup-140`: `N1 Advanced list and N6 generic code history` | Current toolbar Undo only checks source differs from the post-code state; exact restoration to pre-code source stays UNVERIFIED. `Ctrl+Z`/`Ctrl+Y`, rapid/queued history, table edit and Save/reopen also stay UNVERIFIED. |
| `FOLLOW-MEDIA` | Owner `--followup-140`: `N1 Advanced image and Mermaid locality` | Current harness edits image alt text only; image path, explicit rendered `alt`/resolved `src` and Mermaid edit stay UNVERIFIED. Do not infer success from unchanged bytes alone. |
| `FOLLOW-N4` | Owner `--followup-140`: `N4 post-selection global stall on user-modified state` | Current harness verifies `U526386` hash, then inserts ordered items/appends a paragraph and monitors a collapsed caret plus scripted typing elsewhere; it never drags the mixed range or attempts failed Delete. This is a derivative caret/typing control, not the exact failed-selection trigger: 8c remains UNVERIFIED. No 20s stall in that monitor does not clear ~2.4-3.1s typing failures. |
| `LIST-PERF` | `node_modules\.bin\electron.cmd poc/wysiwyg/markaloo-check.cjs --list-text-perf`, with `MARKALOO_VISUAL_MANUAL_STRESS` set to `C:\qa\canonical\wysiwyg-stress.md` | Checked-in native list matrix; use full representative/ordinary controls, not just a warm row. |
| `HISTORY-STRESS` | `node_modules\.bin\electron.cmd poc/wysiwyg/markaloo-check.cjs --history-stress=<canonical path>`; baseline/compare procedure in section 3 | Checked-in history comparator; candidate native behavior still needs separate rapid/queued and manual proof. |
| `LIST-EDGE` | Set `MARKALOO_VISUAL_MANUAL_STRESS` to `C:\qa\canonical\wysiwyg-stress.md` (required for `--list-text-final`); run `node_modules\.bin\electron.cmd poc/wysiwyg/markaloo-check.cjs --list-enter`, `--list-text-final`, or `--list-gap-exit-typing=<canonical path>` separately. | Checked-in native edge routes; not substitutes for `FOLLOW-N2/N3`. |
| `CELL-EDGE` | `npm run test:visual-table-keys`; `npm run test:visual-full-cell-code`; `npm run test:visual-table-popup` | Checked-in native cell controls; do not infer empty main/popup list or empty double-click from existing nonempty tests. |

### Stable issue IDs and mandatory scenario rows

Each row below is mandatory, with a separate verdict per zoom and cold/warm
variant. A source test or small native route may establish an edge, but it
never closes a canonical/modified performance row on its own. Where multiple
native routes are listed, record each result separately, not only the last.

| Issue / scenario | Report and exact target | Native IDs / current coverage boundary | State, repeats and expected evidence |
| --- | --- | --- | --- |
| `1 / R1` | Double-click selects table word; must not open structural popup | `E140-SMALL`, `E140-SOURCE`; `E140-INSTALLED` for small native control | `C526366`, second duplicate table row 001/field 01, plus wrapped Intake; 100/140, five cold/five warm native repeats; exact word selection, no popup, padding/explicit Table positive control. |
| `2 / R2` | Select entire cell list plus neighboring text; Delete/Backspace must clear exactly that cell | `E140-SMALL`, `E140-SOURCE`, `CELL-EDGE` | `C526366` plus `D-EDGE` exact `Alpha <ul><li>Beta</li><li>Gamma</li></ul> Omega`; forward/backward drag and Shift+arrows separately; exact empty cell, unchanged adjacent occurrence, Undo/Redo and Save/reopen. |
| `3 / R3` | Bullet off after empty list item; type on immediate line without click | `E140-SMALL`, `E140-SOURCE`, `LIST-EDGE` | `C526366` at B; 100/140, cold/warm; direct first key, no warning, prior bullets and exact caret retained; separate click controls. |
| `4 / R4-N1` | Advanced entry and Raw edits inside table, Lists and Links, between/within tables, pictures and Mermaid | `E140-SMALL`, `E140-SOURCE`, `P140-CANON`, `FOLLOW-N1-H`, `FOLLOW-MEDIA` | `C526366` (plus `D-EDGE` for authored gaps); 100/140, cold/warm; Raw key and Preview separate; mounted target/unrelated identities, `renderGeneration` and whole lex/render; eligible local edits no full redraw; image alt/src and second Mermaid label/neighbor; exact Save/reopen. |
| `5 / R5` | Lists and Links: new bullet, final Backspace, first key | `E140-SMALL`, `E140-SOURCE`, `P140-CANON`, `LIST-PERF`, `LIST-EDGE`, `FOLLOW-N2` | `C526366`: `Bullet 008`, `Bullet 100`, `Step 008`, task and mapped nested row; 100/140, independently cold/warm; insert/last Backspace/first key and forward Delete; exact caret, mounted row, no whole lex/render for eligible mapped paths. |
| `6 / R6` | First character after Enter in paragraph | `E140-SMALL`, `E140-SOURCE`, `P140-CANON`, `LIST-EDGE` | `C526366`: `Passage 054` boundary/middle and `Passage 107` near EOF; 100/140, cold/warm; Enter and first key separately, exact split/caret, Undo/Redo and Save/reopen. |
| `7 / R7` | Middle bullet off -> Numbered -> Enter -> slow typing | `E140-SMALL`, `E140-SOURCE`, `P140-CANON` | `C526366` plus disposable R7 setup; 100/140, cold/warm, direct toolbar handoff without reselection; each action and first key separately; mounted conversion and exact suffix/neighbor preservation. |
| `8a / N2` | Empty bullet/ordered line: Enter then toolbar; mapped tail and ordinary control | `FOLLOW-N2`, `LIST-EDGE` | `C526366` plus `D-EDGE` as needed; 100/140, cold/warm; record ordinary and mapped separately, direct typing/no click, marker/caret, source and Save/reopen. |
| `8b / N3` | Mixed new bullet/ordered deletion: ordinary prose and mapped screenshot | `FOLLOW-N3` | `C526366` ordinary setup plus `U526386`/`S-MIX` for screenshot; `Bullet 006` + `1. Bindana`, `2. rsDfsadf`, `3. sdfsdf`, exclude `Bullet 007`; forward/backward and Delete/Backspace separately; preserve exact source on refusal, desired selected-only deletion, neighbors, Undo/Redo and Save/reopen. |
| `8c / N4` | Global ~20s stall after failed mixed selection | `FOLLOW-N4` | `U526386` mandatory for exact modified state; `S-MIX` screenshot setup separately; 100/140, cold/warm; capture 25s from selection, probe at 1/5/10/20s and record visible/DOM/RAF/compositor and queued action order. A no-stall monitor alone does not clear ~2.4-3.1s typing failures; record them separately. |
| `8d / N5-main-empty` | Empty main table double-click must not open popup | `CELL-EDGE` (edge control only); owner native route for empty double-click not yet confirmed | `C526366` plus `D-EDGE` empty main data/header cells, first/second duplicate and wrapped table; 100/140 cold/warm; interior and padding double-click separately, no popup, explicit Table positive control. |
| `8e / N5-main-list` | Main empty data/header cell inserts Bullet/ordered without typing | `FOLLOW-N5` (combined main/popup ID); add per-surface native IDs when supplied | `C526366` plus `D-EDGE`; 100/140 cold/warm; empty marker, exact caret, first key, neighbors, no popup; Undo/Redo and exact Save/reopen. |
| `8f / N5-popup-list` | Popup empty data/header cell inserts Bullet/ordered without typing | `FOLLOW-N5` (combined main/popup ID); add per-surface native IDs when supplied | `C526366` plus `D-EDGE`; separately record data/header, Update vs Cancel, no draft mutation before Update, exact history and disk. |
| `8g / N5-controls` | Empty-cell explicit Table opening, Undo/Update/Cancel, native list boundaries | `CELL-EDGE`, `FOLLOW-N5` | `C526366` plus `D-EDGE`; 100/140; distinguish explicit opening from prohibited empty double-click, and popup native history from document history. |
| `8h / N6-H1` | Generic Code picker -> Undo/Redo, toolbar and keyboard | `FOLLOW-N1-H`, `HISTORY-STRESS` | `C526366`; 100/140 cold/warm; Apply, toolbar Undo/Redo, `Ctrl+Z`/`Ctrl+Y`, exact unlabeled fence/caret/scroll, two independent Save/reopen copies. |
| `8i / N6-H2-H6` | Rapid repeated clicks; queued toolbar/keyboard; inline/list/structural and selection history | `HISTORY-STRESS` (eligible comparator only); owner rapid/keyboard matrix still expanding | `C526366`; 100/140, cold/warm; three seeded steps for three rapid Undo/Redo clicks, distinct boundary controls, mixed toolbar/keyboard order, queue and per-action response, exact draft/caret/scroll and separate Save/reopen copies. |

The three `E140-SMALL` / `E140-INSTALLED` / `P140-CANON` IDs above are
196% combined diagnostics only. They never fill a 140% cell in the matched
140/100 comparison: obtain matched-scale evidence from the `--followup-140`
scale-1 route or manual execution, or leave that cell UNVERIFIED.

The table contains **coverage intent**, not a statement that every native
route already exists or passed. The owner reported 140% observations for
`FOLLOW-N5` main/popup Bullet, ordinary `FOLLOW-N2` Bullet, `FOLLOW-N3`
forward Delete, mapped `FOLLOW-N1-H` and generic toolbar history; mapped
empty-tail typing was reported fixed after a caret change. These limited
observations do not close ordered, header, backward, Backspace, keyboard,
rapid/queued or Save/reopen variants. Image locality was reported failing
(target image old at 600ms); N4's derivative caret/typing monitor did not
reproduce the stall, and typing was ~2.4-3.1s. These are owner reports, not
this document's acceptance; refresh against the final candidate and retain
per-case evidence. Mark missing native IDs/commands **UNVERIFIED**. For N4
have the owner add trusted mixed drag/selection and failed Delete before
the 1/5/10/20s probes, separately for exact `U526386` and `S-MIX`.

### Append a scenario and preserve repeatability

1. Use the next `G9.<n>` ID and a stable issue reference (`1`-`8` or a new
   explicitly numbered user report); keep the old row unchanged. Supply a
   concise symptom, exact anchor/occurrence, fixture state and setup hash,
   native ID/command/owner branch, manual section, and required screenshot.
2. For a timed row, repeat 140% and 100% in the section-3 five-round order;
   each independently cold action gets a fresh profile/process and each
   warm repeat resets to the same exact baseline outside timing. Record
   `n=5 cold / n=5 warm` at each zoom (or UNVERIFIED if not collected).
   For a chain, label later actions `cold process, post-setup`; do not mix
   them with independently cold samples. Record canonical and modified
   states separately; a derivative is never substituted for `C526366`.
3. Per run retain: candidate SHA, package/driver revision, owner/native ID,
   zoom and OS scale, fixture name/size/SHA (plus media), setup diff/hash,
   input method/trusted gesture, exact target/selection direction, raw
   samples, `p50/p95`, user-visible first response/completion, DOM/caret,
   next RAF, compositor (explicitly UNVERIFIED if not tied to input),
   `renderGeneration`, mounted nodes, whole lexer/render counts, queue
   order, exact draft/disk before/after Undo/Redo/Save/reopen, and paths to
   screenshots/video actually viewed. A screenshot or RAF alone is not paint.
   When a native ID is a group, also record the exact assertion/variant
   within it; a green group label does not close unexercised subcases.
4. Use a verdict per native/manual/zoom/cold-warm combination, not an
   aggregate green row. `PASS` requires exact behavior and all required
   evidence; `FAIL` keeps the first failing action and original evidence;
   `UNVERIFIED` names the missing route/fixture/endpoint. Do not overwrite
   an earlier result when adding a new candidate; append a receipt row.

```text
G9.<n> | issue <n> | manual <R/N/H> | native <ID/command> | revision
fixture <C526366/U526386/S-MIX/D-EDGE> | setup/hash | zoom | cold/warm | n
expected / actual | visible / DOM / RAF / compositor | lex / render / mounted
source before/after | Undo/Redo | Save/reopen | screenshot/video viewed
verdict <PASS/FAIL/UNVERIFIED> | evidence path | failure first seen/repeat
```
