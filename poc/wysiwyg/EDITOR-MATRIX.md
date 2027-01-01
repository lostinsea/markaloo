# Native editor matrix

This is the checked-in, growing functional and performance gate for the Visual
and Advanced editors. It is not the old 20-case targeted report. The register
is [`editor-matrix.json`](editor-matrix.json); the native runner is
[`editor-matrix.cjs`](editor-matrix.cjs). The prior issue-specific evidence
remains in [`EDITOR-VERIFICATION.md`](EDITOR-VERIFICATION.md).

## Run

```bash
npm ci
npm ci --prefix poc/wysiwyg
npm run test:visual-editor-matrix -- --list
npm run test:visual-editor-matrix
npm run test:visual-editor-matrix -- --zoom=140,100 --repeats=3
npm run test:visual-editor-matrix -- --family=table-raw --case=new-table-middle
```

`npm test` includes the full matrix after the existing acceptance suites.
Windows CI runs it in an independent job on every push and pull request,
split into separate 140% and 100% runners so a failure in another suite cannot
hide it and the ordinary acceptance job retains its original budget. The
runner defaults to the pinned Electron from `npm ci`,
the checkout's source, and the checked-in fixture. It does not need a private
installer or a session-only file. An explicitly supplied `EIGHT_EXE`
may test an installed candidate instead. For an interactive Windows Sandbox
session, stage the checkout, set `MATRIX_WINDOWS_SANDBOX=1` and run the same
command in the guest; never use a live user document as a trial. The native
matrix deliberately refuses ordinary host runs; this also applies when `npm
test` reaches it.

The output defaults to `ci-test-results/editor-matrix/` in CI and
`tmp/editor-matrix/<timestamp>/` locally. Set `--out=PATH` to override it. `matrix.json`
contains the complete machine-readable register, individual runs, timings and
outliers; `matrix.md` is its coverage report. Any functional failure, invalid
setup, missing case evidence or broken performance gate exits nonzero. The
listing is static and exits zero without launching Electron.

## Fixture

The exact 526366-byte input is checked in at
[`test/fixtures/editor-matrix/wysiwyg-stress.md`](../../test/fixtures/editor-matrix/wysiwyg-stress.md).
It is pinned to LF in `.gitattributes` so Git on Windows cannot silently
change its bytes. The adjacent files are byte-identical project-owned copies
of existing tracked artwork: `markaloo-file.png` is `assets/file-icon.png`;
`markaloo-icon.png` and `markaloo-logo.png` are `assets/app-icon.png`.
The independent [`manifest.json`](../../test/fixtures/editor-matrix/manifest.json)
records the bytes, hashes and artwork origins.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `wysiwyg-stress.md` | 526366 | `BA45A0489FAA969F040E7B33D0699ADD357F4680438586E255F0A81BE2966300` |
| `markaloo-file.png` | 109363 | `7D0F051CFFE8442F9270826282426E0FB4E882A31F17CD4F10F147CEE96BDD1D` |
| `markaloo-icon.png` | 238151 | `DC9000006510AA46FD5DDDEB6EED1CF1103A6C188DB780131493E0C76823F989` |
| `markaloo-logo.png` | 238151 | `DC9000006510AA46FD5DDDEB6EED1CF1103A6C188DB780131493E0C76823F989` |

The runner verifies all four originals before each run and uses a new
disposable copy per trial. It verifies the originals again at the end.
The checked-in fixture is never modified to simulate a regression.

## Coverage and timing

The JSON register distinguishes existing native cases, explicit functional
checks, and unimplemented coverage. A future case must not be reported as
passing merely because it is registered. A functional assertion must identify
the mounted target, exact source, caret/selection or history where applicable,
and preserve neighboring content. The 192-cell Advanced table sweep and the
20 targeted cases are distinct evidence; neither is a substitute for this
matrix. The prior targeted 20 cases are grouped in the register; other
historical native checks are not silently promoted to release acceptance.

| Coverage | Checked-in status |
| --- | --- |
| Paragraphs and Unicode | `contextual-paragraph-2/90`, `paragraph-unicode`, `new-first-paragraph` |
| Bullets, numbered, task, nested, loose and EOF | `new-first-bullet/numbered`, `new-advanced-roundtrip-task`, `advanced-list-sections`, `loose-list-eof` |
| Raw and Visual tables | `new-table-start/middle/end/padding/replacement`, `advanced-table-all`, `visual-table-padding`, `rendered-table-mixed` |
| Images, Mermaid, links and code | `contextual-image-*`, `contextual-mermaid-*`, `advanced-resolved-link`, `contextual-code-2/90` |
| Selection and deletion | `new-gap-bullet/plain`, `numbered-eight`, `numbered-eight-visual` |
| Heading/TOC, history and Save | `heading-toc`, `history-boundaries`, `contextual-blank-2/90`, `save-roundtrip` |
| Prior targeted evidence | 20 cases at 140/100 on `99e517b`; separate from the full matrix |
| Prior table sweep | 192 cells in `advanced-table-all`; it is one case, not 192 independent scenarios |
| Not claimed by this matrix | compositor paint, physical keyboard-device routing, or a released CI result without a workflow run |

Each case names its application zoom, family, locations, expected mutations,
and gate. The performance samples distinguish `outer` (driver plus
settlement), the first mounted target mutation, and two requestAnimationFrame
callbacks. The whole-viewer `roots` count is separate from target mutation;
exact source is an additional gate. The cold and warm phases are separate;
reports retain samples and outliers and calculate p50 and p95. A mutation
timeout is a missing target, not a successful timing. These are DOM/RAF
timings, not compositor-paint claims. CI's hosted Windows timings are not
interchangeable with an offline Sandbox or a physical-device measurement.

The R1 duplicate-table variants separately time the first key and every
subsequent trusted input from `keydown` to the handled `beforeinput` (or an
emitted `input`) and to a double RAF. The Visual editor deliberately prevents
the native `beforeinput` and applies the edit itself, so Chromium does not emit
`input` for this path; the document-bubble `beforeinput` is recorded after
the viewer handler and must confirm `defaultPrevented`. The key start uses
the trusted event timestamp, not listener execution time, so queued delay
before dispatch is included. All
individual inputs retain the 1000 ms gate. The `remaining` diagnostic retains
the 18-key aggregate wall/RAF timing and viewer-root count in the row and
matrix JSON/Markdown; it is not a gated single interaction, because it spans
18 separate key events and includes sequential driver overhead. The aggregate
must still prove its mounted target and zero roots.
R1 calibrates each trusted drag endpoint against the actual glyph and caret
offset: Chromium can round a boundary to a neighboring character on a hosted
viewport. It retains the chosen points and probe candidates but still requires
the exact native selection `field`, not a trimmed or fuzzy match.
R1 requires the first trusted drag from the initially unfocused TD to select
exactly `field`; it does not retry or pre-focus the cell. The held motion uses
Chromium's `none` button convention with `buttons:1`. The drag y coordinate
uses the glyph itself: a collapsed boundary before a wrapped word can report
the prior line. Visual table cells preserve `break-spaces` before and after
focus so Chromium cannot move the word at pointerdown.
The rule is limited to mapped Markdown tables. Raw HTML tables retain their
own whitespace; nowrap columns retain nowrap (`pre` while editable), while
manually sized and `wrap-anyway` cells use `break-spaces` so wrapping and
trailing typed spaces remain visible.
The empty bullet/numbered cases prove the exact mounted text endpoint before
trusted Enter. Hosted narrow viewports can wrap the label so End reaches a
visual line end; setup then restores the authored end explicitly and records
both endpoints. Correction is allowed only with focus in the active span, a
collapsed caret past offset 1, and geometry proving the next glyph on a lower
line. Other End failures remain failures. The empty insertion and toolbar
behavior remain exact.
Set `EIGHT_VIEWPORT=1008x681` to reproduce a hosted narrow viewport in
Sandbox without reducing the minimum native geometry; it is recorded in the
report config, Markdown header and each case trial. The default remains the
normal guest viewport.

## Growing the matrix

Add a stable ID to the register, give it an exact target and functional
oracle, then add its native driver. New cases must use trusted CDP mouse/keys
or a documented physical-input control; synthetic selection is setup only.
Use beginning/middle/end and neighboring-block variants when the code can
take a different route. Keep planned but unimplemented families visible and
exclude them from pass counts. Never add an arbitrary sleep to turn a failure
green: prove readiness and mounted output, and retain the failed sample.
