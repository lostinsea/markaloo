# Markaloo visual editor

For a manual, feature-complete native run with the exact stress fixture, see
the [comprehensive manual QA pass](MANUAL-QA-PASS.md). It is an execution
runbook, not a record of native acceptance. The
[latest report and Undo/Redo matrix](MANUAL-QA-PASS.md#8-latest-report-advanced-locality-list-deletion-empty-cells-and-history)
adds exact Advanced locality, mixed list deletion, empty cells and history
cases; it remains separate from native execution evidence.
The [growing issue-to-test and performance matrix](MANUAL-QA-PASS.md#9-growing-issue-to-test-and-performance-matrix)
maps stable issue IDs to native commands, exact fixture states and repeatable
evidence; append future scenarios there without replacing earlier verdicts.

## POC 2: Markaloo integration (unpackaged, opt-in)

Run `npm ci` and `npm ci --prefix poc/wysiwyg` from the repository root.
Set `$env:MARKALOO_WYSIWYG_POC = '1'`, then run `npm start` in Windows
Sandbox with a disposable development profile. Open a Markdown
file normally. It opens in Reading. Press **Edit** to enable the compact
Visual toolbar on the same rendered document. Its larger icons have tooltips
and accessible names; **B**, **I**, and the style picker stay compact.
Add Note and Find Note are Reading actions, not Visual or Advanced commands.
**Advanced** opens the existing
source and preview panes; **Visual** returns without discarding. Use Save in
either presentation, and **Exit Edit** to return to Reading.
The standard installer does not include this experiment or its dependencies.
For a separate, private installer, follow [Preview package handoff](#preview-package-handoff).
Visual refusals appear in a red-tinted banner with an error icon in both light
and dark themes. Use **Dismiss Visual edit warning** to clear a refusal without
changing the document. A successful edit or history operation, or leaving the
document, also clears the old warning.

The installed 140% native performance gate uses the exact 526,366-byte stress
document and its three adjacent images. Set `MARKALOO_PREVIEW_EXE`,
`MARKALOO_INSTALLED_140_EVIDENCE` (an absolute output directory), and
`MARKALOO_INSTALLED_140_FIXTURE` to the canonical Markdown path, then run
`npm run test:visual-editor-perf-140`. For the 100% control, set
`MARKALOO_INSTALLED_140_CONTROL=100` and use a separate output directory.
The report records DOM/RAF timing and screenshot capture separately; it does
not claim compositor-paint timing.

The reported 0.15.0 regressions have a separate repeatable native matrix:
`node poc/wysiwyg/reported-regressions.cjs` in Windows Sandbox. Set
`REGRESSION_EXE` to Electron, `REGRESSION_APP` to this checkout, `REGRESSION_FIXTURE`
to the canonical stress file, `REGRESSION_EVIDENCE` to an empty output directory,
and `REGRESSION_ZOOM` to `140` or `100`. It copies and edits its own fixture,
and stages missing tracked Fira faces/license in the disposable checkout,
uses native mouse/keyboard input, verifies font loading and exact list deletion,
and checks toolbar/keyboard history followed by typing and deletion in the same
live table. It captures each Advanced target separately from mounted DOM and
generation evidence; screenshots must still be viewed independently.

The growing canonical native matrix is `npm run test:visual-native-report`.
Run it only in Windows Sandbox. Set `NATIVE_REPORT_OUT` to an empty absolute
directory, `NATIVE_REPORT_FIXTURE` to the directory containing the four exact
canonical files, `NATIVE_REPORT_EXE` to the installed preview executable, and
`NATIVE_REPORT_ZOOM` to `140` or `100`. Set `NATIVE_REPORT_SUITE=candidate`
for a fixed candidate; leave it unset for the published baseline. For the
official 826f3dc package, set `NATIVE_REPORT_REVISION` to
`826f3dc006201a739a443961b3b1f8b8fb4f3c16`; the driver records and verifies
the launched EXE and ASAR hashes. `NATIVE_REPORT_MODIFIED` optionally points
to the exact 526386-byte user-modified fixture for `history-modified`; omit
it to skip that optional case, or request it explicitly to make absence fail.
The driver
holds Electron at device scale 1 and uses the app's own View menu for zoom.
It copies the exact original per trial, uses trusted CDP mouse drags and
keyDown/char/keyUp input (not DOM selection or `Input.insertText`), captures
original PNGs per case, and writes exact source/selection and timing evidence.
`NATIVE_REPORT_CASE` optionally selects one case by name. The old
`reported-regressions.cjs` modified the fixture and used Electron device scale
as a proxy for app zoom; do not use its green result as native acceptance.
The matrix verifies blue selection pixels inside captured originals, exact
mixed selection text, native Raw caret clicks, exact source and history, and
post-Delete/Undo/Redo table typing/deletion at 1, 5, 10 and 20 seconds.
Use `NATIVE_REPORT_MATRIX=1`, `NATIVE_REPORT_SAMPLES=5`,
`NATIVE_REPORT_SAMPLE_MODE=cold` (fresh process per sample) or `warm` (same
process and mounted document), and `NATIVE_REPORT_CASE` with
`matrix-r2,matrix-r3,matrix-r4,matrix-r5,matrix-r6,matrix-r7`. Run separately
at application 100 and 140 with independent output directories. The JSON
retains each sample and `timing-summary.json` reports sorted p50 and nearest-rank
p95. Advanced between tables, images and Mermaid, inside Mermaid, ordinary
spaces and Raw table entry/edit have separate native case names.
For concurrent zoom runs, set different `NATIVE_REPORT_PORT_OFFSET` values
to isolate debugger ports.

`matrix-r1-functional` verifies a native double-click of `Duplicate` without
opening the popup; R1 is functional-only. `matrix-r3-click-immediate` and
`matrix-r3-click-below` separately record native clicks and their exact caret;
their click timings are exploratory, not the R3 direct-first-key gate.
`table-bullet-immediate` sends trusted Q directly after the trusted Bullet
click, without a settlement or diagnostic wait; `table-bullet` is a delayed
control. `lists-mixed-forward-backspace` and `lists-mixed-backward-backspace`
separately verify the mixed list and numbered selection with native Backspace.
`mixed-table-forward-delete`, `mixed-table-backward-delete`,
`mixed-table-forward-backspace` and `mixed-table-backward-backspace` explicitly
splice `Alpha <ul><li>Beta</li><li>Gamma</li></ul> Omega` into B's second
duplicate table, row 001, field 01, then use trusted mouse drags and keyboard
Delete/Backspace. `code-history-matrix` resets the empty history boundary and
checks generic Code plus native toolbar/keyboard Undo/Redo and exact source.
`test:visual-history-rebind` and `test:visual-mermaid-label` are standalone
Node proofs for the post-list-history host rebind and fitting Mermaid label
patch. `R1886` and `R1887` are their exact revert records.
`R1888` pins effective duplicate Mermaid declarations, and `R1889` pins
foreignObject viewport clipping. `R1890` pins translated label-group centering,
and `R1891` pins unquoted declaration overrides.
`test:visual-code-text` and `R1892`/`R1893` pin local mounted generic Code
typing, exact caret, and the renderer fallback when the mounted field is not
safe. `test:visual-code-validation` and `R1894` pin real session submission:
eligible generic fences qualify for local validation; unsafe fences and
language-tagged blocks remain whole. The native `os-r12` case with
`NATIVE_REPORT_CODE_LOCAL=1` requires
trusted Q/Backspace to mounted Code mutation under 500ms, zero viewer-root
mutations and zero full-render calls after real Notepad focus return.
`matrix-r7-bullet-off`, `matrix-r7-numbered`, `matrix-r7-enter`, and
`matrix-r7-key` independently persist the same three-item setup before each
cold process. `matrix-r7-chain` records the primary handoff separately. The
setup is an explicitly modified disposable copy, never a replacement for the
canonical original; its hash and exact list are retained beside the report.
R7 timing uses the trusted click/keydown event to the first mounted viewer
mutation; the next RAF and outer driver/settlement time are separate. The
proposed p50/p95 gate is 100/200 ms; compositor evidence is not inferred from
the DOM mutation or RAF timestamp.

The Mermaid gap also has separate native cases for paused Enter, Q, X,
Backspace, grouped Undo/Redo, middle insertion/deletion, positive replacement,
final-character deletion, and space/digit/period. The semantic cases prove
that bullets, numbered lists, links, emoji, escapes and entities still render
as Markdown instead of being treated as plain-text continuation.

Human pacing and physical Windows input use `human-matrix.ps1` in Windows
Sandbox, not on the host. Compile the native input helper once in the guest:
`C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /target:exe /out:C:\qa\human-input.exe C:\qa\human-input.cs`.
Copy the guest Notepad executable and its matching `en-US\notepad.exe.mui`
beside `human-pacing.ps1` if Notepad is absent. The matrix defaults to real
OS R11/R12, 140/100, dwells 1/5/10/20/30/60, and three cold trials for
30/60 seconds. It expects the official installer in `C:\qa\installed`, the
patched `96e9c64` ASAR copy in `C:\qa\patched`, and the exact `U526386`
fixture in `C:\qa\user-modified-526386.md`. Run:

```powershell
& C:\qa\human-matrix.ps1 -Out C:\qa\human-main
& C:\qa\human-matrix.ps1 -Cases os-r12 -Mode focused -Dwells 5,30,60 -RepeatDwells 30,60 -Out C:\qa\human-idle
& C:\qa\human-matrix.ps1 -Cases os-r12 -Notes 0 -Dwells 5,30 -RepeatDwells 30 -Out C:\qa\human-away-idle
& C:\qa\human-matrix.ps1 -Cases human-r11-modified,human-r12 -Dwells 5,30 -RepeatDwells 30 -Repeats 1 -Out C:\qa\human-cdp
& C:\qa\human-matrix.ps1 -Cases os-r11-modified-backward -Dwells 5 -Out C:\qa\human-backward
& C:\qa\human-matrix.ps1 -Cases os-r11-canonical -Dwells 5 -Out C:\qa\human-canonical
$env:NATIVE_REPORT_RAPID='1'
& C:\qa\human-matrix.ps1 -Cases os-r12 -Dwells 5 -Out C:\qa\human-rapid
```

`os-*` cases use Windows `SendInput` for real mouse movement, held drags,
clicks and keyboard; `human-*` cases use trusted Electron CDP input and are
separate controls, not physical-input acceptance. R11 uses exact U plus its
explicit reconstructed ordered rows; R12 preserves Passage054 and inserts a
separate generic Code paragraph. The driver records native foreground/blur,
trusted key/mouse events, caret/selection, exact source, wall-clock response,
and separate 1-second event-loop deltas. It does not infer compositor paint
from those values. Reports live under each output directory as
`native-report.json`; screenshots and notes are trial-owned.
The optional rapid R12 case batches three real Ctrl+Z and three Ctrl+Y
presses with a 10ms helper gap (measured OS event gaps are recorded), records event timestamps and history rendering
state, and marks queued overlap as unverified when it did not occur.

### Preview package handoff

Build and verify in Windows Sandbox with Git available and a clean checkout
of the **independently selected full source commit**, including the required
fix history. Do not copy the revision from the installer or its receipt.
After the two `npm ci` steps above, set `MARKALOO_PREVIEW_REVISION` to that
commit and `MARKALOO_PREVIEW_FIXTURE` to the absolute path of the original
526,366-byte stress Markdown (`BA45A048...66300`). Move any previous
`dist-visual-preview` out of the way before invoking:

```powershell
npm run build-installer -- --x64 --config poc/wysiwyg/preview-builder.cjs
```

The private installer uses a separate app and profile identity and does not
check for Markaloo updates. Do not publish it as a Markaloo release. The build
embeds the source commit/tree, required fix commits/trees, and Git blob and
SHA-256 witnesses for the checked-in runtime files in `app.asar`. The output
directory also contains `preview-build-provenance.json` with the installer,
unpacked ASAR and EXE hashes. The whole ASAR hash covers generated and vendored
dependencies too, but the Git witnesses do not independently verify them.
This record is **not** a handoff receipt.
The checkout's generated `fonts/` is gitignored: private builds copy the
tracked `assets/fonts/FiraCode-*.ttf` before packaging and bind their Git blob
and SHA-256 witnesses to the installed `fonts/` paths. This prevents a fresh
worktree from silently shipping Segoe fallback instead of Fira Code.

Install this exact installer into a fresh Sandbox installation directory,
then verify the actual installed files and the exact fixture being handed
off. The installed ASAR and EXE must be separate files, not junction,
symlink, or hard-link aliases. Pass the original package directory (keep
`win-unpacked` and the build record alongside the installer) and a new receipt
path outside the checkout:

```powershell
node poc\wysiwyg\preview-provenance.cjs `
  --revision $env:MARKALOO_PREVIEW_REVISION `
  --package-dir .\dist-visual-preview `
  --installed-dir "<actual install directory>" `
  --fixture $env:MARKALOO_PREVIEW_FIXTURE `
  --receipt "<new absolute receipt path>"
```

Hand off only after this command exits zero and writes the new
`installed-verified` receipt. Copy the receipt out to the host with the
handoff evidence. It links the exact source, fixture, installer, packaged
ASAR and EXE, and installed ASAR and EXE. A nonzero exit, missing input, or
receipt from a previous invocation is not a pass. The verifier checks the files
from the installation you performed; it does not run the installer, prove
runtime behavior, or authenticate code signing.

### Visual editing

Visual reuses the POC 1 source validator and the real tab's edit-session
owner, exact draft, undo/redo and Save. Markaloo's ordinary viewer renders
headings, links, images, lists, code, tables, diagrams and safe HTML in both
presentations. The editor enables native carets only at verified text hosts
and paragraph boundaries; DOM content is never serialized back to Markdown.
Click a rendered table or Mermaid diagram and use its matching toolbar icon
to open the existing editor for that exact occurrence. From writable text or
an empty paragraph caret created with Enter, the icons open the existing
insertion dialogs. An empty paragraph needs no placeholder text; insertion
uses the caret's block boundary. Updates are single document
Undo steps. Losing a contextual target closes
its dialog without adopting its draft. A retired submission cannot publish
a validation error in a replacement dialog; changing the submitted text
while validation is pending keeps the newer draft open.

Select text in one standard table cell to use **Bold**, **Italic**, **Inline
Code**, or a bulleted or numbered list from the main toolbar. Inline Code
works on part or all of one editable cell's text. Block insertion and paragraph styles are
unavailable for selected cell text; cross-cell or unsupported selections leave
the source untouched. With a caret in the clicked table instead, **Image** and
**Text** insert after that table. Use its Table button or double-click cell
padding to open the existing structural Table editor. Double-clicking a word
selects it without opening the editor.

In that dialog, **Cell formatting** is separate from row and column tools.
The controls format selected text; typed Markdown delimiters stay literal.
Shift+Enter inserts a line break in a supported cell. Enter continues a
supported cell list in either Visual surface; elsewhere in the dialog it
moves to the next row. The dialog keeps all edits in its draft until Update.
Legacy table editing in Advanced retains its existing input behavior.
In a rendered cell, Enter on an empty list item adds another empty item.
Toggling the active list button off on that item restores a plain caret after
its break, so subsequent typing stays outside the list without a warning.

Direct rendered-cell input is intentionally narrower than the dialog. Use
Undo to remove an inserted break, or use Edit Table for paste, selections
spanning escaped and ordinary text, and clearing some formatted runs. Selecting
all of a cell's content and pressing Delete or Backspace clears that cell.
When
a direct edit is refused, it leaves the exact source unchanged.

Undo and Redo for an eligible typed paragraph, flat-list or standard table
cell edit update the affected block without rebuilding the viewer. They
still use the document editor's exact history and Save boundary. Entries
without an eligible local change and matching live projection use the
ordinary history render.

Click between rendered blocks to place a new-paragraph caret. At the start
or end of editable prose, Enter opens that boundary. Choose **Text** in the
style picker to add prose after an active code block. In a flat list, Enter
in a nonempty item splits the item. Backspace at the start of the nonempty
second half of a trusted Enter split joins it to the first half, in
ordinary prose and flat lists, with the caret at the join point. The split
must still be the current source revision (Undo can restore it); pre-existing
boundaries do not join. Enter or Backspace on an empty list item still exits
to a paragraph caret. At an interior item, typing separates the lists while
keeping the existing numbers to the right. Moving a caret alone never adds
source bytes. In tight nested and task lists with one source line per item,
Visual also allows typing, Backspace, and a trusted Enter split at a verified
plain-text caret, including text beside a link or checkbox. The split keeps
children with the original item and starts a new unchecked task when applicable.
It uses the same escaped space as prose when Markdown would otherwise consume
a moved leading space, turn an empty nested dash into a heading underline, or
treat an empty checkbox as literal text. Undo and Redo
restore both the exact source and the caret. Indentation, markers,
links, and checkboxes are not directly editable through those runs. Use Advanced
for formatting, unsupported markup or continuation lines, and splits that cannot
retain the mapped list structure. Raw HTML and CSS
also keep the normal renderer's output and can be changed only in Advanced.

Run `electron poc/wysiwyg/markaloo-check.cjs --enter-split-join` in an offline
Windows Sandbox with `MARKALOO_VISUAL_MANUAL_STRESS` set to the pinned stress
fixture path (with its three sibling images). The probe opens disposable
copies and checks trusted input, exact source, join caret and Save/reopen.
Run `--list-enter` with the same fixture for the row-by-row Enter matrix and
focused boundary controls. It saves the cumulative edits and checks both
halves of every split after reopening; `--list-enter-smoke` runs just the
focused controls without the stress fixture. Run
`--list-gap-exit-typing=<path-to-stress-fixture>` for the main Visual toolbar
route: Bullet, Enter twice, Bullet off, type in the plain gap, delete, Undo/Redo,
and Save/reopen. The no-caret control must still show the Bullet refusal.
Drag across writable paragraphs to apply Bold, Italic, heading styles, or a
flat list in one Undo step. Bulleted and numbered lists use only the selected
text when a drag starts or ends inside a paragraph, leaving unselected text
as prose. An endpoint with no selected text does not produce an empty item.
If the split cannot preserve the untouched Markdown, use Advanced. A selection
that crosses protected content is refused, not partially applied. Consecutive and trailing spaces stay visible
while editing without adding NBSP to the draft. Backspace removes a complete
grapheme; erasing a paragraph leaves an editable gap at its exact source
position and preserves the surrounding separators. If erasure would change
neighboring Markdown (for example by merging otherwise separate lists), use
Advanced. Editing ordinary prose leaves the TOC buttons
mounted; editing a heading in place updates its button and keeps its target.
The centered Visual toolbar groups formatting, paragraph styles, contextual
editors, Advanced, history, and Save/Exit. Style and Code language use
native select controls with their dropdowns painted in the app theme.
Underline is not in the Visual toolbar because Markdown has no standard
underline syntax. Ctrl+U directs users to Advanced without changing source.
Prose paragraphs containing existing `<u>…</u>` are opaque in the main
Visual editor and preserved byte-for-byte; edit them in Advanced.
Visual typing of tag-like text is literal rather than a route
to constructing HTML or CSS. Type emoji directly or enter shortcodes in
Advanced; Visual will not accept an edit that would replace the active caret's
text with the renderer's shortcode expansion. An already-authored shortcode
does not lock neighboring list items. Visual refuses IME input; use Advanced
to compose. Production dependency vendoring, performance and virtualization
remain unqualified.

From the repository root, run these checks in Windows Sandbox:

```powershell
node_modules\.bin\electron.cmd poc\wysiwyg\markaloo-check.cjs --rendered-acceptance
node_modules\.bin\electron.cmd poc\wysiwyg\markaloo-check.cjs --rendered-context
node_modules\.bin\electron.cmd poc\wysiwyg\markaloo-check.cjs --table-main
npm run test:visual-full-cell-code
npm run test:visual-list-controls
npm run test:visual-list-text
node_modules\.bin\electron.cmd poc\wysiwyg\markaloo-check.cjs --table-cell-edges
```

For the original stress fixture, run the same full-cell check with
`--full-cell-code=C:\path\to\wysiwyg-stress.md` and its three local images
beside it. The check verifies the fixture hash and edits a disposable copy.
In Visual and Edit Table, select text inside one cell to apply Bullet or
Numbered. Using the active list button removes the list without adding
breaks at the edges of the selection; breaks between items stay inside the
cell. If removing those markers would turn literal text into a link, the
editor can escape delimiters in the selected items without rewriting an
authored link. Markdown keeps the table on one physical row by storing list markers
as inline `<ul>` or `<ol>` with `<li>` elements. In Edit Table, Update
commits the cell edit to the document as one Undo step; it does not Save.
Use `--list-controls=C:\path\to\wysiwyg-stress.md` to check the exact span,
including Update, Save and reopen, on the original stress fixture.
Run `npm run test:visual-empty-block-actions` in the Sandbox for the empty
paragraph Table and Mermaid checks. To run them on the original stress fixture,
first set `$env:MARKALOO_VISUAL_MANUAL_STRESS = 'C:\path\to\wysiwyg-stress.md'`.

With the same stress path set, run `markaloo-check.cjs --list-text-stress` with
Electron. It checks every source item under “Lists and links” in the pinned
fixture using a native mouse click, Backspace, Undo/Redo, one typed character,
and one combined Save/reopen. The per-item source offsets and verdicts are
written to `list-text-matrix.json` in the printed evidence directory.

`--list-text-final` uses that same fixture for targeted final-character
deletions. It shortens one row per disposable copy, then uses native Backspace
to reach an editable empty item without removing its marker. A second
Backspace on a mapped empty item preserves the marker and caret. The checks
cover nesting, numbering, checkboxes, protected links, exact Undo/Redo,
Save/reopen, IME cancellation, and continuing the refilled list;
`list-text-final.json` records each case.
The source suite also covers a mapped final row at EOF without a newline.
An empty plain row there keeps its bare marker unless it needs a blank payload
to stay separate from a preceding paragraph or table. Typing restores the
original separator.

`--list-toggle` uses the same pinned fixture in Electron. It checks both list
buttons against every mapped row and records exact UTF-8 splice coordinates
in `list-toggle.json`. Native toolbar cases also cover a mouse drag, backward
selection, caret replay, an exact Save and reopen, and rejection across table
cells. Toggle the current marker to remove it, or use the other list button to
convert a sibling range. The surviving ordered suffix retains its rendered
start. Task checkboxes are retained as literal `[ ]` / `[x]` text on removal;
conversion keeps them as checkboxes. Reference links are never rewritten.
An action is refused if the exact source would reparent an untouched item,
merge runs that must stay distinct, or interpret a retained child as code.
Exact one-line rows remain mapped when a nested split introduces neighboring
paragraphs or multiple inner runs. The intervening prose remains protected
when it cannot be represented as an ordinary writable paragraph.

`--list-text-perf` uses the same pinned fixture and enumerates the same rows.
It measures trusted insertion, Backspace and Delete into existing mapped text,
from `beforeinput` to its exact DOM/caret and to the next animation frame.
It records whole-source lexer calls, render requests, mounted identity, and
ordinary/newly created list controls in `list-text-perf.json`. Set
`MARKALOO_LIST_PERF_REPRESENTATIVE=1` to sample the first row in each category;
`MARKALOO_LIST_PERF_REPORT=1` records a baseline without applying the performance gate.
`--list-gap-timing=<fixture path>` is the separate NO_BULLET control.

Run `markaloo-check.cjs --list-text-cold=paragraph` and
`markaloo-check.cjs --list-text-cold=bullet` in separate Electron launches in the
Sandbox. Each opens a fresh copy of the checked-in C07 fixture and sends one
native mouse down/up followed immediately by one character. The probe checks
the exact clicked caret at `beforeinput`, the exact draft splice, mounted
element and text-node identity, and that neither full-document lexing nor a
render was needed. `list-text-cold-<target>.json` separates time to exact
DOM/caret from time to the following animation-frame callback (not paint).
`node --test test/test-visual-cold-authority.js` from the repository root
checks the exact-source reads on first focus and selection handling without
Electron. It does not measure native input latency.

For the manual feedback checks, run the same entry point separately with
`--manual-feedback=toolbar`, `notes`, `toc`, `space`, `selection`, and
`backspace` as the option value. These check actual icon size and contrast
in both themes, note-search retirement, duplicate heading identities, caret
geometry after a space, forward and backward mouse drag across paragraphs,
and repeated Backspace with exact source and Undo. The selection check also
joins a literal `#` to a bold span ending in `&#32;` and verifies the caret
at the seam, one-step Undo/Redo, and exact saved bytes.
Run `--partial-selection` for a short mixed-EOL fixture and
`--partial-selection=C:\path\to\wysiwyg-stress.md` for the canonical stress
fixture. Both use a real forward and backward drag with partial endpoints
and check exact source, selection direction, and one-step Undo/Redo. Eligible
paragraph-only Bold, Italic, list and inline Code transforms replace just the affected
viewer siblings after source validation. The test requires zero full renders
and retention of the unrelated media, headings, TOC rows, and viewport.
Run `--single-prose=C:\path\to\wysiwyg-stress.md` to check Bold, Italic,
and both list commands inside the last duplicate paragraph. It requires
exact source, one keyboard Undo, preserved selection and viewport, and
unchanged media and TOC nodes without a full render.
`--prose-reference-seams` checks that a potentially changed multiline reference
uses the full renderer, and that a final paragraph with a terminal CRLF
can be marked locally without losing the reference map for an unrelated table.
Run `--history-stress=C:\path\to\wysiwyg-stress.md` for native Ctrl+Z/Ctrl+Y
through consecutive paragraph, flat-list and table-cell edits. This pins the
Markdown bytes, checks exact drafts and caret readiness, and exercises
structural fallback and dirty state across Save. Run the same probe with
`--history-baseline` on the unmodified starting revision, then put the JSON
after `HISTORY_STRESS` in a file and pass `--history-compare=C:\path\to\before.json`
on the candidate. The relative gate is at least twice as fast for each
median; this measures DOM and caret readiness, not frame presentation.
Run `--seeded-large=429208101` on the same entry point for a mixed-document
replay with at least 526 KiB of generated Markdown. Use `--seeded-small` for
the matching small control. Seeds `3075113423`, `18631129`, and `420000007` vary content
order, edit order, position and duplicate occurrence. Run one case at a time
in offline Windows Sandbox. The printed evidence directory includes the
original Markdown, disposable working copy, initial asset, `seed-replay.json`,
the post-theme/zoom outline capture, and the final or failure image.
`settledMs` includes runner polling and is
not input-to-presentation latency. The forced legacy Mermaid State example is
a literal fence, not a counted diagram; see the separately tested refusal in
`docs/PERF-AUDIT.md`.

To reproduce a failure, keep the original receipt alongside `seed-original.md`
and point `--seeded-receipt=C:\path\to\seed-replay.json` at it with the original
seed and size flags. The replay verifies the fixture, operation order and
asset hash. Begin reducing with `--seeded-prefix=N`; then use
`--seeded-only=first-action-id,second-action-id` to remove whole actions
without changing the original fixture or reordering the survivors. Pass
`--seeded-reproduce=SIGNATURE` from the receipt and count a trial only when it
sets `sameFailure: true`. Keep the full repro. A different failure or a
missing prerequisite is not a reduction. The signature identifies the
checkpoint and check site; failure reproduction requires matching runner
bytes. A watchdog expiry records the active step without displacing an
already-recorded failure. A stalled renderer may not supply an image.
Add `--held-selection` to exercise live highlighting while dragging across and
back into editable paragraphs. The highlight follows the pointer without
changing Markdown; release commits the exact directional selection for editing.

In Visual, the **Code** icon applies inline backticks to a partial selection on
one authored line of a writable paragraph. Selecting plain text wraps exactly
those characters; selecting text within one code span unwraps only that part
as literal prose, not a link. Replacing selected text wholly within a code
span keeps it in code; typing at its right edge with no selection adds prose.
The selection stays in place, and the change is one Undo step. A selection that
crosses paragraphs, authored line breaks, or incompatible formatting is refused
rather than converted to a fence. Visual wrapping does not count as a line break.

A caret, an exact start-to-end selection of one complete block (in either
direction), or a selection inside an existing fence opens the centered language
dialog. Choose **Plain text / generic code** for an unlabeled
fence, or a language bundled with the highlighter. Apply (or Enter on Apply)
commits one edit; Escape or Cancel makes no change. Relabeling an existing
backtick or tilde fence changes only its label, even if its body uses mixed
line endings. Unknown labels and protected fences stay read-only; use
Advanced to change them.

Visual field dialogs share Markaloo's centered, themed modal layout, with
labeled fields and visible keyboard focus. Tab to Apply and press Enter to
submit, or press Escape to cancel.

**Image** inserts a standalone Markdown image at the selected paragraph gap
or after the active block. Click an existing standalone image and choose
**Image**, or focus the image and press Enter, to edit its path, alternative
text and optional title, or remove it. Enter an HTTPS URL or a document-relative
or absolute local path (use `/path/...` instead of `file:///path/...` on
macOS or Linux), or choose a local image with **Open...**. The chooser fills
only the path; **Apply** is the single source edit. Filenames with ampersands,
control characters, or literal URL escapes (such as `%20`) are refused rather
than risk opening a different file. Linked, inline, reference-style
and raw HTML images remain Advanced-only. Visual uses the same rendering and
zoom controls as Reading.

After deleting a standalone paragraph, typing plain text into that same
reusable gap can keep the surrounding rendered blocks mounted. Visual first
commits the exact Markdown edit. Unless it can prove both the live slot and
exactly one new standalone paragraph in the renderer, it uses the usual
redraw without submitting the edit again.

Run `npm run test:visual-mounted-insertion` in Windows Sandbox to check the
fresh and reopened Visual paths, mounted table/diagram/image/TOC retention,
placement, caret, and exact Undo/Redo/Save. R1680 forces only the insertion
redraw; the exact-behavior checks must still pass.

Run `--contextual-media=code`, `--contextual-media=image`, and
`--contextual-media=table` separately with the same Electron entry point.
They cover exact Markdown and history, the language and image dialogs, and
the viewport and focus after updating a scrolled duplicate table. The Code
run relabels the second of two read-only mixed-EOL fences at 100% and 50%,
checking that only its label changes, typing cannot alter its body, and
focus, viewport and the first duplicate survive without a full render.
`npm run test:visual-fence-relabel` from the repository root runs the
focused Sandbox scenario, including directional selection through a
redraw, the next duplicate target, and Escape/unchanged Apply focus.
Table Update
preserves the position at submission, including the visible content when the
edited table grows above it. For the real OS image chooser, add
`--native-image-open` to `--contextual-media=image` and follow the two
chooser prompts printed by the harness. The ordinary run controls chooser
replies to check cancellation, overlapping requests, stale forms, and refused
Windows share/device paths without racing the OS dialog.

These shared-viewer checks cover default Reading, layout and style parity,
real caret insertion (including collapsed sections), exact list numbering,
continued typing while idle work is held, duplicate Table and Mermaid
ownership, late dialog replies across tabs, TOC and keyboard link navigation,
the Advanced round-trip, mixed-EOL note edits and exact disk Save. They also
check list split Undo/Redo caret restoration, ordinary typing beside an
authored shortcode, and caret preservation when a Chromium composition
is discarded on blur and focus returns to a different block before repaint. The composition focus
case uses DevTools, not a Windows language IME.

The commands and receipts below describe the earlier alternate-view
prototype. Selectors specific to that view are not acceptance evidence for
the shared viewer.

```powershell
node_modules\.bin\electron.cmd poc\wysiwyg\markaloo-check.cjs
node_modules\.bin\electron.cmd poc\wysiwyg\markaloo-check.cjs --owners
node_modules\.bin\electron.cmd poc\wysiwyg\markaloo-check.cjs --advanced-save
node_modules\.bin\electron.cmd poc\wysiwyg\markaloo-check.cjs --composition
node_modules\.bin\electron.cmd poc\wysiwyg\markaloo-check.cjs --empty
node_modules\.bin\electron.cmd poc\wysiwyg\markaloo-check.cjs --keyboard
node_modules\.bin\electron.cmd poc\wysiwyg\markaloo-check.cjs --context-toolbar
node_modules\.bin\electron.cmd poc\wysiwyg\markaloo-check.cjs --dialog-focus
node_modules\.bin\electron.cmd poc\wysiwyg\markaloo-check.cjs --toolbar-theme
npm run test:visual-error-banner
node_modules\.bin\electron.cmd poc\wysiwyg\markaloo-check.cjs --profile
node_modules\.bin\electron.cmd poc\wysiwyg\markaloo-check.cjs --profile --location=middle
node_modules\.bin\electron.cmd poc\wysiwyg\markaloo-check.cjs --profile --location=end
node_modules\.bin\electron.cmd poc\wysiwyg\markaloo-check.cjs --profile-detail --geometry --trace
```

For the shared Visual ↔ Advanced position check, run
`npm run test:visual-advanced-position`
in Windows Sandbox with `MARKALOO_VISUAL_MANUAL_STRESS` pointing to the pinned
526,366-byte fixture. Switching presentations keeps the rendered anchor
separate from the source caret. For literal text with a proven source span the
selection direction and both endpoints can round-trip. Where Markdown
syntax or renderer-only content makes an exact caret unprovable, the switch
uses the nearest stable rendered block instead of choosing a matching string
elsewhere. Without a Visual caret, Raw starts at the visible source-backed
list run or table row when available, and returning without a Raw edit or
caret change keeps the Visual viewport without inventing a caret. A wrapped
line can move when the pane width changes.

Advanced Raw coalesces typing for 400 ms. A literal, isolated paragraph edit
can update its mounted text node and rebase the paired editor bindings without
parsing the rest of the document. Structural edits, changed fences and
unproved mappings still use the existing renderer. If a Mermaid theme update
is in flight, Advanced Raw uses the full renderer even for HTML-authored
diagrams without a Markdown fence. The position probe records the exact draft,
selection, node identity and lexer/render calls at input, timer expiry, settled
DOM and the next frame. Native paint is a separate gate.
`node --test poc/wysiwyg/advanced-raw-scheduler.test.cjs` runs the app-free VM
controls for the local edit, burst, stale callbacks and fallback; it does not
launch Electron or qualify native input, layout or paint.

`npm run test:visual-advanced-gap` checks a virtual list exit that shares its
source offset with the next paragraph. An unchanged round trip restores the
Gap so typing creates its own paragraph. Choosing a raw caret or editing the
draft retires the Gap receipt; a text caret at the same offset remains
a text caret. Set `MARKALOO_VISUAL_MANUAL_STRESS` to replay the installed
failure on the pinned fixture instead of the small mixed-presentation control.

The native check uses an isolated profile, actual Open and Save, native text
input, and the existing Advanced, Table and Mermaid dialogs. The exact-byte
fixture has a BOM, mixed line endings, identical duplicate tables and
diagrams, and opaque HTML/CSS. Windows Sandbox screenshots were inspected:
Visual showed the edited rendered heading and two distinct table cards
without a raw pane; Advanced showed the raw draft and its rendered preview.
The composition diagnostic injects Chromium preedit updates with mixed
scripts, then separately attempts cancellation and completion. Both preserve
the exact draft, populated Undo/Redo, owner and disk bytes; Save and
Advanced and the host Undo/Redo shortcuts are refused until settlement.
The guard remounts Visual from the
accepted draft after a trusted `compositionend` or editor/window blur.
An untrusted end or ordinary input does not clear the guard. If Visual
stays guarded, move focus outside it, then use Advanced to compose. Blur
recovery does not take focus back, and an older recovery cannot release a
new episode or edit a different tab. While the guard is active, an
ordinary Tab or Shift+Tab moves focus to the persistent Advanced button
without opening it. Composing keystrokes and Ctrl, Alt or Meta combinations
are not redirected.

On the rendered editor the diagnostic observes rejected typing at
`beforeinput` and separately requires no ensuing DOM `input`, so prevented
typing is distinguishable from missing delivery. The two-episode case holds
the earlier blur's scheduled frame while a real second CDP preedit starts,
then releases it and checks that the new episode remains guarded.

The CDP diagnostic is separate from the offline Windows Sandbox check
with the Microsoft Korean IME (`0x04120412`). On the same Visual document,
`G, K, S, Enter` delivered Korean preedit and ordinary delete/insert
events without a trusted composition end; `G, Backspace` discarded a
single Jamo. Both paths preserved the exact draft, history and disk until
focus recovery. After completion, native Tab reached Advanced with focus
visible and left the Visual draft open. Ordinary edits and Undo then worked,
Advanced opened the same draft, and the real Save persisted it. This
qualifies Visual refusal and recovery for those sequences, not successful
IME editing in Visual or general Windows language coverage. In Advanced,
toggling Hangul after `G, K, S` settled `한` without the newline sent by Enter. Undo, Redo,
Save and returning to Visual preserved the exact mixed-script source.
The empty-document check places the caret by mouse in zero-byte and
BOM-only files, types the first character twice with an exact Undo in
between, and checks real Save bytes both after typing and after Undo.
An opaque-only control must not acquire an editable paragraph.
The keyboard check uses Tab and Space to format selected prose, then types
into the retained selection. It also checks a literal newline inside code
and list Enter/Backspace with exact Undo. A heading style refuses multiline
code, and Text opens a new paragraph after the block without flattening it.
Advanced opens the original draft with its fence and line breaks intact.
The contextual toolbar check uses
Tab/Space on a selected duplicate Table and a pointer click on a selected
final Mermaid card, verifies their exact captured ranges, and refuses a
mismatched command or cross-section selection. Before the selected-card fix,
the native check reached the selected Table but could not open its dialog.
The dialog-focus check uses a pointer to submit Table on the first file and
Ctrl+Enter to submit Mermaid on the second. It checks that only the second
identical block changes and that the live viewer or its still-visible opener
owns focus in the active tab after the dialog closes. The check does not
require replacement of the rendered viewer. Table's backdrop leaves the grid open;
Escape cancels it. Mermaid backdrop, Cancel and invalid syntax leave the
exact source and history alone. A stale completion cannot steal focus from a
replacement dialog or change either tab. A second native window takes focus
during a successful Mermaid validation: the exact update still applies, but
the blurred editor does not receive focus.

The original dev-only focus revert ran `--dialog-focus` with
`src/renderer.js` and `poc/wysiwyg/markaloo.mjs` from
`3d24a9ffaa21029bd1a6fb68a7b85a1351ba83ae` in the disposable guest, retaining
the then-current check. In offline Windows Sandbox (Windows 10.0.26100,
Electron 43.4.1), only the two post-update focus assertions failed: both
reported `<body>`. Exact duplicate edits, Undo, dismissal, stale-owner and
blur controls passed unchanged. With the repair, both assertions passed.
The original `focus-table.png` and `focus-mermaid.png` were inspected: the
dialogs were closed and the second cards showed `Second` and `A --> Updated`
in their respective tabs. The DOM check, not the images, establishes focus.
This proof requires the separately installed POC dependencies; it does not
qualify insert focus, a particular caret position, or other platforms.

Between two rendered Mermaid fences, removing the last ASCII letter can
reopen the temporary paragraph gap without replacing either diagram. When the
renderer can certify the slot for strict mounted insertion, the reopened gap
sits before the next fence's leading pad. The focused Node replay checks that
retyping there retains both diagrams and the unrelated image without a redraw;
it does not qualify the native sequence. A stale projection, changed
DOM slot, or failed caret handoff uses the ordinary redraw; the exact
source splice has already gone through the renderer and host witnesses.
`npm run test:visual-mermaid-delete` exercises native Backspace and forward
Delete, measuring from the settled post-Insert view. It checks mounted
media identity, the reusable gap, Undo/Redo and exact disk Save. Set
`MARKALOO_VISUAL_MANUAL_STRESS` to the pinned 526,366-byte payload to run the
same focused lane there. Mounted timing is not presented-frame evidence.

Same-item Backspace and Delete in a writable flat list now use the mounted
list patch already used for typing. The source transaction was already
local; the missing projection request caused a document redraw. Cross-item
selections, structural list boundaries and lists that fail the existing
local or mounted checks still take their previous paths.

In offline Windows Sandbox (Electron 43.4.1), the canonical 526,366-byte
fixture was opened unchanged, then a middle paragraph was converted to a list
and a new item opened with Enter. With five native key samples per direction,
median trusted `beforeinput` to DOM/selection-ready time fell from 923.4 to
20.9 ms for Backspace and from 919.3 to 21.7 ms for Delete. The same check on
`b89698f` recorded one redraw per key and failed its no-redraw assertion;
the fix recorded none. The check also covers reverse selection to an empty
item, subsequent typing, Undo/Redo and exact disk Save. It does not measure
presented pixels or qualify physical keyboards or other platforms.

```powershell
$env:MARKALOO_VISUAL_MANUAL_STRESS = 'C:\path\to\wysiwyg-stress.md'
node_modules\.bin\electron.cmd poc\wysiwyg\markaloo-check.cjs --list-delete
```

The toolbar theme check compares toolbar and card controls against the
Advanced header palette in light and dark mode. It checks the visible
keyboard focus rings and that hover changes the background, not the label
color. The controls use a named group and ordinary Tab order.
The separate owner check covers two real files, including a refused tracking
transition at the renderer boundary, Advanced with a pending preview,
independent exact Undo/Redo and Save, and stale Table/Mermaid dialogs after
an accepted switch. It also checks a refused reload receipt against the
unchanged document identity, and tests both replacement-dialog and newer-draft
Mermaid validation. It invokes the normal tab-selection entry point directly
while a dialog covers the tab strip; it does not simulate a pointer bypass.
Both checks point at the second rendered duplicate and require its captured
range to match the second block in the active tab's exact draft.
The default check also measures and captures a nine-digit ordered marker.
The Advanced Save check dispatches the real Save button from the native input
event, with the older heading still in the preview and a render pending. The
correlated Save receipt and disk bytes must contain the new mixed-EOL/BOM
draft. A native edit and Undo after returning to Visual prove the reopened
surface owns that exact draft, not a normalized copy.
The profile flags add phase timings, compare contained
and ordinary geometry, and record one unscored trace per validator. Each
location checks foreground continuity, the native caret and scroll position
after each edit, and the exact final draft against the selected source slice.

The owner-integrated 1 MiB diagnostic did not meet 50 ms p95. See the
[performance audit](../../docs/PERF-AUDIT.md#visual-markdown-poc-2).
The historical POC 1 stop recommendation below is retained as measured
evidence. The POC 2 trial supersedes it only for unpackaged integration work.
Initial independent reviewers were GPT-6.2 Sol, GPT-6 Luna and Claude Sonnet
5.5. Sol identified the Markaloo-specific opaque fence, rollback, keyboard
focus and Save receipt issues corrected here; Luna and Sonnet did not flag
those issues. Explicit and default model calls for the post-correction
review all returned `400 The requested model is not supported` at the time.
Later owner/paint review used the same three model IDs. Sol found stale
validation and marker clipping, Sonnet found missed owner transitions and a
test that overstated pointer coverage, and Luna reported no significant
findings. Follow-up review found additional same-dialog draft and reload gaps.
The final review's viewport fixture failure and weak reload oracle were
corrected with explicit dev-only gating and refusal/identity assertions.

## POC 1: standalone core

From this directory, run `npm ci`, then `npm start` (Node 22.12+). Open
`http://127.0.0.1:4173`. After dependency installation, the editor needs no
network. Open a UTF-8 Markdown file or use the built-in example. Download
exports a copy; it never overwrites the original. Open asks before discarding
an edited working copy. This package is not included
in the Markaloo app or installer. ProseMirror and OrderedMap are MIT-licensed
and Marked is MIT-licensed; their locked npm packages include their license
texts. POC 2 must follow Markaloo's existing vendoring and notices policy if
it adds them to the app.

## What is editable

- Direct typing and single-line plain-text paste within one writable section.
  Multiline plain-text paste is available inside fenced code blocks. Use the
  selection toolbar for bold, italic, text, H1-H6, flat bullet or numbered
  lists, and fenced code blocks. Headings generated by the toolbar are ATX;
  code fences grow if needed to contain literal backticks.
- Table and Mermaid are locked cards, not alternative editors. Raw HTML/CSS,
  links/images, references, and unsupported or noncanonical constructs are
  also read-only, as is an ambiguous source map. Cards show inert excerpts,
  not interpreted HTML or active links. A paragraph containing unsupported
  inline markup is locked as a whole. Nested/loose/task lists, setext
  headings, cross-section edits, and an empty new paragraph at a section
  boundary are outside this proof. Splitting an existing paragraph keeps the
  two blocks in its section until reopen, which gives each block its own
  section. Contained bold and italic marks use mixed delimiters when needed;
  arbitrary overlaps are not guaranteed to round-trip.
- Standard Markdown has no underline representation. Ctrl+U explains why
  without adding a raw-HTML-producing toolbar action. An
  existing `<u>` is preserved as authored. Pasted or typed tag-like text is
  literal, not a way to construct HTML or CSS.
- **Advanced** points to the existing Markaloo split-pane Edit mode: download
  the copy and open it there. No new raw editor, live Advanced handoff,
  rendering replacement, table/Mermaid hook, app Save integration, or tab
  ownership change is part of POC 1.

## Source ownership

The original Markdown string is authoritative, including its BOM, significant
spaces, line endings and final newline. Marked classifies the full document;
the projection verifies each lexer token at the expected offset, never by
searching for matching text. A section is writable only if its supported
projection serializes to its original Markdown spelling. An accepted
ProseMirror transaction replaces one owned range with one deterministic splice.
The replacement has to project back to the requested document shape, and
untouched blocks must retain their boundaries and token kinds. The performance
follow-up validates certified interior word edits locally; other edits still
re-lex the full candidate synchronously. Separators and opaque source never go
through a serializer.
Selection/focus/navigation are not source edits. Undo/redo restore exact source
and editor snapshots; history is bounded to 16 visual edits. IME is deferred:
composition cannot commit or save, and the transient DOM is discarded.

`src/inline-formatting.js` already demonstrates reusable ideas: UTF-16
newline-offset maps, scoped splices and rejecting ambiguous source
correspondence. Its current helpers are tied to the table/cell DOM and
transaction policy; this POC does not import or change them. The document
schema, section ownership, whole-candidate validation, and exact snapshot
history are new. Extract generic mapping helpers only if POC 2 has a second
real consumer with matching guarantees.

## Original POC 1 evidence (`c1cac31`)

`npm test` covers exact UTF-8 round trips, source splice shapes, the opaque
and adjoining-definition guards, literal markup, and history/composition
admission. Run the browser check only in Windows Sandbox:

```powershell
npm run browser -- 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
npm run bench -- 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
```

For the source-only Visual typing regression, set `MARKALOO_VISUAL_STRESS_FIXTURE`
to the canonical 526,366-byte `wysiwyg-stress.md` and run
`npm test --prefix poc/wysiwyg`. The test checks the fixture hash, then compares
first-character and flat-list edits against a small control. It measures
source admission, not native input latency or paint. The mounted projection
checks use a simulated DOM. On Node 24.14.1, replaying the test against the
original `a9fab87` source took a median 38.55 ms for the first paragraph
character and 17.31-19.90 ms per list action. The repaired path stays below
1 ms median and performs no whole-document lexes on that fixture. Unproved
boundaries and rich lists still take the existing full validation/redraw path.

The browser check tests a real file input and downloads, Chromium typing,
toolbar clicks for both marks and all block types, keyboard undo/redo,
and an IME commit attempt delivered through
DevTools (not a physical keyboard or a Windows language IME qualification).
The benchmark uses the repository's dense corpus at 256 KiB, 512 KiB and
1 MiB. The pre-measurement POC 2 budgets are 500 ms p95 to open 512 KiB,
750 ms to open 1 MiB, and 50 ms p95 for typing at each measured location.
It records from browser file-change or `beforeinput` to the second animation
frame; that covers a paint opportunity, not pixel presentation. This is a
standalone baseline, not a comparison against shipping Markaloo.

Measured offline in Windows Sandbox (Windows 11 build 26100, Ryzen 9 3900X,
Edge 158.0.4370.61, Node 24.14.1). One warm-up and seven retained samples per
size/location. Times are p50/p95 in milliseconds.

| Corpus bytes | Open | Typing near start | Typing near middle | Typing near end |
| ---: | ---: | ---: | ---: | ---: |
| 262,225 | 71.1 / 79.2 | 56.4 / 60.9 | 60.9 / 61.8 | 60.9 / 61.2 |
| 525,016 | 124.1 / 136.9 | 61.2 / 64.4 | 54.3 / 61.2 | 58.0 / 61.1 |
| 1,049,279 | 274.4 / 291.0 | 118.9 / 122.7 | 120.4 / 122.4 | 122.3 / 125.9 |

The guest downloaded byte-identical original and expected edited files. The
author inspected the guest capture: the selected word is bold and table,
Mermaid, and HTML are visible as read-only cards. The browser check prints
the evidence directory and writes `verified.png` there; the image is session
evidence, not a tracked file.

**POC 2 recommendation: keep the ownership and round-trip checks, but don't
wire this edit path into Markaloo yet.** Open met the budget; typing missed
the 50 ms p95 budget at every tested size and location. The full-document
re-lex, index rebuilding and browser update are all on the edit path; this
benchmark did not isolate their individual costs. Profile them, then qualify
an incremental path that proves stable neighboring boundaries/reference
interpretation, falls back conservatively when it cannot, and repeats the
paint-latency benchmark. After that, design the handoff to the existing
owner-checked Advanced, Table and Mermaid flows and qualify real IME input.

## Performance follow-up: local validation, gate not met

The initial full scan certifies which source slice belongs to a top-level
paragraph. The fast path applies only to an ASCII-letter splice strictly
inside a word in a single unindented, unmarked line of plain words, numbers,
spaces, and sentence-ending periods. Both versions must pass the grammar, with
file boundaries or verified blank lines on both sides. This edit cannot
introduce a container, reference, or other block delimiter. The local Marked
parse must consume the full replacement as one paragraph and project exactly
to the requested ProseMirror block. The transaction retains its section ID and
record order and makes an immutable offset update. All other edits take the
original synchronous whole-document validation path before publishing state
or history. Differential tests replay the local and forced-full paths across
opaque neighbors, mixed line endings, and undo/redo; they also assert the
fallback for unsafe shapes. No shipping app paths changed.

With the same offline Windows Sandbox configuration and runtime as above, we profiled
typing using `npm run bench -- --profile <Edge path>`. For 21 scored 1 MiB
inputs, CDP sampled about 1,238 ms of aggregate wall-weighted JS stacks in the
original whole scan, 50 ms elsewhere in the rewrite, and 42 ms in ProseMirror
view updates. With local validation the scan samples dropped to about 8 ms
aggregate. These inclusive-attribution measurements do not account for all
native browser work. The comparison below uses separate **non-profiled** runs,
the same benchmark harness, the same guest, one warm-up and seven retained
samples per location per run. The baseline used exact `c1cac31` source/editor
files; the optimized runs recorded 21 of 21 local validation hits per size.

| Corpus bytes / run | Open | Typing (start; middle; end) | Input-to-commit (start; middle; end) |
| --- | ---: | ---: | ---: |
| 525,016 baseline | 120.0/121.1 | 60.9/92.2; 54.2/60.5; 59.9/66.8 | 43.9/46.6; 38.0/38.9; 42.7/47.0 |
| 525,016 local 1 | 125.9/188.2 | 60.7/61.0; 60.7/61.0; 60.7/61.3 | 10.3/11.2; 11.0/12.7; 11.5/12.7 |
| 525,016 local 2 | 126.3/157.8 | 60.6/61.0; 60.7/61.2; 60.8/60.9 | 9.8/10.6; 10.9/11.6; 12.6/13.4 |
| 1,049,279 baseline | 243.8/257.6 | 117.7/118.8; 120.4/122.4; 124.0/130.0 | 83.5/84.2; 85.4/87.9; 89.1/92.7 |
| 1,049,279 local 1 | 249.0/262.9 | 55.9/60.3; 58.1/84.2; 60.0/63.8 | 21.5/22.5; 23.7/26.2; 26.5/29.7 |
| 1,049,279 local 2 | 247.6/269.9 | 54.4/56.0; 58.2/64.6; 61.2/73.3 | 20.7/22.0; 23.9/26.8; 27.3/39.0 |

All timings are p50/p95 in milliseconds. The mount path still uses the full scan; open
varied across these small samples. Input-to-commit is observed via the accepted
status DOM mutation, not a paint timestamp. The unchanged typing endpoint
still waits for the second animation frame; a two-frame control without an edit
showed 63.0–63.5 ms p95 at 1 MiB on the optimized runs. The remaining benchmark
delay includes browser frame delivery and native/view work, not just source
validation. All 1 MiB locations missed **50 ms p95** in both runs. No gate was
changed, and the results do not qualify fallback edits for low latency.

**Do not start POC 2.** Requalify the offline display/paint measurement on a
guest that can deliver frames fast enough for the existing endpoint; confirm
that with the idle control rather than subtracting it from typing times. Then
profile native view/layout and representative edits outside the narrow fast
path. If those still miss, test a smaller active rendering surface (for
example, viewport-scoped projection) separately before taking on shipping
editor ownership, not by publishing unvalidated source.

## Foreground Sandbox qualification: no idle headroom

The 50 ms p95 gate still measures Chromium `beforeinput` to the second
animation-frame callback. It is neither a JS-time budget nor a direct pixel
timestamp. Run these from the POC directory in a fresh **offline** Windows
Sandbox with Edge visible and focused. Set `$edge` to the guest executable:

```powershell
npm run bench -- --qualify $edge
npm run bench -- $edge
npm run bench -- --fallback $edge
npm run bench -- --profile $edge
npm run bench -- --fallback --profile $edge
npm run bench -- --trace $edge
npm run bench -- --fallback --trace $edge
```

The idle preflight reserves 10 ms of headroom (idle p95 at most 40 ms); it
does not change the 50 ms typing gate. Batches without headroom/focus and
anything run with the profiler or tracer are diagnostic. The runner latches
blur or loss of visibility throughout each corpus batch. It checks accepted
rendered text, source commit and the selected validator on every sample. `z`
inside the word exercises local validation; `!` at the same position exercises
the original full validator. Start, middle and end each retain seven inputs
after one warm-up. The ordinary benchmark still includes 256 KiB; preflight,
fallback and trace runs use 512 KiB and 1 MiB. Idle control uses two frames
starting inside an animation-frame callback, retaining 64 samples after two
warm-ups before and after each full batch. Idle and typing p95 are reported
without rounding; idle p95 determines headroom and is never subtracted
from typing. If severe throttling or suspension prevents a control from
finishing within the CDP timeout, the runner fails without a result for
that batch; no partial sample qualifies.

Two fresh normal, offline guests (Windows 11 build 26100, Edge
158.0.4370.61, Node 24.14.1, 4 GiB) reported visible, focused Edge, scale 1,
1176x758 content and 2736x1111 screen. The initial vGPU guest's short
preflight had idle p50/p95 of **62.6/63.5 ms** at 512 KiB and **62.6/63.6
ms** at 1 MiB. A software-display guest's 64-sample preflight returned
**62.5/63.3 ms** and **62.5/63.2 ms**. Neither qualified. The initial vGPU
guest's non-profiled diagnostics were:

| Corpus bytes / validator | Typing start; middle; end | Input-to-commit start; middle; end |
| --- | ---: | ---: |
| 525,016 local | 60.6/61.2; 60.7/60.9; 60.9/61.3 | 10.2/10.9; 11.0/12.0; 12.1/12.9 |
| 525,016 full | 61.1/67.8; 65.1/68.4; 61.3/92.2 | 39.5/48.0; 41.3/50.5; 43.4/49.3 |
| 1,049,279 local | 55.2/78.1; 59.8/65.2; 63.6/84.7 | 21.2/22.0; 23.9/25.8; 27.9/31.7 |
| 1,049,279 full | 122.2/124.6; 122.3/131.5; 125.5/130.1 | 85.7/88.5; 86.5/91.9; 90.7/91.0 |

CPU profiles from the initial vGPU guest (wall-weighted JS stack totals
in milliseconds, summed over 21 scored edits per row):

| Corpus / validator | Validator JS total | PM view JS total |
| --- | ---: | ---: |
| 512 KiB local | 9.2 | 18.6 |
| 512 KiB full | 716.3 | 21.1 |
| 1 MiB local | 5.6 | 33.2 |
| 1 MiB full | 1,380.1 | 34.8 |

Separate Chromium traces in a fresh vGPU guest cover three edits per row,
one per location. Its 64-sample pre/post idle p95 ranged from 62.9 to 63.7 ms.
Trace-only marks bracket synchronous `EditorView.updateState`, separately
from the status mutation observer. Blink's `textInput` dispatch time is
inclusive, not native-only. The renderer-main values are the union of style,
layout, prepaint, paint and layer intervals within `beforeinput` to frame
two, split around the view call. Per-edit ranges below are in milliseconds;
the diagnostics can overlap and do not add up to typing latency.

| Corpus / validator | Blink dispatch | PM view wall | Renderer before / during / after view |
| --- | ---: | ---: | ---: |
| 512 KiB local | 7.1-8.2 | 1.3-1.4 | 1.9-2.2 / 0.4-0.7 / 9.2-11.2 |
| 512 KiB full | 6.4-7.4 | 1.4-1.8 | 2.0-2.3 / 0.4 / 11.2-12.0 |
| 1 MiB local | 14.3-17.0 | 1.3-2.6 | 4.2-5.5 / 0.7-0.8 / 22.4-23.7 |
| 1 MiB full | 14.1-17.8 | 1.9-2.5 | 4.3-4.7 / 0.8-1.1 / 24.4-26.4 |

The runner rejects traces with reported data loss or missing, duplicate, or
out-of-order markers. It writes profiles and traces to the printed evidence
directory. The Sandbox fidelity check passed and its screenshot was viewed.

**Stop before POC 2.** The idle control alone exceeds the gate on both
display configurations, and the representative full-validator edit at 1 MiB
exceeds the gate even before paint. The traces show measurable DOM/layout
work, not a safely removable single ProseMirror call. No editor optimization
was made. The next measurement needs a comparable offline Sandbox on a
different display path/host with verified headroom, without browser timing
overrides. If qualified input still misses, evaluate a smaller active
rendering surface separately and broaden local validation only with
source-equivalence evidence for the fallback cases it replaces.

## Smaller rendering surface: diagnostic only

No distinct offline Windows Sandbox display path was available to this
session. The Sandbox tool exposed only the local host; local Hyper-V
inventory was permission-limited. A fresh guest on the **same** normal vGPU
path is not a new display configuration. With the same Edge, Node, window
and viewport as above, the exact `6886c35` runner's foreground preflight
measured 63.5 ms p95 at 512 KiB and 62.8 ms at 1 MiB. Neither met the 40 ms
idle headroom check.

The experiment gives only editable top-level sections `content-visibility:
auto` with a 60 px intrinsic-height estimate for unmeasured sections. It
does not remove ProseMirror nodes or change the editor, source validators,
undo/redo, or opaque cards. During the unscored warm-up at each location
the runner verifies that Chromium skips a distant paragraph and that the
editor is focused at the expected offset, with the adjacent character
visible before and after input. The downloaded bytes must differ from the
original only by the three intended insertions.
The separate browser-fidelity run applies the same stylesheet.

Run the first three commands from `6886c35` and the final three from this
follow-up in the same guest. The normal benchmark still includes 256 KiB.

```powershell
npm run bench -- --qualify $edge
npm run bench -- $edge
npm run bench -- --fallback $edge
npm run bench -- --surface $edge
npm run bench -- --fallback --surface $edge
node browser-check.mjs --surface $edge
```

The table compares the same dense inputs (525,016 and 1,049,279 bytes),
native edits, viewport, selection targets and `beforeinput`-to-second-rAF
endpoint in the same unqualified guest. Seven samples per cell follow one
warm-up. Numbers are p50/p95 in milliseconds; these unprofiled runs are
diagnostic, not acceptance measurements.

| Corpus / validator | Full surface: start; middle; end | Offscreen skipping: start; middle; end |
| --- | ---: | ---: |
| 512 KiB local | 50.0/60.6; 60.6/61.4; 60.7/61.0 | 44.7/48.7; 46.0/47.7; 47.2/50.0 |
| 512 KiB fallback | 59.8/65.5; 61.6/67.1; 65.1/67.7 | 49.8/77.9; 51.3/58.5; 49.4/50.3 |
| 1 MiB local | 56.7/63.3; 58.6/66.6; 62.7/74.0 | 42.5/45.9; 42.4/47.8; 39.8/42.4 |
| 1 MiB fallback | 121.5/122.9; 121.0/123.8; 123.0/129.9 | 99.9/106.4; 99.3/104.6; 99.9/105.4 |

Idle p95 remained 62.7-63.7 ms with skipping. An earlier diagnostic run
with the same stylesheet gave 1 MiB local p95 of 60.4/61.5/61.4 ms, so the
sub-50 ms local result did not reproduce across runs. At 1 MiB the
whole-validator edit still took 77.0-78.7 ms p95 to observed commit, before the second
frame. Waiting for the second frame cannot explain that fallback miss.
The idle control starts at a frame callback, whereas native input can
arrive between frames. The comparison did not match input phase, so the
observed timing differences do not isolate renderer cost from scheduling.
Idle p95 is a qualification check, not a lower bound on every edit.

The geometry probe also disqualifies this treatment for use as an editor
optimization: post-batch 1 MiB scroll height changed from 541,754 to
509,948 px (about 5.9%). Paragraph heights at the sampled targets were
unchanged and the return to the first target was stable in the probe, but
this does not establish equivalent scrolling or selection throughout a
document. The smaller surface is a benchmark-only diagnostic, not a
layout-preserving optimization. The 50 ms gate is unchanged. **Stop before
POC 2.**
