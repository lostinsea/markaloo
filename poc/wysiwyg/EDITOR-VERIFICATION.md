# Editor regression verification matrix

This is the growing issue-to-evidence register. The official package for
this pass is revision `826f3dc006201a739a443961b3b1f8b8fb4f3c16`, version
`0.15.0`, installer SHA-256
`70B1787FA299F5279493319E46164D06E7CF5F6B7EDCE5321C9FF8418A254EB7`.
Windows Sandbox is offline. The installed ASAR hash is
`AB46C70989A0FE91532E215A00705D71394D28E9C8CB2AE7599AE657A6201B57`;
installed executable hash is
`61933F60ABA04420182612C7E5379EBAE688AE820FAA7EBC6AB2C754018F68CB`.
The canonical document is 526366 bytes, SHA-256
`BA45A0489FAA969F040E7B33D0699ADD357F4680438586E255F0A81BE2966300`.
The adjacent media hashes are checked by `native-report.cjs`; every trial
starts from a fresh copy and verifies the originals again. The official
package was installed once in this Sandbox; the driver uses Electron scale 1
and explicitly verifies the application's 140/100 menu zoom. `native-report.cjs`
uses CDP mouse/keyDown/char/keyUp (trusted), not `Input.insertText` for tested
actions. The mixed-table control's exact fixture splice is explicitly marked
setup-only and is separate from the canonical trial.

Evidence for the official 140 runs is in
`C:\Users\madhu\AppData\Local\sandbox-mcp\runs\20261228-184512\out\files\official-140-first`,
`official-140-fixed`, `official-140-verified`, `official-140-rapid` and
`official-140-bound`, `official-140-final2`, `official-140-warm` and
`official-140-raw-cold` and `official-140-raw-events`.
The 100 runs are `official-100`, `official-100-bound` and `official-100-warm`
under the same `out\files` path. The first
driver run had two harness failures
(an undefined diagnostic variable in R2 and baseline TOC weighting); these
were corrected and rerun, not counted as product failures. Additional
candidate reruns have distinct `out140-*` directories in the Sandbox. New
bound runs use `NATIVE_REPORT_REVISION=826f3dc006201a739a443961b3b1f8b8fb4f3c16`;
the report records and verifies the launched EXE and installed ASAR hashes.

| Todo / report | Exact action and variant | Prior evidence | New official 140 native evidence | 100 / remaining |
| --- | --- | --- | --- | --- |
| 1 / R1 table popup | Second duplicate `Duplicate` word; empty cell double click; no structural popup | Prior official R1 `Duplicate` passed; not empty control | `table-word-double-click` (`row`, row 002), `table-empty-double-click`, and `table-duplicate-double-click` (`Duplicate`, row 001) PASS; padding double-click does not open, explicit Table opens | Native 100 PASS; if padding disables Table, a native text click establishes the positive explicit-Table control |
| 2 / R2 whole cell | Forward/backward native drag and Delete/Backspace, mixed prose/list, Q after, exact Undo/Redo | Old `reported-regressions` derivative uses synthetic selection and wrong zoom; not acceptance | Pure list PASS; all four mixed native variants, trusted Shift+Arrow Delete/Backspace, and exact Save/reopen PASS; 20px drag end margin explicitly recorded | Native 100 all four mixed variants, Shift and exact Save/reopen PASS |
| 3 / R3 immediate typing | Empty bullet -> Bullet off -> Q without click; separate immediate/below controls | Prior official immediate and below: same TD offset 2 after one `<br>`; Q inserted | `table-bullet` and `table-bullet-immediate` PASS exact Q and Undo/Redo; immediate sends Q without settlement/diagnostic wait | Native 100 immediate PASS; distinct visual immediate vs below cannot be claimed from prior coordinates |
| 4 / R4 Advanced entry and table edit | Advanced native click; exact Raw caret and Q; mutation count | Prior Advanced seams were not full timing matrix | 140 cold 5 driver entry 274/275ms; primed warm 5 trusted click→visible Raw pane 131.5/164.1ms; separate `raw-table-first-usable` PASS without fixed 800ms, native caret/Q exact; post-layout Q 63/86ms, 0 roots; full split 1062/1417ms, settled Preview 466/529ms | Native 100 first-usable PASS; warm 5: driver entry 278/293ms, key 75/154ms, settled edit 435/454ms; compositor paint unverified |
| 5 / R5 list latency | New bullet, final character, first key, Enter/first key | Prior containing-block timing superseded by expected-target oracle | 140 corrected cold 5: new Enter 40/41.4ms, Q 22.6/23ms, final Backspace 21.9/22.1ms, refill Q 27.7/28.5ms; primed warm 5: 31/31.5, 18.7/19, 19.5/21.5, 20.1/20.6ms | 100 corrected cold 5: 40.2/41.1, 22.6/23.7, 22.4/23.9, 28.5/29.4ms; primed warm 5: 30.9/31.9, 18.7/20.1, 19.2/19.9, 19.6/20.8ms |
| 6 / R6 paragraph first key | Enter at boundary and middle, then Q; Undo/Redo | Prior containing-block timing superseded by expected-target oracle | 140 corrected cold 5: end Enter 8.9/10.4ms, Q 38.2/40ms; middle Enter 38.1/38.4ms, Q 29.7/30.5ms; primed warm 5: 7.4/7.6, 29.5/30.4, 27.4/29.4, 17.7/17.8ms | 100 corrected cold 5: 9.3/9.5, 39.4/40.8, 38.6/38.8, 30.1/30.1ms; primed warm 5: 7.5/8, 29.4/29.8, 27.1/28.3, 17.5/17.7ms |
| 7 / R7 chain | Middle bullet off -> Numbered -> Enter -> Q, neighbors | Prior official 140 cold Bullet-off 5/5 plus corrected timing matrix both zooms | Current 826 140 cold 5: Bullet off 43.9/45ms, Numbered 24.7/29.2ms, Enter 29.9/30.8ms, Q 33.9/36.5ms; primed warm 5: 35.4/39.2, 23/24.4, 26.6/27.9, 28.1/28.3ms; trusted mutation p50/p95, 0 roots/generation | Current 100 cold 5: 44.7/45.3, 25.3/26.5, 31.4/31.8, 33.9/35.1ms; primed warm 5: 34.8/37.5, 23/24.8, 26/26.6, 28/29ms |
| 8 / Advanced seams | Between tables/images/Mermaid, within Mermaid, ordinary space | Prior native seams passed; do not infer mutations for all cases | Official 826 Mermaid-inside trusted mutation p50 605.6/p95 668.2ms (proposed 500/600 FAIL); raw 25ms, mutation→RAF 7.9/12.2ms, roots 0. Round-3 viewport-safe patched 140 warm 5: 125.7/156.8ms, RAF 7.4/9.1ms, same SVG/no Mermaid run; text fits viewport and node and is centered; overflow fallback native PASS | Patched 100 fitting 164.6ms, same SVG/no Mermaid run, fit/centered; overflow fallback native PASS with new SVG and fit |
| 9 / empty toolbar | Empty Bullet and Numbered, ordinary and mapped | Prior `reported-regressions` was derivative and synthetic setup | `lists-empty`, `lists-ordered-empty`, and canonical mapped `Step 008` empty Numbered PASS | Native 100 ordinary and mapped Numbered PASS |
| 10 / mixed lists selection deletion | Mixed bullets/numbered, forward/backward, Delete/Backspace, neighbors/history | Prior `reported-regressions` derivative not acceptance | `lists-multiple`, mixed forward/backward Delete and Backspace, and ordinary mixed Delete/Backspace PASS with exact source and history | Native 100 forward/backward Backspace and ordinary mixed Delete/Backspace PASS; Save/reopen remains |
| 11 / ~20s slowdown after failed deletion | Exact trigger, then paragraph typing/deleting at 1/5/10/20s and table | Prior failure trigger did not reproduce on fresh canonical; exact U fixture found | Official 826: native paragraph Q ignored after successful mixed Delete + Undo/Redo; `capturePresentationSelection()` null for Passage054 and 055. Patched R1886 rebinds replaced prose/heading/code hosts; native 140/100 primary Passage054 mapping plus exact Q/Backspace and table probes at 1/5/10/20s PASS | Historical failed-selection trigger remains unverified; R1886 revert fails exact target and restored control passes. Real OS 140 on patched 96: held native drag selected exact mixed list; Delete, OS Ctrl+Z/Y and Notepad focus away/return (5s) passed; explicit Passage054 Q/Backspace 434/217ms and table 433/217ms; no restored R11 caret after return, explicit click required. `os-patched-r11-native.json`. Official 826 same OS scenario: real selection/history passed, explicit Passage054 capture null and Q ignored; `os-window-native.json`. |
| 12 / generic Code Undo/Redo | Apply generic Code, toolbar/key Undo/Redo, rapid queued, empty controls | Prior `generic-code-history` covered single operations only | `generic-code-history`, `code-history-matrix`, `code-standalone`, `code-rapid-toolbar/keyboard` PASS; bound rerun PASS. Real OS 140 official 826: Code toolbar Undo/Redo and Ctrl+Z/Y plus 5s Notepad focus away/return; explicit Passage054 Q/Backspace 464/246ms and table 465/216ms, `os-r12d-native.json`. Its restored-Code probe was skipped; superseded by `human-main` restored-Code and post-focus history assertions. | Native 100 generic, standalone, matrix and rapid toolbar/keyboard PASS; tight 140 trusted intervals 25–29ms, overlap false, so queued stall remains UNVERIFIED; proposed 200ms p95 not sampled. New real-OS/idle matrix is separate from those CDP results. |
| 13 / empty-cell list | Main and popup empty Bullet/Numbered; type immediately | Prior `reported-regressions` had synthetic setup and device-scale 1.4 | `table-empty-double-click` main Bullet, `main-empty-numbered`, popup Bullet/Numbered, and empty header main/popup Numbered PASS | Native 100 main empty Numbered, popup Bullet/Numbered and empty header main/popup Numbered PASS |
| 14 / font and TOC | Fira; base 13; H1-H6 14/13/12/12/11/11; H1 active 600/H2 500 | Prior original verified these values | `toc-font` PASS: computed 13/14/13/12/12/11/11; H4-H6 clone because canonical has only H1-H3 | Native 100 PASS; H4-H6 rendered in canonical remain unverified |
| 15 / table after history | Table typing/deletion after Undo/Redo, cold/warm/recovery | Prior derivative `history-table-cycles` not native official canonical | Official 826 rerun after exact-target/timing fixes: six native post-Code cycles PASS; type 94–188ms, Undo 84–179ms, Redo 86–182ms, Backspace 116–119ms; exact intended cell/source and neighbors | Official 100 rerun PASS: type 93–158ms, Undo 85–180ms, Redo 81–182ms, Backspace 90–119ms; artifacts `r15-140-final-native.json` and `r15-100-final-native.json` |

Viewed originals include `mixed-table-forward-delete.png`,
`official-140-first/advanced-table-gap-140.png`, and
`official-140-first/history-stall-140-20.png`.
Status is not overall complete. The old `reported-regressions.cjs` modified
the fixture and used Electron device scale as a zoom proxy; its PASS rows
cannot close canonical application 140/100 items. The same applies to DOM-only
or synthetic selection. Single native R5/R6 timings are Node wall-clock,
including CDP and settlement; prior R7 timings separately record DOM/RAF.
Compositor paint is unverified.

## Eight screenshot reports (new cycle)

The exact 526366-byte fixture above remains untouched. `editor-eight.cjs`
uses disposable copies and CDP trusted keys/mouse, not physical Windows
`SendInput`; prior physical-input evidence is separate. The current guest
for this cycle is `4181b8ab-ebe9-47f7-9009-50f59e45975e`.

- R1: reconstructed the second duplicate table's row 001 field 03 with
  `sdfsfdds` and `!` in separate list items, and typed into both items.
  The exact source and mounted cell passed. The screenshot's original
  intermediate DOM is not available; this is not an exact replay of that
  prior edit history.
- R2: the exact `Intake row 008, field 03` append ` - D` reproduced 212
  viewer-root mutations and about 1 second. A table-cell edge could be
  misclassified as separator padding when a leading space matched existing
  padding. The corrected native case passed with 0 roots (about 608ms outer,
  477ms mutation, 569ms RAF in the measured run). The full 12-by-16 matrix
  was exercised; only this exact case was red before the fix.
- R3: ordinary bullet/numbered/nested samples passed; task-list and reference
  link labels in the same list reproduced 210 roots and about 1 second.
  The corrected native section matrix passed with 0 roots, preserving the
  checkbox/link syntax and mounted text. The observer now includes character
  data; a 1.5-second observer timeout is not counted as render latency.
- R4: Enter after `Bullet 008` and `Step 008` creates an actual empty LI
  after its nested children. Removing that middle empty item previously
  refused; the corrected native bullet/numbered cases passed and preserve
  the nested children and neighbors.
- R5: native initial Undo/Redo independently disabled, after Q only Undo
  enabled, then Undo/Redo reverse independently. `90cd371` contains the
  initial mirror fix; the corrected native case passed.
- R6/R7: subsequent blank Enter and Undo reproduced 209 roots and about
  2 seconds. Mounted gap and split-history replay now preserve the P and
  gap; native repeated Enter/Undo passed with 0 roots and 123–193ms outer
  (including the split Undo). The screenshot-style Passage038 paragraph
  plus eight numbered items also passed exact history and 0 roots after
  clearing setup history; no-op Undo/Redo are recorded separately. Other
  contextual locations remain separate from these exact cases.
- R8: the screenshot ambiguity banner itself was not reproduced; exact
  native eight-item selection/deletion exposed an extra blank separator.
  The corrected native case restores the exact pre-list baseline without
  normalizing newlines and passes without a warning.

`editor-eight-revert.cjs R2` (or R3/R4/R5/R6/R7/R8) temporarily repacks
the guest package with the named mutation and requires a native failure;
the original ASAR is restored in `finally`.

Round-two review tightened the evidence without treating a failed setup as
a product revert. R2 and R3 now assert the original mounted target, exact
painted text, target mutation, roots through settlement and a 1000ms bound;
timeouts fail. R1 asserts rendered text after each typed batch. R4 asserts
the complete source after Enter and exact restoration after toolbar removal;
ordered markers changed by Enter are reversed only when that exact split
receipt still owns the source. The first empty mapped item's caret is
resolved against the reparsed list, not the old run ID. R6/R7 assert
independent exact source states, gap BR counts/caret offsets and history
boundaries; no-op history is measured separately. R8's separator check
treats CRLF as indivisible. Split history also reparses both halves and
refuses a half that would become a list. A canonical reference that is
initially literal in the task row may resolve during normal fallback; the
fallback must preserve the rendered reference and appended text. A separate
inline resolved-link case proves mounted trailing text-node/host patching.
The revert wrapper now requires case-specific assertion evidence, not any
failure for the requested case.

The final review also covered two child lists separated by prose: the
caret route now records the owning `following` slot and resolves it before
commit. A sole empty second child list without a surviving caret refuses
without committing. When the first item is removed, the first editable run
before a following link is selected rather than its suffix. The native
second-child case verifies the restored gap belongs after `Second`; the
first-link case verifies the empty caret immediately before the mounted
link. R3's revert now affects only task rows, and R4's revert requires the
exact refusal plus unchanged post-Enter source after the toolbar attempt.

## R1/R7/R8 retry

R8's prior green was false: native `getSelection()` contained only
`sdfdsaf`. The corrected harness uses guest Windows `SendInput` with eight
held intermediate moves and asserts trusted down/move/up, all eight exact
labels in the mounted `CSS.highlights` range, and the first/eighth endpoints.
Both Advanced setup and live Visual Enter/Numbered setup passed with exact
source restoration and no ambiguity warning. The original screenshot is
accepted as real evidence; its exact historical warning trigger remains
unreproduced, not disproved.

R1's native mixed-cell retry starts from the canonical second duplicate
cell, types a separating space plus `sdfsfdds`, double-clicks that word,
applies Bullet, presses Enter, then types the exact `! cant type here`.
The native case asserts the actual list and rendered/source text and passed
without warning. The original screenshot's intermediate history remains
unavailable; this is not an exact replay of that warning.

R7 now has a separate contextual matrix: paragraph and blank history at
Passage002/090, Bullet008/090, Step008/090, duplicate/Intake050/Review085
tables, generic Code at Passage002/090, Mermaid duplicate/large, and first/
last images. It records exact source and mounted/RAF timing per Undo/Redo.
The 100% matrix passed. At 140%, the first matrix exposed 2s full redraws
for blank Redo, Mermaid Undo and image Undo; those paths now patch mounted
state and were rerun. The late bullet/numbered history paths also now patch
their mounted list text. `R7redo`, `R7image`, `R7mermaid` and `R7list`
require exact native failures when their fixes are reverted.

The follow-up review tightened R7 image history: in-place alt/title replay
now requires the old paragraph to be image-only as well as the new one,
and invalidates viewer mutation before changing mounted attributes. Plain
list hosts are rebound after history so native typing works after both Undo
and Redo. Mermaid label replay no longer depends on diagnostic tracing.
The R8 Visual variant refuses a preseeded list; its fresh native setup
records canonical baseline and live Enter/Numbered creation before OS drag.

Round-two R7 correctness adds cylinder-shape refusal for bare Mermaid
labels, checkbox spacing preservation on unchanged mapped hosts, and
authored image `data-original-src` synchronization for equivalent paths.
Standalone checks cover cylinder syntax, adjacent text/image/link refusal,
and `pic.png` versus `./pic.png`; native cases cover cylinder history,
task checkbox spacing after Advanced roundtrip, and exact image path
Undo/Redo. `R7shape`, `R7spacing` and `R7src` each require their specific
expected failure.

Sole/first empty list unwrap places the caret after the authored BR when
no preceding list remains; that position is writable without inventing a
new list. The native sole case and focused revert prove this boundary.

The final Mermaid review also excludes every unquoted parenthesis from
the bare rectangle-label path, including `A[Load(]` and `A[DB (x)]`.
The native fallback reports Mermaid's syntax error and never caches the
old successful label under the invalid source; quoting `A["DB (x)"]`
renders normally. Quoted labels retain parentheses.

Physical R1 retries on the exact canonical fixture at 140% used guest
Windows SendInput for cell click, word double-click, toolbar Bullet,
Enter, exact `! cant type here` (Shift+1 and real spaces), and Undo/Redo.
Four variants passed: plain, after Bullet/Undo/Redo, after empty-Enter
Undo/Redo, and screenshot-position click/redouble. Each reports trusted
key events, focus, caret/selection, exact source and warning state. The
original screenshot's exact warning trigger was not reproduced; these
passes do not establish that historical sequence fixed.

The exact middle-selection R1 sequence was subsequently reproduced at
140% using guest SendInput: select `field` inside the original row, Bullet,
type `sdfsfdds`, Enter, type `! cant type here`, Enter, Bullet on the empty
last item, then click the empty former-bullet line above trailing prose.
The product emitted the exact screenshot warning at TD offset 2, after
the caret jump to TD offset 0. The fix inserts before the authored BR
at its source start, retaining the break and trailing prose. The native
case and focused standalone boundary proof pass; `R1middle` reverts the
exact fix and reproduces the warning with the same physical sequence.

The tightened oracle types a distinct single `!` in the emptied line.
It asserts the collapsed TD caret at offset 2 before the BR, exact source
insertion before `<br>` with trailing prose unchanged, and final text-node
caret offset 1 before that BR. The list boundary also accepts a cell end,
formatted follower or next list, and empty-item removal now leaves the
caret before BR so subsequent typing does not need an extra click.

The human/OS runs use a compiled Windows `SendInput` helper to avoid
PowerShell process overhead between key presses; foreground/notes use a real
guest Notepad. Physical R11 drag hit tests and trusted held-button movement
are recorded; selection must equal the exact mixed text and Delete/Undo/Redo
must splice the exact source. The 140 OS R11 baseline result is not a new
product regression: it independently repeats the already fixed R1886 mapping
failure; the patched 96 result is separate. R12 physical event assertions
accept `Q` and `q` event casing but require trusted input and exact uppercase
source insertion. The growing real-OS matrix and CDP comparison are separate
from prior CDP-only evidence; do not report a historical intermittent
trigger as fixed merely because a bounded run passes.

Patched 96 real-OS R11 at 140 additionally passed Notepad dwells 1, 5, 10,
20 seconds and three independent trials each at 30 and 60 seconds. Every
trial selected the exact list with held Windows mouse input, applied Delete
and Ctrl+Z/Y, then explicitly clicked Passage054 and the table after return:
paragraph Q 464–497ms and table Q 434–527ms (outer native timing); focus
was true/false/false/true and restored R11 caret was false in all trials.
Reports `140-os-r11-modified-away-notes1-*.json` are retained. The same
patched 100 physical R11 matrix passed all dwells 1/5/10/20 and three each
at 30/60; exact source/history and restored-caret state are separate in
`100-os-r11-modified-away-notes1-*.json`. The early
140 R12 1/5/10/20 and 30 runs incorrectly treated a restored Code host with null
prose presentation as missing; those early harness failures are superseded
by the explicit Code-host recognition fix and queued retry, not product
findings. The human matrix continues separately for 100, focused idle, away
idle, CDP comparison, backward R11 and queued physical R12 history.

Corrected official 826 real-OS R12 at 140, 60-second focus-away: PASS
(`140-os-r12-away-notes1-60-1.json`). Post-focus generic Code Ctrl+Z/Y
outer 452/419ms; restored Code Q/Backspace 2342/2023ms outer; explicit
Passage054 Q/Backspace 496/245ms and table 466/278ms. The trusted Q
`beforeinput` followed keydown by 1.5ms; the next physical Backspace was
2294ms later while the driver awaited Visual settlement. This is a separate
measured restored-Code typing gap, not proof of the historical queued
Undo/Redo stall; later instrumented trials capture mounted mutation/RAF and
source completion separately.

Instrumented official 826 real-OS R12 at 100, 30-second focus-away
(`100-os-r12-away-notes1-30-2.json`): trusted Ctrl+Z key→mounted mutation
22.2ms, RAF 24.5ms, exact source 28.5ms; Ctrl+Y 24.0/26.1/31.2ms
(outer 486/465ms includes separate OS process calls). Restored Code Q
key→mounted text 2169.8ms, RAF 2197.4ms; Backspace→mounted baseline
1858.6ms, RAF 1886.4ms. This is a separate measured Code typing/settlement
gap, not evidence of a physical-only or queued Undo/Redo stall. Explicit
Passage054 Q/Backspace 497/247ms and table 496/277ms passed exact source.

The concrete restored generic Code typing gap is addressed separately in
the candidate: mounted generic Code text now patches its existing PRE/code
text node only when language, parsed source, mounted wrapper and controls
prove it safe; paragraph and table paths remain unchanged. `R1892` pins
surface dispatch, `R1893` pins renderer fallback, and `R1894` pins real
session local validation without weakening unsafe/language-tagged fences.
Native candidate
acceptance is separate from the official 826 baseline and is gated by
trusted Q/Backspace→mounted mutation below 500ms, no viewer-root mutation,
and no full-render call. The existing queued physical R11/R12 matrix remains
scheduled and is not replaced by this focused candidate trial.

Candidate overlay `DF30AFD9CB2F3B4BA301C654148A3D832DD7B44ABFEEFEADD5520453C3D3ECCA`
passed real OS 140 and 100 after a 5-second Notepad focus-away/return:
140 trusted Q→original mounted Code mutation/RAF 30.1/30.6ms, Backspace
32.3/32.8ms; 100 Q 30.5/31.0ms, Backspace 32.0/32.5ms. Both had zero
viewer-root mutations and zero full-render calls; exact source and caret
passed. Generic Code Ctrl+Z/Y remained 25–33ms to mounted mutation/RAF/exact
source; explicit Passage054/table edits remained exact. Reports
`code-target-140-native.json` and `code-target-100-native.json` are separate
from official 826 baseline. R1892–R1894 exact reverts passed, including real
session validation for common literal punctuation/tabs and unsafe fences.

Final round-3 safety guards also allow uniform multiline CRLF inside generic
Code and reject any `@@@` in a later Code block that could close an earlier
unclosed raw HTML fence. The candidate ASAR was rebound to
`3371C296BF12702B1A0ADB8F7644F05DB15241DCE8C6FB6FE09E67A67FD42C95`;
the prior DF30 native pass is retained separately, and final physical
140/100 reruns passed against this exact hash: 140 trusted Q→original Code
mutation/RAF 31.9/32.3ms, Backspace 32.0/32.4ms; 100 Q 32.4/33.0ms,
Backspace 34.6/35.1ms. Both had zero viewer-root mutations and zero
full-render calls; reports `code-final-140-native.json` and
`code-final-100-native.json`.

The focused 140 60-second retry passed without guest console polling:
Markaloo focus remained true throughout and post-focus Ctrl+Z/Y reached
mounted mutation in 23.4/24.3ms. Physical rapid Ctrl+Z/Y at 140/100 used
trusted 22–29ms gaps in the tightened rerun; exact history snapshots passed
but no second event observed prior history still pending, so the historical
queued stall remains UNVERIFIED. Backward R11 selection/history and canonical
R11 controls passed at 140/100; the historical failed-selection trigger
remains unverified.

Focused-idle R12 140 60 trial 1 lost Markaloo foreground (`focus=false`
after dwell); its subsequent Ctrl+Z did not reach Markaloo and is a harness
interference failure, not a product history failure. The focused variant
now asserts foreground remains true before history; rerun that trial without
guest console polling, using shared reports only.
