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
   two-sample replacement). Add E1-E11,
   cross-mode, and the baseline matrix. Repeat all seven after a material
   fix; do not report a previously green result as current.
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
where a Visual surface is explicitly named. E1-E11 and R1-R7 require an
opt-in/private preview with Visual available. S7-S8 are shared controls;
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
