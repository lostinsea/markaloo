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
| 1 / R1 table popup | Second duplicate `Duplicate` word; empty cell double click; no structural popup | Prior official R1 `Duplicate` passed; not empty control | `table-word-double-click` (`row`, row 002), `table-empty-double-click`, and `table-duplicate-double-click` (`Duplicate`, row 001) PASS | Native 100 PASS; padding positive control remains |
| 2 / R2 whole cell | Forward/backward native drag and Delete/Backspace, mixed prose/list, Q after, exact Undo/Redo | Old `reported-regressions` derivative uses synthetic selection and wrong zoom; not acceptance | Pure list PASS; all four mixed native variants, trusted Shift+Arrow Delete/Backspace, and exact Save/reopen PASS; 20px drag end margin explicitly recorded | Native 100 all four mixed variants PASS; Shift and Save/reopen at 100 remain |
| 3 / R3 immediate typing | Empty bullet -> Bullet off -> Q without click; separate immediate/below controls | Prior official immediate and below: same TD offset 2 after one `<br>`; Q inserted | `table-bullet` and `table-bullet-immediate` PASS exact Q and Undo/Redo; immediate sends Q without settlement/diagnostic wait | Native 100 immediate PASS; distinct visual immediate vs below cannot be claimed from prior coordinates |
| 4 / R4 Advanced entry and table edit | Advanced native click; exact Raw caret and Q; mutation count | Prior Advanced seams were not full timing matrix | 140 cold 5 driver entry 274/275ms; primed warm 5 trusted click→visible Raw pane 131.5/164.1ms, immediate Q 63/86ms, 0 roots; full split layout 1062/1417ms, settled Preview 466/529ms (debounce included) | Native 100 warm 5: driver entry 278/293ms, key 75/154ms, settled edit 435/454ms; compositor paint unverified |
| 5 / R5 list latency | New bullet, final character, first key, Enter/first key | Prior old `reported-regressions` is derivative, not acceptance | 140 cold 5 trusted mutation p50/p95: new Enter 41.2/42.6ms, new Q 22.9/23.9ms, final Backspace 22.5/23.2ms, refill Q 28.8/30.4ms; primed warm 5: 31.1/32, 18.7/19.2, 19.7/20.5, 20.3/21.3ms | 100 cold 5 trusted mutation: new Enter 40.6/41.4ms, Q 23/23.4ms, final Backspace 23.4/24.5ms, refill Q 28.6/32ms; primed warm 5: 30.8/33.1, 19.1/20.2, 19.2/21.6, 20.4/22.1ms |
| 6 / R6 paragraph first key | Enter at boundary and middle, then Q; Undo/Redo | Prior evidence does not cover exact native 140 application gate | 140 cold 5 trusted mutation: end Enter 9.2/9.5ms, Q 40.3/42.2ms; middle Enter 39.1/40ms, Q 29.6/30.6ms; primed warm 5: 7.7/7.8, 30/31, 28.1/31.1, 18.6/20.6ms | 100 cold 5 trusted mutation: end Enter 9.7/10.4ms, Q 40.1/41.8ms; middle Enter 39.3/40.7ms, Q 29.9/30.1ms; primed warm 5: 8/8.7, 31.1/31.6, 27.4/27.7, 17.5/18.8ms |
| 7 / R7 chain | Middle bullet off -> Numbered -> Enter -> Q, neighbors | Prior official 140 cold Bullet-off 5/5 plus corrected timing matrix both zooms | Current 826 140 cold 5: Bullet off 43.9/45ms, Numbered 24.7/29.2ms, Enter 29.9/30.8ms, Q 33.9/36.5ms; primed warm 5: 35.4/39.2, 23/24.4, 26.6/27.9, 28.1/28.3ms; trusted mutation p50/p95, 0 roots/generation | Current 100 cold 5: 44.7/45.3, 25.3/26.5, 31.4/31.8, 33.9/35.1ms; primed warm 5: 34.8/37.5, 23/24.8, 26/26.6, 28/29ms |
| 8 / Advanced seams | Between tables/images/Mermaid, within Mermaid, ordinary space | Prior native seams passed; do not infer mutations for all cases | `advanced-table-gap`, `advanced-image-gap`, `advanced-mermaid-gap`, `advanced-mermaid-inside`, `advanced-ordinary-space` PASS; 0 roots, 280/362/393/821/359ms | Native 100 PASS; mutation/timing in `official-100/native-report.json` |
| 9 / empty toolbar | Empty Bullet and Numbered, ordinary and mapped | Prior `reported-regressions` was derivative and synthetic setup | `lists-empty`, `lists-ordered-empty` PASS | Native 100 PASS; mapped numbered variant remains |
| 10 / mixed lists selection deletion | Mixed bullets/numbered, forward/backward, Delete/Backspace, neighbors/history | Prior `reported-regressions` derivative not acceptance | `lists-multiple`, mixed forward/backward Delete and Backspace, and ordinary mixed Delete/Backspace PASS with exact source and history | Native 100 forward/backward Backspace PASS; ordinary 100 and Save/reopen remain |
| 11 / ~20s slowdown after failed deletion | Exact trigger, then paragraph typing/deleting at 1/5/10/20s and table | Prior failure trigger did not reproduce on fresh canonical; exact U fixture found | Exact U526386 plus reconstructed ordered setup: forward Delete, backward Delete, Backspace and Delete after prior history all PASS; full selection/exact deletion and table probes retained | Native 100 forward modified PASS; backward/Backspace/after-history 100 remain; historical failed trigger remains unverified |
| 12 / generic Code Undo/Redo | Apply generic Code, toolbar/key Undo/Redo, rapid queued, empty controls | Prior `generic-code-history` covered single operations only | `generic-code-history`, `code-history-matrix`, `code-standalone`, `code-rapid-toolbar/keyboard` PASS; bound rerun PASS | Native 100 `code-history-matrix`, `code-standalone`, `code-rapid-toolbar/keyboard` PASS; `generic-code-history` 100 unverified; trusted 140 burst spans 55–62ms, overlap false, so queued stall is unverified; proposed 200ms p95 not sampled |
| 13 / empty-cell list | Main and popup empty Bullet/Numbered; type immediately | Prior `reported-regressions` had synthetic setup and device-scale 1.4 | `table-empty-double-click` main Bullet, `main-empty-numbered`, `table-popup-empty-bullet/number` PASS | Native 100 main empty Numbered and popup Bullet/Numbered PASS; headers remain |
| 14 / font and TOC | Fira; base 13; H1-H6 14/13/12/12/11/11; H1 active 600/H2 500 | Prior original verified these values | `toc-font` PASS: computed 13/14/13/12/12/11/11; H4-H6 clone because canonical has only H1-H3 | Native 100 PASS; H4-H6 rendered in canonical remain unverified |
| 15 / table after history | Table typing/deletion after Undo/Redo, cold/warm/recovery | Prior derivative `history-table-cycles` not native official canonical | `history-stall` probes and six native cycles after generic Code PASS; exact source after each toolbar/keyboard Undo/Redo and Backspace | Native 100 modified-state probes: 125/121, 93/93, 94/92, 97/117ms at 1/5/10/20s; six cycles at 100 remain |

Viewed originals include `mixed-table-forward-delete.png`,
`official-140-first/advanced-table-gap-140.png`, and
`official-140-first/history-stall-140-20.png`.
Status is not overall complete. The old `reported-regressions.cjs` modified
the fixture and used Electron device scale as a zoom proxy; its PASS rows
cannot close canonical application 140/100 items. The same applies to DOM-only
or synthetic selection. Single native R5/R6 timings are Node wall-clock,
including CDP and settlement; prior R7 timings separately record DOM/RAF.
Compositor paint is unverified.
