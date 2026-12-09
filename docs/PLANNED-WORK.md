# Planned Work

The open work register for Markaloo. This file is the **durable** copy: the working
tracker lives in an agent session database that does not survive the session, so
anything only recorded there is lost the moment the session ends. If a **tracked
item** is not written down here, assume it does not exist.

That qualifier is deliberate. This register covers the *tracker's* open items. A
small amount of open work is recorded only in the audit documents and has never
been given a tracker ID — see *Open work tracked elsewhere* at the end. Those are
not omissions to be silently absorbed; they are listed so the boundary of this
file is visible.

It is deliberately a *register*, not a dump of the tracker. Each entry states
what the work is, why it is open, what proves it done, and what it waits on.

> **Discoverability — resolved 2026-09-02.** Two entry points now lead here, so a
> session that has lost its tracker can still find this file by following the
> repository's own documented starting points:
>
> - **`.github/copilot-instructions.md`** lists `docs/PLANNED-WORK.md` first among
>   the load-bearing documents and carries the rule *"Read `docs/PLANNED-WORK.md`
>   before selecting or starting any work"*, together with the single-writer and
>   update-at-every-transition protocol, and a summary of the mandatory
>   model-role assignment recorded below.
> - **`README.md`**'s *Planned next* now links here as the authoritative live
>   roadmap instead of restating a subset of it. It deliberately does not repeat
>   the inventory — a second copy would be stale within a wave.
>
> Keep both pointers alive. If this file is ever renamed or moved, those two
> references are what must be updated in the same commit; leaving them dangling
> reproduces, one level up, exactly the loss this register exists to prevent.

**Scope.** Everything below is work that has not landed on `main`. Finished work
is documented where it belongs — `docs/SECURITY-AUDIT.md`, `docs/PERF-AUDIT.md`,
`bench/BASELINE.md`, `docs/CUSTOMIZATIONS.md` — and only a short recent-history
section is kept here so the register has a visible edge.

## Current workset

- `windows-baseline-suite-recovery` - **OPEN; SEPARATE FROM THE VIEW → EDIT MERGE**.
  - The maintainer waived only failures reproduced on the pinned control for
    merging the Windows View → Edit optimizations (`96666f4`, `c0a6270`).
    See [Performance Audit](PERF-AUDIT.md#follow-up-reuse-root-verification-within-an-edit-restore)
    for paired timings and bounded native results. Two independent review
    rounds closed with the legacy R1487 mutation behavior confirmed unchanged.
  - The integrated tip repeats the control's reading-mode and viewport failure
    signatures and the deletion-contract startup failures that block the rest
    of the tabs suite. The official revert harness stops at its existing table
    suite formatter check. Repair that check's inputs and the companion
    inventory, then classify and fix the full suite's failures without
    weakening coverage. Unexecuted tests are not passes.
  - Offline Windows targeted runs clear the deletion startup blocker and the
    reading-mode, viewport, landmarks, Search consumer, Mermaid and dialog
    fixture failures already repaired. R104 produces its intended failure
    without losing either calibration control. Independent Sol and Sonnet
    reviews agreed that the teardown re-pin also needs the R659 companion
    anchor updated; Sol additionally found invalid terminal table-code
    footers. Luna reported no blocking fixture issue. The corrected proof
    and footer changes are pending verification and fresh review.
  - The intermediate full Sandbox run reached `test:reading-panels` and
    stopped at the two saved Notes restart assertions. Astra traced the fault
    to the Notes context-menu bindings; a real-process restart captured the
    initialization `ReferenceError` with the stored Notes choice intact.
    Sol moved those bindings before synchronous drawer restoration. All
    targeted drawer checks passed; R1541 reproduced the exact restart
    failures with the controls still green and restored the source bytes.
    The native All Notes empty-state image was viewed. Independent Sol, Luna
    and Sonnet reviews found no blocker for this fix.
  - The repaired action-dialog and table-code fixtures pass in Windows.
    Search's short-panel fixture now scrolls a fractional clipping correction
    away from the boundary without relaxing the geometry or hit-test oracle.
    R659 resolves its anchor; its actual mutation run is still required.
    The repaired R1191, R1293, R1294, R1422 and classic loader-order proofs
    completed with their exact failures. The global anchor sweep remains red.
  - Separate native runs still fail the Split/200% TOC and pinned-header
    assertions and several theme checks with full Git history available.
    The browser file-helper fixture also needs its shipping `table-source.js`
    dependency. Keep the remaining routes and both release gates open.
  - Both Split/200% failures reported a 763 px viewport height against a
    rounded 382 px local height. Astra traced the rejected 2× candidate to
    the estimated rounding bound. Sol switched to an exact bound on the
    measured height. Native TOC, Reading (including both pinned headers),
    zoom, tables and the controlled mode matrix pass. R1542 reproduced the
    boundary failure with passing controls; R1533–R1536 still distinguish
    their Mermaid behaviors using a separate off-grid measurement. The
    original 160% Split image was viewed; it is not the 200% geometry oracle.
    Independent Sol, Luna and Sonnet reviews found no blocker. The R418
    rerun is open.
  - Astra isolated the Theme contrast failures to toolbar separator ink in
    the four curated schemes. Sol scoped the paint change to those schemes
    and repaired stale Theme fixtures without changing paint tolerances.
    The first native Theme run passed 449/449. Sol and Sonnet found the
    historical comparison excused the still-live grouped breakout placement.
    Sol also identified missing resize-indicator paint coverage. Luna found
    no blocking issue. The corrected scaffold, grouped comparison and
    selector controls were re-reviewed by Sol and Sonnet. Both found that
    real grip hover also hovers the surrounding surface; Sol additionally
    found that the sample controls had no vertical paint area. The fixture
    now checks the combined hover cascade and positive paint height.
    The latest Luna reviewer was unavailable; native evidence, a fresh
    review of these corrections and R1543 remain open.
  - The actual browser loader and missing-global refusal now pass the full
    renderer-security suite (506/506). R1025 reached its target failure, but
    the document-editor suite emitted a diagnostic after its terminal footer;
    its footer order is corrected and the mutation remains to be rerun.
    R659 stopped before its intended mutation surface: the tabs suite's Save
    fixture timed out awaiting its real Preview and exact ownership witness.
    The full-suite rerun and a diagnostic-only predicate trace are needed
    before classifying the Save failure. Both exact preload exposure checks
    also detected six missing entries in the tabs fixture's allowlist.
  - The next full run reached Tabs and stopped on the same Save fixture.
    Its failure image shows the new marker in Raw Markdown and Preview, with
    the unsaved indicator active. Both Preview render paths admit the live
    source to the tab cache before painting it, so the fixture's old-cache
    expectation belongs before that admission. The follow-up separates the
    immediate input witness from the painted source and keeps the switch and
    background Save fold cases in the same renderer task as input. The
    refreshed Windows Sandbox source/VM companion passed, including a
    paint-without-admission control. Native qualification and independent
    review are still open.
  - The assertion audit reached the standalone heading probe but did not
    recognize its labeled terminal footer. Recognize it only for that
    standalone route: the chained `test:patch` run has a different Electron
    parent footer. The isolated Windows source probe emits the exact
    expected failures for the heading-selection mutation and restores the
    renderer source. `HEADING-MOUSE-SELECTION` then passed the official
    harness in the isolated Windows source copy.
  - The fresh Windows anchor sweep has one unresolved setup: R568's
    content setter now installs its reading cache before updating the
    maintained dirty flag. The maintainer approved re-pinning the setter
    and fingerprint only. The mutation still removes just the dirty update,
    and R568 remains explicitly DEFERRED/UNPROVEN. The replacement Windows
    guest passed the full read-only anchor sweep on the re-pinned input.
  - The focused queue route tried to construct a tab without native file
    admission. The fixture now uses the fixed chooser port for both
    documents, waits for current Preview and editable text, and checks the
    native admission before exercising the same-task Saves. Its clean
    execution and R102 are still open.
  - The offline Windows guest stopped before the queued proof batches
    returned verified receipts. Their uncollected results are not passes.
    A fresh guest is replaying the latest pinned recovery inputs, with
    separate raw F22 and Patch logs for the failing routes.
  - The installed-update fixture had the same old-cache expectation after
    an actual Preview paint. Its follow-up checks the old cache immediately
    after input and the exact admitted content after paint, keeping the
    native owner, disk baseline, pending Save and selection unchanged.
    This correction is newer than the running native snapshot.
  - The replacement Windows snapshot passed Patch (344/344) and Theme
    (451/451). Tabs passed the earlier Save and preload inventory checks and
    reached 400/401 before an updater-latch fixture timed out. Its viewed
    failure image showed the exact preflight refusal with the edit still
    unsaved. On Windows the test must observe that fresh public refusal and
    the absence of a shutdown request, not wait for an install continuation.
    The non-Windows continuation check is retained. The next dirty close
    must still ask; native verification and the affected proof remain open.
  - Focused F22 reached native Save serialization but found that replacing
    the frozen preload bridge never observed or faulted the real transport.
    The next snapshot observes scoped native Main dispatch and acknowledgement
    against the renderer's real synchronous reservations. Its failure leg
    drives the shipping preload's validation and checks that settlement
    leaves no queue entry or disk write and preserves the edit. The newline
    spelling route uses the fixed result subscription and an exact Main
    dispatch match. ACK and ctime fixture migration is still open.
  - The revised Theme scaffold positions its two grips against actual
    in-flow cell boundaries and requires visible scrollport intersection.
    Theme passes 451/451 on that snapshot. The Clarity Split Edit toolbar
    image was viewed; it shows all separator positions, and the native
    color witness reports `#59636e` on each. R1543 and R372 both reproduced
    the expected failures and restored the inputs on the revised snapshot.
    The geometry correction follows the final review round's finding, not
    a consensus or a new independent sign-off.
  - The focused runs on the next snapshot stopped in the installed-update
    source/VM companion before running Electron. Its mock painted without
    admitting the cache. The companion now models the two boundaries and
    rejects eager admission and paint without admission independently.
    All 39 companion controls and the read-only anchor sweep passed in the
    offline Windows Sandbox.
    ACK and ctime's dangling-link setup now observes the real correlated
    Save paths and current dialog call without altering the frozen bridge.
    Both routes now pass the dangling-link refusal, then stop at the next
    legacy raw-IPC fixture. R660 and the remaining ACK controls did not run.
  - The native queue route passed 67/67, including exact dispatch/result
    matching and the synchronous preload refusal. R102 stopped in the
    teardown source binding before Electron; its compound record now pins
    the exact queue-mutant Main bytes and leaves every other pin intact.
    Its mutation still needs a native verdict.
  - All LF, CRLF, bare-CR and mixed spelling cases passed their exact
    editor, disk and cached bytes checks. Two operation-count assertions
    still failed: the old total omitted the second spelling restoration,
    and the fold-wide probe counted reading-cache reconciliation against
    the dirty comparison. Their follow-up checks both calls per spelling
    and accounts for the reading work separately at its call sites without
    increasing the dirty-comparison allowance. Native and mutation runs
    on those assertions are pending.
  - Track the matching deep wrapped-table history/resize behavior separately
    as a product defect. The waiver is not release qualification. Leave 0.14.10
    published as-is. The 0.15 candidate requires the entire repaired suite to
    pass locally and a green CI build for the same commit before release.

- `saved-table-code-paste-padding` / `v0142-release` - **PUBLISHED AND VERIFIED; PHASE ONE COMPLETE**.
  - New report: popup paste/Update/Save leaves escaped fences and `<br>` literal.
    The later raw multiline pipe-table workaround is a separate unsupported path,
    not evidence of deletion by the popup. Do not change the Markdown dependency.
  - Astra found whole-cell conversion rejects leading space/trailing newline.
    Preserve surrounding whitespace instead of trimming it; keep code-body text,
    explicit-language checks and escaped/encoded literal safety unchanged.
  - Original source with the new focused cases: 29 passed, six expected failures.
    Corrected source: 35 passed, none failed. The existing rendered-code fixture
    also passes. Bounded shipping reverts produce their exact expected failures
    with their required passing controls; original source bytes are restored.
    Global proof initialization remains outside the permitted local scope.
  - Actual guest clipboard Ctrl+V reproduced literal fences on the original
    source. The candidate passes popup Update -> actual Main Save -> Exit ->
    Reader Reload -> normal app exit/relaunch -> popup reopen/unchanged Save.
    Code body, outside whitespace, complete table shape/neighbors and outside
    CRLF bytes are exact. No popup-path data loss was reproduced.
  - Evidence: CLI session `f30454e4-c640-4f97-8751-6c2599c27661`,
    `files/fenced-paste/native/verification.json`, SHA256
    `F9AC28544774B929DC4925606DB5FBA12DB41FBCB43F5D0836D105D6EC11EB71`.
    All native screenshots were viewed. This used curated shipping sources,
    isolated startup and read-only observation, not an installed-package test.
    Owned guest `69e1b1c9` is destroyed; no sandbox or owned runtime remains.
  - User authorized publication as 0.14.2 after the fix and fresh independent
    Sol/Luna review, at most two rounds. Freeze the reviewed source and use the
    normal complete release pipeline. No raw multiline syntax in this release;
    published 0.14.1 remains unchanged and does not contain this correction.
  - Frozen candidate: `ee05b15c6c134f6967d6b3b3a07dea93f6901b40`.
    Fresh independent Sol 6.1/high and Luna 6/high round-one reviews found no
    blockers. Both accepted the scoped preservation evidence and native limit;
    no disagreement or material correction. Receipt: same session,
    `files/fenced-paste/reviews.json`.
  - Independent QA passed saved-cell 35/35, rendered-code 31/31 and a bounded
    extension of the existing fixture 51/51. Its final-source saved-cell rerun
    also passed 35/35; the original Reader image was viewed and owned PIDs are
    absent. Missing Node/assets and a concurrent capture error remain recorded
    as failed attempts, not product failures or invented passes.
    QA receipt: session `b9659739-ecd1-4479-ad01-5c45c9660c4e`,
    `files/regression-0142.json`, SHA256
    `2CDB252FB24505601FC9739117CB29F959B900DACFC2DBB1581864A6F8292401`.
  - Root chose a minimal release commit directly atop canonical `55240f87`:
    `4dd14960af1d86950ba2eef90f297c2bfb7f0fc4`. All six non-register blobs
    exactly match reviewed `ee05b15c`; only the reviewed 0.14.2 register entry
    is inserted into the canonical register. Prior local register history and
    this integration branch remain untouched. No product/test/config bytes
    changed during reconstruction; workflow and dependencies are unchanged.
  - Final bounded round-two Sol 6.1/high and Luna 6/high reviews independently
    accepted reconstruction, metadata and register scope: no blockers or
    disagreement. Fresh same-model contexts replaced synchronous contexts
    that could not receive follow-up; this remains two review rounds total.
    Receipts: `files/fenced-paste/release-source-identity.json` and
    `files/fenced-paste/reconstruction-reviews.json`.
  - Fresh canonical identity, permissions, refs, absent-tag/release and normal
    workflow guards passed. One atomic nonforce push advanced main to exact
    `4dd14960` and created annotated `v0.14.2` object
    `581b3274c6bca446ab41491de298fdbe54d0c115`, peeled to that same source.
    Normal push-triggered run:
    [44013447973](https://github.com/lostinsea/markaloo/actions/runs/44013447973),
    attempt 1. No manual dispatch or direct release/asset writes.
    All normal workflow jobs completed successfully. The normal workflow
    published [v0.14.2](https://github.com/lostinsea/markaloo/releases/tag/v0.14.2),
    release ID `448102608`, at `2026-11-17T04:00:56Z`, with nine assets.
    Fresh main/tag/latest-release and unique push-run bindings pass.
  - Independent publication verification passed all normal jobs and required
    applicable steps, all nine actual asset/API hashes, all three updater
    manifests and constrained provenance for all five runnable packages.
    Final publisher reads confirm exact source/main/tag, latest release and
    unchanged asset IDs/sizes/digests. No gate was bypassed.
  - Final publisher receipt: integration session `files/publication-0142-final.json`,
    SHA256 `0A0D606B80F87FC57ED7C0C88BA1B4452F531E1083E7BC14CBD52C11D3DAF245`.
    Independent final receipt: session `91b732ef-4464-4975-a14d-615f69600595`,
    `files/publication-0142-final.json`, SHA256
    `4144ED66C49F2756F91491D11589ADFB7DE4CD9E88F32D0787EDB6EA3B935D4B`.
  - Final Windows wrappers report 0.14.2 and `NotSigned`; neither was executed.
    The earlier clipboard proof remains curated-source qualification, not a
    final installed-package, installer/UAC or macOS/Linux runtime claim.
    Two initial Sigstore initialization failures are preserved; unchanged
    constrained retries passed without trust/auth/configuration changes.
    GitHub reports the release mutable; stability is a point-in-time check.
    Existing 0.14.1 evidence and user-deferred refusal limits are unchanged.
- `raw-table-code-snippets` / `v0143-release` - **SOURCE REVIEW COMPLETE; QUALIFICATION OPEN**.
  - User requested a separate following release for raw snippets in table cells.
    Marked's documented extension API is available, but this would be custom
    Markaloo syntax, not native or portable GFM support.
  - Do not patch dependency internals or make a preview-only repair. Preserve
    raw code and source mappings across render, edit and Save, not just
    highlighting. User says no one uses 0.14.0-0.14.2: no migration or dual-format
    tooling for their generated HTML-code cells. Ordinary authored HTML remains.
  - The distinct verified 0.14.2 handoff is sent. Its closure is committed
    locally as `a38076ec`; feature source must start at published `4dd14960`
    without importing older register-only ancestry. Preserve the integration
    branch, its history and all existing evidence.
  - Astra mapped the implementation contract. Fresh independent Sol 6.1/high
    and Luna 6/high agree on one conservative recognizer, exact source spans,
    a public Marked extension, literal body editing and logical structural
    operations. The later bounded example/API round resolves the earlier
    blockers; implementation still needs its own independent reviews.
  - User accepts the opaque-body principle: inside a valid matching fence,
    pipes, newlines, quotes, backticks, emoji and Markdown-like text are data.
    Any header/body column and multiple fenced cells per row are included.
    A reserved closing line still ends the fence; a longer outer fence can
    preserve shorter fence-looking body lines.
  - Whole fenced cells in standalone top-level tables; backticks only, opening
    width at least three and closing width at least the opening width. Raw rows
    need outer pipes; a column-zero closer resumes the row with a pipe. Unknown
    and unlabelled bodies remain plain code, with no language guessing.
    Missing closers display the affected remainder literally with a warning.
    Invalid popup Update retains the draft; new fenced pastes create raw syntax.
    Popup body lines that would close a table cell need a longer outer fence.
  - Implementation must distinguish original, newline-normalized and prepared
    lexer coordinates; protect bodies before emoji/special-block transforms;
    keep metadata authority; use literal-editor dirty detection; and validate
    exact source before Delete Table mutates the DOM.
  - Reserved owners: one helper for the pure recognizer and coupled guard;
    one for the structural model and its entire existing test file; integration
    alone for renderer, inline formatting, scroll metadata, script loading,
    the shared public Marked adapter, separate integration tests, proofs and
    this register. Guard test: `test/test-raw-table-cost.js`. Root staffs helpers;
    whole-file ownership and bounded test routes apply.
  - Independent QA prepared, but has not product-tested, a C#/Rust/JSON/SQL
    corpus covering real strings/comments/operators, special characters,
    Unicode, LF/CRLF, tabs and blank lines. Required checks cover Reader/Split,
    popup Update, structural edits, exact Save/reopen, unchanged neighbors and
    no-op Save. Snippets are display data and are never executed.
  - Integration owns reusable C#/Rust/JSON/SQL literal fixtures. The existing
    saved-test harness will target canonical raw behavior, not obsolete HTML
    conversion expectations. No further historical compatibility campaign.
  - Final contract: integration session `files/raw-table-design/final-contract.json`.
    Astra settled the examples/API; independent Sol/Luna feedback agrees on the
    shared fresh Marked adapter, popup collision rejection and source-coordinate
    rules. Both requested the same reader/envelope/span clarifications, now
    included. Luna preferred broader opaque labels; Sol considered that optional.
    One non-whitespace/non-backtick token is accepted, without promising more
    highlighting languages. Production implementation, its independent reviews
    and raw-path acceptance remain open.
  - O1's immutable parser API is integrated unchanged; focused shared-adapter
    checks pass against it. O2 owns the logical model and structural tests.
    Popup, production rendering, final review and candidate qualification remain
    open. QA's frozen v1 corpus is separate data, not product qualification.
  - Root approved a BOM-only preservation addendum:
    `files/raw-table-design/contract-addendum-v1-bom.json`. Only a document-initial
    BOM permits start offset 1 as a first-row boundary. Snapshots stay identical,
    spans stay absolute, and the BOM remains outside the replaceable table.
    No clipboard-envelope or bare-CR raw expansion. The original contract stays
    unchanged; the consolidated production reviews include this refinement.
  - O1's native provider handoff is `739717ae`. O2's native model/test follow-up
    `3dd01aac` is imported unchanged as `daa18f04`, preserving `50a42602`.
    O2 reports 756/756 against the exact shared wrapper/provider: both original
    one-column plain-body conversions remain active and now pass.
  - The owned shipping-section fixture passes popup, raw-header/multiple-cell,
    document-initial BOM, mixed-ending input and native textarea Undo/Redo
    checks: 92 passed, none failed. The raw render/copy route passes 70 checks,
    including native plain/raw interleaving with BOM, CRLF and non-BMP text.
    Copy-feedback markup originally invalidated table authority; owned
    decoration resealing fixes both success and reset while rejecting
    unowned text changes. Simulated composition retains the raw draft and
    blocks semantic-to-raw replacement. No personal clipboard is used.
  - These are bounded source/DOM checks, not full-app deferred rendering,
    shipping Save/Undo or native qualification. Rust, JSON, SQL and saved JSON
    original images were viewed. The first C# capture was blank; C# visual
    qualification remains open. Capturing later images does not close it.
  - Root approved one optional native plain-body capability, after a bounded
    Astra seam pass. Integration owns the shared unextended native oracle;
    O1 owns validated requests and canonical absolute rows; O2 consumes one
    wrapper. The frozen API binding is
    `files/raw-table-design/contract-addendum-v2-native-body.json`,
    SHA256 `A416B6515FC0D742F9A32DF7B520CC6DD6419897A962B07823D4B8AA477EB081`.
    O1, O2 and QA received it. The shared export is
    `createTableReader(input, marked)`, returning a bound `readTable(start)`.
    Absolute offsets stay in the supplied Snapshot's space; callback checks
    preserve its identity, text and space. O1's native provider follow-up
    `739717ae` is imported unchanged as `7615ec61`. The bounded Astra seam pass
    is complete. Shared wrapper checks pass against the actual provider,
    preserving real lookahead/final-newline boundaries and opaque raw rows.
    No second Markdown parser or skipped native block stops. O2 consumed the
    immutable wrapper; both original conversion failures now pass unchanged.
  - Root approved a separate refusal supplement:
    `files/raw-table-design/contract-supplement-v3-native-refusal.json`,
    SHA256 `78D2AF1B22D17D8EB87C6F6C51443AF9D6F8930263D0F65C24B1D75940800E76`.
    A recognized raw candidate without a certified native boundary shows its
    unchanged source through EOF with a distinct warning, not table authority
    or native fallback. Ordinary null results are unchanged. Shared-adapter
    checks pass 27/27; the owned raw route passes 70 checks, including refusal
    through full/light preprocessing and detached metadata.
  - Bounded in-memory reverts prove copy-feedback resealing, the composing
    paste guard and native-boundary opacity: exact expected failures occur
    while named controls pass.
    Production files are never mutated. An initial proof-fixture setup failure
    was corrected and its evidence retained.
  - The ordinary-input fast gate removes unnecessary discovery lexing.
    Quiet diagnostic medians for protection are 0.26/2.39/0.53 ms on the
    prose/table/code inputs, not a render-performance acceptance result.
    The ordinary-table adapter still measures 124.7 ms versus 112.0 ms native;
    no blanket no-regression claim is made.
  - Production review round 1 is complete. Sol and Luna agree that ordinary
    single-line triple-backtick pastes were wrongly promoted to raw drafts;
    Sol treated it as blocking and Luna as nonblocking. Sol also found stale
    copy-feedback authority after DOM reuse/search and non-native widths for
    short/long ordinary rows inside raw tables. Luna did not confirm these
    other findings. Integration reproduced and corrected all three issues.
  - Reused copy controls and pending feedback follow the current Source;
    decoration snapshots ignore only recognized search wrappers. Ordinary
    paste still uses the semantic editor; genuine incomplete raw openers stay
    repairable rejected drafts. Native row padding has no source annotation,
    and clipping never changes canonical provider receipts.
    Adapter 27/27, raw route 66/66 and popup 84/84 pass. Focused in-memory
    reverts independently remove each correction and produce exactly the
    intended failures with named controls still passing. Test-only setup
    failures remain in the evidence; no production files were mutated.
  - Final production review round 2 found two in-scope Sol defects: synthetic
    row padding erased document-wide metadata, and repeated visible textarea
    values overwrote distinct exact newline versions. Both were reproduced.
    Metadata now skips only receipt-free padding. Literal history retains
    ordered exact versions and restores only a unique directional match.
    Missing or ambiguous history keeps the draft and blocks Update and
    structural changes until Cancel/reopen; source is never guessed.
  - Luna withdrew its heading-adjacent blocker after the frozen-scope check.
    A raw table must start at document start or after a blank physical line.
    The nonblank heading-adjacent example stays ordinary Markdown; its paired
    blank-line example preserves literal code and Reader authority. Both pass.
    No eligibility expansion or additional design/review campaign.
  - Corrected raw 70/70 and popup 92/92 pass. Exact bounded in-memory reverts
    independently prove metadata, repeated-value restoration, same-visible
    history handling and failed-history mutation guards. A real valid raw-row
    move and exact Update prove the structural probe can succeed; removing its
    guard actually moves rows, not just changes an error message.
    Evidence: integration session `files/raw-table-design/review2-proven-a2/`.
    Original failure logs and earlier proof attempts remain preserved.
    Both final reviewers accepted the round-one and final corrections; no
    blocker or remaining disagreement within this source-review scope.
    Sol inspected the supplied proof records; Luna inspected code/tests but
    did not independently verify execution results. Neither ran tests/apps.
    Receipt: `files/raw-table-design/review2-final-adjudication.json`.
    Fresh combined provider 25/25, guard 12/12, adapter 27/27 and model 756/756
    pass; syntax and named source-identity/CRLF/diff checks pass.
  - Current private qualification source is `a1afd698`, directly above
    packaging-only `77dea0bc`. The packaging change adds the two loaded table
    modules. The successor imports only the reviewed `main.js` BOM correction
    and its focused test from `e41065f5`, without helper ancestry.
    No version, dependency, Save mechanism or release change.
  - Fresh q5 inputs bind that exact source, unchanged observer and named seeds.
    The complete destination file set and hashes passed before launch.
    Corrected P1 owner, sentinel, exact Source and viewed Reader checks pass.
  - The corrected multilingual native scenario preserves the initial BOM:
    2251 Source units become 2263 after only the selected C# body comment.
    Update, one document Undo/Redo, a separate neighboring edit and its Undo,
    explicit Save, actual tab close/reopen, popup readback and no-op Update/Save
    preserve exact expected Source and disk bytes. The saved file is 2308 bytes;
    its BOM and original mixed line endings remain intact.
  - Ordinary controls also preserve exact bytes through explicit Save and
    actual tab close/reopen, without inserting a BOM. Native Source editing adds
    a normal inline-code table cell to the bound ordinary working document;
    its original JavaScript fence and prose remain unchanged. Saved and reopened
    Reader images were viewed: the fence is highlighted and the inline cell
    remains ordinary inline code.
  - This is not a clean execution result. Retained setup/input failures include
    an incorrect observer field expectation before editing and literal key
    input that dropped newlines. No Save followed that failed input; a native
    Undo proved exact clean seed restoration before the corrected Enter input.
    The final bounded product scenarios pass, but the execution receipt keeps
    `FAILED_WITH_RETAINED_SETUP_INPUT_ATTEMPTS`. Both owned apps closed normally
    with actual waited exit 0 and no remaining owned runtime.
  - The bounded independent Astra bundle audit matched all 49 members and
    pinned hashes. Final BOM, selected splice, bytes, history, ordinary controls
    and reopen states are consistent. Root separately verified the q5 manifest
    and all 76 source blobs; the bundle audit did not repeat that input binding.
    QA verdict: `corrected-native-evidence-verdict-a1afd698-v1.json`,
    SHA256 prefix `F5B9559A26C61520`.
  - Evidence limits remain explicit. `ordinary-control-pre-edit-v2.json`
    duplicates the original pre-edit/gen8 receipt; it is not fresh reset
    evidence. `ordinary-control-input-reset.json` records actual seed recovery.
    Exact `state.source` has 2251 units; normalized textarea `state.editor`
    has 2240. Both retain the BOM. Full popup drafts, native one-action counts
    and Save routing are not independently serialized in a raw action ledger;
    resulting states and bytes are corroborated. The frozen bundle and its
    failed-with-retained-attempts status remain unchanged.
  - The original `3f0323e9` BOM-preservation failure remains failed. Its timings
    and all q3/q4 evidence stay under their original identities.
    Corrected evidence and viewed images:
    integration session `files/raw-table-design/owned-qualification-v5/completed-native-v1/`;
    inventory `evidence-index.json`, SHA256 prefix `4774241D75905A49`.
  - P2 remains open: real deferred pending-code completion was observed, but
    a native owner switch while pending was not. P5 stopped on native-driver
    operations during warmup; no paired samples or performance acceptance.
    A non-timing baseline control reproduced the clipped ordinary-tab target:
    accessibility reported it on-screen, but its original center click did not
    switch. One normal tab-strip scroll exposed the full title; clicking its
    actual new center switched from completed C200 to exact ordinary Source.
    The same four tabs and window bounds were preserved. This does not qualify
    a switch while pending or a timing sample. A read-only setup assertion and
    blank final capture remain recorded; no capture repair or clean-run claim.
    The owned app closed normally with actual waited exit 0 and runtime 0.
    Evidence: `owned-qualification-v5/native-tab-target-control-v1/`,
    inventory SHA256 prefix `91C3B3339694034E`.
    Affected corrected-candidate paths still need valid measurements.
  - Root authorized one q6 P5 campaign using normal scrollbar exposure before
    a newly read visible tab center. Any exposure stays inside timed tab work.
    Baseline `4dd14960` and corrected candidate `a1afd698` retain the exact q5
    input closure. Fresh warmups precede seven alternating matched pairs.
    Input manifest SHA256 prefix `3118B0D77DE4B31E`, driver `8C448C11A61D98C4`,
    additive binding `12BD5F1CAC549127`. All named inputs and complete file sets
    matched before each launch and after both used samples.
  - q6 P5 is **NOT_MEASURED**, with zero pairs. Baseline warmup completed
    startup, ordinary setup, P70 open/return and P706 open.
    The next P706 return stopped before tab input:
    `Expected one owned id=readingBackBtn, got 0`. The driver exited 1.
    Root classifies this as a baseline-exhibited external-driver failure:
    the missing control was a geometry anchor on published `4dd14960`,
    before any P706-return input. It is not evidence that `a1afd698` introduced
    a product regression. A later tree contained that control; no retry followed.
    Candidate warmup and all seven pairs are **NOT RUN**. Partial baseline
    warmup durations are retained, not accepted samples or budget comparisons.
    This is not a performance pass or proof of unchanged candidate performance.
    q6 did not reach C200 or exercise scrollbar exposure. The frozen driver
    and binding remain unchanged; no replacement samples or collector repair.
  - Baseline cleanup retains a first normal-close timeout. A subsequent owned
    native Alt+F4 closed with held-handle waited exit 0 and runtime 0.
    The separate one-shot q6 P2 attempt stopped at `P2 foreground refused`
    before opening any document. No pending state or native switch was reached;
    P2 remains **NOT_OBSERVED**. This is neither a demonstrated product regression
    nor a proven pre-existing product defect. No focus bypass or retry.
    Its clean welcome window closed normally with held-handle waited exit 0
    and runtime 0.
    Both samples retain all eight unchanged working seeds.
  - Frozen q6 failure evidence is copied out and hash-verified on the host:
    `owned-qualification-v6/failed-native-v1/`, inventory SHA256 prefix
    `21DBA475506B2150`, closure `B5D4354CE4316053`.
    Original errors, stacks, partial timings and the cleanup timeout remain.
    Root read and hash-matched the inventory, P5/P2 results and campaign closure.
    No owned q6 runtime remains. Set the baseline/collector issue aside for this
    feature; repairing it is not a dependency for unrelated remaining work.
    No product fix, further native launch or driver-refinement campaign.
    Actual produced-package module identity, wider native/structural checks,
    wider proofs and full candidate qualification remain open.
    That adjudication did not authorize a build, publication, promotion or
    remote write.
- `v0143-padding-release` - **SOURCE REVIEW PASSED; NATIVE P4 OPEN**.
  - Root coordinates the outer-whitespace contract. O1 owns provider/guard
    changes and focused tests; O2 owns model/span regressions and only necessary
    model changes. Every HEADER and BODY cell supports exterior blank-line
    padding around one fence, with a column-zero closer and following pipe.
    BODY continuation stays below the physical header width; a complete BODY
    row's last pipe never reopens. A fully witnessed header and matching
    delimiter win ambiguous old text/code. Failed new header probes roll back
    to the old unbound header interpretation and existing padding fallback.
  - Root resumed shared provider/adapter/guard CORE/BODY work after independent
    traces ruled out local trimming with retained full-Snapshot bytes.
    The approved public binding is `readRow(input, start, bodyColumns)`, with an
    optional positive safe-integer physical BODY width, not native or write
    authority. Invalid supplied widths must throw. Omission stays unbound.
    Projection reuses shared provider prefix/header/delimiter receipts; final
    native-body and table certification remain unchanged. No duplicate grammar,
    saved-input canonicalization or renderer-only workaround.
    Width through nonblank candidate lines enables projection/protection only.
    Native plain-body receipts remain width-one-only; wider gaps must retain
    native-boundary refusal and literal protection, not acquire table authority.
    Root lifted both architecture and HEADER holds. Shared complete header
    receipts own HEADER projection; public unbound row recognition is unchanged.
    Native ordinary-fence receipts keep their interiors opaque before later
    table discovery. No final candidate freeze yet.
  - Integration owns only required adapter/renderer changes, synchronized
    0.14.3 metadata, related docs, final source freeze and normal release work.
    Preserve the current checkout, dirty register, immutable `a1afd698`, helper
    ancestry and historical failed evidence. Do not promote the old candidate.
  - The reviewed BOM two-path correction and O2 tests-only delta are imported
    with exact handoff blob matches; model production is unchanged.
    Imported O1 core-only `b8755c30` is preserved WIP, not a final contract or
    accepted candidate. Its numeric-width and full-HEADER successors are now
    imported by named path only: O1 `cdf90dd6` then `44bce0d4`.
    Its imported provider suite passes 36 checks. The O2 suite has 912 passes
    and two retained failures: the old final-clipboard-newline consumption
    expectation and rejection of two exterior blank lines. Both actual exits
    were waited; this combination is not accepted or relabelled as passing.
    O2 identifies both as old-contract expectations already corrected in its
    held test preparation, not model production fixes. Their corrected tests
    are imported in the later coherent checks below; old results stay failed.
    Package/root-lock versions agree at 0.14.3, with no dependency or script
    changes. The two missing source-module packaging entries are included.
  - Focused adapter cases reproduce all six padded BODY failures on the old
    implementation; the other 29 cases pass, including native partition
    controls. This is retained pre-implementation evidence, not acceptance.
    The imported core with the unchanged adapter retains that exact failure
    set and those passing controls; its actual waited exit is 1.
    O2's separate envelope-only runs retain actual waited exits 1: first 10/11,
    then 11/12 after adding the exact second-block diagnostic-span control.
    The sole remaining extra failure is mixed-ending first-slot padding at
    `validateLogicalAdoption` on provider `760fba789` and old adapter `5978ec1f`.
    Original logs remain with O2.
  - Coherent provider `6ec456ca`, guard `92c7d73e`, adapter `3191121b` and O2
    final test `dd0dea66` (`cc599a3b`) pass the bounded source, guard, adapter
    and model routes.
    Actual waited exits are 0: source 46/46, guard 21/21, adapter 56/56 and
    model 1171/1171. Model production stays `47f8b5a6`.
    H1-H4 pass LF/CRLF, including the duplicate header inside a tilde fence:
    only the outside occurrence gets a bound original-Snapshot receipt.
    The earlier mixed-ending envelope failure also passes on coherent inputs.
    Receipts and exact source/log hashes are under session
    `release-0143-padding/all-header-*-result.json`.
    Retained intermediate adapter failures include an invalid BOM-heading
    fixture, a fixture crossing the deliberately refused native boundary and
    an assumed native table count in H2. Corrections change setup/expectations,
    not Source bytes, native authority or the production model.
  - Before the final review snapshot, O1 owns the ordinary-cell paste promotion
    check in `inline-formatting.js` and its focused shipping popup test.
    The first-line gate is a potential missed leading-padding entry, not a
    diagnosed regression. Direct envelope/model checks alone do not prove it.
    Integration supplied exact allowed shipping fixture dependencies; no Main
    initializer or full-product inventory is needed. No competing frontend edits.
    Bounded process-local reverts now pin exact failing assertions and passing
    controls for the old adapter, pre-HEADER provider, numeric BODY width,
    old guard and native-fence skipping. They never alter repository files.
    Records and actual waited exits are in session `release-0143-padding`.
  - O1 reproduced the ordinary-cell entry miss on the immutable shipping
    fixture: the original opener gate rejects leading LF/CRLF/blank padding.
    The gate correction reaches a second seam: the renderer callback rewrites
    pasted endings to the row ending. Its owned correction `ed623520` keeps
    the supplied text unchanged. Coherent focused UI checks pass 24/24,
    including exact draft, Source Update and popup reopen controls.
    Final frontend paths `dc36fa91`/`5f0c0441` are imported unchanged.
    The integration checkout also passes the actual shipping paste route
    24/24 with waited exit 0. The fixture has separate gate and exact-ending
    sensitivity records. This is not native Save/disk-reopen acceptance.
    The same final review pair covers the provider, guard, adapter and frontend.
  - Fresh independent Sol 6.1/high and Luna 6/high reviewed the same frozen
    provider, guard, adapter, frontend and test delta. Both found no blockers
    or meaningful new test gaps; no disagreement or correction round.
    Review input manifest: session `integrated-padding-review-r1.json`,
    SHA256 `ECC81F7826A6F9DE9AABCB7085B21BD331742125FD49853D679BB6E97F93CA4B`.
    Both keep native Save/disk reopen and normal release gates open.
  - The old owned guest `cd3ef94d`/epoch `396eb8ec` timed out on agent ping
    and desktop requests. The timeout receipt is preserved. Root then
    authorized one fresh guest after host evidence preservation was verified.
    Supported stop used no force and retained the old host artifacts.
    New sole-owned guest `b6994d08`/epoch `e1d34d39` has network off,
    protocol 2/agent 1.2.0 and a ready desktop with working capture.
    No app has launched there yet. This recovers the environment only;
    padded native P4 remains required. No q6/P5 or collector work resumed.
  - Isolated preparation uses official Node 24.18.1, the immutable lock and
    named allowed vendoring inputs. Locked installation and normal vendoring
    completed outside the checkout; no app or installer was launched.
    A first npm config-argument failure is retained beside the successful run.
    No release candidate exists yet.
  - After the reviewed source is bound: bounded padded-cell
    Update/Save/reopen/exact-byte qualification through the working P4 route.
    Actual package identity goes to the existing verifier.
    Normal complete hosted release gates remain required; exclusions still
    apply. P5 stays **NOT_MEASURED** and P2 stays **NOT_OBSERVED**.
- `v0141-release` - **PUBLISHED AND VERIFIED; BOUNDED NATIVE LIMITS RETAINED**.
  - Publish as 0.14.1 only after all fixes are done and relevant targeted tests
    pass. Authorization does not waive native, full-app or exclusion blockers.
  - The reviewed search-viewport/padding commit is integrated as `ae3313e8`.
    Relevant safe combined checks passed. Fresh independent final Sol 6.1/high
    and Luna 6/high seam reviews found no significant findings or blockers.
    Both accepted the integration and evidence limits; no disagreement.
  - Minimal synchronized 0.14.1 changes in package/root-lock passed fresh
    independent Sol 6.1/high and Luna 6/high preparation reviews. Both found no
    significant findings or blockers; no disagreement. Only the three root
    version fields changed; dependency, script and packaging data are unchanged.
  - Root authorized a new unsigned 0.14.1 candidate for native testing after
    those reviews. Native checks need that candidate; they do not block
    creating it. The approved branch staging passed. Root authorized normal
    publication of exact `55240f87`; later register commits are not release source.
  - Root verified guest/helper shutdown after the earlier bounded native checks.
    Root completed the separate installer-UAC check and stopped its owned guest.
    The native slot is released; no runtime is launched here.
    The user confirmed direct hosted-installer all-users UAC approval.
    The user explicitly deferred the separate refusal check for now:
    it remains **NOT EXERCISED**, not passed and not a publication blocker.
    Root supplied the precise go-ahead for the guarded normal route;
    all unchanged workflow and artifact-verification gates still apply.
  - Build source: `7ee449561747d19c4c9621049e926dcbd1192683`.
    The established `npm run build-installer -- --config.directories.output=<artifact-directory>`
    route succeeded into the owned session artifact directory, with the
    script's existing `--publish never`. NSIS only; no alternate format.
  - New installer: `Markaloo-Setup-0.14.1.exe`, 106880092 bytes.
    SHA256: `37CBC80423155761E84573D64A3BA975AC8C56CC0477176118C2E15823EF2E18`.
    Packaged archive SHA256:
    `39110BF4EBC105A608927236FB9C4D1687C24BCBCC6F42EF003F8452898FCCB1`.
    Installer and unpacked app have actual Authenticode status `NotSigned`.
  - Packaged name/version/entry fields match 0.14.1; the nine named allowed
    product files match the build source byte-for-byte. Source was tracked-clean.
    No excluded-source inventory or native runtime was used for these checks.
  - Build evidence: integration session `files\combined-0141-7ee44956`,
    including `source-manifest.json`, `unsigned-artifacts.json` and
    `unsigned-installer-build.log`; installer is under `unsigned-installer`.
    Root received the exact path and hashes for native testing.
    This candidate is **NOT FULLY NATIVE QUALIFIED**. Building itself clears
    no gate; Root's bounded installed-candidate passes are recorded below.
  - Initial nonpublishing hosted staging **FAILED: PACKAGING EXPECTATIONS**.
    Initial staging SHA: `d2be6986025e11af036d4e370df2e6a7587989e9`;
    branch: `users/vinma-microsoft/markaloo-table-rendering`.
    Canonical `lostinsea/markaloo` and the active `release.yml` were verified.
  - The earlier HTTP 403 came from app-token account `vinma_microsoft`,
    not an unavailable publisher route. Root recovered the established
    invocation-only stored `lostinsea` route. The writer independently guarded
    login `lostinsea`, canonical repository identity and `push: true`.
    Process overrides were restored in `finally`; no token was printed and
    no shared account, configuration or remote was changed.
  - Only the approved branch was created, nonforce, at exact `d2be6986`.
    Main was verified unchanged at `f79df9d2`; no `v0.14.1` tag exists.
    Unchanged `release.yml` branch run:
    [43986016142](https://github.com/lostinsea/markaloo/actions/runs/43986016142).
    All three platform packaging gates failed before builds.
    No hosted release artifacts were produced; nothing was published.
    Receipt: integration session `files\hosted-stage-d2be6986-authorized.json`.
  - Each platform reported 523 passed, 2 failed and 2 legitimate pre-build
    archive skips. The exact failures were:
    `the feature aggregate contains each accepted behavioral suite exactly once`
    and `the standard updates command actually selects combined acceptance and preserves its focused route`.
    Both expected command literals in the staged `test\test-packaging.js` omitted the new
    `node test/test-windows-update-launch.js` segment in `test:updates`.
    Root independently confirmed that diagnosis.
  - Coupled test-only correction: **REVIEWED; REPLACEMENT STAGING PASSED**.
    Frozen correction: `55240f87a97a78f986e3eb96b4d39432dfed9b3a`,
    parent `c87c39d849eb246e3d036f5d61df033790a5de53`.
    Only the two expected command literals now include that same segment
    between schedule and release-notes. Commands, ordering/reachability,
    phase checks, product sources and workflow gates are unchanged.
    The extracted shipping block reproduces 12 passes and the exact two
    original failures; correction passes 14/14. Each isolated expectation revert
    fails exactly its own assertion; omitted, duplicated and reordered
    updater-test commands remain rejected. Full local packaging and global
    proof initialization were not invoked. Syntax, diff and CRLF checks pass.
  - Fresh independent GPT-6.1 Sol/high and GPT-6 Luna/high reviewed the frozen
    correction, bounded evidence and operational register diff: no blockers,
    no disagreements. Both inspected the supplied runtime-free check reports,
    not independent full-suite or native reruns.
    Commit/tree metadata proves every other committed blob identical to
    reviewed build source `7ee44956`; test/register changes do not ship.
    Exact existing installer, ASAR and executable hashes were rechecked
    unchanged. No rebuild or native rerun was needed or performed.
    Receipts: integration session `files\packaging-updates-final.json`,
    `files\packaging-updates-product-identity.json` and
    `files\packaging-updates-reviews.json`.
  - Root approved replacement staging at exact `55240f87`, not register-only
    `91b6bfa0`, after independently inspecting the frozen patch and receipts.
    The integration ref was fast-forwarded nonforce from `d2be6986` to that SHA.
    The unchanged workflow was dispatched once:
    [43987873603](https://github.com/lostinsea/markaloo/actions/runs/43987873603).
    Its normal Linux, Windows and macOS jobs **PASSED**.
    Publisher identity, canonical push permission, main `f79df9d2` and absence
    of `v0.14.1` were guarded; process overrides were restored.
    No main, tag or publication writes; no local runtime launched.
    Receipt: integration session `files\hosted-stage-55240f87-authorized.json`.
  - All three platforms passed pre-build packaging: 525 passed, 0 failed,
    with only the two legitimate pre-build archive skips.
    Windows table checks passed: source 925/925, input 2163/2163,
    remaining 566/566 and shared 157/157. Editor-scroll companion 24/24
    and runtime 314/314 passed. Strict built-archive packaging passed
    540/540, without skips.
    All platform builds, artifact completeness and uploads passed.
    macOS verified both application and Electron framework as arm64.
    Tag-only attestation and publication were skipped as intended.
  - All three release-package artifact groups were downloaded here without execution.
    Their update manifests specify 0.14.1; every advertised payload size and
    SHA512 matches. Both Windows executables report version 0.14.1 and
    actual Authenticode status `NotSigned`.
    Hosted installer SHA256:
    `9113594513e507427ddd1210c81712f9678f58346c7439e29d520d6decb0ec6a`.
    The hosted installer wrapper differs from the earlier local installer.
    Root's separate bounded hosted-installer check below passed; its installed
    application archive and executable exactly match the earlier tested payloads.
    This does not qualify the hosted portable app or Mac/Linux native behavior.
  - Final job/source bindings: integration session
    `files\hosted-stage-43987873603-results.json`.
    Per-file paths, sizes, SHA256, verified manifest hashes and API artifact
    bindings: `files\hosted-stage-43987873603-artifacts.json`.
    API archive digests are recorded separately from local per-file hashes.
    Windows focused evidence was uploaded and API-bound to the same SHA;
    its job log is preserved locally without copying runtime inputs.
    Root's later precise publication go-ahead and normal tag run are recorded below.
  - In the initial failed run, Windows table/editor-scroll tests, platform builds, strict built-archive
    checks and artifact checks were **NOT RUN** after packaging failed.
    The Windows evidence upload failure was secondary: tests never started.
    Deliberate controlled-child/stdout/stderr failure output was not a new
    failure. Attestation and publication jobs were skipped.
    Root received the exact blocker and accepted the bounded correction.
    The replacement passed the same unchanged normal gates; the first failure
    remains recorded.
  - Read-only GitHub records confirm the successful 0.14.0 route used the same
    `release.yml` workflow, ID `332361844`, with actor `lostinsea`:
    [branch staging](https://github.com/lostinsea/markaloo/actions/runs/43947495342)
    on `release-candidate-0.14.0`, then
    [tag build/publication](https://github.com/lostinsea/markaloo/actions/runs/43948978576)
    on `v0.14.0`, both at `f79df9d28bf9c37f8af70099f6e141ca962134e5`.
    Workflow actor metadata does not establish how credentials were selected.
  - Root's routing metadata showed app `GH_TOKEN` selecting `vinma_microsoft`;
    stored keyring account `lostinsea` exists but is inactive under that token.
    The configured Git protocol is SSH; the failed explicit push used HTTPS.
    The recovered invocation-only publisher route avoids global account changes.
    Keep the exact requested staging target unchanged.
  - Use the established release path: matching package/root-lock versions,
    reviewed release preparation, then the normal hosted `release.yml`
    staging/build gates. Observe the tag-push run before any fallback dispatch
    on the tag ref; a branch-ref dispatch builds without publishing.
  - The workflow retains packaging/licence checks, Windows table/editor-scroll
    checks, platform builds, strict Windows archive checks, artifact
    completeness checks and tag-only attestation/publication.
  - Global proof initialization and broad local table-source inventory remain
    exclusion-blocked. Wider full-app/platform qualification remains unclaimed.
    Direct UAC approval and user-deferred refusal are recorded separately below;
    bounded native passes do not qualify unrun controls.
  - Preserve the unsigned 0.14.0 candidate as prior-three-fix evidence only.
    It is not a 0.14.1 release artifact and does not include the viewport fix.
- `v0141-native-qualification` - **BOUNDED INSTALLED-CANDIDATE PASSES; LIMITS RETAINED**.
  - Root's results apply to the exact new `7ee44956` candidate above:
    installer `37CBC804...`, archive `39110BF4...`, app `38A47E42...`.
    Keep them separate from the prior 0.14.0 candidate evidence.
  - Owned network-off guest: `deda8cc6-67ef-4859-8a44-508f0b423d50`,
    epoch `f1726c53-34ab-4f1c-b75a-7781f394ecd2`.
    Root confirms the guest stopped and the native slot is **RELEASED**.
    No source fix or rebuild is indicated.
  - Actual public 0.14.0 About -> Download -> Restart and Install:
    cancellation and completed default-all-users update both **PASS**.
    Only the external standard feed changed to an owned generic loopback feed;
    no app-code or launch overrides. This is not public-GitHub E2E.
    A missing blockmap used normal full-download fallback, not a differential pass.
  - Ordinary Cancel preserved exact public 0.14.0 executable/archive, HKLM
    uninstall version and profile marker. The old app relaunched manually.
    Completion used unchanged default scope, Next and Finish, with Run checked:
    exact candidate bytes, HKLM 0.14.1, no HKCU entry, marker preserved,
    automatic app/document relaunch. The second setup argv was not queried.
    Screens 006-009 are preserved.
  - Actual current-user public 0.14.0 UI upgrade **PASS**. The public app
    launched automatically visible setup with `--updated --force-run`,
    no forced scope or `/S`. Default Only for me and the existing per-user
    path were preserved. Ordinary Next/Finish with Run checked automatically
    relaunched the exact per-user candidate with the saved document restored.
    Exact candidate executable/archive, HKCU 0.14.1, no HKLM entry, marker
    and saved fixture preservation were verified. Screens 020-023 are preserved.
    This reused the verified updater cache with the changed standard feed;
    it is not a fresh public-GitHub download or UAC test.
  - Separate public 0.14.0 per-user baseline -> candidate `/S /currentuser`
    **PASS**, exit 0. Native window observations found no installer wizard;
    exact candidate bytes and HKCU-only 0.14.1 scope were verified; the profile
    marker and saved fixture were preserved. No app automatically launched.
    Screen 024 is preserved.
    These bounded observations do not exclude a brief flash or qualify
    silent all-users installation or UAC.
  - Real installed-app popup Update -> actual Main Save -> Exit -> Reader ->
    Reload **PASS**, without injected application adapters. Decoded JSON and
    all content outside the edited cell are exact; multiline colored code
    survives Reload. Input used native UI Automation, not a real clipboard test.
    Saved-file SHA256:
    `7B02F6EF8933D2E5E18829E60A6732DCCC19247251D16937CE40CC5901C1F977`.
  - Native Move-toolbar alignment and lower blank tall Row 1/column 1 selection
    **PASS**. Reader/Split search navigation, sticky headings below visible
    search and closed zero-row behavior **PASS** at this guest size/zoom.
    These do not qualify broader native sizes/zooms or physical-keyboard input.
    Installed-app screens 011-014 and 016-018 are preserved.
  - No-argument candidate setup normally opened License/Options without
    a Folia warning, then was cancelled (screen 019).
    No direct-install completion is claimed.
  - This new guest also measured `EnableLUA=0`; the observation is no longer
    limited to the destroyed guest. No policy changes or UAC prompt occurred.
    Real accept/refuse remains **NOT EXERCISED**; nothing is inferred about
    the host. Current-user and silent-current-user passes are now in Root's
    updated receipt; they do not exercise real elevation.
  - Root verified owned feed process 7804 stopped, no remaining owned
    candidate app or active installer, and guest shutdown/slot release.
    Root preserved all referenced screenshots and saved-file/feed receipts;
    no runtime is launched from this checkout.
  - Root receipt: session `a945df13-28fd-4f94-b3b7-dcae77565b03`,
    `files\native0141\native-results.json`, with `main-save-check.json`
    and the actual `real-main-saved.md` alongside it.
    Global/excluded-source and full-platform qualification remain open.
    Root's later publication authorization does not broaden this campaign.
    Replacement staging is exactly `55240f87`, not later register commits.
- `v0141-hosted-native-smoke` - **BOUNDED ALL-USERS UPGRADE PASSED; REAL UAC NOT EXERCISED**.
  - Root independently verified terminal/artifact receipt hashes `49E13FE3...`
    and `D5853672...`, rehashed all nine downloaded files with SHA256/SHA512
    and checked manifest payload links. API checks confirmed successful run
    `43987873603` at exact `55240f87`, main `f79df9d2`, integration `55240f87`
    and no `v0.14.1` tag.
  - Fresh owned network-off guest: `602d2a2e-2f4a-4720-9771-52053da715f9`,
    epoch `31ee30e7-70ce-4b3e-bcf1-282fb34e947c`.
    Exact public 0.14.0 machine install -> changed external standard generic
    feed -> actual About Download/Restart used the hosted `91135945...` installer.
    This is not an untouched public-GitHub update-route test.
  - Setup appeared automatically; its parent and `--updated --force-run`
    arguments were independently observed. No `/S`, scope override or manual
    reveal. It recognized default all-users scope and the existing machine path.
    Ordinary Next/Finish with Run checked automatically relaunched the app.
    Installed version 0.14.1.0, HKLM 0.14.1 and no HKCU entry were verified.
    Profile marker and owned fixture were unchanged; the tab was restored
    and normal Reader Reload passed.
  - Installed archive SHA256:
    `39110BF4EBC105A608927236FB9C4D1687C24BCBCC6F42EF003F8452898FCCB1`.
    Installed executable SHA256:
    `38A47E422B03509858177787D19EB232FED3B5AEBA165D51F341B444CD768A70`.
    Both exactly match the earlier native-tested local application payloads.
    The installer wrappers themselves have different hashes.
  - Hosted-installer Cancel, current-user and silent controls were not repeated.
    Earlier results for those controls remain bound to the local installer.
    Main Save, table and search checks were not repeated in this campaign;
    their earlier evidence uses the matching application payloads.
    Mac/Linux native execution and wider qualification remain unclaimed.
  - This guest also measured `EnableLUA=0`. Real UAC accept/refuse remains
    **NOT EXERCISED** in this campaign. No policy or host-security changes
    occurred here. The separate later direct-installer UAC check is recorded below.
  - Root viewed all three screenshots and preserved evidence before shutdown.
    The app closed normally; owned feed 2512 exited 0; the guest was destroyed
    and the native slot released. No runtime is launched from this checkout.
    Root receipt: session `a945df13-28fd-4f94-b3b7-dcae77565b03`,
    `files\native0141-hosted\results.json`, with nine evidence files,
    plus updated `files\native0141\native-results.json`.
- `v0141-installer-uac` - **DIRECT INSTALLER APPROVAL CONFIRMED; REFUSAL USER-DEFERRED**.
  - Root invoked exact hosted installer SHA256
    `9113594513E507427DDD1210C81712F9678F58346C7439E29D520D6DECB0EC6A`
    through the restarted guest's medium-integrity Explorer/Run, using normal
    `--updated --force-run` flags. This is a direct installer UAC check,
    not another About-updater end-to-end test.
  - The actual options page recognized all-users scope and the existing
    machine installation; Next carried a shield. The user confirmed:
    "I selected all users and approved UAC".
    Root's read-only receipt at 2026-11-17 01:30:27 UTC reports
    `EnableLUA=1`, consent 5 and secure desktop 1;
    Explorer 5996 -> setup 5664 -> `/UAC` child 6920.
  - Installed executable `38A47E42...` and archive `39110BF4...` match expected
    0.14.1 payloads. Marker `82ADE5CA...` and fixture `D2767A2A...` are unchanged.
    Finish, installer exit code and automatic relaunch in this UAC-enabled
    campaign were **NOT OBSERVED**. Keep earlier completion paths separate.
  - User-directed refusal deferral: "I dont this this needed for now," referring
    specifically to the separate UAC refusal check. It remains **NOT EXERCISED**;
    do not call it a pass or retain it as a publication blocker.
    Root preserved final proof and stopped/destroyed owned guest
    `a1d42ad4-139b-4e73-9c59-9b4742d1cd81`; final Sandbox status is
    `running=false`, with no other Sandboxes. The native slot is released.
    Host inventory elevation remains unrelated to installer qualification.
  - Root's frozen verification reports fourteen direct evidence checks passing;
    ten raw files match their copied-out originals. Token observations confirm
    medium Explorer/setup and an elevated installer child. The follow-up
    machine receipt confirms display name `Markaloo 0.14.1`, HKLM version
    0.14.1 and `/allusers`; the earlier exact-name query was too narrow.
  - Frozen Root proof: session `a945df13-28fd-4f94-b3b7-dcae77565b03`,
    `files\native0141-uac\results.json`, SHA256
    `DC14FDF5636F9A368E9C89E9FFB9F629C9FD2EEBE159BFB41BAEE1CAFD09F3EB`;
    `files\native0141-uac\verification.json`, SHA256
    `7FCF4B1B93702028136F4DB5580A7C9F99E20F8138C77A15899B91E3D79859A6`.
    Integration read both named receipts and independently matched both hashes.
- `v0141-publication-preflight` - **GUARDS RECHECKED; ATOMIC PROMOTION AND NORMAL PUBLICATION PASSED**.
  - Checked 2026-11-17 at 01:12 UTC using the established process-only
    `lostinsea` publisher route. Canonical repository identity, push/admin
    permission and restored process credential values were verified.
    No shared account/configuration changes, remote writes or dispatches.
  - Main remains `f79df9d2`; integration is exact approved `55240f87`.
    The approved source is a verified fast-forward of main. Main has no
    protection/rules and no active repository rulesets were returned.
    Neither the `v0.14.1` tag nor release exists.
  - Package, root lock and root-package lock versions all equal 0.14.1;
    publication targets `lostinsea/markaloo`. Actions and `release.yml`
    are active; the workflow blob is unchanged at
    `f2e483ca305fa7686e953443e473475919920424`.
    Exact-source staging remains successful on all three platforms;
    all four source-bound artifacts remain available and unexpired.
  - Root has supplied the precise go-ahead: nonforce fast-forward remote main
    to `55240f87`, create/push new annotated `v0.14.1` at that same source,
    and observe the normal tag workflow. Do not tag later register commits.
    The successful 0.14.0 tag run was push-triggered. Avoid duplicate dispatch;
    dispatch on the tag ref only if no matching push-triggered run exists.
  - Keep the existing platform, strict packaging, completeness, attestation
    and publication gates. Verify released files, update manifests and
    exact-source provenance after the normal workflow finishes.
    Do not substitute direct asset uploads or a branch dispatch.
  - Root's separate direct-installer approval and user-deferred refusal are
    recorded above; neither broadens earlier campaign evidence.
    Recheck all publisher/ref/absence/workflow guards before remote writes.
    No feature test, review, build or runtime reruns from this checkout.
    Receipt: integration session `files\publication-preflight-55240f87.json`.
  - Fresh guards passed immediately before the authorized write at 01:33 UTC.
    One atomic nonforce push advanced canonical main from `f79df9d2` to exact
    `55240f87` and created new annotated `v0.14.1`, object
    `8cbd570b7394424e35ebbb09536b94d67136e09e`, peeled to the same exact source.
    The primary checkout and shared account/configuration were not changed.
  - One matching normal push-triggered workflow completed successfully:
    [43996534071](https://github.com/lostinsea/markaloo/actions/runs/43996534071).
    Ref `v0.14.1`, source `55240f87`, event `push`; zero manual dispatches.
    No direct manual release or asset writes. All normal platform, strict archive,
    completeness, attestation and publication gates passed.
    Receipt: integration session `files\publication-0141-promotion.json`.
- `v0141-publication-verification` - **PUBLISHED AND VERIFIED**.
  - Canonical release:
    [v0.14.1](https://github.com/lostinsea/markaloo/releases/tag/v0.14.1),
    release ID `447920408`. It is published, non-draft, non-prerelease and
    verified as the latest release.
  - Main and peeled annotated tag both equal exact approved source
    `55240f87a97a78f986e3eb96b4d39432dfed9b3a`.
    Tag object is `8cbd570b7394424e35ebbb09536b94d67136e09e`;
    no later register commit was promoted or tagged.
  - Normal [run 43996534071](https://github.com/lostinsea/markaloo/actions/runs/43996534071),
    attempt 1, event `push`: Linux, Windows, macOS, attest and create-release
    all **PASSED**. Every required packaging/licence, focused Windows,
    strict archive, build, completeness, upload, attestation and publication
    step was checked as executed successfully. Zero manual dispatches;
    no alternate upload/publication path or gate changes.
  - All nine actual release assets were downloaded without execution.
    Every size and SHA256 matches the release API. All three updater manifests
    specify 0.14.1 and point to released files with matching sizes and SHA512.
    A fresh API check confirmed the same asset IDs, hashes and sizes afterwards.
  - Every runnable artifact passed cryptographic provenance verification:
    Windows setup/portable, Linux AppImage/deb and macOS DMG.
    Each actual file digest is bound to the exact source above,
    `refs/tags/v0.14.1`, `.github/workflows/release.yml` in `lostinsea/markaloo`
    and this exact run/attempt. Provenance is not code signing or native execution.
  - Published setup: `Markaloo-Setup-0.14.1.exe`, 95975727 bytes,
    SHA256 `4651178f67d72230a3a1925dda9b88f1a3b45c5f9947a5d9acdbb22e1dc3a778`.
    Both published Windows executables statically report 0.14.1 and `NotSigned`.
    These freshly built wrappers differ from the staged native-tested files;
    no native run or extracted-payload comparison of the new wrappers is claimed.
    Earlier bounded native/UAC results retain their exact file/campaign limits.
  - The separate UAC refusal check remains **NOT EXERCISED, USER-DEFERRED**,
    not passed and not a publication blocker. Frozen Root approval/cleanup
    proof is linked above. No new native/offscreen runtime, source changes,
    feature-test/review rounds or manual excluded-source access from this checkout.
    Mac/Linux native execution and wider qualification remain unclaimed.
  - Complete publication receipt: integration session
    `files\publication-0141-final.json`, SHA256
    `7CF762791A5A73A368146EDEE50862DFCC4FEB3F1009C778CAC04C89B2388C91`.
    Supporting receipts: `files\publication-0141-workflow-results.json`,
    `files\publication-0141-assets.json`, `files\publication-0141-provenance.json`;
    verifier outputs under `files\publication-0141-attestations`.
    Downloaded release files: `files\published-0141-43996534071`.
- `search-bar-readable-viewport` - **COMBINED CHECKS PASSED; BOUNDED NATIVE PASS**.
  - While search is visible, the readable area starts below its bar.
    Sticky table headings and other content must not hide behind it.
  - Owner: session `16aa6ad3-eabd-41a1-8a3e-a4e11509683d`,
    branch `users/vinma-microsoft/search-bar-readable-viewport`,
    based on `9968782851308be834e0eb7f83ca1093035064ae`.
  - The owner reports Astra traced the overlap to absolute search positioning
    in the document grid row. A naturally sized separate row now lets sticky
    and navigation consumers use the real scrollport.
  - The owner also reports receiving a compact-spacing addition through Root
    and viewing its screenshot: reduce outer vertical padding, not controls.
    Baseline/candidate evidence and both final reviews cover it.
  - The owner reproduced overlap in Reader and Split with the shipping fixture.
    The correction uses CSS layout and an explanatory HTML comment: an
    intrinsic search row, no closed-row allocation and 6px outer padding
    instead of 12px. Sticky and scroll algorithms remain unchanged.
  - The focused matrix covers Reader/Split at 100%/200%, horizontal alignment,
    both table edges, dynamic toggles, narrow/short layouts and print.
    Coupled old overlay assertions and proof anchors were updated.
  - The owner reports the same fixture produced 76 passes/27 failures with
    original CSS and 103 passes/no failures after restoration. Exact bounded
    viewport, padding, inert and focus proofs detected their named failures
    with required controls intact. No global harness was invoked.
  - The owner viewed all original baseline/candidate PNGs: overlap before,
    headings and Source controls below the thinner bar after, no closed gap.
    Reader at 100% measured search height 61px to 49px; input/button heights
    stayed 37px/30px. Header/scrollport top moved from 33px to search bottom 82px.
  - The owner released the offscreen fixture slot after checking closure.
    A recorded PID had been reused by unrelated Edge and was left untouched.
  - The owner's first reviews found one valid proof issue: Sol identified an
    overridden old mutation with removed expectations. It was retired and the
    exact inventory corrected. Luna found no blockers. Fresh final Sol/Luna
    reviews accepted the corrections with no remaining disagreement.
  - Reviewed `b3cd5da2` is integrated as `ae3313e8`; all changed blobs match.
    The staged register was preserved in recovery stash `cd532c5c`.
    Owner evidence: session `16aa6ad3` under
    `files\search-viewport\verification-summary.json` and `proof-results.json`.
  - Combined checks at `ae3313e8`: search viewport 103/103, saved code 22/22,
    F4 31/31, movement 813/813 through the shipping virtual dispatcher,
    syntax source 30/30, updater source/VM 11/11 and installer contracts 7/7.
    Changed JavaScript sources parse. Reader/Split 100% and narrow candidate
    images were viewed; all twelve recorded owned Electron PIDs were absent.
    The integration fixture slot is released.
  - Combined evidence: integration session `files\combined-viewport-ae3313e8`.
    This remains owned offscreen evidence with explicit adapters, not installed,
    full-app, Main Save, physical-keyboard or cross-platform qualification.
    Changed full-app search/tab predicates have source/syntax checks only.
  - The preserved unsigned 0.14.0 candidate covers only the prior three fixes.
    The new 0.14.1 candidate includes this correction. Root's native pass above
    covers the current guest size/zoom only; wider qualification remains open.
- `windows-update-visibility` - **SOURCE INTEGRATED; NATIVE PARTIAL; FRESH-GUEST CHECKS IN PROGRESS**.
  - Make Windows interactive updates visible, including installer-side
    compatibility with old 0.13/0.14 clients. Remove the unconditional,
    unverified Folia warning.
  - Owner: session `58ac1ec8-ec9c-45ea-8206-18b743f3c7eb`,
    branch `users/vinma-microsoft/windows-update-visibility`.
  - Root reproduced a hidden `#32770` wizard during a public 0.13-to-0.14
    update. Diagnostic reveal completed installation; this was not a normal
    update pass. Removal without replacement was not reproduced.
  - Reviewed commit `09e7bcc9` is integrated as `6bb6917d`.
    Fresh independent Sol/Luna reviews found no issues or disagreement.
  - Root reports a changed-feed UI E2E pass from actual 0.13 app code:
    Download, Restart and Install, automatically visible installer, all-users
    completion and 0.14 relaunch. Download and installed-app hashes matched the
    candidate; the synthetic profile marker was preserved. No manual reveal.
  - Root restored the public 0.14 all-users baseline, then replayed the old
    launch options with explicit `/allusers`. Setup became visible without
    reveal, installed the matching candidate, preserved the profile marker
    and relaunched normally through Finish. Normal app close/exit was verified.
    This is exact-options native replay, not original-UI E2E or UAC proof.
  - On the corrected baseline, default arguments showed installation options
    with all-users selected. The Cancel action was refused after the Sandbox
    desktop became noninteractive; no alternative UI route was used.
    Cancellation did not pass for that prior candidate; the new 0.14.1
    cancellation pass is recorded separately above.
  - `EnableLUA=0` was measured in the previous, now-destroyed Sandbox and
    the new owned guest `deda8cc6`. Real UAC accept/refuse was not exercised
    in either; this says nothing about the host.
    The user offered to approve real UAC prompts when needed; Root will ask
    at an actual approval step. Do not change settings or bypass prompts.
    Current-user UI upgrade and bounded `/S /currentuser` now pass.
    New 0.14.1 default update, Cancel and no-argument setup visibility results
    are recorded above.
  - Root preserved receipts and the viewed image before verified Sandbox
    teardown. A fresh software-graphics start failed; status then confirmed
    no running Sandbox. There was no blind restart.
  - Root completed the bounded new-guest controls and stopped that guest.
    Its measured state and exact 0.14.1 results are recorded separately above;
    real UAC and wider qualification remain open.
  - Evidence: Root's `files\updater-correction\result.json` and
    `files\updater-correction\controls-through-014-replay`.
    No untouched public-GitHub pass or completed qualification is claimed.
    Root alone owns native proof; combined qualification remains pending.
- `table-editor-controls-and-selection` - **SOURCE INTEGRATED; BOUNDED NATIVE PASS**.
  - Put Move controls on the same row, immediately right of the prior controls.
    Make the whole cell selectable, including blank and padded areas.
  - Scope: the owned visual table editor, not Reader or the table popup.
  - Owner: session `46430547-3c94-40a3-b6e5-42000a1b90f2`,
    branch `users/vinma-microsoft/table-toolbar-alignment`.
  - Reviewed commit `a8c16e40` is integrated as `b9c1ff53`.
    Fresh independent Sol/Luna reviews found no issues or disagreement.
  - Root reports the owned fixture passed 53/53 and source checks 813/813.
    The child viewed all eight screenshots; all owned host processes exited.
    Root also viewed the initial wide/narrow/empty-cell images and result
    artifact, confirming toolbar layout and selected empty cells.
  - The owner reports both exact toolbar/cell-hit proofs passed through the
    shipping virtual-suite dispatcher with their named failures, all required
    controls, exact byte restoration and a restored 813/813 positive.
    This fixture evidence is not installed-candidate qualification. Root's
    separate 0.14.1 native toolbar/blank-cell pass is recorded above.
- `saved-table-code-rendering` - **REAL MAIN SAVE PATH PASSED; WIDER GATES OPEN**.
  - Correct saved table-cell fenced-JSON rendering in Reader.
    The exact installed 0.14.1 Main Save path passed as recorded above;
    wider controls and release acceptance remain open.
  - Owner: session `92de363c-daf1-4d9f-8d16-f719dbcb2ba5`,
    branch `users/vinma-microsoft/saved-table-code-rendering`.
  - The owner's Astra trace attributes the synthetic plain-paste failure to
    missing table-only fenced-cell conversion: serialization encodes fence
    punctuation, and reopening through the inline lexer produces no labelled
    code element for F4. This is not evidence of clipboard corruption.
  - A closed, whole-cell explicit fence uses the existing
    language-bearing code form with safe escaping and preserved newlines.
    Keep literal encoded input as a separate control; no toolbar/layout changes.
    Coordinate renderer/test changes with the table UI owner.
  - The owner reports 22 offscreen cases, the existing F4 fixture 31/31 and
    syntax-source checks 30/30 passed. Viewed baseline/candidate images show
    literal fences before and multiline colored JSON after. This is not
    combined-candidate acceptance.
  - A first-draft escaped-fence conversion was found and corrected.
    Escape-provenance controls and already-encoded raw input stay literal.
  - First independent review: Sol found no issues; Luna found that trimming
    accepted padded fences and discarded surrounding spaces. The owner
    reproduced the loss and removed trimming. Conversion must consume the
    exact cell text; padded and trailing-break controls now stay literal.
    Raw complete fences keep their intended behavior.
  - Final fresh independent Sol/Luna reviews found no blockers after the
    correction; no unresolved disagreement remains.
    Reviewed `ce469706` is integrated as `eac71d8a`.
  - The owner reports exact narrow-revert failures, complete case inventory
    and surviving controls, byte restoration and no remaining owned windows
    or processes. The fixture covers the shipping popup/Update, disk readback
    and offscreen parser/Reader/Prism. Main Save, `renderMarkdown`, owner and
    history boundaries use adapters; no full-app or installed qualification.
  - No register edits in the implementation stream, global proof harness,
    installer/sandbox work, release changes or pushes.
  - The normal `test:table-cells-source` route also hashes excluded installer
    sources through `productFiles`; the owner did not run that route.
- `post-release-integration` - **PRIOR THREE-FIX CANDIDATE BUILT; NOT NATIVE QUALIFIED**.
  - Published 0.14.0 remains `f79df9d28bf9c37f8af70099f6e141ca962134e5`.
    These corrections do not change that release.
  - Updater, table UI and saved-rendering commits were integrated serially
    without conflicts. Proof-record additions, customization notes and
    focused package commands are retained.
    The register was preserved separately and restaged.
  - Combined checks at `eac71d8a`: saved code 22/22, F4 31/31,
    syntax source 30/30, movement 813/813 through the shipping virtual npm
    dispatcher, Windows updater source/VM 11/11 and installer contracts 7/7.
    Syntax and diff checks passed. The combined saved-code image was viewed;
    all eight recorded owned Electron PIDs were absent after the fixtures.
  - Evidence: this integration session's
    `files\combined-postrelease-eac71d8a`. Earlier F4 runtime evidence was
    copied there before the unchanged fixture ran.
  - Fresh independent Sol 6.1/high and Luna 6/high seam reviews found no
    significant issues or blockers. There was no reviewer disagreement.
    No material correction or second review round was needed.
  - The approved `build-installer` command completed with `--publish never`
    from `c11a5a6bf554e94bf311be6d355e595b384672ef`, still version 0.14.0.
    Installer and unpacked app Authenticode status are both `NotSigned`.
    Checked packaged source bytes match the reviewed tree.
  - Candidate: evidence directory above, under
    `unsigned-installer-c11a5a6b\Markaloo-Setup-0.14.0.exe`.
    SHA256: `8F3CD434370EFA6A58008C397B40107BE3BFAAC91BA0C40D07EA2AE9405AE21D`.
    Packaged `app.asar` SHA256:
    `B3E710A4067CAA620A231351B4459617139AE699834C9EA2A4094CD84C9CB85D`.
    Build log, source/candidate manifests and unsigned-status receipts persist
    beside the candidate. The final register update changes no build input.
    Building does not clear native, UAC, cancel or full Main Save gates.
    That candidate used no version bump, push, tag, release or PR.
  - Existing source exclusions remain. The global `prove-table-fixes` harness
    is blocked because `failFormatterLines` unconditionally scans excluded
    tests. Do not run it or present targeted checks as its replacement.
  - The movement-command caveat was disproven: `test:table-cells-movement`
    is an intentional virtual-suite key, dispatched to `test:table-cells-source`
    with `MARKALOO_CELL_MOVEMENT_ONLY=1`. No package alias or source fix is
    needed. The owner's bounded proof evidence does not clear the separate
    global-initialization exclusion block.
  - No primary-checkout writes, tests or builds. Preserve existing evidence
    and unrelated work.
- `v014-release` - **PUBLISHED; SOURCE UNCHANGED**.
  - Root published 0.14.0 at `f79df9d28bf9c37f8af70099f6e141ca962134e5`.
    The staging and correction evidence below remains separate from the
    pending post-release work.
  - Package/root-lock versions are 0.14.0. Customer changes are grouped by
    capability without version, publication-status or time-based labels.
  - Hosted run `43943597522` stopped before builds on one packaging oracle:
    the Delete column check still expected the scope hint without column moves.
    The production binding and insertion/deletion guards remain correct.
  - Update only that source oracle's exact hint and deletion-specific predicate.
    Move controls must not satisfy a missing Delete selection guard.
    Local checks stay isolated; full packaging, native and release operations
    remain with Root. Installer-source exclusions remain in this checkout.
  - The isolated actual oracle reproduces the original failure and passes the
    correction. Missing/duplicate binding, missing deletion guards, missing
    confirmation and stale-hint controls are rejected; an unrelated Move
    selection change does not determine the Delete result. Syntax passes.
    Focused independent Sol/Luna review found no issues or disagreement.
  - Retry `43944905413` passed packaging on all platforms and Linux/macOS
    builds. Windows found editor checks that still required the old column
    hint and compact opening, despite the approved Move controls and readable
    opening. Editor-scroll passed. No unrelated failures are in this fix.
  - Update both affected hint predicates and check all five selected-row column
    controls. Replace the tiny-table compact cap with readable opening, actual
    data allocation and narrow-viewport checks. Existing overflow, label,
    source and Cancel checks remain. Isolated actual predicates reproduce the
    old failures against reported geometry and current scope text, accept the
    correction and reject changed-state, control and geometry regressions.
    The 400px case is a synthetic predicate control, not new native evidence.
    Syntax passes. Fresh focused Sol/Luna reviews found no significant issues
    or disagreement. Native qualification and release operations remain with
    Root; no local native run is claimed.
  - Focused independent Sol/Luna review of only these release changes is
    complete. Sol found no issue; Luna requested a neutral release-history
    link label, now corrected. Neither found version or retained-change issues.
- `v014-rendered-tables` - **SOURCE REVIEWED; FOCUSED GATES PASSED; F3 DEFERRED**.
  - Base: canonical `lostinsea/markaloo` main `41dd78df`; the primary checkout
    and its branches remain unchanged.
  - Astra mapped rendered-table sizing, exact source editing, Prism scheduling,
    Save and Reader correspondence. Sol owns implementation.
  - F4 reuses explicit `<code class="language-rust">...</code>` table content
    and loaded Prism grammars. No language guessing or new Markdown syntax.
  - F3 is deferred: no width metadata, persisted ratios, new automatic writes
    or new Save interface. Existing session-only sizing stays unchanged.
  - First independent Sol/Luna review agreed on a deferred-highlighting/search
    receipt race; Sol also found a preformatted-code CSS regression. Both were
    corrected with focused cases. F4 native checks and selected reverts passed.
  - F4 `1c7b278d`, editor `36623f41`, search `22ac2650` and popup `6fb813d0`
    are assembled serially in this integration checkout. Shared proof registries
    retain each stream's entries and their exact ordered prefix.
  - F1/F2/B1 provide Edit/Insert movement, side-edge resizing and initial width.
    F5 adds filtered-popup wrapping; B2/B3 repair search stacking and focus.
    The bounded merged editor source suite passed. Root accepted the editor's
    owned native run and search's author runs.
  - The merged F4 and isolated search seam runs passed. The bounded popup fixture
    passed both themes, wide/data controls, narrow footer and exact collapsed
    long-token wrapping. It configures Token first so intermediate public column
    replacements cannot lose that witness. The exact wrap-toggle source revert
    produced only its named failures with every registered control passing.
    Main bytes were restored exactly; the restored positive passed and all
    logged owned processes closed. No popup production correction was needed.
  - Customer-facing changes from `e848d391` are integrated; release preparation
    consolidated them by capability and omitted F3 persistence.
    Final independent Sol/Luna review covered
    the complete source, fixtures, scripts and customer document. Luna found
    that an authored Prism marker could suppress explicit highlighting; Sol
    confirmed the finding. Both accepted the renderer-owned WeakSet correction
    and existing Rust regression witness, with no other new blockers.
    The corrected F4 positive, exact marker-guard revert with surviving controls
    and restored positive passed their required outcomes. Source bytes were
    restored exactly and all logged owned processes closed.
  - Node syntax, loaded-language gates and focused scroll-state checks passed.
    The owned-file, safe Node-parent fixture passed its focused F4 checks,
    including literal setup, Reader receipts and both search orderings.
    All logged owned processes are absent. Earlier setup and invalid raw-literal
    results remain preserved; the fixture now encodes code punctuation rather
    than letting Markdown parse its witnesses. The original unescaped nested
    markup was rejected by Reader and is not broader source authority.
    Selected F4 reverts produced exactly their named failures with surviving
    controls, exact source restoration and owned-process closure. The restored
    fixture passed. Bounded popup qualification and final review are complete.
    No release, visual or performance acceptance claimed.
- `v013-routine-profile-gates` - **INTEGRATED; FOCUSED LOCAL CHECKS PASSED**.
  - The reviewed release selection is assembled in an isolated worktree.
    Original candidate bytes and excluded installer paths remain untouched.
  - `test:profile-entry` runs entry, document-receipt and startup-admission
    suites in separate fail-fast Node processes.
  - Admission tests skip non-Windows before imports and reject a wrong Windows
    Node version before fixtures. The required runtime is Node 24.18.1.
  - Existing independent Sol/Luna source reviews are carried forward.
    Actual Linux skip, wrong Windows Node rejection, the unchanged three-suite
    command and a deliberate second-suite failure all behaved as required.
    CI, `.nvmrc` and the admission module agree on the runtime.
  - Literal relative imports in tracked production JS resolve without the
    excluded installer sources. Dynamic/package runtime checks remain open.
    This is not final release qualification or permission to publish.
- `v013-feature-route-oracle` - **REVIEWED; PROOF EXECUTION PENDING**.
  - The accepted editor command already runs fixture and history companions.
  - The oracle now recognizes both exact calls only under the editor command.
    Omission, duplicate, wrong-argument, wrong-parent and cycle controls remain.
    Package scripts, CI and product code are unchanged.
  - Local packaging checks pass. Independent Sol/Luna static reviews cover the
    oracle, matching revert records and this status entry.
    Proof execution stays with the proof lane.
- `v013-popup-diagnosis` - **DEFINED SURFACE GATES QUALIFIED; CORRECTION CLOSED**.
  - The user removed the one-diagnostic limit: "Not one, but as many times
    you wanted to understand this." The serialized owned native slot is
    assigned to this investigation, with fresh profiles and process preflight.
  - Distinguish dropped/late callbacks, witness mismatch, real display delay
    and controlled-provider interaction. Each experiment needs a concrete
    remaining hypothesis; no repeated-until-green qualification or framework.
  - Keep production timers/styles, assertions and budgets unchanged. Preserve
    every run and the failed pair below; popup qualification remains held.
    Report the supported correction and remaining qualification needs once
    understood. Discuss wider work or prolonged lack of progress.
    The installed app stays protected; the original scroll timeout stays open
    and outside this investigation. Navigation authorization is unchanged.
  - D1 reproduces the failure: 29/30, with one controlled-provider workload
    failure. In that slow sample, a captured notice at 1615.88 ms already shows
    version/actions and matches the later witness, but the observer discards
    it before witness readiness at 1638.41 ms. No callback follows until the
    controlled check around 5506 ms; its checking frame mismatches, then an
    available frame is admitted at 5527.80 ms. The causal images were viewed.
    This reproduced delay is measurement waiting, not a notice first appearing
    at 5.5 s. Astra and independent Sol/Luna evidence reviews agree. No new
    qualification or product fix is claimed; original sources stay frozen and
    no owned Electron remains after D1.
  - Retain one latest invocation-local frame across the real prerequisites.
    Verify current ownership/state/geometry and pixels before admission; end
    at verification time, never the earlier callback. Keep negative controls,
    current-state checks and cleanup. The root grants a new complete matched
    exact-`8fe`/frozen-candidate qualification after correction and dual review.
    Preserve/view all new captures; no old sample reuse or pooling. Complete
    About-resource claims still need image readiness and actual logo pixels.
  - The actual-source admission controls pass 118/118; state/controller 44/44
    and scheduler 123/123 pass. R1346/R1347 prove the retained-frame and separate
    revision checks, restoring source bytes. Source packaging remains 489/0
    with two built-asar skips. Both reviewers find the fixture correction clear;
    Luna's current-authorization wording finding is corrected; both independent
    rechecks are clear. Freeze both products and the common driver before the
    newly granted complete matched pair. All older datasets remain preserved.
  - R3 is complete: released `8fe` 30/30 and frozen candidate 30/30; every
    zero-provider control and unchanged p50/p95 budget passes. Receipt,
    prerequisite and verified timestamps remain separate. Every new original
    PNG was viewed and shows its required popup surface. About logos are absent
    in reference 2/3 and candidate 4; full-resource readiness is not claimed.
    No owned Electron or frozen-source change remains from either invocation;
    native slot released. Final independent Sol/Luna evidence rechecks are
    clear: identities, controls, endpoint order, budgets and viewed surfaces
    agree, with no remaining blocking disagreement. Only the defined
    compositor-surface gates are accepted; excluded qualifications stay open.
- `v013-navigation-baseline` - **REPAIR QUALIFIED; USER ACCEPTED RESUMING WITH TIMEOUT OPEN**.
  - Diagnose the four nested-wheel failures and notes-test editor mismatch
    before navigation work. Keep original assertions, receipts and sentinel.
  - One process-local scale-1.5 intervention reproduced the four wheel failures
    on the same diagnostic/product bytes as the passing scale-1.25 observation.
    Historical OS scale remains unknown. No user OS/display setting changed.
  - Native parking and measured chaining exposed two causes: the fixture assumed
    a programmatic bottom was the native endpoint; the product then rejected
    real outer travel below its rounded endpoint prediction.
  - The repair retains one bounded, current-source nested intent and claims only
    actual same-direction outer travel. Native parking precedes strict endpoint,
    positive-travel and containment assertions; no tolerance was widened.
  - Ownership contracts pass 24/24; ordinary and forced-scale native input each
    pass 48/48. R1034/R1035 and R1330-R1332 individually prove their exact
    intended failures and independent controls; all product bytes restored.
  - Matched retrospective open/Split performance fits the unchanged budgets;
    the separate settled-callback controls pass. See `PERF-AUDIT.md`.
  - The notes fixture's captured stack proves its boolean-only mode contradicted
    the actual Reader DOM. Real Split/input/Undo passes 344/344; R1329 restores
    the old fixture and produces only the expected sentinel failure. Final
    combined-product regression also passes 344/344; R1329 was re-proven.
    The sentinel stays live; actual Split and correspondence captures viewed.
  - The full-scroll invocation reached its unchanged 180 s watchdog after a
    short-inline-image assertion, before wheel checks. One bounded existing
    `blocks` route passes 27/27 but does not explain the full-run timeout.
    No timeout increase or further original-timeout diagnostic is requested.
  - Luna's initial review is clear; Sol found two proof-output protocol defects,
    not a production blocker. Existing tagged-companion/stdout rules now apply;
    both independent correction/evidence rechecks are clear. Strict source
    packaging passes 487/0; R1333 proves omission of the new ownership gate.
    The two built-asar checks remain skipped, not accepted as a build/install.
    The bounded diagnostic is complete: one verified pre-repair reference and
    one frozen candidate, both full 313/313 in 87.103/87.771 s, with identical
    reviewed observation bytes and the unchanged watchdog. Product/fixture
    hashes stayed fixed; owned native processes exited and the slot is released.
    Empty-case saves span 13.852/14.056 s versus the retained timeout's 95.983 s.
    No hidden-prefix hang or candidate-specific slowdown reproduced. The old
    delay mechanism remains unproved; passing reruns do not silently clear the
    gate. The user explicitly chose **Resume navigation; keep the earlier
    timeout open**. The timeout is still unresolved, not fixed, proved external
    or harmless. Existing assertions, 180 s watchdog and future gates stay.
    The independently reviewed repair is saved locally as `12bb7dab`; this
    commit's earlier hold is superseded by that user decision.
- `v013-reading-history` - **FOUNDATION QUALIFIED; CONSUMERS UNWIRED; SEARCH BASELINE QUALIFIED**.
  - Keep ten total reading locations per open tab for explicit heading/link/
    search jumps. Coalesce typed previews, including the first return point.
    Preserve file-history arrows, editing state and platform shortcut ownership.
  - Add Back/Forward before Reload. Use standard native mouse commands only
    where the small route can be qualified; no hooks or new dependencies.
  - Notes are saved locally as `58c90b1f`. The next baseline freezes that
    post-notes product and its fixtures, not released `8fe`. The granted
    serialized batch covers TOC, search, toolbar, document-editor, bounded
    scroll core/transitions/input/rich and the existing performance route.
    No feature source changes precede it. Fresh Astra design is handed to
    independent Sol/Luna review; implementation and qualification remain.
    The original full-scroll timeout stays OPEN and outside this batch.
  - First post-notes receipts: TOC 43/43; search 105/106. The exact window
    restoration assertion observes outer height 802 to 804 and content height
    770 to 772, with DPR 1.25, browser zoom 1 and clean document ownership.
    The internal cause was not established by that first receipt. The original failure
    is retained. The parent grants focused classification/diagnosis and the
    remaining independent baselines; no tolerance change or green retry.
    Navigation/mode behavioral edits wait for this restore classification.
  - Remaining frozen post-notes baselines pass: toolbar 47/47, document-editor
    60/60, scroll core 7/7, transitions 45/45, input 48/48, rich 21/21 and the
    existing performance route 7/7. Each final native route has an observed
    exit, matching assertion/footer accounting and unchanged source/runtime.
    The first direct-GUI core launch is retained but unqualified because its
    launcher did not observe the child exit. The reviewed CLI launch fixes
    that observation defect; it does not change the suite.
  - The independently reviewed observation-only restore diagnostic reproduces
    search 105/106 on the frozen product. Its geometry ledger has no dropped
    records, observation errors or missing required phases. Original and
    diagnostic failures/captures remain separate. The saved geometry is stable;
    the first fixture request for the original height 802 records 804 in its
    synchronous resize event and post-call bounds snapshot. The second identical
    request stays 804, and the renderer adopts 772
    before the final stable sample. No observed later product setter or display/
    state change explains it. This establishes a native API round-trip mismatch,
    not its exact internal converter or a Markaloo resize.
    No product repair or exact original-size oracle is demonstrated. The user
    selected **Check the correct restore request and stable native geometry**
    in the coordinator. The original 105/106 receipt remains retained. The
    corrected fixture must check the actual original
    request, completed/coherent native and renderer geometry, document ownership
    and no later drift; it no longer proves exact original-size restoration.
    No tolerance, offset, extra wait or geometry workaround is adopted.
    The diagnostic batch is complete, no owned Electron remains and its native
    slot is released. The temporary launcher is archived and removed.
    The next serialized slot is granted for corrected full Search and narrow
    sensitive controls, with the post-notes product still frozen at `58c90b1f`.
    Sol implemented Astra's bounded fixture design with an invocation-local
    observer and shared pure controls. The original sizing actors remain;
    detached original request identity, native/renderer coherence and no later
    drift are separate requirements. Pure controls pass 17/17 and anchors
    resolve. Sol caught mismatched
    stdout/report totals in the driver; Luna caught missing move-only
    out-and-back coverage. Both corrections are written, and both independent
    final delta reviews are clear. Corrected full Search passes 125/125 with
    observed exit 0 and matching raw report/stdout. Both requests retain the
    captured original 802 height; native/content/renderer remain coherent at
    804/772/772 through verification. This is not exact-original-size restoration.
    R1348's child has exactly the intended failures and 122/125, but its proof
    is UNUSABLE because the harness rejects a post-footer unprefixed transcript.
    The other selected controls were unrun in that batch. It stopped with hashes
    restored, no owned Electron and unchanged protected process identities;
    its native slot is released. The current images were viewed and all raw
    receipts retained. That invocation does not qualify sensitivity.
    Astra traced a separate source-backed fixture gap: window destruction
    does not await Main's owned webContents destroyed handler before the footer.
    The user-approved correction arms that actual event before the unchanged
    destruction actor, uses the existing bounded/owner-abort path, and verifies
    Main's existing unusable state before fixture release and reporting.
    Actual-source VM controls pass, including wrong state, veto and omitted-await
    sensitivity. Both independent actual-change reviews are clear, including the
    corrected preload entry and frozen inputs. The granted corrected batch is
    complete: Search 126/126; R1348-R1351 each PROVEN with their exact failure
    sets and independent passing controls. Complete nested stdout/stderr and
    child exit/command identities are retained separately. The actual Main
    destroyed-handler warning precedes each new stdout footer; no cross-stream
    order is inferred. All frozen inputs are restored, no owned Electron remains,
    protected process identities are unchanged and the native slot is released.
    The fresh captures were viewed. Both final independent evidence rechecks are
    clear, with no remaining blocking disagreement. The selected Search baseline
    gate is satisfied; approved navigation/mode integration may continue.
    No old-input probe was run; the exact
    historical R1348 stdout remains unproved. Health rules, fatal synchronous
    exit, sentinels, assertions and deadlines are unchanged.
  - Search qualification is saved locally as `0a956d41`. The pure timeline
    foundation in `src/reading-history.js` now has its Node feature gate,
    explicit package entry and shell loading before renderer/tab consumers.
    `npm run test:reading-history` passes 37/37. Its previously reviewed
    semantics remain unchanged: ten total entries, immutable values, stable
    IDs and success-only staged changes. Navigation/mode consumers remain
    unwired; no native integration or built-archive qualification is claimed.
    Source packaging passes 503/0 with two built-asar skips.
    R1352-R1367 are individually PROVEN with exact failures and independent
    controls; R1194/R1333/R1340 also remain PROVEN. All anchors resolve.
    Independent review corrections are written: Luna found maintenance could
    accept a commented script; Sol found R1359's omitted coupled failure.
    Actual maintenance bodies now have independent positive/negative controls.
    Both final actual-change reviews are clear.
    The initial Node batch's R1052 COLLATERAL result and exit 1 remain retained.
    Source comparison against `0a956d41` shows its relevant actor/oracle inputs
    unchanged; this is not a pre-unit execution or demonstrated regression.
    The coordinator-approved metadata-only correction lists the exact dependent
    actor failures, not independent controls. Original independent surviving
    controls and strict health remain. Both metadata reviews are clear; the
    new targeted R1052 invocation is PROVEN with observed exit 0.
    All executed payload inputs and Node restore exactly at each postflight.
    Tracker result updates are separate from the earlier execution freeze.
    Final independent Sol/Luna evidence rechecks are clear, with no blocking
    disagreement. The foundation is cleared for a local commit; it is not
    feature completion or a green result for the original batch.
    No native slot is held.
  - Independent Sol/Luna design rechecks are clear after the ancestor-chain
    correction. One owner must prove/cancel inner and outer movement and
    text visibility through clips; nested alignment remains one location.
    Sol identified the gap, Astra agreed, and both reviewers accept the
    correction. Actual implementation, sensitive proofs and native review
    remain; design clearance is not feature implementation or qualification.
- `v013-mode-position` - **APPROVED; POST-NOTES BASELINES AND DESIGN REVIEW**.
  - Preserve visible content when entering/leaving Split; do not record a
    navigation step. Preserve actual exit position and existing Discard rules.
  - Qualify content-relative anchors, pending-render/user-intent ownership,
    search recovery and source/caret/Undo invariants separately.
- `v013-daily-updates` - **FUNCTIONALLY QUALIFIED; SHARED POPUP TIMING PENDING**.
  - Keep startup/manual checks; add one Main daily scheduler and a persisted
    automatic-reminder local-day high-water mark. Manual feedback stays usable.
  - Sol/high implemented the bounded scheduler, durable claim-before-join,
    monotonic reminder reservation and authenticated stable presentation/
    dismissal. Actual Main/preload/toast fixtures and sensitive proof records
    are written. No release-notes, navigation or mode feature was changed.
  - Pure Node:     `node test\test-update-schedule.js` 123/123 and
    `node test\test-update-state.js` 43/43. The first includes production
    Main/preload/toast bodies, a native-controller entry-scope control and
    download-metadata ownership, without launching Electron. Coupled pure
    `node test\test-default-save-contracts.js`: 899 controls, no failed groups;
    `node test\test-main-question-consumer.js`: 27 passed, no failures.
    Owned JavaScript syntax, CRLF/LF audit, `git diff --check` and read-only
    `node scripts\prove-table-fixes.js --anchors` pass. Native
    controller execution now passes 177/177 through `npm run test:updates`.
    Selected reverts ran individually with exact failures and independent
    passing controls; guarded source hashes were restored. Owned native test
    processes are gone. Built artifacts remain unqualified; no install claim.
  - First independent implementation round: Sol found hidden failure feedback
    after an explicit Install, overdue-slot startup timing and invalidation on
    denied navigation. Parent validated and corrected all three, adding focused
    regressions and sensitive proof records. Luna found the stale About-open
    metric label; corrected. Its objection to the other workset entries is not
    adopted: those are the integration owner's approved register and baseline
    hold, not added implementation scope.
  - Second independent round: both found strict object equality rejecting valid
    Main-frame wrappers. Sol also found hidden macOS release-download errors;
    Luna found a manual download hidden when preflight confirmed a newer
    version. All are corrected with exact regressions/proof records. Manual
    target updates preserve presentation identity and dismissal.
  - Third independent round: Sol reproduced a forward wall-clock correction
    bypassing the minimum startup delay. It now uses a separate monotonic
    elapsed clock; the regression varies the two clocks independently.
    Luna found a live automatic notice hidden by a newer offer, and missing
    actual-Main Download-failure coverage. Presentations now follow the live
    target without changing identity/dismissal; a controlled transfer-failure
    native phase exercises the real About/preload/Main action. New native
    coverage now passes through the actual Main handler.
  - Both latest reviewers report no production blocker. Sol found the new
    controller mock missing required names and a Darwin-incompatible transfer
    phase; corrected without changing macOS's manual-download policy. Both
    accepted the artifact-control correction below. Both independent Sol/Luna
    functional fixture/evidence rechecks are clear; daily functionality is
    qualified on Windows. Built-asar and native macOS/Linux remain unclaimed.
  - The first native candidate was 175/176. Its new Download-failure control
    wrongly assumed a batch-shared fake artifact was absent. The corrected
    setup proves prior bytes exist, then requires identical SHA256 after the
    controlled failure: no artifact creation or net byte change, not proof
    that no filesystem write occurred. Original negative receipts are retained.
    Final real controller is 177/177; the setup and platform-route corrections
    also have individually sensitive proofs. No assertion was dropped.
  - Source packaging: 487 pass; two built-asar checks skipped, not qualified.
    Its extracted chooser needed the actual new dialog-tracking helper; the
    missing dependency was corrected without weakening the assertion.
    Coupled installed/portable source/VM contracts pass 38/73 controls;
    neither runs an installer. Final source packaging repeats 487/0 with the
    same two asar skips.
  - Main additions require passive launcher diagnostic coordinates to move.
    Only those coordinates and the existing chooser VM's new dialog-tracking
    dependency were rebound; the unsupported install-pair follow-up stays open.
  - Retained `--perf` JSON's `open` is painted 64 KiB prose admission, not
    About-open. `docs/PERF-AUDIT.md` records the raw unchanged samples, actual
    method and predeclared quantile budgets. Keep those original observations
    separate from the corrected retrospective comparison below.
  - The retained common `--perf-ui` driver measures cached-notice and first
    About renderer readiness separately, including finite animations and two
    frames. The reference product is archived directly from released `8fe`;
    the extended driver is a common external overlay, not original release
    source. Both five-sample runs fit the numerical
    `max(reference * 20%, 50 ms)` p50/p95 increase budget. Notice proxy p50/p95:
    1591.22/1905.41 -> 1527.68/1689.01 ms; first About:
    62.034/63.040 -> 62.663/63.001 ms. Startup/prose also fit their matching
    seeded workload budgets. Samples/spreads/source and common-driver hashes
    are in the permanent audit and session receipts; no speedup is claimed.
    Actual reference/candidate notice/About and selected light/dark, narrow,
    enlarged-text and dirty-Split captures were viewed.
    **The About presentation acceptance is withdrawn:** the full retained-image
    audit finds no dialog/backdrop in daily candidate captures 2 and 3. Keep all
    ten About images, paired JSON and raw samples; do not infer a product cause.
    The notice endpoint shares the insufficient DOM predicate. The single
    corrected cumulative R2 pair below did not qualify. The new post-correction
    R3 comparison qualifies its defined shared-surface gates with clear
    independent evidence reviews; it does not isolate daily-update attribution.
    Functional 177/177 and separate startup/prose observations remain valid.
- `v013-release-notes` - **FUNCTIONAL AND DEFINED SURFACE GATES QUALIFIED**.
  - Finish this independent approved unit before navigation/mode edits.
    Unchanged pure baselines at `12bb7dab`: state 43/43 and scheduler 123/123.
    No installed-app or native macOS/Linux coverage is claimed.
  - Main owns one exact-tag request/cache, bound to presentation, target and
    renderer generation. First expansion alone starts the additional request;
    ordinary Atom discovery still carries its existing bundled content.
    Errors need explicit Retry; stale responses are retired, not empty success.
  - Private fresh marked/DOMPurify instances render inert basic Markdown.
    Response, Markdown, HTML, node and total-request limits have exact boundary
    controls. Popup actions stay independent; narrow/short layouts have a
    separately scrollable region. Built artifacts remain unqualified.
  - Pure notes/admission/oracle contracts 118/118, scheduler 123/123 and state/controller contracts 44/44
    pass. The new native phase needed a matching controller-VM inventory/count
    correction; keep its original protocol-error receipt. No native run caused
    that negative. Strict source packaging passes 489/0 with two asar skips.
  - New notes reverts and the coupled coordinate/authentication records each
    prove exact intended failures and independent controls; source hashes
    restored. Sol found a visibility-only false retirement, an idle provider
    event that could not drive the fixture and a macOS download-policy mismatch.
    Main now admits the clicked current owner across temporary hiding; the
    fixture uses a real owned check and platform-correct actions. Astra confirms
    the narrower authority boundary. Luna found a stale qualification-status
    sentence; corrected. Sol's correction review also caught a shared absolute
    test counter causing collateral proof failure; the case now measures its
    own increment. Exact failure sets stay unchanged.
  - Both independent correction reviews are clear. Notes reverts, including
    the new admission/route controls and rebound records, pass individually
    on the current source with every guarded byte restored. Actual native
    notes/controller and popup comparison entered owned qualification.
  - Focused actual notes pass 27/27; the standard updater command passes
    204/204. Real marked/isolated DOMPurify render the exact Markdown limit.
    Lazy requests, hidden admission/completion/failure, cache/target/dismissal,
    progress/action ownership and protected disk checks pass. Normal, narrow/
    enlarged and short/enlarged notes captures were viewed.
  - The retrospective five-sample popup pair fits the numerical budgets, but
    candidate About capture 0 omits the dialog despite DOM/open/opacity/
    two-frame checks passing. **About performance is not accepted.** Keep all
    original samples/captures. Direct bitmap checks correct the first report:
    candidate 4 does show About/backdrop. Astra identifies an insufficient
    evidence boundary, not a proved product/compositor cause.
  - The narrow fixture correction uses actual presentation-frame pixels and
    saves the frame ending the measurement, with fail-loud negative controls.
    Independent correction reviews precede the single newly authorized pair.
    Its reference is fixed before either invocation to exact released `8fe`,
    against the final cumulative candidate. Same runtime, common driver,
    matching state, five samples/source, budgets and watchdogs. R2 used its
    original single-pair limit: no sample replacement, product style changes,
    removed animation or settling delay.
    Both independent fixture reviews are clear; Luna's sole documentation
    ambiguity about the allowed pair was corrected and both reviewers confirmed.
    R1345 proves the actual-source pixel oracle rejects document-only,
    missing-button and missing-backdrop images while its controls pass.
  - The single corrected pair completed: exact released `8fe` reference 30/30,
    final cumulative candidate 28/30. Every new PNG was viewed and shows the
    required popup surfaces; some first About frames omit the logo.
    Candidate 0/4 each reaches a controlled provider check before completion,
    violating the unchanged zero-provider workload control. Notice p95
    5496.05 ms exceeds the reference 1912.43 ms plus its unchanged budget.
    About arithmetic fits but does not independently qualify this failed pair.
    **Shared popup qualification stays held.** Keep every sample/capture;
    no repeated run, dropped case or product workaround. Retained Astra
    classified existing source/API receipts: late subscription and ignored
    early callbacks leave an observer gap; native repaint is not a guaranteed
    subscriber refresh. No callback/rejection timing distinguishes that from
    actual display delay or a transient witness mismatch. No product cause
    is proved for those uninstrumented samples.
    Product/fixture hashes stayed fixed, owned Electron exited and native slot
    was released. That original allowance applied to R2 only and is superseded:
    the user subsequently authorized D1 diagnosis, the supported latest-frame
    correction and a NEW complete matching pair after independent review.
    D1 reproduces observer waiting in one slow case; it is not qualification
    or a retroactive explanation of every R2 sample.
    Final independent Sol/Luna evidence reviews agree: raw identities,
    controls, arithmetic and retained limits are clear for handoff, not
    feature completion or performance acceptance. No blocking disagreement.
  - After the supported D1 correction and clear independent fixture reviews,
    the newly authorized complete R3 pair passes 30/30 on both products.
    All unchanged p50/p95 budgets and zero-provider controls pass. Every new
    capture was viewed; no full-resource/physical-display claim is made.
    This is cumulative released-`8fe` to final candidate, not isolated notes
    attribution. Source/driver freezes held through both runs; owned native
    processes exited and the slot is released. Final independent Sol/Luna
    evidence rechecks are clear, with no blocking disagreement. This unit is
    saved locally as `58c90b1f`; approved navigation/mode work resumes next.
  - The granted batch used fresh owned profiles after process preflight,
    one native process at a time. This is feature qualification, not an
    original-timeout diagnostic; the installed application was not reused.
  - Main additions move two passive launcher diagnostic coordinates; their
    exact source checks and anchor records follow the new lines. Installer
    actors, predicates, deadlines and deferred follow-up scope are unchanged.
- 0.13 handoff: Astra design and fresh independent Sol/Luna plan reviews pass.
  Sol owns this isolated branch and its register; implementation reviews remain.
  Base is released `8fe8239d`. The first baseline command lacked Electron;
  pinned dependencies were then restored. Unchanged-product native baselines:
  TOC 43/43, Search 106/106, toolbar 47/47 and document-editor 60/60 pass.
  Editor-scroll is 293/297: nested native-wheel bottom chaining and three
  post-edge checks fail. Patch is 340/341: its sentinel sees an uncaught active-
  editor requirement during a notes scenario. Keep both failures explicit;
  no navigation repair or blanket green is claimed. Bounded classification
  preceded the user's explicit approval to diagnose and fix these five cases.
  One authorized input-only scroll rerun is 28/32 with the same four failures;
  one patch rerun remains 340/341. Actual official Windows receipts match the
  suite and recorded product hashes but have different edge/raster geometry.
  A later controlled process-local scale intervention reproduced the exact
  fractional endpoint signature and exposed a real ownership defect alongside
  the fixture's false native-edge assumption. It does not establish historical
  OS scale. The patch fixture's contradictory mode and exact Undo exception
  stack are now captured. Do not weaken the sentinel.
  The narrow repairs and bounded comparison above are now complete. The user
  accepted resuming navigation with the earlier timeout explicitly open.
  Finish release-notes qualification, then resume navigation/mode work.
  Preserve original assertions, failed receipts and sentinel sensitivity;
  no unrelated debt, tolerance changes or further timeout probe is selected.
  Independent updater-state 42/42 and native updater 143/143 baselines pass.
  Existing five-sample updater performance passes: startup p50/p95
  1350.36/1679.98 ms; prose admission 212.74/214.65 ms. About-open
  performance requires the corrected cumulative common-driver comparison:
  the old DOM-based About acceptance is withdrawn. Functional review results
  remain separate. No release or installer scope
  changes follow from this handoff.
  Native execution is serial and session-owned; never reuse the installed app.
  Before/after performance uses existing scroll/corpus fixtures, repeated
  samples and predeclared budgets. Record results here and in the permanent
  audit; regressions need explicit measured acceptance. Existing unrelated
  release/installer follow-ups remain separate, not silently selected scope.

- `shared-table-popup` - **IMPLEMENTED; QUALIFICATION INCOMPLETE; NOT INSTALLED**.
  - User requests one popup for new-table insertion and existing-table editing.
    Installation of the qualified history/row-control baseline is closed out.
  - Astra's source investigation recommends shared rich cells, sizing, row
    actions and lifecycle, with separate insertion/replacement transactions.
    Independent Sol/Luna contract reviews are complete. Sol implements the
    approved shared visual grid; final code/behavior reviews remain pending.
  - User chose visual-only creation. Remove the separate preview/raw Markdown
    UI; paste Markdown directly into the document instead.
  - Keep creation/replacement candidates separate. Header permissions follow
    the actual row role and selected scope, not the first displayed row.
    Do not fake an existing-table target or expand an Edit scope.
  - Capture the owning editor's normalized caret. Run the existing limited
    fence helper on that normalized snapshot; map the adjusted offset into
    exact source once. Insert without deleting selected text. Keep recognized
    relocation and reject invalid final embedding; do not broaden the helper.
  - Use one immutable named mode enum: Insert, Update table, Update rows.
    Validate modes at launch, permissions and exact-source boundaries.
    Preserve normal cell DOM/history and confirmed row removal.
    Use one guarded exact document adoption/history step; no Save.
  - User chose "Allow header-only tables (Recommended)" through Root. Keep a
    required editable header; allow Data rows=0 with later row insertion.
  - User approved columns left/right for Insert and whole-table Update only.
    Selected-row Update cannot change columns or unselected source.
    Keep draft Data rows/Columns counts current; Edit counts are read-only.
  - Row/column insertion needs a deliberate highlighted mouse/keyboard cell.
    No selection warns without mutation. Opening autofocus is not selection.
    An empty selected scope recovers through its read-only context header,
    at the captured selected gap, without granting header edits.
  - Structural design uses stable identities and pure staged source patches.
    Preserve physical slots, alignment, outside bytes and surviving cell DOM.
    Reject composition; cancel sizing gestures, not composition.
    Unsupported intermediate projections refuse explicitly and retain draft.
  - Include the requested mini toolbar: | Undo Redo | Save || Exit.
    Reopen text-heavy opening demand with bounded baseline/candidate geometry;
    preserve tiny tables, scope estimates, manual preferences and clamps.
  - Shared source checks pass. The latest ordinary shared UI qualification
    attempt, r5/followup3, passed 56/58 and then failed at
    menu visibility before activation; later width/toolbar cases were aborted.
    Its cause is unresolved. The prior r3/followup2 97/97 receipt remains
    separate and does not qualify this attempt. Owned cleanup succeeded.
    Preserve all failed receipts; the invented seven-line
    threshold was not a user requirement. Actual data allocation and ordinary
    word fragmentation are measured against the same baseline fixture.
    A measured header-label reference fixes clipping without a data scan.
  - Sol/Luna source reviews resolved the nested column-handler finding.
    Packaging, security and layout test migrations are independently reviewed
    and integrated. Corrected proof contracts and factual/doc changes are
    independently reviewed and integrated. Runtime proof gaps remain explicit.
    One bounded heavy-to-mixed menu diagnostic did not reproduce the failure.
    Both menus were visible before activation and opened the correct modal
    target afterward. The original cause stays unknown; no more menu attempts
    without user scope discussion. Full shared/layout qualification stays blocked.
    Selected SEC-29/SEC-30/N10 renderer checks passed against frozen r6:
    13 original assertions and five containment/sentinel controls.
    This is not full security, menu admission, Update or mutation-proof coverage.
    A is complete within the agreed scope: source 336/336, history 27/27,
    packaging 463 passed with two unrun ASAR checks; no repeated security run.
    B: retained Astra designed the bounded investigation; Sol drafted the plan
    using the existing containment controls and original prelude. Independent
    Sol/Luna review is clear after clarifying the 150-second actor deadline.
    The user approved private observation changes, independent review and one
    bounded diagnostic. Sol implemented the observations; independent Sol/Luna
    review is clear after correcting the actor-deadline error label. The
    approved provenance diagnostic did not reproduce the failure: original
    visibility was true for both fixtures, and the only removal caller was
    openTableCellEditor during activation. Targets and exact source matched.
    The attempt stopped deliberately after mixed; it is not qualification.
    Owned cleanup completed in 7.417 seconds with no source changes.
    Retained-context outcome review is clear. Full shared/layout qualification
    remains blocked; no further attempt or wider native run is approved.
    The user requested a reviewed real mouse/keyboard verification plan.
    Retained Astra identified existing owned CDP input, but the synchronous
    dialog guard does not admit a later asynchronous mouse click. Sol drafted
    the conditional plan; independent Sol/Luna review is clear after explicit
    Edit-mode and Escape-closure checks. The reviewed plan is ready for handoff.
    Bounded read-only guard-compatibility research is complete. No existing
    asynchronous admission API was found. Astra recommends one event-bound,
    single-use ticket inside the existing exact-dialog test guard.
    Independent Sol/Luna design and safety reviews are clear.
    The user approved narrow guard/entry implementation,
    guard-specific checks and both independent reviews before exactly one isolated
    heavy-to-mixed mouse/Escape check. Guard-specific source checks pass 38/38;
    both independent safety reviews are clear after fixing explicit source binding.
    The guard and private entry are implemented. The one approved isolated CDP
    mouse/Escape route passed 11/11 for heavy then mixed. Requested width was 1650;
    actual viewport was 1651. Menus, modal targets, owners and exact source matched.
    Escape closed both modals with source/history unchanged and no admission left.
    Owned Job/root/profile cleanup completed in 10.800 seconds without forced stop
    or survivors. This narrow allowance is consumed.
    It does not explain the original pre-click false or qualify shared/layout work.
    The existing 180-second total budget includes cleanup; no retries, production
    changes, installed-profile access, new tracing or broader qualification.
    The existing feature guide includes the complete installed/new-source split.
  - The user now authorizes the required feature qualification and reviewed
    corrections without per-stage permission questions. Both core safety
    reviews cleared after an atomic attempt lease and cleanup-owner binding.
    The pinned r11 core route passed 321/321: 248 source/parser, nine setup,
    60 browser/core and four suite-cleanup assertions. This is not 321 native
    input checks or final presentation qualification.
    Its launcher exited 2: JSON parsing converted the owner timestamp to
    DateTime, so the strict string identity check refused cleanup.
    The Job closed; separate PID/nonce/path-verified cleanup removed the owned
    root/profile at 141.880 seconds since `issuedAt`, within the 180-second bound.
    Keep the original failed cleanup and recovery receipts separate.
    The string-preserving receipt fix passes eight actual-JSON checks and both
    independent reviews are clear. The one core attempt is consumed; this fix
    does not authorize rerunning it. P1/P2 need their own implementation reviews.
    P1's exact-viewport route and bounded capture export are implemented.
    Both reviewers found failure-evidence ordering that could lose measured
    state. Raw measurements now precede captures and presentation assertions;
    two mock failure checks preserve the state and available capture linkage.
    Both P1 implementation/launch reviews cleared. The one r12 packet passed
    379/379: 248 source/parser, nine setup, 118 browser/presentation and four
    cleanup assertions. All nine actual 1650/700/400 fixtures and the dark
    toolbar completed; ten exported images were actually viewed.
    At 400, the measured heavy/mixed prose cells still split words (10/4);
    the no-fragmentation requirement applies at 1650, not every narrow width.
    Total wrapper elapsed, including preflight and owned Job/root/profile
    cleanup, was 13.685 seconds without forced stop or survivors.
    Both outcome reviews are clear. This is not 379 native actions, an
    explanation of r5, or P2/mutation/full-feature qualification.
    P2's source and exact one-attempt launcher cleared both reviews.
    The first packet stopped after 276/279 suite checks. Only the rich and
    light-reference captures were reached and viewed; later cases are unrun.
    The final-band oracle expected at most 12px, but authored flex margins
    are 8px + 8px = 16px. Both reviews clear that precise design correction.
    The test now checks both named margins and the 16px gap within the existing
    1px tolerance. Both implementation reviews clear; the source baseline
    passes 368/368 and all prior focused controls remain passing.
    A separate real ResizeObserver loop event remains unattributed.
    Owned cleanup completed in 20.834 seconds total wrapper time, including
    preflight, without forced stop or survivors. This is not a P2 pass.
    The failed packet and its unchanged-byte receipts remain separate.
    Both reviews clear the bounded passive prefix design. Its final snapshot
    always leaves the later drain interval unobserved: sentinel deduplication
    cannot prove that interval clean. Exact staged hooks still need review.
    No blind repeat,
    error filtering or unsupported production scheduling change is allowed.
    The user now chooses one affected-test collect/fix/rerun batch. This replaces
    the prospective one-prefix scheduling restriction, not historical receipts.
    Existing independent groups run in separate owned processes; invalid dependent
    cases stay blocked. Unrelated pre-existing failures are recorded, not repaired.
    Ready passive observer witnesses may join that batch; no separate diagnostic
    campaign or global proof-formatter repair is started.
    The first affected source batch passes: table-cell source 368/368,
    history controls 27/27 and packaging 463 passed. Packaging's two asar
    notice checks stay skipped because no artifact was built.
    The native batch has twelve existing UI groups plus the current
    core/opening/detail routes, each in a fresh owned run. These are new
    batch entries, not reuse of a consumed historical attempt.
    Both reviewers clear the narrow single-group admission. Both then found
    that incomplete Job-owner/log evidence could be treated as a functional
    failure. Sol also found missing image references and raw measurements
    could be lost. The bounded corrections pass source controls and both
    final safety reviews. The first native batch collected all fifteen
    entries: nine passed and six failed. Every owned cleanup and safety
    gate passed; successful collection is not a functional green result.
    Menus and many-row routes completed their functional checks but failed
    the error sentinel. Input and shared opening failed the unchanged
    pre-click menu-visibility check; keyboard failed footer Tab navigation.
    Detail passed the corrected footer checks, then failed its exact hosted
    viewport setup and also reported the observer warning. Interrupted
    dependent tails remain unrun. Astra's baseline review and independent
    Sol/Luna design reviews support two test-only changes: strict native
    last-cell/separator/footer traversal, and an isolated P2 exact-hosted
    reference of 1008x680. Neither proposed route is runtime-qualified.
    Ordinary hosted-menu and many-row sizing keep their original contracts.
    Menu and observer causes remain unknown; no product patch is justified.
    The existing many/shared passive-observation proposal passes bounded
    source/mock controls. Both implementation reviews clear the test changes
    and documentation. Luna found that the standalone diagnostic launcher
    could accept a forced owner stop; its narrow correction passes extracted
    exit controls and both renewed launch reviews. The two owned diagnostics
    completed: many 29/30 with the observer warning; shared 97/97 without
    reproducing the menu failure. Cleanup passed for both. These are not
    candidate qualification. Many captured a column-sizing delivery/write
    chain, but not the browser's skipped observation. Shared's trace overflowed.
    Astra recommends stopping: neither cause is established, and no menu or
    scheduler product patch is justified.
    Its original failed mock is preserved; the correction only supplies the
    helper's existing options object, not a helper or product change.
    The same affected batch uses a pinned candidate and viewed captures.
    Preserve old failures and distinguish source, native and mutation evidence.
    The same fifteen-case rerun completed: eleven passed, four failed; all owned
    observation and cleanup gates passed. Source 368/368, history 27/27 and
    packaging 463 passed separately, with the same two unbuilt-asar skips.
    The first source-copy attempt lacked its gitignored shipping parser; its
    failure is preserved, and one existing pinned parser was restored without
    an install, download or test change.
    Keyboard now passes 183/183, including the real separator-to-footer route.
    Shared passes 97/97, but this does not explain its earlier menu failure.
    Menus and many finish their functional routes and fail the observer sentinel.
    Input stops at nested-mixed-delimiter-opening-join after 800 passing checks;
    its remaining input matrix stays unrun. Detail admits exact 1008x680, passes
    hosted light/dark and selected scope, and establishes CSS zoom2 before
    opening. Its corner shrink fails: 967.675x648 becomes 960x648. Grow and
    post-resize authority/Save checks stay unrun. That first zoom capture
    showed no popup despite passing DOM/glyph checks.
    Astra's bounded existing-evidence review establishes neither resize input
    engagement nor the capture discrepancy's cause. No further diagnostic or
    product correction is justified from those packets. Qualification
    remains incomplete; menu, observer and detail drag gaps stay open.
  - The separate capture-only Detail run awaited one owned hidden
    capture with stayHidden/stayAwake and saved that returned image.
    Its one validation passes 322/325 suite checks, not full qualification.
    The actual Edit popup, enlarged glyphs, footer and Update/Cancel appear
    in the saved grid-CSS2 image. This session and Root viewed it.
    Name/Details/Reference and body words still fragment across lines;
    this is not full readability or zoom approval. The shrink still fails,
    an observer error remains, and the same dependent tails stay unrun.
    This capture-only run uses renderer 044A6167, not the new layout change.
  - Astra's finite observer witness is consumed. It supports a scrollbar-space
    transition at stable outer size, not a proven warning cause.
    Astra designed a separate cell-column layout policy; Sol and Luna accepted
    its ownership and interaction constraints independently.
    Sol implemented the policy; Sol and Luna independently cleared the code.
    The cell observer queues an
    owned frame rather than sizing inside its callback. Geometry-dependent
    interactions reconcile pending work; close/replacement cancel stale work.
    Ordinary reader sizing stays unchanged. Both reviewers cleared the corrected
    controlled-clock regressions and name-exact R1180 wiring. The existing
    source-only suite passes 401/401. This is not an executed mutation proof.
    One coherent fifteen-case layout rerun on source 6339197D now has eleven
    passes and four failures; every owned observation and cleanup gate passed.
    Many passes 30/30 and Menus 77/77. Every reached error check passes, with
    both error channels proved alive. This is bounded runtime evidence, not
    proof of the historical warning's cause or permanent absence.
    Input passes 812/814: opening-join completes, then letter-control fails
    the real pre-click menu check. Transaction passes 39/41: before-debounce
    history passes, but opening the after-debounce grid fails. Stale passes
    34/36: reload is observed, then the next grid's menu is hidden.
    Their remaining input/history/lifecycle checks stay unrun.
    Detail passes 323/325; shrink remains 967.675x648 to 960x648.
    Grow, post-resize authority and final Cancel/no-Save checks stay unrun.
    The new grid-CSS2 popup image is viewed, but words still fragment.
    Containment is not proof of a native grip hit; no coordinate fix is justified.
    Separate history passes 27/27 and packaging 463, with two unbuilt-asar skips.
    Current proof wiring and these status docs are outside the frozen runtime.
    The first cohort admission stopped before claim/Job/native launch because
    the outer log matched the reserved stem. Its failure is preserved.
    Only the fresh stem/log binding changed; neither guard nor source changed.
    Qualification remains incomplete. The separate two-diagnostic attempt
    stopped during Transaction setup: the original hide/click/Escape hooks
    resolved, but the exact mapping-commit breakpoint was unavailable.
    No Transaction prefix or Detail route ran in that attempt.
    Added hooks were removed and owned observation/cleanup completed.
    Its diagnostic receipt gate failed; that receipt establishes no cause.
    A fresh dismissal-only Transaction diagnostic then failed 39/41, with
    its required diagnostic, identity, observation and cleanup gates passing.
    In its failed fifth menu attempt, a trusted capture-phase scroll from
    tabsContainer invoked the original hide body after dispatch returned
    visible and before the pre-click sample returned hidden.
    The later activation hide cannot explain that earlier hidden sample.
    The scroll producer and mapped/rendered owner relationship stay unknown;
    this does not establish the cause of Input/Stale or justify a stale-owner fix.
    Escape's hook was installed but unhit; its capture fidelity is unverified.
    Detail was then admitted once and stopped during hook setup: 260 passes,
    one setup failure, no gesture evidence. Hooks were removed and both owned
    runs cleaned up. Diagnostic implementation stops; no hook relocation,
    retry, coordinate change or new qualification pass is claimed.
    The approved menu policy is now implemented: unrelated scrolling keeps a
    current menu open; anchor/context scrolling, viewport resize and committed
    document/source/list changes still dismiss it. Captured table selection
    survives dismissal before opening. Owner wrappers clear payload only on
    an actual hide; the existing menu-scroll protection and helper API remain.
    Independent Sol/Luna code review found two omissions, now corrected:
    committed active-owner removal dismisses before replacement can pause;
    textarea wheel keeps preview capture authority while closing a source menu.
    Input/key/pointer invalidation and the captured mutation fences are unchanged.
    Wheel separately cancels the accepted editor-scroll restore ticket.
    Completion requires its identical pending ticket and retires it on every
    exit, without consuming a newer ticket. Existing scroll synchronization
    and CustomTabs restoration cancellation remain unchanged.
    Pre-scoping source checks pass 804/804, history 29/29 and packaging 468 with two
    unbuilt-asar skips. The original history owner-order assertion is unchanged;
    its VM loads the actual new menu/cancellation dependencies.
    Separate Sol ownership added theme/tab regressions in disjoint files;
    syntax/CRLF checks passed, but their native cases remain unrun.
    Retained independent Sol/Luna corrected-code reviews are clear: both
    omissions are resolved, with no new blocking code or source-test conflict.
    Root settled the scope; retained Sol/Luna cleared the actual SAME15 source
    binding and admission gates. The corrected 2EC/4B02 rerun completed once:
    13 cases passed; Shared 56/1 and Core 591/1 failed while waiting for the
    Delete-column keyboard confirmation. Menus passes 86/86, Input 2163/2163,
    Transaction 87/87 and Stale 74/74. All fifteen owned observation/cleanup
    gates passed. Reached renderer warning/error checks passed; the lexical
    `range` error did not recur. The cohort totals 4744 passing assertions and
    two failures; these are not distinct native-action counts.
    Earlier Create/whole-table column insertion and native-history checks pass.
    New Delete-only trusted cell typing and enabled Delete-button DOM focus pass.
    The confirmation assertion, deletion/history tail and whole equal-count
    iteration remain unreached. Regular Shared's opening matrix is also unreached;
    the distinct Opening route does not execute that interrupted tail.
    One bounded source/receipt comparison cannot distinguish absent activation
    from a locally handled authority refusal. No correction is justified yet.
    Detail passes 600/600. The actual popup changes from 967.675x648 to
    487x428, then 667x556. Original shrink/grow, footer, source/history/authority,
    final-row and no-Save checks all pass. No cohort case remains unrun.
    All 68 PNG exports were hashed; 33 unique current image bytes were viewed.
    The current real 2x popup is
    visible with enlarged glyphs and Update/Cancel; words still fragment.
    This is partial zoom evidence, not full readability approval.
    Many and Detail pass their actual popup-corner gestures with the reviewed
    shared sender. Detail retains its separate CDP opening and exact viewport.
    Current success does not establish the old CDP failure's cause.
    Failed C5C/675178 Shared 53/2 and Core 588/2 lexical-error receipts,
    and older 633/09D1 cohorts, remain separate and unchanged.
    One bounded retained lookup did not establish an owned hidden
    theme/tab route; that outer route stays unknown. Pure policy/owner logic
    runs in the existing VM, not native visibility/position/command assertions.
    The required SAME15 route remains separate from those unrun additions.
    Qualification stays incomplete. Both test-only setup payloads now use the
    existing page-function scope; every native assertion stays intact.
    Affected source checks pass 822/822. Independent Sol/Luna actual-code reviews
    and actual-binding/guard reviews are clear. The authorized rerun is consumed;
    no standalone retry or further native admission is authorized.
    Current proof wiring and status docs were excluded from
    the frozen runtime candidate; their old frozen bytes remain retained.
    R1181-R1184 record the directly coupled reverts; execution and sensitivity
    remain unclaimed. R876/R877 anchors only follow the completion indentation;
    their existing local sequence/freeze fences and oracles are unchanged.
    Selected mutation proofs remain unexecuted: the global formatter audit
    failed before their baselines. Astra and both reviewers recommend stopping
    that track, not building a classifier or bypassing its audit.
    The user also requires obsolete Insert-popup tests to be removed or
    converted. Current packaging/security/display and cell/source/history
    audits found no obsolete positive UI requirement. R195's retired textarea
    proof is removed from the active inventory; its historical metadata and
    frozen receipts remain. Both retirement implementation reviews are clear.
    No blind retries, unrelated repair campaign, installed-profile access,
    build/install, commit, push, release or version change is authorized.
  - The separate visible owned-app check opened the real menu and Edit popup.
    Computer Use's guarded Windows drag resized the popup from 1201x923 to
    1017x741. Six real ResizeObserver errors occurred during the drag.
    Their cause remains unknown; no product fix is inferred.
    The actor deadline ended before Cancel or the zoom check. Owned cleanup
    passed; 154.195 seconds is total wrapper time, not cleanup duration.
    These observations do not fix the automated gesture failure.
    Screenshots were viewed in tool responses; no persistent image paths
    were returned. The reviewed zoom-only run remains unlaunched.

- `table-column-removal-and-compact-toolbar` - **POINTER QUALIFICATION PASSES; LOCALLY INSTALLED; RELEASE BLOCKED BY WINDOWS CI**.
  - User-approved: Delete column in Create/Insert and whole-table Edit only.
    Selected-row Edit cannot remove columns.
  - Confirm the actual selected column using plain header text when available;
    otherwise identify its numbered position. Cancel/refusal changes nothing.
  - Keep the minimum valid column count, deliberate selection, draft Undo/Redo
    and source/adoption/Cancel fences. Recheck captured draft/column authority
    after confirmation; reuse the existing structural and row-removal patterns.
  - User selected compact visible icons with tooltips for structure actions.
    Keep accessible names, keyboard access and readable Update/Cancel labels.
    Reuse existing icons/handlers/styles; do not add a right-click-only system.
  - Refined Astra design accepted independently by fresh Sol and Luna.
  - Sol owns the production helper/renderer/markup/styles and current docs.
    A separate Sol test author completed and handed back the existing table-cell
    and packaging test files. Tests retain the approved shared Many/Detail sender.
  - Current source/VM checks pass 838/838, including actual Create and
    Delete-column payloads run repeatedly in one retained VM global context.
    Both unscoped canaries fail specifically on lexical redeclaration.
    Coupled pointer checks cover the actual submitted native action, visible/
    enabled/deliberate-selection guards, confirmation signal and no fallback.
    Keep earlier source/fixture failures and the first authored extraction failure.
  - Controlled history passes 29/29. Packaging passes with unbuilt-ASAR skips.
    Independent coherent Sol/Luna code and test reviews are clear.
    Sol identified two coupled proof-metadata corrections. The proposed
    mutations now target the row witness and both row/column abort cases.
  - The consumed 2EC/4B02 SAME15 ran each case once: 13 passed;
    Shared 56/1 and Core 591/1 time out waiting for Delete-only keyboard
    confirmation. The lexical error no longer occurs.
    Compact-toolbar, trusted cell typing and enabled Delete-button DOM focus pass.
    Confirmation, deletion/native history and the entire equal-count iteration
    remain unreached. Activation versus authority refusal stays unknown.
  - Opening passes 645/645; Detail passes 600/600, including its original
    actual shrink/grow, source/history/authority and final-row/no-Save tail.
    All fifteen owned closure gates pass; 68 PNG exports are hash-verified and
    33 unique current image bytes are viewed. Native confirmation presentation, displayed
    tooltips and extra theme/tab routes remain outside this coverage.
  - The disjoint test author completed and handed back the narrow page-function
    correction and repeated-context coverage. Independent Sol/Luna actual-code
    and actual-binding reviews are clear. Production and failed C5C/675178
    frozen inputs stay unchanged. That candidate is consumed; do not reuse it
    for another native launch. The bounded source review justifies no product fix.
  - Related source-only reverts are recorded; no execution or sensitivity is
    claimed. Old 09D1 does not qualify this new unit. No build/install, commit,
    push or release is authorized here.
  - User changed the new toolbar-button acceptance gate to real native pointer
    clicks from the start. Button Enter/Space activation is no longer required
    for this popup; native grid keyboard editing and standard button accessibility
    remain unchanged. The dedicated keyboard phase diagnostic is cancelled.
    The separate Sol test owner released the narrow activation-test revision.
    Retained Sol/Luna independently clear the actual test delta; no blocking
    disagreement. Source/VM checks pass 838/838, not native input.
    Keep every confirmation, deletion/history, selection, source and Cancel
    requirement. Preserve consumed 2EC/4B02 as a failed earlier-requirement run;
    this decision neither fixes nor explains its timeout.
    One current-candidate SAME15 is bound through the existing inventory/stem
    facilities: B973 inventory, BD1B test and 7D51 wrapper. Only the test changes;
    production, resources and safety gates stay unchanged. Both independent
    actual-binding reviews clear; no blocking disagreement. The exact pointer
    SAME15 is collected and consumed: all fifteen pass, 4888/0 assertions.
    Shared passes 143/143; distinct Core passes 648/648. Both reach native Delete
    clicks, controlled confirmation, deletion, native/document history and all
    source/Cancel/minimum-column/selected-row tails. No interrupted tail remains.
    Opening passes 645/645; Detail passes 600/600 with its original grip and
    authority/history requirements. Every owned closure passes; all 107 exports
    are hash-verified and all 37 unique current PNG bytes are viewed.
    Heavy/mixed 400px and 2x-grid images still fragment words. Native confirmation
    presentation, displayed tooltips and extra theme/tab routes stay outside.
    Independent factual Sol/Luna reviews are clear; no blocking disagreement.
    No new launch or whole acceptance.
    Keep one attempt per case, native serialization,
    original safety budgets and all cleanup stops. No fallback action, arbitrary
    wait, coordinate offset, new runner or separate keyboard observation.
  - User authorized local installation and confirmed Markaloo was saved/closed.
    The current reviewed candidate is locally installed at the existing path.
    All 32 product sources, package/dependencies and README match the build.
    Fresh strict packaging passes 481/0 with no skips. Profile/settings/notes,
    associations, shortcuts and machine identity are unchanged; app left closed.
    The unsigned installer exited zero. No commit or public release.
    The user may test this fixed build. Separate agent validation must use owned
    data/windows, not the user's app/profile; unsupported routes remain unrun.
  - User manual checks pass on this machine: confirmation, icons/tooltips,
    tab/recent/note menus and minimum-size toolbar/footer rows.
    These are manual observations, not automated or platform-wide passes.
    No minimum-layout defect or extra exact-minimum gate remains.
  - User authorized release 0.12.0 through the existing release workflow.
    Optional four-copy validation is paused before launch; publication is pending.
    After publication and artifact verification, resume the original supported
    four-area closure. Any needed focused tests or fixes stay separate from 0.12.0.
  - Source committed as `c0ddcf30` and tagged `v0.12.0`.
    Release run `41359745526` failed the required Windows table/scroll checks:
    Shared reports a non-hit-testable control; nested-bottom wheel movement fails.
    Linux/macOS builds pass. Windows build and strict archive checks are unrun;
    attestations and publication are skipped. The draft has no assets.
    Keep the tag/commit fixed during diagnosis; do not bypass or blindly retry.
    Any tag/version remedy needs a separate user decision.
  - Diagnostic CI identifies the Shared target as Header 2, before Delete.
    Its interior click hits a resize handle. Astra traces initial fitting:
    widths change after the rectangles are read, leaving stale handle geometry.
    Sol adds synchronous post-fit remeasurement and immediate geometry/reset
    coverage. Working-tree Source/VM checks pass 854/854; targeted `R1189`
    sensitivity passes with exact failures and surviving controls.
    Follow-up CI no longer hits the stale handle; Header 2 confirmation,
    deletion and Cancel complete. That earlier run exposed two test defects:
    LF textarea text compared with exact CRLF source, and a 275px-per-column
    requirement exceeding the measured data budget. Corrections preserve
    exact source and require measured allocation plus real cross-viewport growth.
    Independent Sol/Luna reviews clear those corrections. Targeted
    `R1190`/`R1191`/`R1192` sensitivity passes with exact failures and controls.
    CI `41383947057` passes Source 854/854, then Input stops at 751/752
    with a 4000ms renderer-command timeout after admitting fixture 113.
    The fail-fast partition chain never starts Remaining or Shared.
    CI `41388283670` then passes the full original table command:
    Source 854/854; native Input 2163/2163, Remaining 558/558, Shared 145/145.
    Header 2, exact source/history and both corrected width assertions pass.
    The prior Input timeout does not recur; its cause is still unknown.
  - Nested-bottom wheel setup, target hit, available travel and post-edge checks
    pass, but neither outer pane moves. The nested position changes 976 to 975.
    Top chaining and exact contain/none checks pass. No wheel remedy is proven.
    Sol adds finite passive received-event records to the existing calls:
    trusted target, direction, position and cancellation through disposal.
    Native input, timing, movement and containment assertions remain unchanged.
    Hosted evidence confirms one trusted, uncancelled event in the intended
    nested block for each case. Bottom still fails after receipt; its cause
    is not established. Engine dependencies and the original test match 0.11.3;
    the user approved one isolated 0.11.3 comparison with the same logging
    and normal command. Diagnostic `d7caaded` keeps the exact `87863807` app
    and dependencies; only the reviewed test and CI collection are overlaid.
    Its normal scroll command passes 295/295 versus candidate 294/295.
    Engine, fixture, full scenario sequence and received wheel records match.
    Baseline bottom chaining moves both panes; the candidate does not.
    Preview layout already differs before the wheel, after the first diagram.
    Astra identifies breakout CSS reaching split view despite disabled breakout.
    Sol authored a narrow mode-scoping contrast with source and native Mermaid
    coverage. Independent Sol/Luna reviews clear the actual change.
    CI `41393529950` passes the original scroll suite 295/295.
    All four wheel transactions match 0.11.3, including bottom chaining
    and exact containment. The preview geometry matches baseline again.
    This supports the CSS correction, not an engine-internal clamp explanation.
    Mermaid initially stops before the new mode checks: 13d requires the old
    first-statement shape, while the generation counter remains synchronous.
    Sol retains the counter and adds real entry calibration.
    Label-fit setup and cleanup also use bare IPC despite the isolated bridge;
    both references already exist in 0.11.3. Only those directly related
    receivers are corrected to reach the Mermaid compatibility checks.
    CI `41395487174` passes Source 72/72 and native Mermaid 157/157,
    including entry calibration, real reload and the reader/split mode checks.
    The saved 150% reader and split captures are viewed. They are narrow
    geometry fixtures, not a minimum-layout or printed-page acceptance claim.
  - Introduced CI integration defects are being corrected separately:
    load actual menu-dismissal dependencies in the default-save VM fixture;
    retain strict failure formatting and source bindings; reconcile the exact
    counted-revert inventory without weakening its equality check.
    Existing focused Node controls pass. Independent reviews clear those
    repairs and the simple reanchors. Semantic replacements remain separate:
    `R659` now retains the original phase-two Main/native selection claim
    and genuine accepted-selection observation; independent Sol/Luna review
    clears the code.
    Its exact mutation now carries a fixed, paired whole-suite provenance pin.
    The unchanged strict source gate passes that staged pair and rejects drift;
    native sensitivity is still unrun.
    Source-only owner coverage has a separately proven `R1193`, not a native
    replacement.
    `R1167` now proves the intended stale-idle fault with its surviving controls.
    Output correction preserves all checks and separates the nested child
    from its parent. `R1194` proves the exact companion-routing restriction.
    Corrected lifecycle output preserves its failures and keeps child footers
    separate from native completion. The full Node actor prerequisite passes.
    Targeted `R681`/`R684`/`R688`/`R703`/`R797` sensitivities pass with exact
    failures and surviving controls; the HTML is restored byte for byte.
    Mermaid source controls now count assertion failures and distinguish
    standalone completion from all three parent companions. Sol/Luna reviews
    clear the reporter and exact caller routing.
    `R1195`/`R1196` independently prove each CSS selector guard; `R1197`
    proves the untagged standalone route. Exact failures and healthy controls
    pass; styles and package are restored byte for byte.
    CI `41404741789` proves native `R68`, `R434` and `R445` sensitivities.
    `R659` is unusable: its full tab suite throws a renderer-script error.
    The fail-stop guard then leaves later `R1025` unrun, not proven.
    The approved existing Windows job will run their fixed sequential command
    after the original native checks and evidence upload, before ordinary
    acceptance. Attempted proofs retain actual exits and logs in a separate
    artifact; skipped proofs remain unrun, not passed.
    Astra identifies unsafe continuation after rescued edits or unverified
    restoration. Sol adds immediate raw-byte verification and a stop before
    another mutant when restoration or suite completion is uncertain.
    Independent Sol/Luna reviews clear the correction and workflow change.
    `R1198`/`R1199` sensitivity proves the guards with exact failures and
    surviving controls. All tracked-file byte digests match after restoration.
    Cleared changes are committed and pushed on the feature ref as `1673699f`.
    Existing nonpublishing CI `41399138663` completes for that commit:
    table and scroll exit 0; Mermaid exits 1 on a genuine session-layout
    persistence error after its functional checks. The rejected entry is unknown.
    Success-only ordering skips the selected proofs, About and anchors;
    none of those skipped checks is passed or proven.
    Failure-only Main diagnostics capture the rejected entry and admission state
    before later cleanup; the original validator, throw and sentinel are unchanged.
    Hosted evidence identifies actor-13's retired admission; its scope, owner,
    entry, scroll and anchor are valid. Active close removes that tab but awaits
    replacement selection before replacing an older queued layout.
    This ordering is present in the prior release's source; its earlier native
    failure rate is not measured. The current failure remains a real blocker.
    Sol has authored truthful post-removal publication before that await,
    preserving the final save and existing held-write/background-close controls.
    Actual-method Source coverage passes 28/28. `R1200` sensitivity proves the
    exact retired-layout failure with final-selection and background controls.
    The added native held-write/replacement-read leg is unrun.
    Independent Sol/Luna reviews clear the frozen correction.
    Astra also confirms an introduced PDF-probe dependency defect:
    extracted notification code uses a factory the probe never initializes.
    Sol loads the actual module and factory; the original assertions are unchanged.
    Existing Source controls pass 83/83 and the actual PDF probe passes 4/4
    without Electron or UI. Strict live and paired mutant bindings pass.
    Independent Sol/Luna reviews clear these changes and safe CI continuation.
    The reviewed slice is committed and pushed on the feature ref as `7493eaa2`.
    Existing nonpublishing CI `41404741789` completes for that exact commit.
    Original table and scroll commands exit 0; Mermaid exits 1.
    Both isolation checks admit independent work: original commands returned,
    no owned Electron remains and tracked actor sources are clean.
    About exits 0: Source 42/42, combined 20/20 and native phases 143/143.
    The selected proof command exits 1 on `R659`'s unusable transcript;
    this is a completion stop, not an isolation refusal.
    The full-tab failure still lacks its actual renderer exception.
    Existing console records are already captured but omitted by abbreviated
    unusable-run reporting. Sol has authored retention of the actual full-tabs
    stdout/stderr streams, with stale-file cleanup and explicit write errors.
    Existing packaging controls pass 480 checks with two ASAR-only skips.
    The existing test and audit artifact paths are extended; both reviewers
    clear that CI-only change and the producer. `R598` is reanchored for the
    audit step ID; its sensitivity preserves the exact audit failure and controls.
    All reviewed tracked-file byte digests match after both Source proofs.
    Missing streams remain missing, not fabricated empty evidence; a partial
    artifact does not prove complete capture. A cleanup warning means affected
    files may be stale; inspect the producer log before using them as evidence.
    No new observer is added.
    About will use its existing entrypoint before the fixed proof batch.
    Completed exits, owned-process absence and clean tracked sources are required;
    ambiguous isolation refuses another actor without hiding the original failure.
    Current anchors resolve, which proves anchor availability only.
  - User requires any introduced app or test defect fixed before release.
    No test waiver or new focused CI option is authorized. The prior release's
    gate passed; this alone does not classify the new failures as regressions.
    Existing `ci.yml` runs both actual commands independently before the
    fail-fast acceptance chain and retains their detailed receipts.
    User approved this collection without adding an option or workflow.
    Artifact paths include both table and separately named editor-scroll
    sentinel captures when produced.
    Independent Sol/Luna reviews clear the corrected collection; no blocking
    disagreement remains.
    Both exits are recorded; either failure still fails CI. Existing logs,
    JSON, screenshots and any produced sentinel capture are retained.
    Setup failures remain failures, not test passes.
    Diagnostic commit `81c85c59` is pushed to the feature branch only.
    Nonpublishing CI run `41378022584` failed both commands and retained evidence.
    Follow-up native repair commit `632be796` is pushed to the feature branch only.
    Nonpublishing CI `41381426951` retains both commands' evidence:
    Shared 142/144; scroll 294/295. Both gates remain failed.
    Reviewed VM, formatter and strict-binding repairs are pushed as `d719b531`.
    Reviewed Shared test corrections are pushed as `00647655`; their actual
    Windows collection is complete: scroll remains 294/295; Input times out
    before the corrected Shared partition starts. Both commands exit 1.
    Reviewed CI-only continuation `c6516585` preserves those original exits
    and collects Shared once only after a failed Input exit proves it unstarted.
    CI `41388283670` passes the original table command; no supplement runs.
    Scroll remains 294/295 with the same bottom-wheel failure.
    Reviewed CSS, Mermaid checks and independent Mermaid collection are pushed
    as `38f94181`. Nonpublishing CI `41393529950` runs that exact commit.
    Table and scroll commands pass; Mermaid exits 1 before the new mode checks.
    Reviewed Mermaid calibration and document-event setup corrections are
    pushed as `ec7aa877`, including only the matching `R104` assertion name.
    Nonpublishing CI `41395487174` verifies that exact correction:
    the original table, scroll and Mermaid commands all exit 0.
    No supplemental Shared run is needed. The overall run still fails:
    the audit reaches the pending scanner false positive, and ordinary
    acceptance fails the About combined fixture and times out at real Undo 0.
    Astra identifies an introduced test-integration mismatch: the unchanged
    fixture expects string/current-state history and performs double Undo/Redo,
    while 0.12 records exact pre-change objects. Sol corrects the setup and
    uses one real transition each way, retaining exact document restoration,
    disk, updater and sentinel checks. Source history controls pass 29/29;
    independent Sol/Luna reviews clear the correction. The actual native
    combined route passes 20/20 in independent CI `41404741789`;
    its full native phase chain passes 143/143 and exits 0.
    Wheel input and assertions are unchanged; source reporting and proof
    maintenance remain separate working-tree changes.
    Reviewed diagnostic tests stay out of the frozen `v0.12.0` tag.
    Other test/proof repairs remain separate working-tree changes.
    Release workflow, frozen tag/version and installed app remain unchanged.
    The draft stays unpublished.

- `unattended-visible-app-qualification` - **DEFERRED UNTIL AFTER CURRENT 0.12 WORK; NOT IMPLEMENTED**.
  - Visible checks must not need the user to launch the app.
  - Use a genuinely supported unattended launch/control path. Do not disguise
    or reroute the PowerShell application blocked by Computer Use.
  - Keep owned Job/profile isolation, exact identity/pins, deadlines and cleanup.
    Do not use the installed app or default profile.
  - Product reading zoom, whole-webContents zoom and grid-CSS emulation are
    different checks. Reading200% cannot replace the popup/grid-CSS2 contract.
  - This follow-up does not waive the current menu, observer or gesture
    gaps. No new framework, implementation or diagnostic run is started here.

- `editor-history-buttons` - **REVIEWED; FOCUSED-QUALIFIED; LOCALLY INSTALLED; UNCOMMITTED**.
  - Add compact Undo/Redo buttons beside Save in the Raw Markdown toolbar.
    Reuse document history and its guards; no browser/cell history or new stack.
  - Keep availability current across typing, table Update, history restoration,
    active-tab/file/reload changes and edit-mode lifecycle. Preserve Save/Exit.
  - Astra's bounded toolbar/typing designs and independent Sol/Luna design and
    code reviews are complete. Sol implemented the correction and resolved
    the accepted review findings. Preserve the qualified row-removal baseline.
    No shortcuts, full repair campaign, commit, push, release, version or
    dependency change.
  - The user authorized fixing the coupled typing-history bugs. Keep sensible
    typing groups, retain the pre-change text so first Undo reverses typing,
    and clear Redo immediately on new typing. Both controls and existing
    shortcuts use this shared history. Retire pending typing timers across
    traversal, exact transactions and owner/file/edit-mode changes.
  - Both independent reviews found the same missing repaint when an active owner
    closes before replacement selection. Sol corrected it and added a production
    source regression case; both reviewers cleared that correction.
  - Focused source checks pass 27/27; existing table-source checks pass 274/274.
    Owned hidden checks pass 48/48, including actual typing Undo before/after
    idle, immediate Redo invalidation, Ctrl+Z/Y, owner restoration, and separate
    exact typing/table Update history steps. Light/dark compact captures viewed.
  - Registered R1164-R1168 fail only their intended source checks in isolated
    sensitivity runs, with required controls green and disk sources unchanged.
    Reload/admission checkpoints have source-level coverage; they were not
    separately exercised through native reload in this focused run.
  - The temporary launcher now uses an owned Windows Job, so timeout cleanup
    does not depend on completed result files. A forced-hang check confirmed
    descendant exit and owned root/profile removal within its time bound.
    The corrected normal run passed. Final typing cleanup completed in 13.55s
    within its 180s bound, with no recorded survivors and owned root/profile
    removed. Earlier failed receipts remain separate.
  - The full anchor harness remains blocked by its pre-existing FAIL-formatter
    self-check. No full regression, full legacy editor suite or platform IME
    qualification is claimed; composition coverage is source/synthetic only.
  - Normal local build/install completed at version 0.12.0 in the existing
    installation folder. Installed sources, package/dependencies and separate
    README match the qualified candidate; independent byte verification passed.
    Profile, associations, shortcuts and identity/path stayed unchanged.
    App left closed; no installed-app runtime check was performed.

- `cell-grid-row-removal` - **REVIEWED; FOCUSED-QUALIFIED; LOCALLY INSTALLED; UNCOMMITTED**.
  - User requests a thin theme-colour border on the three row action buttons,
    removal of existing as well as added data rows, and confirmation every time.
  - Astra's bounded design and independent Sol/Luna design and code reviews are
    complete. Both reviewers found no blocking issue or disagreement.
  - Header removal is forbidden. An attempt shows an informational message;
    identify the true header from source/model identity, not displayed position.
  - Preserve surviving cell DOM/engines/history, Cancel/no-op, outside-scope
    source, one document Undo/Redo, and composition/stale ownership guards.
    No shortcuts, commit, push or release is requested.
  - Relevant source checks pass 274/274; owned hidden checks pass 22/22.
    Confirmed original/empty-added removal, true-header refusal, emptied-scope
    insertion, exact CRLF source, surviving native cell history, document
    Undo/Redo, Cancel and close/reopen remain intact. Light/dark captures viewed.
  - Registered source reverts R1160-R1163 each fail only their intended check
    in isolated in-memory sensitivity runs, with required controls still green.
    The full anchor harness remains blocked by its pre-existing FAIL-formatter
    self-check; no full harness, platform IME or full regression pass is claimed.
    Failed probe attempts remain separate. Final native cleanup confirms no
    owned processes, profile or temporary root remain.
  - Locally installed with the cumulative history controls at version 0.12.0.
    Installed-byte and preservation checks passed; app left closed.

- `cell-grid-readable-opening` - **REVIEWED; FOCUSED-QUALIFIED; LOCALLY INSTALLED; UNCOMMITTED**.
  - User reports thin data columns for substantial text. A cropped screenshot
    does not establish viewport size or prior manual resizing.
  - Inspect bounded opening estimates and initial column allocation together.
    Reproduce with neutral prose, SQL/code and emphasis in three columns.
  - Keep tiny scopes compact, extra estimate work bounded, manual 48px widths,
    popup proportions, row transactions and editing state intact.
  - Neutral hidden reproduction confirms a 539px popup in a 1650px viewport,
    with thin browser-selected data columns and an ordinary word split in two.
  - Astra recommends conservative saturated demands when inspection stops and
    one initial allocation through the existing shared fitter. Combined source
    checks pass 189/189. Tiny scopes and existing work caps remain.
  - Corrected hidden checks pass 22/22. At actual 1650px/700px viewports the
    popup is 827px/652px and data columns are about 231px/172px, not the thin
    browser-selected split. An ordinary word stays on one line; captures viewed.
  - Native popup sizing, clamp recovery, manual 48px columns, original DOM/cell
    Undo/Redo, row insertion, exact source update, Cancel and document Undo/Redo
    remain intact in the focused check. Owned processes/profile/temp data removed.
  - Independent Sol/Luna reviews have no remaining findings. Luna withdrew a
    frame-overhead concern after actual geometry showed the required outcome.
    Baseline and incomplete probe receipts remain separate. Full regression,
    platform IME and fresh native print/theme checks are not claimed.
  - Normal local build/install completed at 20:07 PDT. Installed source/ASAR/PE
    match the qualified build; version remains 0.12.0. Profile, associations,
    shortcuts and installation identity/path compare unchanged; app left closed.
    Prior candidates and receipts remain separate. No commit, release, version
    or dependency change is requested.

- `cell-grid-content-opening` - **REVIEWED; LOCALLY INSTALLED; UNCOMMITTED**.
  - User approved an initial width estimate from the displayed header and rows,
    not another geometry scan. Choose it before the shared sizing controller.
  - Extra estimate work stops at 24 rows, 128 cells, 8192 source UTF-16 units or
    256 units in one cell. Larger scopes use a column-count fallback.
    These are work caps, not measured opening-time guarantees.
  - Opening width uses a 480-960px comfort range within the viewport gutter.
    The 960px limit applies only on opening; manual and window-relative sizing,
    clamp recovery, automatic height and the shared grid fitter remain unchanged.
  - Preserve the existing wide-layout assertions with explicitly wide fixtures.
    Compact-opening and budget source checks pass. Independent Sol/Luna reviews
    are clear. The combined hidden opening/row check passes 24/24, including
    actual native growth beyond the opening cap and clamp recovery.
    Captures were viewed and owned processes/temp data removed.
  - Row insertion is a separate approved unit below. Both features passed review
    and focused qualification before the normal local installation at 18:51 PDT.
    Version remains 0.12.0; no commit or publication is requested.

- `cell-grid-row-insertion` - **REVIEWED; LOCALLY INSTALLED; UNCOMMITTED**.
  - Root's Astra/Sol/Luna design is approved: visible above/below controls and
    removal of added rows only. Keep original row identities/order and existing keys.
  - Structural transactions cover complete selected originals plus added rows,
    not highlighted characters. Keep old cell-only replacement when no additions
    remain; preserve outside bytes, delimiter placement and local line endings.
  - Keep old cell DOM/engines and use fresh inline-editor provenance for new rows.
    Composition, stale ownership and Update adoption remain guarded.
  - Combined focused source checks pass 179/179. Independent Sol/Luna reviews
    are clear. The combined hidden check passes 24/24, including original native
    cell Undo/Redo, selected-block replacement, one document Undo/Redo, Cancel,
    no-op, added-row removal and injected stale refusal. Composition has source
    coverage, not platform IME qualification. The existing revert harness stops in
    its unrelated FAIL-formatter self-check before checking anchors; no claim
    of anchor resolution or revert proof is made. Its failure log is retained.
    The installed payload matches all reviewed application sources, package
    metadata/dependencies and separate README. The normal local installation
    preserved the profile, associations, shortcuts and machine identity/path.
    Fresh process gates were empty; the app was left closed.

- `cell-grid-dialog-proportions` - **REVIEWED; LOCALLY INSTALLED; UNCOMMITTED**.
  - User chose proportional window width, not a fixed popup aspect ratio.
    Manual dialog resizing establishes a new preferred width proportion.
  - Height follows content until the user resizes height; then preserve its
    preferred window-height proportion. Temporary viewport clamps must not
    replace either preference. Keep headers and Update/Cancel reachable.
  - Preserve the reviewed grid fitter, fixed row labels, 48px floors, native
    dialog resizing and editing state. Astra and independent Sol/Luna input
    agree on separate preferences, witnessed native intent and shared cleanup.
  - A modal-only composition owns the existing grid controller. Preferred
    dimensions use viewport units; CSS clamps do not replace them. Native
    completion updates only deliberately changed axes, and restores both
    declarations. Blur/cancel/viewport changes cannot establish preferences.
  - Focused source checks pass 109/109. Sol/Luna cleared the separate correction
    that stops descendant cell blur from canceling a native sizing gesture.
  - The resumed bounded trace proves the terminal ownership/ID guards pass,
    but observes no normalization callback or disposal. Completion now uses one
    cancellable post-event task instead of depending on a paint frame.
    Captured prior window dimensions define each chosen ratio; viewport clamps
    do not replace that reference. Astra and independent Sol/Luna cleared the
    correction. The separate hidden check passes 22/22.
  - Failed checks and their clocks remain preserved; owned processes/profile/temp
    data were removed. The corrected check covers native manual width/height,
    window growth, clamps/regrowth, content height, actual table proportions,
    selection/native Undo/Redo/Cancel and reopening. Both captures were viewed.
  - The earlier 97/97 source and 23/23 hidden results qualify the preceding
    refinement only. The added policy's separate focused checks also pass.
    The user requested local installation after this complete policy qualifies.
    The normal local NSIS build and installation passed. All packaged and
    installed source files match the frozen reviewed inventory. Fresh process
    gates were empty; the profile, shortcuts, associations and machine install
    identity were preserved. The app was left closed for user testing.
    No version or publishing change.

- `cell-grid-sizing-refinements` - **REVIEWED; LOCALLY INSTALLED; UNCOMMITTED**.
  - User chose a 48px editable-column floor, matching the reader, and proportional
    data-column fitting when the actual grid width changes. Keep the row label fixed.
  - User also chose available window width instead of the ordinary 1100px dialog cap.
    Native dialog resizing remains; the popup proportion policy is described above.
  - Astra design and independent Sol/Luna input identified minimum redistribution,
    reference proportions, canceled-drag restoration and scrollbar feedback as gates.
    Sol implemented the modal-only policy in the existing shared factory/observer.
  - Keep reference proportions through constrained fits; a new manual adjustment
    establishes a new basis. Data columns stop at 48px and then scroll horizontally.
    A stable scrollbar gutter prevents wrapping from changing the fitting budget.
  - Sol's final review found that untouched/reset grids also need reference
    proportions. Natural geometry is now captured before a host-width change,
    without changing cell markup; the same fitter handles the first resize.
  - Luna's correction review found that cell edits can change natural proportions
    without changing the table box. The existing observer now watches first-row
    cells too; cleanup still disconnects the same observer.
  - Independent Sol/Luna correction reviews are clear. Focused Node source checks
    pass 97/97; the separate hidden Chromium check passes 23/23.
  - Trusted input reached the reader/grid 48px floor, preserved a plain/bold/plain
    selection, native cell Undo/Redo and Cancel, and exercised manual dialog
    narrowing/widening, minimum overflow, Escape and close/reopen cleanup.
    Actual table width reached 1546px in the wider owned window; all captures
    were viewed. Owned processes/profile/temp data were removed within its bound.
  - Platform IME and broad theme/print/stale/Save combinations remain unqualified.
    These refinements and the popup policy above are included in the verified
    local 0.12.0 installation. No version or publishing change.

- `cell-grid-column-sizing` - **0.12.0 LOCALLY INSTALLED; FOCUSED CHECKS PASS; UNCOMMITTED**.
  - User approved adding reader-style grips to the separate cell-editing grid,
    only while preserving its editing workflow. Astra's concrete design is
    implemented as one factory in `renderer.js`, with reader and modal adapters.
  - Share the mechanics, not copied controllers. Keep per-opening presentation
    widths independent of reader widths, the row-label column, editor minimums,
    modal bounds and horizontal scrolling.
  - Preserve editable DOM, caret, composition, cell/document history, dirty state,
    Update/Cancel/Save and stale-transaction checks. Cancel a drag before Escape
    can close the dialog. Dispose controls on close, reopen or stale ownership.
  - Sol authored; fresh independent Sol/Luna reviews are clear after correction.
    The relevant source suite passes 83/83, including its unchanged assertions
    and focused production-factory checks. Syntax checks pass. These fixtures
    are separate from the hidden Chromium editing checks below.
  - Fresh full-candidate Astra/Sol/Luna review: Astra found thumbnail overlap
    after narrowing a grid column. Sol found that explicit image dimensions also
    needed automatic height. Both corrections are in the same grid image rule;
    all three reviewers cleared the final source change.
  - The separate hidden image check passes 10/10: trusted shrink/widen, regular
    and explicitly sized images, proportional fit, both negative controls,
    unchanged cell DOM/source/dirty state and Cancel. Both captures were viewed.
    Its own clock ran from 19:34:45Z to cleanup at 19:34:56Z, before 19:36:45Z.
    Owned processes/profile/temp data were removed. Earlier broader checks
    were not replayed; their incomplete and failed receipts remain unchanged.
  - The full reviewed 0.12.0 candidate was rebuilt on October 30 at 20:23-20:24Z.
    Local installation completed at 20:28Z, including wheel/popup/grid follow-ups
    and image fixes.
    All packaged and installed source files match the reviewed inventory.
    Version, app identity, machine scope/path, profile, shortcuts and associations
    are preserved. The app was left closed for user testing; no public release.
  - First review: Luna found no significant issue; Sol identified automatic
    scroll clamping during a shrinking drag. The modal now holds its scroll
    extent and disables anchoring during the gesture; canceled widths restore
    before that hold is released. Unchanged queued scroll notifications are
    ignored. Both reviewers found no remaining significant source issue in the
    corrected unit. The hidden check also passed a fully-right shrinking drag.
  - User permits routine isolated background checks without repeated permission
    when there is no mouse/keyboard takeover or installed-app interference.
    The bounded hidden check used fresh owned fixtures/profile and targeted
    Chromium input, without OS input or native window show/focus.
    Those checks made no build/install, dependency/version, commit or publishing changes.
  - Real dragging preserved editable text/DOM, active focus and a collapsed caret.
    Native cell Undo/Redo, drag Escape, cell-versus-grip Home ownership, data and
    row-label minimums, modal scrolling, Update/document Undo, reopening and
    Cancel passed. Reader and editor-preview resizing still passed.
  - Captures were opened and viewed. A further focused check passed a real
    noncollapsed selection across plain/bold/plain nodes: resizing preserved
    endpoints, focus and exact DOM without repair. Typing replaced only that
    range; native Undo/Redo and Cancel also passed.
    Platform IME, every stale/Save path and zero unknown bugs remain unqualified.
  - The later selection/menu check stopped before resizing: its Ctrl-based
    selection setup was blocked by the unchanged cell-editor key allow-list.
    A pointer-selection retry was refused before launch by the same clock's
    cleanup reserve. No product defect was shown.
    Owned processes/profile/temp data were gone at 18:56:28Z, before its
    18:58:24Z deadline. The failed result is preserved.
  - The completed selection/menu follow-up passed 24/24 with unchanged product
    hashes. Its own clock ran from 19:03:14Z to cleanup at 19:03:34Z, before
    19:05:14Z. The selected-range capture was opened and viewed.
  - Shared check clock: first launch 18:31:49Z, hard deadline 18:41:49Z on
    October 30. Final owned processes/profile/temp data were gone at 18:40:21Z.
    Earlier probe failures remain failed evidence; product hashes stayed fixed.
  - Integrated the separately reviewed project guide and minimal README changes.
    Initial hashes match Root's reviewed receipts. No child checkout was edited.
    Guide status separates focused evidence, verified local installation and publication.

- `reader-wheel-popup-controls` - **0.12.0 LOCALLY INSTALLED; FOCUSED CHECKS PASS; UNCOMMITTED**.
  - Ctrl+wheel over inline Mermaid must use the existing reader zoom, just like
    text. Keep popup pan/zoom separate and leave Mermaid itself unchanged.
  - Replace the popup control card with two compact horizontal actions at the
    top left and quiet help to their right. Cover every popup using that panel;
    keep reset, export, accessible names, theme and print behavior.
  - Astra traced the shared reader zoom owner, modal capture blocker and all
    three popup templates. Sol implemented one shared wheel handler, delegated
    reader capture for Mermaid, and compact theme-aware popup controls.
    No swallowed sequence-wheel listener was established by source review.
    The retained viewport cap can keep a wide SVG's visible width unchanged
    while the reader percentage changes. Trusted Chromium Ctrl+wheel now proves
    the same reader step and once-only handling over prose and Mermaid.
  - The user explicitly chose two top-level actions with Save/Export format
    menus for image/table viewers. PNG/JPG and CSV/JSON retain their original
    buttons and handlers inside native disclosures. Mermaid retains Reset/PDF.
    PDF restoration now keeps the original display instead of forcing a block.
  - Fresh independent Sol/high and Luna reviews found no significant issue.
    Both agree the source change is clear. Reviews are not runtime evidence.
    There are no conflicting findings to adjudicate. This session remains the
    sole writer and preserves the existing uncommitted 0.12.0 sizing/marker work.
  - Permitted checks pass: main/renderer syntax, existing Node-only popup actor
    contracts 68/68, and table-cell source checks 64/64. Evidence for the latter:
    `screenshots/reader-wheel-popup-controls-source/`.
    These preserve source/helper coverage. The later hidden check separately
    exercised the SVG wheel route and popup controls below; neither is a full
    regression run.
  - Coverage map: `test-reading-zoom.js` covers reader steps/preferences and
    independent popup reset; `test-popup-security.js` covers popup actions,
    formats and overlay-based sharpness sampling; `test-theme.js` checks popup
    palette hooks. Their native paths were source-reviewed, not executed.
    Existing tests/assertions and proof records are unchanged.
  - The narrow R442 anchor command exits two before
    resolving that anchor: the existing harness rejects FAIL-format source
    text in unchanged suites. No harness/test repair or bypass is included.
  - Follow-up files: `src/main.js`, `src/renderer.js`, this register and
    `docs/CUSTOMIZATIONS.md`. Package/lock, Mermaid config and reader stylesheet
    diffs match the pre-follow-up baseline. All work remains uncommitted.
  - Hidden checks passed all three two-action layouts, accessible group labels,
    image/table format-menu opening, Mermaid/image independent zoom and Reset,
    PNG/JPG canceled-handler routes, and table filtering/Clear Filters.
    Actual printToPDF plus an exact-owner simulated Save cancellation restored
    the compact toolbar. This is not a real native Cancel interaction.
  - CSV/JSON downloads did not complete before the shared cleanup reserve.
    The overall probe remains incomplete, not green.
  - A separate download-only check passed real CSV/JSON completion and exact
    header/field mapping and row content. It did not rerun the passing matrix.
    Its own two-minute bound started at 18:46:20Z; all owned processes/profile/
    temp data were gone at 18:46:24Z. The original failed report is unchanged.
  - The later focused check passed trusted keyboard opening, format traversal,
    Enter/Space activation, closing with summary focus and exclusion of closed
    choices from Tab order. Image Save temporarily disables its button, so
    Chromium drops focus to the body; real Tab navigation recovers naturally.
    Table export retains button focus. No product focus or key-policy change.
  - Platform IME, native Save UX and broad print/theme routes remain unqualified.
  - The full reviewed 0.12.0 local installation includes these follow-ups and
    cell-grid resizing. Installed PE/ASAR version and actual payload hashes match
    the new build. No new version/dependency change, commit or publication.

- `rendered-table-mermaid-sizing` - **0.12.0 IMPLEMENTED AND LOCALLY INSTALLED; UNCOMMITTED**.
  - User corrections: real app version 0.12.0, thinner and closer double-line
    resize markers with the existing hit target, and table-style Mermaid
    protrusion with no horizontal scrollbars at 150% zoom. Do not hide or clip
    inaccessible content. The user's reproduction document is read-only.
  - Astra owns source investigation/design; Sol owns implementation; fresh
    Sol/Luna reviews follow material corrections. Root's installed-app inspection
    is finished. The authorized background check followed clear reviews and
    stayed inside ten minutes from first launch, including cleanup and its retry.
    No OS input, focus changes or installed-user-app control; the user can keep
    working. The corrected 0.12.0 install followed verification and a fresh saved/
    closed confirmation, preserving identity/path/scope/profile/associations.
    No automatic wrapping, Mermaid fork or public release.
  - Source-supported cause: native sequence SVG dimensions were not capped by the table
    breakout budget. At increased zoom the container budget shrinks in CSS
    pixels while the inner SVG keeps its intrinsic width; Mermaid's inherited
    preformatted-block overflow exposes a horizontal bar below the tall diagram.
  - Sol implementation follows Astra's design: reader-only SVG max-width and
    proportional height, plus visible overflow instead of a scrolling Mermaid
    pre. Existing table budget/zoom arithmetic and SVG content are unchanged.
    Oversized diagrams fit rather than clip; smaller diagrams are not enlarged.
    Root viewed the original installed payload at the exact third section and
    confirmed its right-edge cut-off at 150%. No intrinsic DOM geometry or bottom
    scrollbar was independently measured. That observation does not qualify the
    corrected candidate.
  - Correction review: both Sol and Luna found the print SVG importance could
    enlarge small responsive diagrams. Sol additionally found displaced centers
    in nested content; Luna found missing contraction and invalid separator
    ranges. These findings are complementary. Astra validated the changes:
    preserve native print caps, use a continuous position-aware Mermaid envelope,
    and expose a 0-100 proportion plus pixel text without a new resize maximum.
    Sol implemented them; fresh independent Sol/Luna review is clear. Table budget
    arithmetic, test assertions, vendor code and automatic wrapping are unchanged.
  - Corrected-source checks pass: the existing source suite is 64/64, both edited
    JavaScript files pass syntax checks, and the diff passes whitespace checks.
    Evidence: `screenshots/table-and-mermaid-sizing-012-source-r2/`.
  - New bounded background qualification used the actual reported third section
    at 150%, with a fresh owned profile and read-only input. The first attempt
    exited zero on geometry/safety checks, but actual image viewing found stale
    compositor frames. Its screenshots are failed visual evidence, preserved
    separately; a zero process exit does not make that visual gate pass.
  - Root approved one capture-only retry inside the original 16:44:30Z to
    16:54:30Z bound. Page-compositor priming produced correct top, bottom and
    complete-diagram captures. Sol and Root independently viewed all of them:
    all participants and right-side arrows fit, with no Mermaid horizontal bar.
    The exact-reproduction visual gate is clear. Native `getBBox` is geometry
    only; it is not a stroke/marker oracle.
  - Retry cleanup completed at 16:48:38Z, before the original deadline. Both
    attempts left their OS windows hidden/unfocused and used no OS input.
    Owned roots/children and the temporary profile are absent; input bytes and
    feature source hashes are unchanged. Session evidence uses
    `files/feature-sizing-012-background*`, with distinct attempt-two artifacts.
    No installed-user-app, document or profile control was used.
  - Local 0.12.0 NSIS packaging succeeded with publishing disabled and machine
    scope unchanged. Packaged renderer/styles/config bytes match the source.
    The installer is unsigned. After fresh saved/closed confirmation and an
    empty installed-path process check, one normal machine-scope install
    exited zero. Installed EXE, package and HKLM versions are 0.12.0; installed
    renderer/styles/config bytes match both source and packaged candidate.
    Existing shortcut targets/arguments, default associations and selected
    profile/settings/LevelDB bytes are unchanged. The app was left closed.
    Receipt: session `files/local-feature-012-install-receipt.json`.
    No commit, push, tag, public release or main integration.
  - User-selected option B: finish view-only rendered-table column dragging and
    Mermaid breakout using the table layout budget. Keep readable native-size
    sequence text, but defer automatic wrapping rather than maintain a Mermaid
    package patch. No dependency version change or maintained fork.
  - Base: `14c7b838`; isolated branch `users/vinma-microsoft/table-and-mermaid-sizing`.
    This session is the sole writer for the features and their existing docs.
  - Astra source design and the first Sol implementation are complete. First
    independent review: Luna found no significant issue; Sol found pointer drift
    during breakout resizing and an explicit-break participant regression in
    Mermaid's native wrapping. Pointer drift is corrected by holding the
    container's geometry until drag completion. Automatic wrapping is outside
    the selected scope; neither tests nor vendor bytes have been changed to
    hide the native limitation.
  - Existing coverage is mapped by source review. No existing test or
    assertion is weakened, skipped or repaired as part of this feature.
  - Second independent round: Sol identified exact theme fallback-inventory and
    unresolved-token conflicts; Luna identified document-wide header measurement
    on each resize frame. Sol corrected the implementation: keep the original
    fallback rule, generate numeric table widths without a new theme token, and
    defer header remeasurement until the drag ends. The later review rounds
    cover these corrections. Old runtime results are not reused as qualification.
  - Third round: Sol found the R62 visibility anchor had changed; Luna found that
    the nested-table exclusion covered parents but not inner tables. The anchor
    is restored with a separate drag guard, and nested ancestors are excluded.
    Both corrections retain the existing tests and proof records unchanged.
  - Final full-diff Sol/Luna review of the safe-default candidate found no
    significant issue. Automatic wrapping is left off by default:
    do not risk existing explicit-break labels while the native fix is unresolved.
    Table resizing, Mermaid breakout and native-size sequence readability changes
    are implemented; automatic multiline wrapping is not delivered.
  - The old no-diagram-wider-than-reading-column assertion remains unchanged.
    Its current short fixture is not a demonstrated failure and does not qualify
    wide breakout. No source prediction was used to change its oracle.
  - The initial grant permitted relevant existing noninteractive source checks.
    After the actual missing-vendor failure, Root authorized only lockfile-declared
    dependency restoration and the existing vendor step in this worktree.
    No new tests, test repairs, desktop/native/UI runs, builds, app installation,
    release or main integration under that grant. The later bounded app check
    is recorded below. The previous repair campaign remains closed.
  - Changed renderer/config JavaScript passes `node --check`, exit zero.
    Inspected `test:table-cells-source` skips its Electron path and uses the
    production source modules plus shipping parser. The first run exits one,
    23/24 assertions, because `libs\vendor\marked.min.js`
    is missing. Its evidence remains unchanged in
    `screenshots/table-and-mermaid-sizing-source/source.log` and `source.json`;
    that first result is not a passing suite or a confirmed product regression.
  - Inspected lifecycle/vendor scripts, including `vendor-prism.js`. Setup used
    `npm ci --ignore-scripts --no-audit --no-fund` with Electron binary download
    disabled, then the existing `npm run vendor`. No old runtime store, global
    installation, dependency version/manifest/lockfile or tracked vendor change.
    That source-only setup did not install the Electron runtime binary.
  - The same `npm run test:table-cells-source` rerun passes 64/64, exit zero.
    Separate evidence: `screenshots/table-and-mermaid-sizing-source-after-setup/`.
    Both source runs retain matching before/after product hashes. No tests or
    assertions changed. Source checks do not qualify mouse geometry or visuals.
  - Astra's bounded upstream inspection found the actor-width/explicit-break
    limitation still present in 11.17.2, 12.2.0 and the inspected develop source.
    A single-actor note has a separate fixed-width path. No supported localized
    sizing extension or complete upstream fix was found; upgrading alone is not
    justified. The user chose option B rather than carry a maintained package
    patch. Automatic wrapping stays off; a future official fix still needs
    geometry verification. These are source-predicted defects, not runtime
    reproductions.
  - Fresh bounded app grant: 2026-10-30 15:30:07Z to 15:40:07Z, including setup
    and cleanup. Restored only official locked Electron 43.4.1 through its
    existing installer and a fresh worktree-local download cache. No dependency
    version, maintained Mermaid patch, global install or release change.
  - Session-local focused probe: the first app attempt exited one on a profile
    ownership guard before feature checks. The existing isolation helper had
    relocated the profile to its fresh per-probe test directory. This failure
    is preserved separately; no user profile or document was admitted.
  - The second app attempt used that existing fresh-profile helper. Observed:
    hover separators; a trusted pointer drag adding 96px to only its column;
    unchanged source/dirty state/cell markup; Home reset; Escape cancellation;
    source receipt and cell-dialog open/cancel; native-size 14px sequence text.
  - The second probe exits one with two failed compound checks, preserved
    without relabeling the run green. Its wide Mermaid container uses the
    1004px budget inside the viewport, but the flowchart scales to fit instead
    of satisfying the extra scrollbar assumption. Its explicit-break check
    expected multiple tspans in one text node. Both screenshots were viewed:
    actor/message/note breaks visibly remain on separate lines. No product or
    existing-test correction was made to hide either probe result.
  - Evidence is in session `files/feature-sizing-1530-*`: first-attempt report,
    second report, owner records and table/sequence screenshots. Print, theme,
    split-view and the full existing native suites were not run in this window.
  - Owned app roots 136224 and 127148 and their direct children were absent.
    Only the resolved owned fixture/profile directories were removed. All three
    paths were verified absent; physical release was confirmed at
    15:37:27Z, before the 15:40:07Z deadline. No commit or push.
  - User requested local installation and confirmed the existing app was saved
    and closed. Built through the normal NSIS workflow with publishing disabled
    and supported build metadata `0.11.3+local.table-mermaid.20261030`; tracked
    manifests, app identity and dependency versions are unchanged.
  - One machine-scope installer run exited zero. Installed executable remains
    `C:\Program Files\lostinsea\Folia\Markaloo.exe`; its version and installed
    package identify the local build. Installed renderer/styles/Mermaid config
    match both candidate source and packaged bytes. Existing shortcut targets
    and file-association/default choices are unchanged; the Folia profile
    remains in place. No automatic app startup, extra feature tests or public
    release. Small install receipt is in session
    `files/local-feature-install-receipt.json`. No commit or push.

- `edit-text-typed-formatting-0.11.3` - **PUBLISHED; BROAD TESTING PENDING**.
  - User-selected scope: format bold, italic and code inside the actual Edit Text
    input; keep other Markdown as typed. Preserve raw Markdown rather than adding
    a separate preview or full rich-text editor. No underline, buttons or shortcut
    enablement.
  - Reuse the proven table implementation through one shared inline-formatting
    core, `src/inline-formatting.js`, used by both table cells and Edit Text.
    Keep only consumer-specific raw-Markdown and table policies separate, so
    future fixes reach both consumers. B completed the shared module, both
    consumers, necessary index wiring and source-packaging oracles.
  - Start from `30c64183`, the register-only closure of published 0.11.2 source
    `003c4163`, tree `501ccde4`. Do not revise or move its published tag.
  - B completed source and focused qualification with Astra design, Sol
    implementation and independent Sol/Luna review. C verified and fast-forwarded
    exact source `8091087b`, tree `96ca306d`, parent `a593d6c1`.
    All twelve raw file pins, the frozen reviewed patch and C-owned metadata match.
    The shared core is committed and both real consumers use it. C is now the sole
    package/version, lock, workflow, register, main/tag, build and publication
    writer; B's source stays frozen.
  - The user explicitly deferred separate formal proofs for 0.11.3 too.
    Keep them **NOT RUN / USER-DEFERRED**; the unsafe helper stays held.
    Functional checks, independent reviews and actual package integrity remain
    required. Do not infer proof success from natural red/green tests.
  - Both independent reviewers cleared the required behavior and all five
    findings. Their findings were complementary; no required-behavior disagreement
    remains. Static review is separate from runtime qualification.
  - Final source results: Edit Text 156/156, table source 64/64, input 2163/2163,
    remaining UI 538/538 and document-editor 60/60. Source packaging passed
    436 checks with zero failures and two pre-build ASAR skips, including C's
    fresh imported-source run. These skips are not built-package approval.
  - Editor-scroll remains 282/283, exit one. Its sole nested-bottom native-wheel
    failure also occurred on the executed unchanged baseline, 259/260.
    The final full patch route remains 340/343: a paragraph-menu contract
    contradiction and two 200%-zoom note-centering failures, offsets 233/223px.
    The old patch baseline stopped early; do not call it a full-route baseline.
    Notes root cause and baseline classification are unknown. Earlier same-core
    notes controls passed, but that receipt lacks a full independent pin bundle.
    None of these routes is green or a release-gate waiver.
  - The coordinator transferred exclusive focused runtime to C after B cleanup.
    Keep the installed app untouched. No broad test-fix or performance campaign.
  - Package and lock versions are 0.11.3. The shared module is in `build.files`;
    scripts, dependencies and workflow gates are unchanged. Fresh independent
    Sol/Luna integration and metadata reviews found no significant issue or
    disagreement. Published source is `87863807`, tree `a6ec2d18`.
  - Build-only run [40560266947](https://github.com/lostinsea/markaloo/actions/runs/40560266947)
    passed at attempt 1 on that exact source. C then advanced main normally and
    created annotated `v0.11.3`, object `1bb43b71`.
    Keep the published tag and assets unchanged; this is release policy, not a
    claim that GitHub enforces immutability.
    Automatic tag run [40562117593](https://github.com/lostinsea/markaloo/actions/runs/40562117593)
    passed at attempt 1: all platform builds, attestation and publication.
    Both runs passed hosted source 64/64, input 2163/2163, remaining UI 538/538
    and editor-scroll 283/283, with zero exits. Strict packaging passed
    448 checks, zero failures, zero skips. Hosted success does not relabel the
    retained local failed routes above.
  - [Published 0.11.3](https://github.com/lostinsea/markaloo/releases/tag/v0.11.3)
    is latest, public, not a draft or prerelease, with reviewed notes published.
    All nine actual downloads match API digests and actual tag-build payloads.
    All three updater manifests match payload filenames, sizes and SHA512.
    Cryptographic provenance for all five binaries binds to this exact source,
    tag, workflow, hosted runner and run attempt; it is not OS code signing.
  - The actual published Windows ASAR matches the qualified preparation.
    Source, shared core, both consumers, index wiring, vendor/fonts, required
    production dependencies, notices, license, canonical feed and package/
    executable versions were checked. Actual tag captures were opened and viewed.
    No packaged binary or installer was executed; the user's app is untouched.
  - Publication is verified. Resume the earlier broad test fixes only under the
    coordinator's resource order and fresh GUI transfer. No broad suite has
    automatically resumed from the focused release allocation.

- `post-0.11.1-ordinary-tests` - **ACTIVE; C INITIAL PASS CONSUMED, GUI RELEASED**.
  - Verified 0.11.3 publication satisfies the release-first condition.
    Resume the existing A9/B7/C12 split on published `87863807`, tree `a6ec2d18`,
    under the coordinator's resource order. The coordinator explicitly allocated
    C the first exclusive ordinary C12 runtime pass after release closure.
    C released that allocation after its initial pass. The coordinator owns the
    next transfer; C has no corrected-candidate runtime allocation.
    Register-only closure is not a new product/test snapshot. Do not reuse older
    results as current qualification.
    Retained C Node results used published 0.11.1 product/test bytes at
    `e24af07f`, tree `af160b79`, with only register changes at `6659ef45`.
  - C owns `test:packaging`, `test:profile`, `test:corpus`, `test:startup`,
    `test:document-session`, `test:updates` and all its children, `test:tabs`,
    `test:reload-dialog`, `test:owned-dialogs`, `test:dialogs`, `test:security`
    and `test:popups`.
  - Current 0.11.3 Node results on docs-only closure `b830d507`: profile 72/72,
    corpus 335/335 and update-state 42/42, all exit zero. Fresh source packaging
    passed 436 checks, zero failures, two explicit pre-build ASAR skips.
    The exact current tag's hosted strict built-ASAR receipt is 448/0/0;
    retain it separately rather than relabeling these source-only skips.
  - Current ordinary passes: startup has 11 assertions and two INFO records,
    not 13 test assertions; document-session passed 89/89 across all seven phases;
    reload-dialog passed 56/56; owned-dialogs passed 104 with zero failures;
    application dialogs passed 53/53. Each ordinary command exited zero.
    Reload and application dialogs used their supported evidence overrides and
    fresh, pre-created private isolation roots; no source or assertion changed.
  - Current updates passed its default Node 42/42 and About 143/143 across all
    eleven phases. Separate ordinary UI and portable aliases passed 33/33 and
    44/44. Every command exited zero; installer/external-launch stubs stayed in
    place. No real installer or installed app was launched.
  - Three groups failed early: tabs 48/49, popups 1/3 and render-security
    115/124, each exit one. Tabs stopped on a stale preload-unit actor's
    raw-IPC assumption. The popup test wrapper refused Electron's Windows
    spelling of its initial delegated file URL; this is a harness mismatch,
    not a confirmed product defect.
    Render-security reported four module/global probe failures, four relative-
    image feature failures and a renderer-script exception. Later scenarios and
    tab companions did not run. These are failures, not waived or green routes.
    Render-security coverage remains incomplete. Focused cause/repair work
    does not turn the retained failures or unrun scenarios into passing results.
  - The initial pass is nine passing groups and three early-failing groups,
    not complete green C12 qualification. Published product/test, vendor/font
    and pinned runtime bytes stayed unchanged throughout.
    Raw commands, logs, actual exits and PID/birth observations are retained in
    `c-postrelease-0113-b830`; the frozen packet is `initial-pass-summary.json`.
    Representative update, reload, application-dialog and tab-failure captures
    were opened and viewed; not every capture was viewed.
  - Retained 0.11.1 Node results: profile 72/72, corpus 335/335 and update-state
    42/42, all exit zero. Packaging reports 433 passed, zero failed and two
    built-ASAR skips; this Node run is not built-package proof.
  - A separate strict Node packaging audit passed 445 checks, zero failed,
    zero skipped, using the authenticated published ASAR and external update
    feed at the ordinary lookup paths. This was not a new local build.
    Initial ASAR-only staging failed the missing-feed oracle; that failure is
    retained. Adding the actual published feed fixed the fixture, not the tests.
    Only the staged data and empty directories were removed afterward.
  - Packaging prints intentional failure diagnostics from its in-memory
    negative lifecycle probes. Their named assertions pass; no real worker
    was launched. Keep these diagnostics distinct from suite failures.
  - C explicitly released GUI/runtime at **2026-10-27 19:19:22 UTC**.
    Fresh Electron, birth-matching observed lineage and ordinary-command
    residuals were empty. No timeout or forced cleanup occurred. This is
    observed teardown, not a complete-containment claim or a retrospective
    popup cleanup pass: the popup actor could not confirm owner destruction,
    and its retained fixtures were not swept.
    The installed app and its profiles remain untouched.
  - Popup actor candidate `14c08a36` changes only its test wrapper and controls.
    Fresh independent Sol/Luna source reviews both found no significant issue.
    Actual helper controls passed 22/22 for each simulated win32/Linux platform
    in isolated Node VMs. These are not Electron runs or formal revert proofs.
    The corrected ordinary popup route is **NOT RUN**; its original cleanup
    failure remains open. No product, version, tag or publication changed.
  - Tabs' eight pure preload-unit actors have an offline candidate against
    the unchanged actual preload in a private VM: 23 checks passed.
    This does not qualify Electron transport. Mixed document/filesystem/
    lifecycle actors still need correction while keeping actual Main authority.
    The next ordinary read/conditional-refresh actor candidate keeps genuine
    Main replies before one-use reply faults. Node preload checks passed 23/23
    and pure observer controls passed 12/12. Fresh independent Sol/Luna source
    reviews both found no significant issue or disagreement. Candidate
    `1ece419e` is committed; native transport, consent, disk and lifecycle
    qualification remain **NOT RUN**.
    After N11 closed at `6a10ea00`, C imported only the reviewed queued deltas.
    B's frozen-bridge PDF leaf `e3906f19` is local `eb51318e`, changing only
    the tabs test. C read and hash-checked both actual completed Sol/Luna
    replies: both cleared the source unit and reran its 4 baseline, 7 exact
    negative and 5 setup-refusal Node controls. Only Sol explicitly confirms
    source/packet hashes; do not attribute that wording to Luna. C did not rerun
    these controls. The probe does not qualify Electron contextBridge,
    Chromium channel delivery, native popup/visible toast/PDF, ordinary tabs,
    full B7 or formal proofs. Tabs ownership is back with C.
    A's four-file `80d90a75` leaf is local `9b8b8b09`; the one-file toolbar
    diagnostic `45d1c2dd` is local `994a9557`. The combined source identity is
    `994a9557`, tree `44463465`, on closed C `6a10ea00`. Each local commit
    matches its exact reviewed native delta with the original prefixes and
    index lengths. All six imported files match their reviewed raw/blob pins.
    Security `1dd4f5a6`, helper `c34eeb9a` and the closed N11 register stayed
    unchanged through all three imports. No old whole-file/worktree copies
    or untracked-fixture cleanup. This register transition is separate.
    A's verified results on `45d1c2dd` are zoom 54/54 across all seven phases,
    responsive 37/37 and visual 156/156, once each with normal exit zero.
    C checked packet `ad48d1aa` and all 26 manifest entries; no C runtime replay.
    **Deadline evidence correction:** recovered exact tool records `54219509`
    show manual supervision between calls, not independently enforced caps.
    The 240/180/240s ceilings were plans with prelaunch time-fit checks.
    `abortAfterSeconds` and `abortUtc` receipts did not enforce an abort;
    `initial_wait` and read delays were waits, not kill bounds.
    No autonomous timer/process, route-terminating tool timeout or stop-tool
    call supplied deadline enforcement. No timeout/abort path was exercised.
    Actual normal exits, counts, elapsed times 21.8263s/9.9913s/7.0920s and
    recorded physical clearance remain valid.
    CIM observations captured the root and descendants present in snapshots,
    not continuous historical child-birth coverage. Later phase/probe children
    were not necessarily individually recorded. Retain the final zero-Electron/
    scoped-runtime census and known-PID endpoint checks without claiming full
    historical lineage or a global OS-window scan.
    Raw index `7bb5244a` and context `b6b4f899` bind this correction.
    Original A packets and closed combined `123ab058` remain preserved;
    this is a separate register correction, not an amended result or commit.
    These used A's old helper, not the combined C helper. Expected visual
    failure/refusal witnesses are passing negative controls, not interrupted
    routes; all three child probes completed. No screenshot-viewing or
    universal-performance claim follows.
    Search 105/106, exit one, and theme 437/437 ran on A's four-file r3
    candidate over `87863807`, before commit `80d90a75`, with old helper
    `a7b709bb`. The exact search 2px-height red is **DEFERRED, UNFIXED**.
    TOC 43/43 is the later complete run on committed `80d90a75`, also with
    that old helper. None of these are combined `994a9557` runs.
    Bare `80d90a75` toolbar 13/14 plus 0/1 stays partial; its native 0x0 cause
    and the old persistence cause remain unknown. Diagnostic 47/47 is only
    an observation, not a resize fix or retroactive bare-source pass; native
    reads and enriched polls can change timing. Restart 6/6 applies only to
    its successful fixture. Earlier reading 348/348 and panels 66/66 are not
    fresh combined passes. No all-A9, all-28-group or release qualification.
    No C corrected-runtime allocation or automatic retry is authorized.
  - The four render-security module/global failures trace to a stale exact
    Mermaid export inventory and an absent earlier fixture prerequisite.
    Their narrow test-only corrections have Node publication/guard checks,
    not an ordinary Electron pass. The image/note actor at `ff07c5b5` requires
    genuine chooser admission, owner/DOM readiness and confirmed retirement.
    Its pure Node controls passed 69/69 in separate author and parent runs.
    Sol's failed-fixture retention finding and Luna's pending-image finding
    are corrected. Fresh independent Sol/Luna source reviews both found no
    significant issue or disagreement.
    Actual decoding, admission, note auto-save and owner retirement remain
    **NOT RUN**.
    The bounded pre-N11 SEC-12 source correction at `0c4a94e7` preserves real
    expected consent and target-tab retirement. Pure Node controls passed
    120/120, with 6/6
    separate bad-source reproduction/negative checks, in author and C runs.
    The parent temporarily transferred `test/test-visual-utils.js` to C for
    only a synchronous data-only trap endpoint helper and this consumer fix.
    The helper and consumer now use a synchronous terminal snapshot/comparison/
    release; awaited work and effectful callbacks stay outside that boundary.
    Fresh full-unit Sol/Luna reviews both cleared these exact bytes.
    Earlier Sol findings were accepted and corrected; no review disagreement
    remains. Helper ownership returns to A with the final local handoff.
    No native behavior or full ordinary route is qualified by these controls.
    Later raw-IPC actors and downstream-runtime compatibility remain pending;
    do not add a product authority fallback.
    The existing N11 recovery requirement stays **PENDING** for a separate
    actual-Main reload/restore/admission unit. Do not replace it with fail-stop,
    retire its claims or expand into that journey/framework now.
    The bounded ordinary N11 source is committed at `e551ea09`, from
    `636bd756`, after independent full-unit Sol/high and Luna clearance.
    This accepts the test-source port, not an ordinary or native pass.
    In the first round, Sol cleared
    the source; Luna found missing filesystem-probe coverage. C accepted it.
    The recorder now observes synchronous exists/read calls alongside native
    realpath/stat. The author and C separately passed 115/115 targeted Node-only
    controls on that candidate, not on the next corrected source.
    In the second round, Sol found case tracking ended before the awaited
    late-effects check. Luna found getter-unsafe final restoration checks and
    skipped cleanup after partial page setup. C checked and accepted all three.
    The findings differed; neither reviewer cleared that candidate.
    The same author corrected case/drain observation, descriptor-safe checks
    and partial page cleanup. Its retained controls went from 116/25 to 141/0
    with identical script bytes. The extended controls passed 144/144 in
    separate author and C Node-only runs; syntax passed. Protected regions and
    helper stay unchanged. These controls do not qualify Main/native behavior.
    Third-round Sol found that the target-only filesystem verdict rejects
    legitimate source restoration, and that remaining terminal opener/guard
    reads can invoke getters after the snapshot. C accepted both. Existing
    Astra guidance keeps source stat/realpath work in an owner-bound restoration
    phase and makes terminal checks descriptor-only, before any reporting.
    Third-round Luna cleared the old frozen source; Sol did not. C accepted
    Sol's findings and the same author corrected them in a separate candidate.
    Both actual replies and their disagreement stay retained.
    The corrected controls passed 191/191 in separate author and C Node-only
    runs, preserving the prior 144 controls. The genuine same-script red went
    from 168/10 through 176/2 to 178/0; the extended final set passed 191/0.
    Earlier fixture-binding failure and all intermediate records stay retained.
    The author also disclosed an ambiguous hunk briefly hitting SEC-12, then
    restoring it exactly before any check ran. C verified the final protected
    prefix, recovery tail, SEC-13/later and helper against the incoming bytes.
    Fourth-round Sol found that source watcher existence checks are still
    rejected during valid Markdown source restoration. Luna found live opener
    reads and a call after awaited trap readiness in the restoration probe.
    C checked and accepted both distinct findings; neither review cleared
    that candidate. The same author corrected the bounded source and controls.
    C inspected the complete source/control delta and separately replayed
    248/248 Node-only controls with zero exit; syntax passed. The retained
    same-script red 205/38 became 243/0 before the final extension.
    Two old expectations are explicitly corrected: valid source watcher
    existence is not a failure, and the authorized probe bindings must be
    excluded from the old whole-scenario byte check. The original assertion
    bodies and other protected spans remain exact; 189 other prior names stay.
    Initial fake-window and scheduling corrections remain disclosed, not
    credited as source sensitivity. Prior packets and actual replies stay.
    Fifth-round Sol cleared that source. Luna found that page disposal can
    invoke a restored getter after its page observations have been removed.
    C checked and accepted this conditional cleanup-safety gap; it is not a
    demonstrated current product failure. The disagreement and actual replies
    stay retained. The same author changed only page restoration verification
    to use complete descriptors and safe data identity, without calling getters.
    The author and C separately passed 278/278 Node-only controls, with zero
    exit and syntax passed. The same-script red 262/12 became 274/0 before
    the final extension; all prior 248 controls stay unchanged. Initial overly
    specific error-text expectations were corrected before source edits and
    remain disclosed. That packet then entered the sixth full-unit review.
    Sixth-round Sol cleared the complete unit. Luna found that inherited-data
    controls do not independently check the inherited value or its rejection
    when changed. C accepted this coverage gap; the source guard is already
    correct. The same author strengthened only the controls/inventory,
    keeping test source `1dd4f5a6` unchanged. The author and C separately
    passed 280/280 Node-only controls, zero exit and syntax passed. Both
    inherited-data positives now check the resolved original value; one actual
    changed-prototype data case per slot requires explicit cleanup failure
    and independent release. All prior 278 names/purposes remain; strengthened
    bodies are disclosed, not called byte-identical. No old-source red is
    invented for the already-correct source.
    Seventh-round Sol cleared the complete source/register/controls unit.
    Luna's only finding interpreted the inventory's before/after hashes as
    version hashes. The retained generator defines them as the prefix before
    the function and suffix after it. C independently verified both regions
    match across versions; their concatenation matches Luna's calculation.
    The original reply and disagreement remain retained. That synchronous
    reviewer could not receive a follow-up through the tool. A fresh read-only
    Luna adjudication checked the complete unit and cleared it, confirming
    there is no pin inconsistency or remaining blocker. No source/control/
    packet edit or rerun was needed for this clarification.
    C verified the committed checkout-filtered source matches `1dd4f5a6`
    and the exact reviewed source patch matches `2a13071f` with its frozen
    i/w prefixes and ID length. The only source commit file is
    `test/test-render-security.js`; the register transition is separate.
    No product/helper/protected-recovery change is needed or authorized.
    A/B leaves are not part of this N11 source unit; their subsequent local
    integration/register closure remains separate.
    Earlier results, control failures and blocked packets remain intermediate
    evidence, not corrected-source native or recovery qualification.
    Reviewed prefix, held recovery tail, SEC-13/later and the shared helper
    stay protected; caller Markdown stays a string. No helper or product edits.
    Recovery remains **PENDING**; corrected native routes and formal proofs
    remain **NOT RUN**.
    Remaining ordinary-route readiness is not established by the combined
    source identity. Corrected C tabs/popups still need their actual bounded
    native journeys. Security's held recovery and SEC-13/later compatibility
    are still pending; healthy N11 fixtures do not qualify either.
    B's full ordinary tables, Mermaid and syntax routes remain unqualified.
    Their JavaScript timers are not whole-npm deadlines: tables has a module
    240s timer until will-quit; Mermaid starts 180s inside whenReady and clears
    it before finalization; syntax's browser 120s excludes source/fixtures and
    late cleanup. No completed full-route budget is established. Node --source
    does not qualify full Electron syntax or supply its runtime budget; no
    source-only count is claimed. Earlier table-cell focused constituents
    are not a new whole-group pass. Wheel 282/283 and full patch 340/343
    remain red; old bootstrap aborts remain unchanged.
    Any next ordinary run needs the frozen reviewed combined candidate and
    a genuinely enforced execution path plus a fresh finite outside-process
    deadline/custody/cleanup allocation. A new allocation alone does not close
    the enforcement gap. B remains **HOLD**, without allocation, until that
    genuinely enforced path is available; none is built or qualified here.
    No C runtime permission follows from old releases or GUI owner NONE.
  - Significant owned failures get focused fixes and independent Sol/Luna
    review. New minor findings are documented and deferred. Shared-file
    findings go to their owner; C alone writes package/workflow/register files.
  - No new controller, admission framework, unsafe proof runner, dependency
    upgrade, performance campaign or publication from this broad-test stage.
    Formal-proof/R1140 deferrals and failed/incomparable performance remain
    separate, not passing.

- `table-cell-typed-emphasis-0.11.2` - **PUBLISHED; EDIT TEXT FOLLOW-UP PUBLISHED**.
  - User-confirmed scope: typing `**bold**` and `*italic*` formats immediately
    and stays formatted after Update and reopening. Underline, buttons and shortcut
    enablement are out of scope. Keep the popup Ctrl/Command+B/I/U block.
  - Start from published `e24af07f`; `6659ef45` adds only its publication closure.
    Preserve the 0.11.1 CODE, paste, source-ownership and stale-target policies.
  - Retained Astra designed the source-owned typing path. B completed the focused
    source, tests and related documentation. C completed the serialized release
    and actual published-artifact verification.
  - C verified source commit `45d7e53f`, tree `6027a454`, parent `6659ef45`,
    against the frozen handoff, committed patch and supplied file/product pins.
    Integration commit `c28eff3c` preserves C's existing register-only commits
    and Node/strict-audit receipts. Fresh independent Sol/Luna integration
    reviews found no significant blocker or disagreement.
    C is now the sole version/lock/build/ref, register and release-note writer.
    B's source stays frozen. The user confirmed typing-only scope and explicitly
    excluded underline. Do not claim an underline fix or enable popup shortcuts.
  - Package and lock versions are 0.11.2; dependencies and scripts are unchanged.
    Fresh independent Sol/Luna metadata reviews found no significant issue or
    disagreement. Source packaging passed 433 checks with two pre-build skips.
  - Build-only preparation run [40509968147](https://github.com/lostinsea/markaloo/actions/runs/40509968147)
    passed on frozen `003c4163`, tree `501ccde4`: source 55/55, input 2124/2124,
    remaining UI 522/522, editor-scroll 260/260 and strict packaging 445 passed,
    zero failed, zero skipped. All three platform builds and artifact checks passed.
  - C advanced main normally to that exact source and created annotated
    `v0.11.2` without moving any existing tag. Automatic tag run
    [40511602300](https://github.com/lostinsea/markaloo/actions/runs/40511602300)
    passed at attempt 1 on the same source, including the same focused counts,
    strict zero-skip checks, all platform builds, attestation and publication.
  - [Published 0.11.2](https://github.com/lostinsea/markaloo/releases/tag/v0.11.2)
    is the latest release, not a draft or prerelease. Its reviewed notes are
    published. All nine actual downloads match API and tag-build SHA256 digests;
    all three updater manifests match exact payload filenames, sizes and SHA512.
    Cryptographic provenance for all five binaries binds to this exact tag,
    source, workflow and run attempt. This is not OS code signing.
  - The actual published Windows ASAR matches the qualified preparation.
    Packaged source, assets, vendor/fonts, notices, license, production
    dependencies and canonical feed match; package/executable versions are
    0.11.2. Both actual tag-run emphasis captures were opened and viewed.
    No packaged binary or installer was executed; the user's app is untouched.
  - Shipping-parser-confirmed typing creates captured emphasis owners. Retained
    source atoms and enclosing owners survive one validated native replacement.
    Context-aware delimiter repair keeps the intended nesting without HTML
    promotion. New literal text is not general Markdown or HTML authority.
  - Unchanged 0.11.1 reproduced the new basic regressions: 39/51 passed.
    Combined r6 passed source 55/55, fresh input 2124/2124, remaining 514/514
    and document-editor 60/60. Both new emphasis captures were actually viewed.
    Node packaging passed 433 checks with two expected pre-build ASAR skips.
  - R6 Luna found no significant issue. Sol found a modeled zero-width-owner
    risk; bounded native input confirmed image loss at opening and closing
    delimiter boundaries, including after Update (r7: 102/106).
    Conversion now requires every consumed captured semantic owner to appear
    exactly once in the independently built body. Focused r8 passed 106/106.
    Final r9 passed source 55/55, fresh input 2124/2124, remaining 522/522
    and document-editor 60/60, with complete/disjoint UI groups and clean teardown.
    Node packaging passed 433 checks with two pre-build ASAR skips. Final emphasis
    captures were viewed. Read-only anchors resolve; that is not mutation proof.
    Fresh independent Sol/Luna reviews found no significant blocker in the same
    frozen candidate. Both agree on the source handoff. Sol reported the minor
    modeled refusal below; Luna reported no significant issue.
  - **Deferred minor, modeled only:** wrapping an entire existing italic owner
    in new bold can refuse conversion instead of finding another delimiter
    family. A bounded Node probe confirmed refusal before native replacement;
    no native reproduction was performed. Existing text/formatting is preserved.
    Record it for later work, not another implementation/review cycle now.
  - Expanded input exposed lost enclosing formatting during native subrange
    insertion. Whole-cell native replacement now retains that ancestry.
    A protected-content fixture was corrected to put both delimiter runs outside
    authored HTML; its earlier closing run actually entered the HTML owner.
  - Natural baseline reds are functional evidence, not individual mutation proof.
    Formal individual proofs are **NOT RUN; USER-DEFERRED FOR 0.11.2**;
    no new formal records were added. The user explicitly selected
    "Defer separate formal proofs for 0.11.2 (Recommended)" after being told the
    old helper is unsafe. This is a separate release-specific decision, not an
    inferred 0.11.1 waiver or a proof-pass claim. The unsafe helper stays held.
    Existing focused tests and independent reviews remain required.
  - The seven initial B ordinary routes on exact `e24af07f` failed at Electron
    bootstrap before GUI assertions. Those raw results remain preserved.
    A merged-output pipeline subsequently ran the existing document-editor
    route 60/60 without dependency changes; the original failure cause is not
    established. Do not relabel the initial seven routes as passing.
  - Edit Text formatting and verified 0.11.3 publication now come next.
    Broader A/B/C testing stays parked until that release is verified.
    Record and defer new minor findings; significant failures remain explicit.

- `table-cell-markdown-0.11.1` - **PUBLISHED; BROAD TESTING PENDING**.
  - Start from `8741c7a7`; keep `v0.11.0` unchanged.
  - Real cell typing must not add browser/editor HTML wrappers to Markdown.
    Backtick inline code must format immediately inside the cell while typing,
    then remain valid Markdown after Update and reopening.
  - Live formatting must preserve caret placement, composition and native cell
    Undo. Update-only interpretation is not the accepted behavior.
  - Edit table uses the actual right-click location in either pane, without
    requiring or manufacturing a selection. Selected rows still require a real
    nonempty selection. Both commands retain owner and stale-target guards.
  - Edit selected rows needs the same leading-icon treatment as adjacent menu
    entries. Preserve unrelated selections when opening and cancelling.
  - Preserve authored formatting, escapes, non-target bytes, guarded Update,
    Cancel and document Undo. Do not strip tags indiscriminately.
  - Astra owns the input/rendering/serialization investigation; Sol owns the
    fix, real-input regressions and focused qualification. Fresh Sol/Luna
    reviews must cover the complete correction and any material revisions.
  - B handed off reviewed commit `f135e3bc`, based on `8741c7a7`. C imported
    that exact commit and verified every handoff file hash.
  - C now owns package/lock/test scripts, this register, release notes and the
    single release-ref writer role. B no longer writes these files or refs.
    Published `v0.11.0` is immutable; its installed app stays untouched.
  - Package and lock versions are 0.11.1; dependencies are unchanged.
    Fresh independent Sol/Luna metadata reviews found no issue. Node packaging
    passed 433 checks with no failures and two expected pre-build ASAR skips.
  - Build-only preparation run [40437165469](https://github.com/lostinsea/markaloo/actions/runs/40437165469)
    passed on frozen candidate `e24af07f`: source 55/55, input 2124/2124,
    remaining UI 429/429, editor-scroll 260/260 and strict packaging 445 passed,
    zero failed, zero skipped. All three platform builds and uploads passed.
  - The actual Windows payload reports 0.11.1. Packaged source, vendor/font,
    notices and license bytes match the candidate; the canonical update feed
    and Setup size/SHA512 match. No binary was launched or installed.
  - C advanced main normally to `e24af07f` and created annotated `v0.11.1`
    on that same candidate. No published tag was moved.
    Tag-triggered run [40438011754](https://github.com/lostinsea/markaloo/actions/runs/40438011754)
    passed on that exact source: source 55/55, input 2124/2124, remaining UI
    429/429, editor-scroll 260/260 and strict packaging 445 passed, zero failed,
    zero skipped. All platform builds, attestation and publication passed.
  - [Published 0.11.1](https://github.com/lostinsea/markaloo/releases/tag/v0.11.1)
    is the latest release, not a draft or prerelease. Its reviewed release notes
    are published. All nine actual downloads match API and tag-build SHA256
    digests; all three updater manifests match payload sizes and SHA512.
    Cryptographic provenance for all five binaries binds to this exact tag,
    source, workflow and run attempt. This is not OS code signing.
  - The actual published Windows ASAR is identical to the qualified preparation
    payload. Its source, vendor/font, notices and canonical feed match; package
    and executable versions are 0.11.1. No binary was launched or installed.
    The user's installed 0.11.0 app remains untouched.
  - The existing preparation and tag workflows retain the focused table and
    editor-scroll checks, all platform builds and strict zero-skip ASAR checks.
    Tag publication also requires attestation. Verify actual new published
    assets, updater checksums, source and provenance before closing release work.
  - New minor findings are documented and deferred under the user's release
    direction. Significant content, build or publication failures stay explicit.
    Broader ordinary testing follows the current workset sequence above.
  - The unchanged 0.11.0 product reproduced both reports through trusted cell
    input: ordinary DOM text gained a generated source span, and typed
    backticks stayed literal. The official red run retained every prior check.
  - An earlier official table run passed 54 source and 967 UI checks
    (`tmp\table-input-0111-official-r9`). It covers real typing, live code,
    native Undo/Redo, composition, source fidelity and native click identity.
    The directly related document-editor suite passed 60 checks.
  - Two unchanged editor-scroll runs reached 259/260: native wheel chaining
    at the nested bottom did not move either pane. The committed 8741 baseline
    reproduced the identical failure and pane positions. This existing local
    result is not a passing scroll result or a waived failure.
  - Early independent Sol/Luna findings were corrected. Both identified source
    fidelity concerns; Sol also found loaded-opener, URL, comment and click-edge
    cases. The next fresh pair found nested bracket offsets, changed emoji
    atoms, unmatched loaded delimiters and ordinary punctuation spelling.
    Those findings reproduced through real input and are corrected.
    The next Sol review found cross-boundary URL/emoji activation and reset
    listeners nested inside composition-end; Luna found no new blocker.
    Both new cases reproduced through native input and are corrected in the
    current official run. The following Sol review found entity-deletion joins
    across captured fragments and retained literal entities changed during live
    code conversion; Luna found no new blocker. Native input reproduced both
    classes (398/411, exit 1). Adjacent literal runs now share source-atom and
    edit-boundary metadata; live code keeps those atoms before parsing.
    Native input passed 469 checks, including entity-gap joins, mixed alias
    provenance, native cell Undo/Redo, reopening and authored HTML boundaries.
    One added backtick-padding fixture was corrected to use valid delimiters;
    its earlier failure is not evidence of a product defect.
    The next complete Sol review found a bracket-link activation after deleting
    a space; Luna found no new blocker. Native input reproduced the link class
    (487/493, exit 1), then a wider inline-token/semantic-neighbor matrix
    (553/571, exit 1). Whole-cell source ownership replaces per-text-run repair;
    affected reference links now normalize to self-contained Markdown, not
    generated HTML. Native input passed 681 checks. Edited Markdown emphasis
    stays Markdown; adjacent unstyled same-format spans normalize without
    changing their content or formatting. The official pair and related suite
    passed on these product bytes. Fresh Luna found no significant issue; fresh
    Sol found lost nested edit seams inside emphasis and an overlarge atomic
    link-label fragment that loses an untouched bracket escape. Native input
    reproduced both classes (736/747, exit 1). One added adjacency expectation
    was too strict: its original Markdown already preserved the intended
    formatting and needed no merge. It is now an exact-source control, with a
    separate real merge-created activation case.
    Nested ownership now retains literal child ranges through Markdown wrappers;
    escaped label brackets remain individual source atoms. Normalization checks
    complete adjacent formatting groups before examining their new joins in the
    actual parser context. Native input passed 765/765 on these corrected bytes.
    The next official pair passed 54 source and 1051 UI checks, and the related
    suite passed 60. An exact-width native restoration check first failed twice
    on a one-pixel fractional-DPI round trip. Only restoration now permits that
    bounded rounding; measured viewport widths and emulated references remain
    exact. The failed attempts are retained, not treated as passing.
    Fresh Luna found no blocker; fresh Sol found two further valid-edit gaps:
    whitespace at Markdown formatting edges, and ambiguous repeated label
    brackets with different escape ownership. Native input reproduced these
    classes (895/927, exit 1), including nested and native Undo/Redo controls.
    Captured bracket escapes now have distinct private atom identity. The writer
    encodes character-exact formatting-edge whitespace and orphaned literal
    label brackets without changing protected escapes or authored attributes.
    Native input passed 1011/1011. Additional cross-atom replacement controls
    passed except one overstrict expected spelling; the actual clean Markdown
    was already valid and retained the ordinary surviving bracket. That expected
    spelling is corrected.
    Both round-8 reviewers confirmed browser-created semantic aliases leaking
    into Markdown after full-text replacement. Sol also found invalid underscore
    joins; Luna found empty-text preview ranges opening selected-row editing.
    Real input reproduced the alias/underscore cases (1128/1138), including lost
    ownership on unattributed authored tags. The actual captured menu reproduced
    empty-text table/row acceptance (54/56). These are functional reds, not
    individual mutation proofs.
    A bounded native replacement now retains the actual pre-edit formatting
    owner's source identity, rather than guessing whether a later B/I/STRIKE was
    authored. Original authored tags and Markdown stay distinct. Invalid edited
    underscore joins normalize to asterisks; valid original spelling stays exact.
    Selected rows require meaningful selected text, including parent-boundary
    table/row ranges. The expanded native matrix passed 1319 checks, including
    exact cell Undo/Redo, nested formatting, native Select All and element-boundary
    selections. The final official run passed 54 source and 1639 UI checks,
    including repeated replacements. The directly related suite passed 60 on
    these product bytes, without changing its test. Product/suite/package pins
    match, owned table processes are gone, and all actual captures were viewed.
    Fresh complete round-9 reviews found three remaining cases. Sol found
    punctuation-edge delimiter joins and whitespace-only Markdown selections;
    Luna found native Ctrl+B/I emitting generated HTML. Actual trusted input
    reproduced all six input cases (1375/1381), and the actual menu reproduced
    whitespace-only selected rows (60/61). These are functional reds, not
    individual mutation proofs. The previous official pass remains bound to
    its recorded source; it does not close these findings.
    The bounded correction uses the shipping parser's Unicode punctuation
    rule and encodes only the neighboring ordinary literal code point after
    delimiter normalization. Actual input now passes all punctuation cases,
    including supplementary-letter neighbors. The source meaningful-selection
    guard passes the actual menu matrix (61/61). The input run is still red
    (1405/1407): real Ctrl+B/I still produces generated HTML. It is not a
    candidate pass.
    Retained Astra traced the shared rule: exact retained source intervals and
    authored scopes own source reuse, not a surviving or duplicated DOM ID.
    Native arbitrary formatting still lacks equivalent operation-to-source
    reconciliation across authored boundaries and coalesced Undo groups.
    Partial/collapsed formatting, IME and cross-boundary paste would need that
    wider native-format ownership path. It is not part of this release.
  - **User-approved 0.11.1 limitation:** block Ctrl+B/I/U and Command+B/I/U in
    editable table-popup cells before Chromium changes their DOM. Show a clear
    popup message. Keep loaded/authored rich content, immediate backtick code,
    normal typing/paste and cell Undo/Redo. Do not change document-editor or
    app-wide shortcuts, classify unowned tags as Markdown, or build the larger
    native-format reconciliation stage. C must include this limitation in the
    release notes.
    The user-approved shortcut block now passes 1457 actual native input
    checks, including Control and Command variants, loaded/authored formatting,
    selection/caret cases, ordinary typing and one-step cell Undo/Redo.
    The preceding attempt reached 1447/1457 because its keyboard observer read
    defaultPrevented before ancestor dispatch finished; DOM mutation was already
    blocked. Its receipt remains failed, not a product red or qualification pass.
    Final exact-source official-r14 passed 54 source and 1753 UI checks; the
    unchanged directly related document-editor suite passed 60. All product,
    suite and package pins match. Owned test processes are gone, teardown has no
    errors, and every actual capture was opened and viewed.
    Complete round-10 Sol found nested delimiter-run boundaries that the
    per-frame lookup missed. Actual input reproduced six same/mixed nesting
    cases (1481/1487); the nested strike control passed. Retained Astra traced
    owned boundary clusters, keeping different delimiter families separate.
    B is correcting this shared edge discovery and adding native history,
    Unicode, protected-atom and authored/CODE barrier controls.
    Luna's initial shortcut-isolation finding was withdrawn after verifying
    that the identical popup isolation exists in the immutable 8741 baseline.
    No app-wide shortcut behavior was changed. The historical qualification
    remains bound to r10 bytes; it does not close the new nested cases.
    Owned boundary clusters now expose the affected external literal without
    crossing source atoms or semantic barriers. Fully wrapped nests retain
    delimiter families and lengths so normalization cannot reverse EM/STRONG
    ownership. Shipping Unicode rules select bounded punctuation/intraword
    repair sites; the shipping parser still validates the full result.
    The expanded actual native matrix passed 1709 checks, including both
    nesting orders, same/mixed families, Unicode, protected atoms, authored/CODE
    barriers, partial-body controls, exact native Undo/Redo and reopening.
    The preceding 1619/1620 run remains failed: its mixed opening case exposed
    the nesting-order change and led to this shared preservation rule.
    Final exact-source official-r15 passed 54 source and 2005 UI checks; the
    unchanged directly related document-editor suite passed 60. All product,
    suite and package pins match; owned test processes are gone and teardown
    has no errors. Every actual capture was opened and viewed. Fresh complete
    Sol/Luna reviews completed on these corrected bytes. Luna found no new
    issue; Sol found a representable Markdown sibling join that Update refused:
    deleting the separator in `*x!* **y**` or `**x!** *y*`. Actual native input
    reproduced both (1721/1723); exact native Undo/Redo still passed.
    Retained Astra traced a bounded family-choice plan for touching sibling
    owners after existing merges. Fixed nests keep their actual emitted marker
    runs; strike markers and authored/protected barriers stay fixed. The writer
    tries two independent orientations with mapped repair and full validation,
    not a per-cell combination search. This is not a universal representation
    claim. Final qualification and fresh complete reviews must follow.
    The first expanded run reached 1936/1937: one new mixed-nest control
    expected a rewrite even though its original spelling already retained the
    exact semantic structure. That expectation is corrected; the failed
    receipt is retained, not a product red or a passing run.
    The corrected standalone input run passed 1937 checks. Official-r16 then
    passed 54 source checks but stopped at 2134/2136 UI checks: accumulated
    fixture owners reached Main's intentional 256-owner safety limit.
    That run is failed/incomplete, not a product baseline failure or a pass.
    Keep the cap and owner fences unchanged. The existing UI dispatcher now
    runs input and remaining scenarios in separate fresh Electron processes.
    Each process retains bootstrap, safety and teardown checks; receipts name
    expected/executed groups and record fixture count and maximum live tabs.
    Source checks require complete, disjoint partition coverage. Runtime
    checks require every assigned group; both process exits must succeed.
    Parent temporarily assigned B only the two table test-script entries.
    The normal entry runs source checks first, then both UI processes with
    failure propagation. C retains all other package/lock/version/release work.
    Complete round-12 reviews found two distinct cases. Sol found retained
    entity/escaped backslashes being mistaken for source escapes before a live
    code opener. Luna found a selected empty Markdown row admitted from its
    pipe syntax without any selected cell text. Native input reproduced the
    opener cases (1989/2005); the focused click run reproduced the row case
    (63/64). These are actual failed runs, not qualification passes.
    Both live-opener checks now use the same intact source pieces and source
    backslash parity. Virtual typing preserves DOM caret boundaries; protected
    atoms are not sliced. Encoded or genuinely escaped ticks stay literal.
    Selected rows require nonblank selected text inside an actual cell span.
    The official source-plus-partition path and fresh complete Sol/Luna reviews
    must qualify the combined product, tests and two package-script entries.
    Official-r18 passed 55 source, 2030 input and 311 remaining UI checks in
    separate evidence directories. The related document-editor suite passed 60.
    Source/suite/package pins and exact complete/disjoint group receipts match;
    owned UI processes are gone and teardown is clean. All 16 actual UI/related
    captures were opened and viewed. Maximum observed tabs after fixture
    admission were 240 and 46; the production owner cap is unchanged.
    Packaging initially reached 432 passed/one failed because its exact feature
    route still expected the old single-process command. The coupled oracle now
    follows source and UI subroutes, pins both partition commands, and rejects
    omitted or duplicated routes. Packaging source then passed 433 checks.
    Its two built-ASAR checks remain skipped; this is not package verification.
    Complete round-13 Sol found that a displayed literal tick could hide its
    adjacent valid opener when runs were grouped before source eligibility.
    Native input reproduced both encoded/escaped-prefix cases (2040/2048).
    Luna independently found the packaging-route mismatch described above.
    Retained Astra confirmed one shared eligible-run view for typing and token
    detection. It reads intact source units once, carries source backslash
    parity across transparent pieces and keeps semantic/protected barriers.
    A position-aligned parser-only view masks retained literalized body ticks,
    never ordinary/new ticks. Explicit ownership records identify each mask.
    Original DOM/body text, not the parser projection, supplies CODE and source.
    Official-r19 passed 55 source, 2111 input and 311 remaining UI checks.
    The unchanged related document-editor suite passed 60; packaging source
    passed 433 with two built-ASAR checks skipped, not passing.
    Exact product/suite/package pins match; separate partition receipts cover
    every assigned group once. Owned test processes are gone and teardown is
    clean. All 16 actual UI/related captures were opened and viewed.
    Maximum observed tabs after fixture admission were 247 and 46; the
    production cap and owner fences remain unchanged.
    The complete ten-file candidate, including both package-script entries,
    dispatcher coverage receipts and packaging-route oracle, is with fresh
    independent Sol/Luna reviewers. The r18 results remain historical;
    review closure and the combined source commit are still pending.
    Both complete round-14 reviewers independently found the same CODE path:
    pasted line breaks can add BR children to Markdown-owned CODE, making
    codeSources refuse that structure before generic HTML emits a new CODE
    wrapper. This is outside the two approved CODE exceptions.
    Retained Astra confirmed the serializer must close this dispatch path,
    including unexpected attributes. The actual popup paste handler reproduced
    the defect (41/42): from source `ab`, paste LEFT/newline/RIGHT at a|b.
    A ClipboardEvent reaches the real handler and produces trusted native input;
    CODE then contains `aLEFT`, BR and `RIGHTb`. Update adopts a generated CODE
    wrapper. This does not claim an OS-clipboard operation or mutation proof.
    Both reviewers agree; neither reported a separate significant issue.
    Parent has the explicit policy choice: normalize line endings to spaces
    immediately inside Markdown-owned CODE, or accept separate code spans around
    a cell BR. Do not silently flatten text at Update or expand the HTML exception.
    Ordinary-cell multiline paste and authored CODE must remain unchanged.
    The source dispatcher must distinguish authored CODE and the two explicit
    exceptions from unsupported CODE structures; sourceless canonical comparison
    is not permission to emit source. A null Markdown result alone is not an
    exception, including an empty CODE body.
    Sol implemented the closed source-authority CODE branch and explicit
    representation reasons. Source commands require captured provenance;
    sourceless comparison can still describe authored CODE with BR.
    Live-generated exceptions retain generated ownership within that popup.
    After Update, approved HTML is part of the actual document source; reopening
    captures its exact source HTML, not unrecoverable historical metadata.
    Safety qualification passed 55 source and 2111 input checks. The first
    remaining-partition attempt stopped on a wrapped-row context-menu timeout
    (131/132); retain it as failed/incomplete, not a passing combined run.
    An independent fresh remaining partition passed 337 checks.
    The focused keyboard path passed 64 checks, including explicit refusal
    reasons, missing source authority, generated-exception ownership, ordinary
    single-line code paste, authored multiline/empty-line paste, native content
    deletion, exact Undo/Redo and Update/reopen. The related editor passed 60;
    packaging source passed 433 with two built-ASAR checks still skipped.
    The test matrix expanded between attempts, so these results are separate
    functional receipts, not one exact-source final combined qualification.
    Both retained reviewers found no significant issue in the bounded safety
    correction. Luna initially queried ownership after Update/reopen, then
    withdrew it: already-committed HTML is current source authority, and
    guessing its history would conflict with preserving identical authored HTML.
    A real create/Update/reopen/edit control now covers that boundary.
    Its first expanded input run reached 2116/2117: the new setup assertion read
    a nonexistent combined raw field on an HTML capture, which instead owns
    separate opening/closing source. Actual paste, exact native Undo/Redo and
    Update checks passed. The assertion now checks those real fields and exact
    serialized source. Retain the failed attempt; it is not a product red.
    The corrected official safety run passed 55 source, 2117 input and 339
    remaining checks on one test revision (`code-authority-r17`).
    Exact product/suite/package pins match; separate processes cover every
    group once, teardown is clean and owned test processes are gone.
    Maximum observed tabs after fixture admission were 247 and 49; the cap is
    unchanged. All 12 actual captures were opened and viewed.
    The prior related-editor 60-check receipt still matches current product
    pins; it was not rerun or spliced into this official command.
    A fresh complete pair must follow the supported-paste policy implementation.
    This refusal does not finish that behavior; the user's choice is pending.
    The r19 qualification remains bound to its source, not review closure.
    The user has now chosen immediate line-break-to-space normalization for
    paste wholly inside Markdown-owned CODE. Replace each CRLF, CR or LF with
    one space before a single native insertion; do not trim blank-line spaces
    or flatten later at Update. Ordinary-cell paste and captured/current-source
    HTML CODE retain line breaks. Popup-generated CODE keeps its Markdown
    ownership until Update, including the two approved representation exceptions.
    The pending user-choice blocker is resolved.
    Fresh complete round-18 Sol found no new issue. Luna found authored
    data-folia-cell-part colliding with the fixed capture attribute. The actual
    input route reproduced refusal (2100/2102, then controlled termination);
    this is functional evidence, not mutation proof.
    Retained Astra traced a capture-context repair across source markers,
    generated CODE and native history. Private attribute names now avoid authored
    source and are shared when live CODE joins that capture. Authored attributes
    are not overwritten or reclassified as private metadata.
    The user-directed paste policy and this correction are in focused
    qualification. Fresh complete independent reviews must follow these bytes.
    Targeted native keyboard/paste checks passed 130. The first expanded
    official attempt reached 55 source and 2123/2124 input checks: one new
    assertion incorrectly required every duplicated metadata ID to refuse.
    Repeating an intact captured fragment can preserve its exact source and
    meaning; private ID duplication alone is not source authority.
    That control now requires exact duplicated source, while unknown IDs
    still refuse. Retain the failed attempt; it is not a product red.
    Final combined r21 passed 55 source, 2124 input and 427 remaining checks;
    the related editor passed 60 and packaging source passed 433 with two
    built-ASAR checks skipped, not passing. All commands exited successfully.
    Product/suite/package pins match; separate processes cover every group once.
    Owned test processes are gone, teardown is clean and all 16 actual UI and
    related captures were opened and viewed. Maximum observed tabs after fixture
    admission were 247 and 58; the production cap is unchanged.
    These exact product and test bytes now go to fresh complete independent
    Sol/Luna review, including the scripts, dispatcher and packaging oracle.
    Sol found no significant issue in the complete candidate. Luna found that
    valid whole-cell provenance still allowed an uncaptured CODE node to gain
    Markdown authority from its tag. This is a static finding; a focused
    source-boundary control now checks that exact missing-owner case.
    Controlled runtime probes reproduced the missing owner (154/155), then
    wrong-kind Markdown and HTML carriers (154/156). These are direct
    production source-boundary probes, not claimed native-user ingress or
    individual mutation proofs. Retained Astra confirmed the shared fix:
    check CODE ownership before every raw/semantic source fast path, allowing
    captured Markdown codespans, captured HTML CODE and popup-generated CODE.
    The correction does not change sourceless comparison or supported owners.
    The r21 pass remains tied to its source, not final review closure.
    The corrected combined r24 passed 55 source, 2124 input and 429 remaining
    checks, including both new refusal controls. The related editor passed 60;
    packaging source passed 433 with two built-ASAR checks skipped, not passing.
    All 16 actual captures were opened and viewed. These corrected bytes now
    return to fresh complete independent Sol/Luna review.
    Both fresh complete r24 reviews found no significant issue. No remaining
    reviewer disagreement or new actionable finding was reported.
    Source review is complete; C owns the next version/build/package/publication
    steps. The two built-ASAR skips are not package-readiness approval.
    The user now directs new minor or low-impact modeled edge cases to be
    documented and deferred, not another fix/review loop. Significant content
    loss, core feature failure and release/build failures still need reporting.
    Resume the broader test plan only after verified 0.11.1 publication.
    Approved paste/CODE/shortcut policies and the formal-proof deferral remain.
    C still owns version/lock/build/release after the combined source handoff.
    Packaging source checks first reached 431 passed and one failed because
    the UI consumer oracle recognized thrown errors but missed direct
    translated popup-error delivery. The bounded oracle correction also
    rejects bare, unrelated and commented error constructors, and detects
    removal of the real shortcut-message consumer. The rerun passed 433 source
    checks. Both built-ASAR checks remain skipped, not passing; C still owns
    package/build readiness. No product bytes changed for this oracle repair.
    The preceding official attempt stopped on a fixture's
    STRONG-only lookup after native B generation; it is incomplete, not passing.
    The preceding related run reached 59/60 on tab scroll retention; keep that
    failed receipt separately from both the final pass and established wheel
    baseline. Do not relabel it as a reproduced baseline failure.
  - **User-approved narrow CODE exception:** ordinary text and normal code stay
    clean Markdown. Only literal emoji-name and backslash-before-pipe cases
    that cannot preserve their displayed text with the current renderer may use
    a semantic `<code>` tag. No generic span wrappers or general semantic HTML
    fallback are allowed. Strong/em/del and links stay Markdown; authored HTML
    stays exact. The user chose this bounded exception after the representation
    limits and wider shared-parser risks were explained. Do not introduce the
    materially wider code-aware emoji/source-collector stage for 0.11.1.
  - The existing performance route failed its baseline source-preservation
    oracle before producing comparable samples. Preserve it as failed and
    incomparable; the parent explicitly deferred further performance work.
    No performance pass or speedup is claimed.
  - Broad ordinary testing has resumed on published 0.11.1; see the current
    post-release test entry. R1140 remains deferred. The reviewed 0.11.1
    candidate and publication are complete. The unsafe shared
    mutation runner has not been used; the original-product and review-case
    red runs are retained. The read-only anchor check resolves without changing
    the tree; it is not a mutation proof.
  - **User-approved 0.11.1 deferral:** new formal revert records and individual
    mutation proofs are deferred for this release only. The user chose this
    after the repository rule, unsafe helper risk and natural red/green limits
    were explained. Do not repair or run the unsafe shared mutation helper.
    Natural source-pinned red/green receipts remain functional evidence, not
    individual mutation proof. No skip or read-only anchor result closes that
    proof gate. Focused exact-source qualification, fresh complete Sol/Luna
    reviews and normal build readiness remain required.

- `direct-0.11.0-test-candidate` - **PUBLISHED AND VERIFIED**.
  - Release: https://github.com/lostinsea/markaloo/releases/tag/v0.11.0
  - Immutable source: `8741c7a714c5eedd43afd0c1f60089594fee9e97`;
    tree `ef312ca2292368b8d59cf528026350de88c30aa5`.
  - Tag run `40372408529`, attempt 1, passed all platform builds, attestation
    and publication. C verified all published assets and updater metadata,
    cryptographic binary provenance and the tested/installed ASAR match.
  - Focused hosted checks passed: 47 table-source, 261 table-UI and 260
    editor-scroll checks; strict Windows ASAR checks passed without skips.
  - Full ordinary tests and R1140 remain deferred, not passing. Combined
    performance is unmeasured; no general speedup claim is made.
  - Broad test repair has resumed after verified 0.11.1 publication.
    Older evidence retains its original source binding; do not overwrite it.

- `visual-table-cell-editing` - **FOCUSED RUN ACCEPTED; RELEASE PREPARATION**.
  - Isolated branch: `users/vinma-microsoft/visual-table-editing`, based on
    `5c659f629b4f990b8351c8783cf72cec1676698c`. No integration or publication.
  - Edit mode offers Edit table and Edit selected rows in both the rendered
    preview and Markdown editor. The new popup edits rendered cells, not source.
  - A Markdown selection may include surrounding prose. Resolve exactly one
    actual table; replace only changed cell spans. Preserve all non-table text,
    unselected rows, original cell spelling and line endings.
  - No selection, multiple tables, unsafe mappings and unsupported structures
    produce an error. Update is one guarded, undoable document operation, not
    a disk Save. Cancel does not mutate the document.
  - The accepted full run is 47 source and 245 UI checks with viewed captures.
    No concrete table-feature blocker is known from that run and its reviews.
    Remaining ordinary/performance work is not silently marked passing.
  - The older run and review notes below preserve their historical scope.
  - Astra completed the source-backed design. Independent Sol/Luna evaluated
    the design; history semantics, exact newline Undo, concrete preview
    provenance and dialog command isolation informed implementation.
  - Latest Sol/high owns product, behavioral tests, screenshots and proof code.
    An unvalidated test draft was handed off without concurrent writers.
    Runtime qualification and
    final independent reviews are pending; syntax checks are not completion.
  - R1116-R1125 are reserved exclusively for this feature; allocate only the
    records needed and report each executed outcome. Preserve R1115.
    R1136-R1145 are also confirmed feature-only; R1126-R1135 are release-owned.
  - Mirror retention and the 400 ms preview delay remain unchanged.
  - Locked dependencies and local Electron 43.4.1 are restored. The current
    source route passes 38/38; packaging source checks pass 432/432 with both
    built-ASAR checks skipped because no package was built.
  - R1's single authorized UI invocation reached Main bootstrap, then its
    180-second watchdog exited before any UI scenario. No screenshots were
    produced. Exact-source receipts and zero-owned-process cleanup are retained
    in `tmp\table-cells-r1`. Its host slot is released.
  - R2 reached visible Main and both guard acknowledgements, then failed closed
    because the actual document had no executed prompt guard. It completed no
    UI scenario. Source-bound receipts and zero-owned-process cleanup remain
    in `tmp\table-cells-r2`; its host slot is released.
  - CDP registration now runs immediately in existing contexts as well as
    future documents. Duplicate installation accepts only the matching frozen
    guard and three functions; conflicts fail closed. Entry/completion and
    registration diagnostics preserve the actual document identity.
    R3 confirmed actual guard execution and Main readiness.
  - R3 is an **unassisted failed run**, not feature qualification: UI 44/52.
    Nested-context Update left its owner dirty; the next fixture clicked Open
    and reached the embedded HTML discard confirmation before its chooser.
    The user did not press either button. Native and separate-window guards
    did not cover this dialog; the final native-only assertion was insufficient.
    Receipts, viewed capture findings and zero-owned-process cleanup remain in
    `tmp\table-cells-r3`. Its host slot is released.
  - Runtime permission now has a two-stage safety gate. Source repairs add
    before-show HTML-dialog refusal, a one-use allowance for the exact feature
    modal, clean-tab fixture admission without discarding the dirty owner, and
    fail-fast scenario setup. Plain-Node checks exercise the guard script; they
    do not prove Chromium behavior. Sol accepted the repair; Luna found a
    missing dirty-owner preservation check. That check now verifies exact
    source, retained history, owner, dirty state and unchanged disk after
    admission. Fresh independent Sol/Luna accept the corrected source.
    The actual-Chromium dirty-Open negative probe is proven: the exact themed
    confirmation was refused before its original presentation, with zero
    original calls and both open/modal state false. Expected fatal exit 1,
    private profile, unconsumed chooser, unchanged source and zero owned
    processes are recorded in `tmp\table-cells-dirty-open-negative-r1`.
    This proves the safety refusal, not feature behavior.
    One complete same-suite attempt is now conditionally authorized.
    Each stage needs a current non-overlapping release-owner slot; changing
    the guard or admission source invalidates the probe. No feature proof,
    performance or build campaign is authorized.
  - The viewed R3 grid exposed transparent surfaces and lost native centering.
    Correct theme tokens and automatic margins replace the invalid CSS.
    R4 passed actual light/dark surface and centering checks; all four captures
    were viewed. Button-transition readiness and Cancel contrast still need
    settled-state evidence. The update capture contains a prior intentional
    provenance-error notification and is not a clean-success deliverable.
  - R4 is partial and failed: UI 162/167, source 38/38. No unexpected prompt,
    no source changes, zero owned processes and no forced cleanup.
    Reload, Save and freeze actors use incorrect interception/identity APIs.
    In particular, the Save observer's wrong channel makes its earlier
    no-implicit-Save count assertions unqualified. Correct the Main observer
    and prove it alive with an explicit owned Save before relying on absence.
    Freeze/reload/keyboard/many-row completion remains pending.
  - Sol/high handed off the actor/readiness correction: qualified Main Reload
    capture, a real Save observer and positive control, correlated results,
    freeze identity/acknowledgement and fail-fast setup before Update.
    Capture readiness waits for settled button colors and the known expected
    notification to expire. These corrections have no new UI result yet.
    The renderer guard, dirty-fixture admission and negative probe match the
    executed source byte for byte. Fresh independent Sol/Luna preflight is
    reviewing the correction and the combined launch-safety inputs.
    Sol identified a missing owner check around held Save-result delivery;
    Luna did not report that actor defect. Parent Sol validated and corrected
    it: delivery and settlement must retain the original fixture's session,
    document identity, source and history before Update can be attempted.
    Both Save cases also validate that same owner immediately before Update
    and use the validated state as the comparison baseline. Fresh independent
    Sol/Luna accept the corrected source for the narrow negative-probe gate.
    No new runtime result is implied.
  - Completed shared pre-wipe safety was imported from the verified minimal
    release patch. Both helper files match the reviewed release bytes; the
    local Node profile suite passes 72/72. Only release record R1130 was added
    to the proof file; feature records remain intact.
    This changed launch-safety inputs, so fresh independent preflight and a
    new actual dirty-Open negative gate were required.
    That new gate passed on the corrected source: refusal before original
    presentation, zero original calls, open/modal both false, expected exit 1,
    unchanged source and zero owned processes without forced cleanup.
    Evidence is in `tmp\table-cells-dirty-open-negative-r2`; its slot is released.
    A full UI retry still needs a separate current release-owner slot.
  - R1136/R1137 cover the independently observed transparent-surface and
    lost-centering regressions. They are authored only, not executed proofs.
    Independent review found proof transcript and inventory mismatches.
    UI proof routes now use a UI-only command, assertion details use the
    standard separator, and the ordered inventory includes the new records.
    These source corrections also await fresh review.
  - R5 ran every selected scenario and failed 217/218, with source 38/38.
    Qualified Main Save/Reload controls, freeze/thaw, keyboard isolation and
    many-row scrolling passed. The clipboard Update exact-splice assertion
    failed; source-backed actor/product diagnosis is still pending.
    No unexpected dialog, source change or forced cleanup occurred.
    Zero owned processes and the released slot are recorded in
    `tmp\table-cells-r5`.
  - All R5 captures were viewed. Cancel is enabled and settled; the successful
    Update image has no stale rejection toast. The final row remains visible
    with the header, footer and actions reachable.
    Dark-popup links still used browser-default blue. A scoped grid rule now
    reuses the existing theme link role for normal/visited links without
    changing interaction. Independent review and actual rendering are pending.
    R1138 is authored for this theme-role regression, not an executed proof.
  - Astra found another textarea input-handler execution after the keyboard
    baseline settled, but the existing receipt does not identify its phase or
    the actual Update refusal. This is not yet an actor or product diagnosis.
    Sol handed off a test-only phase/event/authority witness and explicit
    successful Update checks. No production authority, revision or cache rule
    is relaxed. Light/dark link checks identify forced visited state as
    Chromium rendering simulation, not real history.
    Fresh independent Sol/Luna accept this diagnostic source, the scoped link
    correction and authored R1138. Guard/admission/startup and shared safety
    inputs remain unchanged, so the actual R2 negative covers those inputs,
    not execution of the new whole suite. A new owner slot is still required.
  - R6 completed 224/225 with source 38/38. The same clipboard case failed,
    now with its actual stale-document error and pre-cleanup phase/event
    witness. The owner remained current, but the captured selection authority
    was already invalid before Update. Analysis of the first invalidating
    event is pending; no product repair is assumed.
    All link-role checks passed in light/dark and explicitly forced Chromium
    visited states. Every capture was viewed. No unexpected dialog, source
    change or forced cleanup; zero owned processes and the released slot are
    recorded in `tmp\table-cells-r6`. This is not feature qualification.
  - Astra traced R6 to trusted untouched-cell Ctrl+Z: Chromium sends native
    history input to the source textarea despite cell focus. That source input
    correctly invalidates the session. Sol now cancels only cancelable,
    trusted source-targeted Undo/Redo before input while the actual table modal
    owns focus. Cell history, other source input and stale checks are unchanged.
    Native-event controls now check authority, caret, revisions and timers,
    actual cell Undo/Redo, exhausted history and source history after Cancel.
    Existing source-input and same-byte stale controls remain required.
    Fresh independent Sol/Luna review and a new finite owner slot are pending.
    Both fresh reviews now accept the pinned correction. Sol identified a
    Redo coverage gap: canceling Undo creates no Redo entry. A separate fixture
    now actually Undoes trusted source typing before modal Ctrl+Y and requires
    that same Redo to remain available after Cancel. Both final reviewers
    accept the strengthened controls and unchanged protected safety inputs.
    Node source checks pass 38/38; packaging passes with both ASAR checks
    skipped. The candidate is frozen for one normal UI request, not qualified.
  - R7 passed the complete functional invocation: source 38/38, UI 234/234,
    exit 0. Actual trusted source-targeted Undo and seeded Redo were cancelable
    and canceled before source input. Cell Undo/Redo and exhausted history kept
    source authority, caret, revisions and timers unchanged. Source history
    remained usable after Cancel. Genuine programmatic source edits and
    same-byte Undo still invalidated stale Update and remained preserved.
    Clipboard Update committed its exact cell as one transaction and closed.
    Every capture was viewed; normal/forced-visited links, the clean Update
    image and final-row layout remain correct. No unexpected dialog or source
    change, no teardown errors, no forced kill and zero owned processes.
    The slot is explicitly released. Source-bound receipts and separate
    keyboard witnesses are in `tmp\table-cells-r7`.
    This is functional evidence, not release qualification. The native-history
    correction still needs its revert record/proof; all feature proofs,
    performance, final release carry-forward and combined review remain open.
  - The user requested both help lines beside the footer buttons, smaller
    readable text within that bar, and a resizable popup. Astra recommends
    scoped flex layout and native two-axis CSS resizing. Sol is implementing
    the layout and actual drag/geometry controls. Proof execution is paused
    until this unit is reviewed and a new normal source-bound baseline passes.
    No GUI slot is held; R7 remains evidence for its frozen source only.
  - The completed release Main-opener/sentinel unit is integrated by verified
    source-pinned patches, with exact non-overlapping file hashes. The feature
    uses its own Main shell guards and the shared sentinel's explicit opt-out.
    No duplicate page trap or local sentinel remains.
  - Fresh independent Sol/Luna implementation reviews disagree: Sol found
    note metadata loss, a subsequent-typing Undo boundary defect, overly broad
    nested-table selection bounds and an incorrect paste assertion; Luna
    reported none. Sol validated and corrected those findings. Subsequent
    rounds corrected mixed-ending input and formatting boundaries, decoded
    note lookup and split HTML spans. Both reviewers found the final
    reading-mode history gate defect and accepted its correction.
    The new DOM regressions remain unexecuted.
  - No feature performance comparison, build or proof execution has run.
    Reserved records remain unproven. Further UI attempts require renewed
    safety preflight and a current non-overlapping release-owner host slot.
  - Carry forward every final reviewed 0.10.1 product/test/harness/CI/doc change
    by exact commits after release-owner handoff. Reconcile register/inventory
    changes and rerun combined-source gates before calling 0.11.0 complete.
    A published 0.10.1 is not required: the user permits direct 0.11.0 release
    if its fully qualified combined candidate is ready first. Shared fixes,
    final combined checks and the current publication hold still apply.

- `release-0.10.1` - **SUPERSEDED BY DIRECT 0.11.0 TESTING; EVIDENCE RETAINED**.
  - Release ordering is conditional: publish 0.10.1 if it qualifies first.
    If the fully qualified combined 0.11.0 candidate is ready first, 0.10.1 may
    be skipped. The same test rules and publication hold apply to either path.
    Shared reviewed repairs must still carry forward; no work is discarded.
  - Publication is held while the user's full-test question is reconciled.
    Inventory every ordinary npm-test leaf and CI integration check, retain
    failed/skipped/blocked/not-run outcomes and run remaining eligible suites.
    Targeted checks and mutation proofs do not establish a full-suite pass.
    No push, tag or publication before this hold is explicitly cleared.
  - The ordinary inventory was stopped after the user reported dialogs needing
    manual clicks. Its partial GUI results are diagnostic, not unattended
    qualification. Queued suites are stopped and no owned Electron remains.
    Raw logs and the interrupted inventory are retained in session `adbd3d7b`.
  - Current repair handoff: Sol owns tab admissions and async dialog actors.
    Release Sol owns reading/toolbar teardown and the shared opener guard.
    The shared guard must intercept Main shell routes, not use page Node.
    Suites with explicit Main guards keep them through sentinel opt-out.
    Independent Sol/Luna review found a missing toolbar opt-out and a vacuous
    HTTP heading-collapse check. Both are corrected; fresh Sol/Luna review passes.
    The heading check now has an internal-link witness and non-link control.
    The guarded visual selfcheck passes `50/50` unattended. R216, R1126 and
    R1127 execute with exact expected failures and passing controls; all source
    bytes are restored and no owned Electron remains. Patch's R1128 and later
    raw-IPC actors are not qualified; no full ordinary-suite pass is claimed.
    Renderer confirmations use HTML `#appMessageDialog.showModal()`.
    Native Electron dialog and Main-host guards do not intercept that surface.
    Dirty Open and dirty Reload are separate choices; each needs an exact actor
    when intended, or prompt failure and owned cleanup when unexpected.
    The shared isolation helper now checks physical profile ownership before
    wiping, creating or enumerating a suite directory. Pure Node profile checks
    pass `72/72`, including real parent/suite redirects, non-directory paths and
    a valid trusted-temp alias. R1130 proves the exact refusal checks and passing
    controls; all source bytes are restored. Fresh Sol/Luna review accepts it.
    An earlier focused early-refresh tab route passes `43/43` unattended after
    moving exit-only failure handling and its deadline before risky imports.
    This is not full tab-suite or R589 qualification.
    The guarded migration suite now passes `87/87` on reviewed source `3f650de7`.
    It retains the actual Main window and verifies its topology, frame, current
    guard acknowledgement and authenticated owner generation. This replaces a
    test-only preference filter that rejected the ready Main window before
    installing its HTML-dialog guard. Source bytes stayed unchanged during the
    run; owned cleanup is complete. R758, R759 and R760 are individually proven on
    that source with exact failures, passing controls and restored source bytes.
    R831 is unusable: its mutation aborts initial native admission before the
    expected assertion and a valid footer. The sequence stopped before R832.
    All source bytes are restored and owned cleanup is complete. This does not
    explain the original `65/68` preservation failure.
    The new migration observer and corrected R831 evidence record have fresh
    independent Sol/Luna source acceptance. They distinguish an actual correlated
    native-adoption refusal from a timeout and skip dependent cases without
    counting them as passes. This source has no new ordinary run or proof.
    Search's source-only actor repair now has independent Sol/Luna acceptance.
    It checks private storage before Main, observes immediate action state in
    the same renderer execution and verifies destruction before fixture release.
    Pending-button setup and ordinary-failure capture are explicit. Terminal
    safety vetoes exit promptly without awaiting an untrusted renderer capture.
    Its first actual run passes private storage setup, then times out waiting
    for Main/bridge/guarded-DOM readiness before any search scenario. Teardown
    reports sentinel stalls and repeated fatal footers. Source is unchanged,
    exact owned cleanup is complete and runtime remains unqualified.
    Astra identifies acknowledgement-before-navigation ordering and reentrant
    terminal reporting in the harness. Sol corrected those mechanisms with
    small executed-reference patterns and bounded stage metadata. The final
    required screenshot capture is also bounded. Fresh independent Sol/Luna
    source reviews passed on `8592bfe6`; no ordinary search qualification is claimed.
    No product defect or exact stalled CDP command is established by the first run.
    The source-bound connected-dialog negative challenge ran once. It reached
    guarded startup, genuine admission and the exact real guard refusal.
    Source was restored and observed owned processes were gone, but the composed
    negative is not qualified: implicit last-window quitting reentered cleanup,
    allowing a shared fixture sweep before destruction verification finished.
    Later fixture absence cannot prove removal order. Test-local quit, fixture
    and sticky-reentry repairs on `2c89f73c` have independent Sol/Luna source
    acceptance. Actual R2 on `2c89f73c -> dcddf15f -> 2c89f73c` qualifies the
    narrow Main-origin guard/terminal-cleanup negative: one expected refusal,
    one `8/9` footer, observed implicit-quit hold, verified destruction before
    release, clean cached exit sweep and zero observed owned residuals. Astra
    traced the refused secondary terminal attempt and production renderer
    destruction log; neither reenters cleanup. Shared helpers and R1 evidence
    remain unchanged. The one ordinary `2c89f73c` run failed `14/16` at the
    first typing snapshot (`undefined.passes`); startup, admission, spy and
    terminal cleanup controls passed. Healthy panel capture was not reached.
    Astra confirmed two generated-return ASI defects. The two-site parentheses
    repair on `6eae3077` and actual-template VM positive/negative controls have
    fresh Sol/Luna source acceptance; its exact inverse reproduces `2c89f73c`.
    The one ordinary `6eae3077` run reached every scenario but failed `54/55`:
    the panel visibility probe found two points covered by the TOC header.
    Both repaired snapshots passed. The new panel and terminal images were
    viewed and preserved. Guards, sentinel and destruction-before-fixture-release
    controls passed; all nine input pins stayed unchanged and observed cleanup
    was clean. Ordinary search remains unqualified; no repeat is authorized.
    Read-only observers on `7007e36a` and a 12-pin fence have fresh independent
    Sol/Luna source acceptance, with no blocking findings or disagreements.
    The single approved diagnostic again failed `54/55` at the unchanged panel
    assertion. Actual browser data shows the input starting at 294 CSS pixels
    while the TOC ends at 300. The point `(295, 76)`, just inside the input's
    left edge, hits the TOC header rather than the input. The other 19 control
    samples hit their controls. Full geometry, styles and hit ancestry are
    retained; both new captures were viewed. All 12 pins stayed unchanged and
    owner/fixture/process cleanup was clean; the slot was explicitly released.
    This is measured overlap, not trusted-pointer proof or ordinary qualification.
    No repeat, layout repair or test retarget is approved.
    Early-tab async confirmation and raw Main-payload repairs are implemented
    source-only after independent Sol/Luna design acceptance. The combined
    source reviews initially blocked fixture release before observed Main
    destruction and an inherited parent-owned companion root. Both are corrected,
    including refusal before imports. Fresh Sol/Luna source reviews pass on
    `aefa08da`; the new baseline and R714/R819/R825 proofs remain unrun.
    R714 will explicitly check the forbidden page-filesystem dependency as a
    source-architecture rule, not claim an impossible renderer read executed.
    Its clean baseline must still reach the actual Main-owned refresh checks.
    Earlier popup actor repairs have independent Sol/Luna source acceptance on
    `20457541`. The test retains actual Main and popup document
    identities, proves hostile fixtures reach their intended surfaces and
    checks completed export content. Its refresh cases claim sanitization,
    not navigation protection that they did not exercise. R455 and R504 now
    name the additional content failures and require exact failure inventories
    with passing controls. A later class check found missing implicit-quit and
    cleanup-reentry fences. Test-local corrections on `cbb7652c` have independent
    Sol/Luna source acceptance. The passive verified-destruction observation tap
    on `b5a8251a` and proposed Main-origin negative `01263cce` have independent
    source acceptance; prospective injected bytes are `bb13f60f`, not executed.
    Both models accepted the external fence after adding continuous
    `package.json` pinning for Luna's route-drift finding. The source watchdog is 240 seconds;
    a separately authorized finite exclusion is still required. The repaired
    ordinary suite and its proofs have not run; inventories remain source predictions.
    Each GUI invocation needs a fresh finite nonoverlap acknowledgement,
    reviewed guards, a deadline, exact owned cleanup and explicit slot release.
    Ordinary failures remain release gates, including failures already present.
    Obsolete actors may be replaced only with meaningful current-behavior tests.
  - Every final release repair, including tests, proof harness, CI and docs,
    must carry forward to the separate 0.11.0 feature stream by reviewed commit.
  - User explicitly resumed release first after the earlier pause.
    Canonical main is still `90111cfa`; no 0.10.1 tag or release exists.
    Prepared source and metadata are unchanged.
  - Earlier editor scrolling `260/260` and document editor `60/60` results
    predate sentinel ownership repairs; both need final-source reruns.
    Update state `42/42` retains its original unchanged-source scope.
    Initial tab-dialog and toolbar reruns passed their bounded earlier routes,
    not the full current suites. Migration's first preservation failure remains
    unexplained; the current ordinary pass repairs the later test classifier,
    not a proven cause of that original failure.
  - User authorized Markaloo 0.10.1, including normal canonical integration,
    tag and publication. Its publication is no longer a prerequisite for 0.11.0.
    No dependency maintenance, installed upgrade or live-profile changes.
  - Sole writer: isolated `users/vinma-microsoft/markaloo-0-10-1-release`.
    Canonical main was fetched and checked at
    `90111cfa30f35a39515072b3258265d8f32528ee`.
    Primary checkout, shared local main and origin mapping stay untouched.
  - Import only the seven-file final delta from qualified local `5c659f62`,
    not its experimental commit history. Relative to released `f5d38078`,
    `src/editor-scroll.js` is the only changed product file; its physical
    SHA256 is `4aff2f9cc92dacd432bc313f4602b00bffbc59fdd06220236e2e021cc8fc4483`.
    Renderer, Prism bundle and 400 ms policy stay fixed. Test-only sentinel
    ownership changes are explicit; do not reuse earlier physical test hashes.
  - Existing matched trials, full-suite qualification, source-revert proof,
    startup/prose gates and final functional closure retain their original
    scopes. Sealed evidence in session `301ba72b` is read-only.
    No new speed, CPU, memory, physical-paint or population-p95 claim.
  - Release gates: exact affected source suite and R1115 execution, version/
    updater checks, local Windows portable/NSIS build, strict built-ASAR
    checks and isolated actual-package checks. Fresh independent Sol 6.1/high
    and Luna 6/high review the combined release before publication.
  - Original Prism first-open failures and the scoped 0.10.0 exception remain
    unchanged. This is not an exception for failing ordinary tests.
    No full-suite or cross-platform UI/performance certification is claimed.
  - Publication will use a non-force atomic canonical main/tag push after a
    final remote check. Discover the tag-triggered workflow before considering
    one dispatch; never duplicate a running release.
    Verify all public assets, updater roles/hashes and hosted provenance.
- `performance-architecture` - **MIRROR LOCALLY ADOPTED; REMAINING-EDIT DIAGNOSTIC CLOSED** (2026-10-24).
  - Remaining-edit diagnostic completed two baseline-only journeys from local
    `572f3744`, with mirror retention and 400 ms unchanged. Exact native
    source/caret/owner/output/mapping controls and both process fences passed;
    both captures were viewed. Sparse snapshot instrumentation reverses to
    the exact adopted source. No product candidate or comparison was made.
    Distinct committed revisions each rebuilt once: 281.4/240.4 ms, then
    227.6/249.0 ms. Text-group processing took 141.9-156.4 ms and includes
    source and preview Range reads. Another 212.5/197.7 ms before input seven
    remains unattributed; no exclusive CPU or removable-cost claim.
    Source-aware Astra and independent Sol/Luna agree: no additional
    implementation is justified by this bounded investigation.
    Existing within-build memoization and fresh two-pane wrapping measurements
    expose no sufficiently supported small avoidable-work mechanism.
    This does not establish that optimization is exhausted.
    Evidence: session `301ba72b`, `files\remaining-edit\r1`; retained layout
    and seal in `files\remaining-edit-retained\r1` and
    `files\remaining-edit-closure\r1`. No unresolved review disagreement.
    Closed mirror/200 ms units stay immutable. No cross-content, Prism
    first-open, dependency, publication or unrelated correctness work.
  - Hidden-mirror PoC completed all eight frozen launches at unchanged
    400 ms: two admissions and three alternating pairs on one expensive
    prose workload. Whole edited builds fell from 346-365 ms to 251-258 ms;
    current primary output arrived 95-121 ms earlier. Exact source, caret,
    owner, output, partition and fresh mapping controls passed. Large final
    input-notification delays remain; this does not establish smooth typing,
    CPU savings or removable mirror-only layout cost.
    Independent Sol/Luna verified the actual receipts and agree with
    source-aware Astra: the gain supports this localized mechanism.
    No retry, replacement, exclusion or old-sample pooling.
    Separate qualification completed both owned-profile invocations of the
    existing full modern editor-scroll suite: 238/238 each. Original open/split
    median/observed-maximum budgets and settled callback controls pass.
    Four captures were viewed. The two-launch cap is consumed.
    Separate two-launch source-revert proof passed: retention 29/29; released
    source failed only the three attached-span-reuse assertions. Both preserve
    exact partitions, UTF-16, shifted offsets and fresh resized geometry.
    Its "owner" assertion checks source matching, not direct owner identity;
    the practical comparison supplies the actual owner controls.
    Six proof captures were viewed; both process fences pass.
    `mirror-startup\r2` completed six launches; all selected median and
    observed-maximum budgets pass. Its R1 stopped after one baseline because the
    collector required a native-visibility flag that the stock endpoint only
    records. R1 remains separate; neither unit proves physical presentation.
    Exact candidate/test bytes and the R1115 full-source revert are integrated.
    The final combined functional invocation passed 260/260; process absence
    passed and nine captures were viewed. Its six measurements are raw context,
    not another comparison. An unlaunched earlier draft remains separate.
    R1115 binds the executed proof through complete reverted-file equivalence;
    no new harness execution is claimed. Read-only anchors resolve.
    Decision: adopt locally at 400 ms. The practical gain warrants the small
    span-matching branch and durable tests; no new pipeline/cache/dependency.
    Original Prism native-edit/token-copy endpoints remain unqualified.
    No main integration, publication, release or new strategy follows.
    R7 remains closed and sealed; no further writes or execution there.
  - User direction: make a clear plan, then work through it one step at a time.
    Preserve functionality; consider selective subsystem replacement, not a
    whole-app rewrite. Judge readable output and scrolling/typing effects,
    not earlier callbacks.
  - Sole documentation writer: isolated
    `users/vinma-microsoft/performance-architecture-plan`, based on canonical
    main `90111cfa30f35a39515072b3258265d8f32528ee`.
    Released source is `f5d380786fb895bf783e263f79aea6316f303ad1`.
  - [Sequential plan and preservation inventory](PERFORMANCE-ARCHITECTURE.md).
    Astra supplied the plan structure; Sol/high completed the source-based
    inventory. Independent Sol/Luna reviews and correction checks accept the
    final document; no blocker or unresolved disagreement remains.
    Sol found overclaimed table-edit/dialog protections; both accepted the
    explicit table gap and precise Mermaid render-generation wording.
    Print expansion, benefit versus cost and the retained 48/48 package result
    are explicit.
    Luna's initial role objection is withdrawn: this unit explicitly assigns
    Astra design/investigation, Sol/high authorship and independent Sol/Luna review.
    Source identities and the retained release receipt hash were checked
    read-only; no runtime result is newly claimed.
  - Step 1 exits with grouped preservation contracts, representative regression
    signals, source/test references and explicit coverage gaps. Coordinator
    accepted local `eb493dd8ccbb4f05933a715f9137097c142e44ab`.
  - Step 2 starts from that clean local commit in the same isolated worktree.
    Astra completed the bounded source trace; Sol/high added the map to the
    same document. Independent Sol/Luna reviews and correction checks accept
    the map; no blocker or unresolved disagreement remains. Both agree on
    ownership, scheduling, readiness and evidence limits. Luna requested that
    admission refs be conditional, not universally included/checked; corrected.
    Sol's reference corrections distinguish the Save queue, synchronous write
    loop and memoized result settlement.
    It separates selected stores, detached tab render completion, full-path
    idle tail, mapping/geometry, actual input effects and live-page PDF lifetime.
    Two locally scoped render counters are distinct from document generation;
    no universal captured source revision or global readiness is claimed.
    Sync Main writes/tracking IPC and sync renderer computation/DOM/layout are
    distinguished from queued/awaited work. No costs were measured or ranked.
  - Step 2 exits with the current-state diagram, owner/identity/work/readiness
    notes, preservation links and focused unknowns. Coordinator accepted local
    `3da5324dcefeca57327e6631929afa30bd4575f9`.
  - Step 3 starts from that clean local commit. Astra guides source-qualified
    workload, retained-evidence and minimal-method definition; Sol/high owns
    the same document, then independent Sol/Luna review its actual contract.
    That definition did not authorize runtime collection or optimization selection.
    The draft fixes three existing prose/code/rich constructions and separates
    observed text/layout, required presentation, actual typing, current-source
    preview/mapping and driver/follower movement. Retained receipts are limited
    by exact source/lifecycle/endpoint; unpinned handoff observations stay context.
    It proposes one bounded method-admission/observation unit, not a framework:
    at most two admission launches, then nine fresh-process journeys only if
    effects/controls can be observed. Cutoffs are administrative, not SLOs.
    No-effect, superseded, unobserved lifecycle and method failure stay distinct.
    Applicable original gates and failed R2/R3 results remain unchanged.
    Initial Sol/Luna reviews both found a hidden Open target and unfixed action
    parameters. The draft now uses the exposed Welcome button and fixed
    window/edit/wheel/observer rules. Luna also required separate document and
    mapping identity, removal of settled helper tails from measured attempts,
    per-process controls and accurate incomplete-Rust wording; corrected.
    Luna's correction check additionally required a same-process reading-mode
    wheel control, not only split-pane controls; added outside timings before
    editing. Final independent Sol/Luna checks accept the actual contract;
    both agree the method is source-grounded, finite and limited to the named
    outcomes. No blocker or unresolved disagreement remains.
    Step 3 exits with workloads/endpoints, evidence-use limits, fixed method,
    unchanged gates and one proposed missing-baseline unit. No runtime result
    is claimed, and no behavior decision blocks this definition.
  - Coordinator accepted the definition at
    `66519d8e5098de7187218f217fb76d921020f129` and authorized its one bounded
    collection unit. This session solely owns app/input/collection.
    Session-owned glue and a path-only copy of the retained 1 Hz host sampler
    require exact executable/declaration Sol/Luna review before Electron.
    Missing `electron`/`electron-updater` and vendored outputs were observed;
    `npm ci` restored the locked dependencies without tracked changes.
    Initial executable reviews both rejected ambiguous wheel delivery and
    serialized presentation timing. Sol also found the wrong copy-button
    container, repeated source splitting and a final-journey host check gap.
    The bounded correction adds independent Main milestone receipts, exact
    trusted pane delivery, cached witnesses and post-journey host checks.
    Sol accepted that correction. Luna found that final sampler failure could
    still leave the overall result complete; clean sampler exit now gates
    completion too. Both approve the exact final executable/declaration.
    The single invocation stopped at code admission preflight: the collector
    expected a preload path from `getLastWebPreferences()`, received no field
    and called `path.resolve(undefined)`. Its absent-observer teardown also
    errored. This does not establish a missing product preload.
    **1/2** admission launches used; mixed admission not reached; **0/9**
    sample journeys ran. No Open/input actions, endpoint/control receipts, screenshot
    or response-latency result. No retry or replacement.
    All four host rows retained, including the disk peak; no load exclusions
    or causal claims. Sampler exited cleanly; recorded owned PIDs were absent.
    [Result, limits and raw evidence pointer](PERFORMANCE-ARCHITECTURE.md#bounded-collection-result-method-gap).
    Independent Sol/Luna agree on raw counts, host math and outcome limits.
    The host wording now makes the absent page observer explicit. Astra
    agrees this supplies no response baseline or replacement advantage.
    Its wording corrections remove live execution permission and distinguish
    collector activity from an observer that never installed.
    Step 3 observations were unfinished at that handoff.
    No product/repository harness changes, comparison, optimization, push,
    integration or release. Stop at local reviewed commit/coordinator handoff.
  - User separately authorized minimal collector repair and **one code admission
    only** from accepted `85e3f40720d4425b01520346e5d6eef5381b10f2`.
    Prior attempt remains immutable; new files/profile/counters live under
    session `files\step3-admission-repair`. No mixed admission, sample journeys
    or replacement. Stop after the single launch regardless of result.
    Sol repairs only the preload witness and early-failure cleanup, with a hard
    parent/child one-code fence. Astra's source assessment accepts named
    source-entry controls with metadata/diagnostic limits, not packaged fidelity.
    No metadata override or product change. Independent Sol/Luna approved the
    exact executable/declaration and failure paths before the one launch.
    Native Open, presentation and reading wheels reached actual movement.
    Initial mapping was ready, but does not certify correspondence. The exact
    split-width string check then failed; its actual value was not retained.
    Typing/source-wheel/follower/post-edit controls were not reached.
    **This authorization: 1/1 launch, zero sample journeys. Cumulative:
    two code-process launches, zero mixed admissions, zero sample journeys.**
    Prior directory bytes remain unchanged; all three new host rows retained.
    Observer snapshot/entry limits and viewed screenshot are scoped in the
    [one-code result](PERFORMANCE-ARCHITECTURE.md#separate-one-code-admission-recheck).
    Sampler/windows stopped; five recorded PIDs absent. Independent Sol/Luna
    approve the raw-outcome interpretation and actual documentation; both agree
    on partial reading evidence, unfinished input/follower admission and limits.
    No unresolved review disagreement. No further repair/run.
  - Coordinator accepted local `cb94b77a1e41cfeb721295661ae004afab3ef315`.
    User chose source-based architecture options assessment with speed benefits
    unproven; collection is closed, not a completed response baseline.
    [Step 4 options and recommendation](PERFORMANCE-ARCHITECTURE.md#step-4-source-based-options-assessment).
    Astra completed the source-based assessment; Sol/high wrote the same two
    documents; independent Sol/Luna approved actual options and recommendation.
    Compare current implementation, selective replacement and rewrite costs,
    ownership, testability, preservation risks and reversibility, not speed.
    User permits autonomous small, reversible, preserving slices only when
    existing tools can qualify them; routine handoffs need no extra approval.
    Critical behavior/security/data/dependency/rewrite/scope or publication
    decisions still need the user. No collector repair/run, unused launch slots,
    PoC adoption, dependency upgrade, push, PR, integration or release.
    Recommendation: retain current implementation; no product slice selected.
    Shared full/light preparation is a plausible maintenance boundary, not a
    demonstrated speed fix or necessary repair. Its mapping/sanitizer/gate
    obligations remain; no compelling small need and sufficient allowed
    qualification were identified together. Do not invent cleanup merely to
    continue. No new runtime result; Steps 5-6 remain unstarted.
    Both reviewers agree on the source boundaries, relative engineering-risk
    comparison, parser-oracle warning, unchanged gates and no-product-slice
    recommendation. No material finding, correction or unresolved disagreement.
    Future concrete small work remains eligible for autonomous qualification;
    the current evidence gap is not a blanket ban or permission to collect again.
  - User explicitly reopened one bounded measurement effort from reviewed
    `3f6dea9065784e4465b48567de9c27cc1332b385`; this replaces the prior
    no-further-collector gate, not product semantics or performance gates.
    New campaign: at most **three admission Electron launches total**, including
    smoke/self-tests; code and mixed must qualify. One corrective admission fits
    within that same cap. Then the original **nine serial fresh-process journeys**,
    no sample replacements/retries; at most twelve launches. Prior two code
    launches remain separate and both old directories stay immutable.
    Sol minimally repaired semantic split qualification and recorded actual
    inline/computed/bounds values on success/failure. Static Node checks ran first;
    independent Sol/Luna review each launch-relevant executable/declaration.
    Node syntax/pure budget/split checks passed without Electron.
    Astra found the old remote-first-paragraph offset invalid for arbitrary
    wheel positions. The correction keeps native timed endpoints and separately
    qualifies fixed-landmark correspondence outside timings with the existing
    mirror/Range method, both directions and unchanged <36 px tolerance.
    Independent Sol/Luna approved exact r1 executable/declaration before launch;
    earlier admission intervals are not comparable samples.
    Keep source/fixtures/settings/actions, actual effects/current ownership,
    host rows, all failures, observer cost and PID-scoped cleanup. No product
    fixes, new framework or dependency strategy. Stop for substantial tooling,
    materially different endpoints, exhausted caps or unsafe/unqualified method.
    Hand off actual campaign outcomes before any further product work.
    Campaign completed: both admissions qualified on the first attempt,
    nine/nine original journeys completed; eleven launches, no corrective
    admission, retry, replacement, excluded sample, cutoff or sentinel failure.
    Prior two failed code launches remain separate and unchanged.
    [Results and raw pointer](PERFORMANCE-ARCHITECTURE.md#reopened-campaign-result).
    Current-source text/driver effects were observed separately from later
    preview/follower; pending-source editor interaction occurred in nine/nine.
    No pending-presentation first-open interaction was observed. Separate
    anchored correspondence controls passed without relaxing tolerance.
    Astra's source-aware analysis identifies the edit-to-current-preview/
    follower boundary for later evaluation, not a proven CPU cause, new timer
    policy or reason to replace an engine. Existing 400 ms scheduling is
    context, not measured CPU or a waived behavior gate.
    All 61 host rows retained; sampler exited cleanly. Each launch recorded
    owned PIDs absent; all eleven final screenshots were viewed. Source-entry,
    observer and small-sample limits remain. Independent Sol/Luna checked
    actual raw controls/math and the two-document record; both agree on the
    figures and scope. Luna caught "three journeys" in one Step 4 sentence:
    corrected to three workloads with nine samples. No numerical disagreement.
    Local documentation only; no product slice, comparison or further collection.
  - Focused [edit-to-follower diagnosis](PERFORMANCE-ARCHITECTURE.md#focused-edit-to-follower-diagnosis)
    uses unchanged f5 source and all nine retained samples; **zero new launches**
    or instrumentation. The 400 ms trailing preview timer resets on input;
    continuous input has no maximum-wait refresh. Current mapping rebuild
    bodies measure 15.1-27.2 ms elapsed, not the entire 459.6-495.2 ms observed
    propagation or CPU. Missing timer/queue stamps do not change that policy.
    Keep current debounce/output/ownership now. Recommend one shorter
    pause-to-refresh behavior trial only after the user's cadence decision,
    not an engine rewrite. It would not guarantee refresh during continuous
    typing; periodic refresh is a separate policy, not bundled scope.
    No speculative product slice or further collection. Independent Sol/Luna
    approve the focused source/retained-evidence finding without material
    disagreement. Optional diagnostic collection was not needed or started.
  - User chose one shorter preview-pause trial with input-during-render
    qualification. Candidate requests **200 ms**, half the released pause as
    a screening choice, not an optimum, SLO or promised speedup. Only the shared
    preview-delay setting changes; history, output, current-source/owner/mode
    guards and trailing coalescing remain. No periodic/max-wait refresh.
    Sol implemented the candidate and behavioral scheduling/coalescing/latest
    source/cancelled mode-and-tab coverage in the existing editor suite.
    Real Mermaid/table/general insertion callbacks also exercise that pause
    and complete current-source output; no new command-ownership claim.
    Coordinator reserved **R1114**; its exact constant-only revert is proven.
    Astra defines the minimal interleaved-input method. Independent Sol/Luna
    review the actual candidate and frozen executable before comparison.
    Limit: two method admissions (one per variant), then nine matched pairs,
    three per workload; no retry, replacement or sample exclusion. Functional
    suite processes are separate and reported. No adoption/release decision.
    Candidate `538f6eea` includes product commit `d6a0428d` and shared-command
    callback/history-cleanup checks. Editor **72/72**, scroll **238/238**,
    syntax **78/78**; R1114 proves the exact scheduling failures with surviving
    output/owner/mode/cleanup controls. Twelve functional Electron invocations.
    First baseline admission failed before any production UI: the session
    snapshot could not resolve `semver/functions/valid` through the declared
    Electron entry. Node-only resolution succeeds; no missing-package cause
    or product regression is established. **One admission, zero candidate
    launches, zero pairs**; no repair/retry or use of the remaining slots.
    Raw `files\pause-trial\r1\result.json` (`a8a27469…33ef214`);
    all three host rows retained, owned app/sampler PIDs absent, sampler exit 0,
    source and prior evidence pins intact. Park, do not adopt: no measured
    benefit or input-during-render qualification. The released 400 ms fallback
    and original gates/exception remain. A new collection needs a real decision.
    Independent Sol/Luna accept the actual result and record; Astra agrees
    with parking. No unresolved review finding remains.
    Separately authorized `pause-trial\r2` corrected ordinary dependency ancestry
    with complete pinned snapshots below this worktree's `test` directory.
    Real Main/preload/UI, live sentinels and primary controls were reached.
    **One baseline admission, zero candidate launches or pairs**: all three text
    inputs and six wheels arrived trusted at the editor, but not in the
    cross-type order the adapter required. No loss/coalescing is established.
    No native receipt occurred within the recorded render lifetimes; that
    qualification remains unobserved. No retry or remaining-slot continuation.
    Raw result `060b68bc…aede622`, receipt `6d19a932…be6da58`; all nine host
    rows retained, owned PIDs absent, sampler clean. Closed r1 and earlier
    evidence stay immutable. Keep 200 ms parked; no comparative speed or
    regression claim, functional-suite rerun, adoption or publication.
    Final narrow `pause-trial\r3` repaired both receipt-index assumptions without
    weakening current-source/caret/revision controls or pairing identical wheels.
    **Closed at fifteen launches:** two qualified admissions, twelve qualified
    samples/six pairs, then a baseline insertion-position failure; five launches
    not reached. Trusted text arrived, but `step3one` appeared in the third
    paragraph rather than the intended first paragraph. The 30,008.1 ms
    expected-value cutoff is not native input latency or proof of lost input.
    Six pairs show earlier preview/follower effects; no successful-only
    aggregate or completed gate pass. All fourteen completed extensions retain
    three text/six wheel receipts, but render overlap remains unobserved.
    Candidate made more preview calls and shifted text-notification delays;
    CPU cost and active-render input safety remain unqualified. Keep 200 ms
    parked, including its shared insert-command scope. No retry, further
    collector repair, adoption or publication. Raw result `0dcaf048...222470`,
    all-outcomes summary `2d95a9d1...678989c`; all 145 host rows retained,
    61 owned app/sampler PIDs independently absent, sampler clean.
    Only the new runtime folder moved byte-identically to `r3\retained-layout`;
    old evidence and protected refs remain unchanged. Independent Sol/Luna
    agree on the raw outcomes/math/parking; Astra confirms the qualification
    limit. No product, dependency or functional-suite change in this revision.
    User reopened one focused effort: diagnose the misplaced insertion from
    source/retained evidence first, then qualify one fixed repeated-typing
    workload if a small reliable method correction is justified. Literal input
    receipt inside blocking JavaScript is not a success requirement. New cap:
    two mixed admissions, then six alternating pairs/two per workload only if
    both qualify; fourteen Electron launches maximum, no retries/replacements.
    Keep r3 separate and immutable; do not change the 200 ms product candidate.
    Astra found an unacknowledged-click/caret-readback gap, not an established
    product selection defect. Sol prepared the narrow setup correction and
    actual selection witnesses. Node-only preflight passes; independent
    Sol/Luna approved the frozen executable and declaration for bounded r4.
    Setup is once per named primary/control/burst sequence, not per insertion.
    R4 completed both admissions and all six pairs: fourteen launches, no
    retries, replacements or exclusions. Actual native beforeinput, exact
    source/caret/owner and final output/mapping controls passed throughout.
    Primary preview/follower effects arrived earlier, but repeated bursts
    invoked three renders rather than two and delayed mixed-input `c`
    notifications to 52.8/56.7 ms. Independent Sol/Luna confirm raw math and
    controls; both recommend adoption qualification, not adoption. Another
    repeat campaign on these three fixtures alone cannot establish the missing
    expensive-edit qualification. The observed input delays have no newly
    agreed typing budget or automatic regression exception.
    Owner decision: keep 200 ms parked, preserve released 400 ms, and do not
    spend more launches merely repeating this screen. No new regression
    exception, global-policy adoption or speculative subsystem is justified.
    See the r4 result in PERFORMANCE-ARCHITECTURE.md. All 169 host rows remain,
    sampler clean, 57 owned PIDs independently absent; representative captures
    viewed. The owned snapshots moved byte-identically to r4 retained layout.
    All six previous evidence roots and protected refs are unchanged.
    User also delegated sequential short PoCs, evidence-led strategy selection,
    proper implementation and supported local adoption without routine approval
    pauses. Finish this question first; freeze future units separately and
    deepen only promising results. The current fourteen-launch cap is unchanged.
    Adopt only when reliable relevant-workload benefit and preservation
    qualification justify validation, resource and maintenance costs. Keep
    measured facts separate from ROI judgments. Leaving the product unchanged
    is a valid outcome.
    Coordinator accepted r4's reviewed fact record at `8172dd00`.
    R5 now selects at most two genuinely heavier edit workloads and maps
    existing gates. Minimal deterministic additions to an existing generator
    may supply new heading/landmark witnesses; old r4 shape is not a blocker.
    Astra owns source/workload selection, Sol the small collector adaptation,
    then independent Sol/Luna review before launch. Two admissions plus two
    pairs per workload: maximum ten Electron launches, or six for one workload.
    No retries/replacements; r4 and all earlier evidence stay immutable.
    Owner judges whole-sequence benefit/cost under delegated autonomy, without
    inventing typing budgets or requiring a routine human acceptance click.
    Selected corpus profiles are 1 MiB prose and 64 KiB code, with preserved
    original bodies and minimal declared landmarks. Both naturally use light
    edits. Code admissions precede two alternating prose pairs, then two code
    pairs. Parent mapped original open/split/settled/startup/edit gate scopes;
    no gate pass is inferred from new endpoints or two samples per variant.
    R5 closed after one baseline code admission and no candidate or samples.
    The child exited zero, but the host could not decode its engine-specific
    receipt format (writer 16, reader 15). All four pair rows remain unstarted.
    No product fault, admission qualification or comparison is established.
    Raw receipt/PNG and all 13 host rows remain; screenshot viewed, sampler
    clean. R5 will not resume.
    Independent Sol/Luna confirm that limit. Source-aware Astra supports one
    final small portable-persistence repair, not adoption or another strategy.
    Keep string-table deduplication and campaign references; preserve supported
    values/rejecting controls. No dependency, streaming framework, observer
    change or further persistence redesign.
    Freeze a fresh r6 maximum of ten launches: two code admissions plus the
    same four heavy-workload pairs, with unchanged source/actions/endpoints.
    The actual host must decode and fully validate the baseline admission's
    receipt before any next launch; otherwise stop. The candidate admission
    must also qualify before samples.
    No extra smoke, retry, replacement, old-data recovery or pooling.
    If the repair is not small, or another method fault occurs, finish this
    effort without adoption. Applicable gates and ROI still govern any
    successful screen. Released 400 ms and candidate source stay unchanged.
    R6 closed after one baseline code admission, no candidate or samples.
    The actual host decoded and fully validated the portable receipt, but
    the post-exit process fence stopped on its first PowerShell query timeout
    (1,000 ms query limit, 3,000 ms overall fence). All four pair rows remain
    unstarted. All 14 host rows remain; sampler clean, screenshot viewed.
    User correction supersedes the closure/no-further-campaign decision:
    fix our comparison tooling and obtain valid numbers before assessing the
    strategy. R6 stays closed and immutable, not retroactively qualified.
    Its failure is not a product-effectiveness or ROI result.
    R7 first repairs and tests the actual cold PowerShell/CIM query path:
    20-second CIM operation, 30-second subprocess, 35-second fence; no retry.
    Three real read-only controls precede Electron. Preserve complete response,
    exact PID/profile/job/descendant ownership and unknown/error rejection.
    Record each fixture's actual warning estimate and expected open/tab prompt.
    The user authorizes an affirmative large-document choice only for these
    exact generated files, through the validated production owned dialog.
    Observe expected absence too; no guard bypass or generic dialog approval.
    Include any consent in the open interval and retain separate timestamps.
    Independent Sol/Luna review the actual repair and real controls.
    Then at most ten launches: two code admissions and four alternating
    heavy-edit pairs on unchanged fixtures/actions. Validate every receipt
    and cleanup before the next launch. Retain all failed/unstarted rows.
    A method fault closes that batch; a small tested repair uses a separate
    declared unit, never silent replacement or a product-ROI conclusion.
    Keep R4 findings, all nine historical roots and protected refs intact.
    Candidate 200 ms remains unadopted; released 400 ms unchanged. Decide
    only after valid product evidence and applicable qualification.
    R7 now completed all ten launches: two qualified admissions and all four
    alternating heavy-document pairs, without retry, replacement or exclusion.
    Every portable raw receipt and independent cleanup fence passed before the
    next launch; all 161 host rows remain and sampler shutdown was clean.
    Three real query-path checks took 1,047-1,278 ms before sampling. Both
    reviewers approved the actual repair after its PID-collision correction.
    Both fixtures predicted no large-document warning; actual open/tab paths
    confirmed absence. No guard bypass or exercised affirmative-path claim.
    Valid product evidence: preview/mapping improved 196.7-224.4 ms and final
    input receipt to current burst readiness improved 183.4-235.3 ms.
    In all four pairs, the nine-character sequence's median Main notification
    interval rose from 3-6 ms to 106-162 ms; more markers waited longer while
    sequence maxima stayed broadly similar. Prose renders stayed two versus
    two; code increased two to three. Text, caret/selection, ownership, current
    complete output, mapping, presentation, native input and error controls pass.
    Decision: reject global 200 ms and retain released 400 ms. Earlier previews
    do not justify this replicated source-entry tradeoff for a global default.
    This is a delegated product/ROI judgment from valid numbers, not tooling
    failure, an invented input budget, a universal claim or CPU attribution.
    No further startup/open/split runs are needed for rejection; their new
    comparison remains unknown. Exact-candidate functional evidence is reused
    only in its original scope; original Prism R2/R3 failures are unchanged.
    Paired values, clocks, observer costs and limits are in
    [PERF-AUDIT](PERF-AUDIT.md#preview-wait-400---200-ms---valid-heavy-edit-comparison-2026-10-24).
    R4 and all closed units remain intact. Trial source is retained only for
    reproduction. No product integration, dependency change or publication.
- `release-0.10.0` - **PUBLISHED AND VERIFIED** (2026-10-23).
  - Release: [Markaloo 0.10.0](https://github.com/lostinsea/markaloo/releases/tag/v0.10.0).
    Exact tagged source: `f5d380786fb895bf783e263f79aea6316f303ad1`,
    tree `45eb10efd93e6dee7dc583a80488bad1e6cdda5a`.
    Annotated tag object: `36a475b39b078599362dbd1beeba83319d3dc08b`.
  - [Workflow 40010077772, attempt 1](https://github.com/lostinsea/markaloo/actions/runs/40010077772)
    succeeded for Windows, Linux, macOS, provenance and stable publication.
    The tag push started it; no duplicate dispatch or workflow rerun.
    Hosted Windows strict built-ASAR packaging is `439/0`, without skips.
  - Sole repository/release writer: isolated
    `users/vinma-microsoft/markaloo-0-10-0-release`, starting at reviewed
    `8f79aefa`, tree `cde3dc8c`, directly on original Prism `c6ad6dfa`.
    Canonical main was `bb78080f` before the non-force atomic main/tag push.
    The primary checkout and shared local main stay untouched.
  - User authorized version 0.10.0, required qualification, normal integration,
    annotated tag and established hosted stable publication. No PR is required.
  - Includes only the original twelve-language offline Prism feature, the
    independent TOC/search restore fix, and version/release metadata and docs.
    Staged/async/header performance PoCs remain parked and unadopted.
  - User accepted the original Prism first-open regression as a scoped release
    tradeoff: R3 observed p95 151.8 -> 203.1 ms, +51.3 ms against 50 ms.
    R2 remains failed at +52.3 ms. Budgets are unchanged; this is not a passing
    performance gate or a claim that responsiveness is proven.
  - Correctness, security and packaging requirements remain. The legacy search
    harness fails before functional assertions on both `c6ad6dfa` and `8f79aefa`;
    it is not counted as passing. Direct packaged search checks pass.
  - Coupled source: syntax `78/78`, updates `42/42` and About `143/143`,
    toolbar `47/47`, document editor `60/60`, scroll transitions `45/45`,
    layout `14/14`, input `20/20`, panels `59/59`, TOC `30/30`,
    responsive `28/28` and startup `13/13`. All anchors resolve.
  - Local portable and NSIS builds pass with publishing disabled. Strict
    built-ASAR packaging is `439/0` without skips. Every source file and the
    original Prism bundle match; app ID and canonical update feed are unchanged.
  - Actual unpacked 0.10.0 uses a fresh isolated profile and production preload.
    All language fences, aliases, plain fallback, inert source tags and native
    code-copy pass. Search checks cover Enter/Shift-Enter, next/previous,
    pending-term flush, token text, no match and closing pending search.
  - Trusted TOC/search navigation and actual resize inside an armed restoration
    window pass in the package; ordinary resize restoration also passes.
    About/version, equal update-cache clearing and both error sentinels pass.
    Source light/dark, navigation and packaged screenshots were viewed.
  - Fresh independent Sol 6.1/high and Luna 6/high accepted release preparation
    and the publication sequence. Neither found a blocker; no disagreement remains.
  - Public title is `Markaloo 0.10.0`; notes match
    `docs/RELEASE-NOTES-0.10.0.md`. The latest stable API selects this release.
    The public URL returns HTTP 200.
  - All nine downloaded assets match API sizes and SHA256. All three updater
    manifests match version, exact platform roles, primary paths, sizes and
    actual base64 SHA512. Windows selects Setup, not the portable executable.
    The legacy Folia updater redirect returns the same 0.10.0 manifest bytes.
  - All five runnable downloads have cryptographically verified GitHub-hosted
    attestations bound to this source, tag, signer, issuer and exact run attempt.
    Platform-positive and wrong-role/missing/duplicate manifest controls pass.
    Initial parallel verifier-initialization failures are retained; sequential
    verification passed without changing trust, authentication or TLS settings.
  - Evidence: session `54f84d1f`, `files/release-0100-source-gates.json`,
    `release-0100-source.json`, `release-0100-built-archive.json`,
    `release-0100-packaged.json`, `release-0100-asset-verification.json`,
    retained downloads, attestation results, logs/captures and the scoped
    performance-exception receipt.
  - Known legacy failures still prevent a full-suite-green claim. Hosted builds
    are not cross-platform UI or performance certification.
    Windows/macOS remain unsigned; macOS updates are manual.
  - No dependency upgrades, scheduling changes, installer execution, live
    upgrade or real-profile access. Architecture discussion follows release.
    This docs-only completion record leaves the published tag fixed.
- `offline-popular-languages` - **PUBLISHED IN 0.10.0; PERFORMANCE EXCEPTION** (2026-10-23).
  - Original feature is `c6ad6dfa`, based on canonical main `bb78080f`.
    The preserved feature ref stays fixed; performance PoCs are not included.
  - User scope: official existing Prism 1.30.0 components for Rust, Go, PHP,
    Ruby, Swift, Kotlin, Dart, R, PowerShell, YAML, TOML and Markdown fences.
    Dockerfile is explicitly excluded; dependency upgrades remain postponed.
  - Accepted prior research reused. Independent Sol 6.1/high and Luna 6/high
    plan feedback agrees on preserving the legacy bundle and using a separate
    fixture so the frozen theme census remains unchanged.
  - Sol owns the bundle/vendor flow; separate Sol owns test/evidence automation.
    Syntax `78/78`, frozen theme `404/404`, startup `13/13` and source packaging
    `427/0` pass; built-ASAR checks are skipped. R1066-R1083 are exact PROVEN.
    Default light/dark and source/preview captures were viewed.
  - Actual matched Electron first-open observed p95 adds 52.30 ms against the
    fixed 50 ms limit; median adds 47.00 ms. Other measured gates pass.
    Three pairs do not certify the tail or justify a waiver. No samples removed.
    See `docs/PERF-AUDIT.md`; all observations remain in session `5850f9b8`,
    `files/language-perf-r2/results.json`.
  - Fresh independent Sol 6.1/high and Luna 6/high reviews accept the source and
    corrected evidence docs, but agree performance remains blocked. Neither
    found a measurement mismatch or a justified targeted product correction.
    Luna's stale register-status finding is corrected; no disagreement remains.
  - The complete affected feature command passes: syntax `78/78`, update state
    `42/42`, About `143/143`, toolbar `47/47`, document editor `60/60`,
    scrolling `221/221` and reading panels `59/59`.
    No performance acceptance, loading redesign or timing rerun to seek a pass.
  - Fixed budgets: startup adds at most 100 ms p50 / 200 ms p95; document
    open/edit adds at most 20% or 50 ms, whichever is larger. Source-only
    checks do not certify packaged, hosted or cross-platform behavior.
  - User authorized the scoped 0.10.0 release despite the documented failed
    first-open gate. See the release entry above and `docs/PERF-AUDIT.md`.
  - Independent TOC/search fix `8f79aefa` retires stale tab restoration before
    native preview navigation. Its ordinary-resize restore control passes.
    Source transitions are `45/45`; R1111/R1112/R1113 are exact PROVEN.
    Fresh independent Sol/Luna accepted the fix; no PoC source was imported.
- `release-0.9.1` - **PUBLISHED AND VERIFIED** (2026-10-21).
  - Release: [Markaloo 0.9.1](https://github.com/lostinsea/markaloo/releases/tag/v0.9.1).
  - Exact tagged source: `2d8a92e827d1ec50b564c2d150161efe5b662f86`.
    Annotated tag object: `cb0b71901a95f614474eca87930d93494cd873eb`.
    The non-force atomic canonical main/tag push succeeded; `v0.9.0` is fixed.
  - [Workflow 39693181398, attempt 1](https://github.com/lostinsea/markaloo/actions/runs/39693181398)
    succeeded for Windows, Linux, macOS, provenance and stable publication.
    It started automatically on the tag push; no duplicate dispatch.
  - All nine downloaded assets match API sizes and SHA256. All three updater
    manifests match version, exact platform artifact roles, primary path, sizes
    and actual base64 SHA512. Windows selects Setup, not the portable executable.
  - All five runnable downloads have verified GitHub-hosted attestations bound
    to this source, tag, signer workflow, OIDC issuer and exact run attempt.
    Exact platform-positive and wrong-role/missing/duplicate controls pass.
  - The latest stable API points to 0.9.1. Its public URL returns HTTP 200.
    Reviewed notes were applied after workflow success and match the release API.
  - Fresh independent Sol 6.1/high and Luna 6/high accepted release preparation.
    Luna flagged the notes-publication step; both accepted the explicit sequence.
    No workflow, product or dependency change was needed for that step.
  - Only version/lock metadata, notes and this register differ from accepted UI
    source `cc3326e7`, based on canonical main `e6a9d11b`. Product bytes and the
    dependency graph are unchanged. Dependency maintenance is a separate unit.
  - Update state `42/42`, About `143/143` (including actual-runtime equal `9/9`),
    startup `13/13` and toolbar `47/47` pass on the prepared version.
    R986/R990 are exact PROVEN; all anchors resolve.
  - Local portable and NSIS builds pass with publishing disabled. Strict built-
    ASAR packaging is `439/0`, without skips; every source file matches.
  - Actual unpacked 0.9.1 uses the frozen preload, clears equal availability
    in Main and on disk, keeps Welcome Reload/Edit disabled and TOC enabled,
    and passes native keyboard/menu/About checks. Both captures were viewed.
  - The hosted Windows job also passes strict built-ASAR packaging `439/0`.
    Evidence: session `c224c61c`, `files/release-091-source.json`,
    `release-091-asset-verification.json`, CLI attestation results and retained
    downloads/logs. Public notes match `docs/RELEASE-NOTES-0.9.1.md`.
  - Known legacy tab failures still prevent a full `npm test` pass. Release
    builds are not a hosted full-suite or cross-platform UI certification.
    No new timing claim; prior accepted performance limits still apply.
  - Windows/macOS are unsigned; macOS updates remain manual. No installation,
    live upgrade or personal-profile access. Primary checkout, other worktrees,
    origin and shared auth remain unchanged. This docs-only record leaves the
    published tag fixed.
- `menu-toolbar-grouping` - **PUBLISHED IN 0.9.1** (2026-10-21).
  - Sole writer: isolated `users/vinma-microsoft/menu-and-toolbar-grouping`,
    based on canonical main `e6a9d11b`, including released source `853c4f2a`.
  - About sits immediately above History, separated above and below.
    Toolbar: Reload/Open editor | TOC | menu; separators wrap with their actions.
  - Sol 6.1/high implementation; fresh independent Sol 6.1/high and Luna 6/high
    reviews both found no significant issues. No disagreement remains.
    UI acceptance is complete; verified 0.9.1 publication is tracked above.
  - Toolbar `47/47`, update state `42/42`, About `143/143`, focused About
    `33/33`, responsive `28/28`, theme `404/404`, document editor `60/60`,
    panels `59/59`, TOC `30/30`, reload `56/56` and zoom `54/54` pass.
    Source packaging is `427/0`, with built-ASAR checks skipped.
  - New R1064/R1065 and coupled R1049/R990/R1026 are individually exact PROVEN.
    All anchors resolve. Normal/narrow/high-reading-zoom toolbar captures and
    normal/narrow/150% web-zoom menus were viewed in light and dark.
  - Evidence: session `c224c61c`, `files/menu-toolbar-receipt.json`,
    `toolbar-r1.log`, `updates-r1.log`, `updates-ui-r2.log` and `exact-proofs-r1.log`.
    These are source UI checks; the release checks and limits are listed above.
  - Dependency assessment is read-only and kept in separate session artifacts.
- `release-0.9.0` - **PUBLISHED AND VERIFIED** (2026-10-21).
  - Release: [Markaloo 0.9.0](https://github.com/lostinsea/markaloo/releases/tag/v0.9.0).
  - Exact tagged source: `853c4f2a29375187147c3219c795c3f209ec95d7`.
    Annotated tag object: `f288e87bdc7d0263997d3dcdc450ae8719899e0f`.
  - [Workflow 39686726745, attempt 1](https://github.com/lostinsea/markaloo/actions/runs/39686726745)
    succeeded for Windows, Linux, macOS, provenance and stable publication.
  - All nine downloaded assets match API sizes and SHA256. All three updater
    manifests match version, intended platform artifacts, primary path, sizes
    and SHA512. All five runnable assets have verified hosted attestations
    bound to this exact source, tag, workflow and run attempt.
  - Sol 6.1/high and Luna 6/high independently accepted release metadata.
    Only versions, notes, release records and the real-runtime cache fixture
    differ from accepted combined source `670ef3e8`; dependencies and runtime
    source bytes are unchanged.
  - Release checks: update state `42/42`, About `140/140`, startup `13/13`,
    exact R986/R990 and local Windows portable/NSIS builds pass. Strict built-
    ASAR packaging is `439/0`, with no skips; every source file matches.
  - The actual unpacked app ran with a fresh isolated profile: About shows
    `0.9.0`, obsolete availability is cleared on disk, Welcome disables Reload/
    Edit and keeps TOC enabled. Its About screenshot was viewed.
  - Sol found a verifier gap that Luna initially missed: a manifest could select
    the wrong asset role. Exact platform/primary checks now reject substitutions
    and duplicates. Both reviewers accept the correction; actual release files
    pass. This changed session tooling, not release source.
  - Evidence: session `7c3d5e2b`, `files/release-090-source.json`,
    `release-090-asset-verification.json`, CLI attestation results and retained
    downloads/logs. Public notes match `docs/RELEASE-NOTES-0.9.0.md`.
  - Known legacy tab failures still prevent a full `npm test` pass. Release
    builds are separate evidence, not a hosted full-suite claim. The accepted
    combined R5 performance limits still apply to unchanged runtime bytes.
  - Windows/macOS are unsigned; macOS updates remain manual. No installer,
    live installation/upgrade, personal-profile access or Linux/macOS UI test.
    Primary checkout, other worktrees, origin and shared auth remain unchanged.
  - This release record is a docs-only follow-up; the release tag stays fixed.
- `combined-final-review` - **PUBLISHED IN 0.9.0** (2026-10-21).
  - Included units: TOC `02108b98`, editor/scroll `e8b41f8b`,
    toolbar `9ff824bc` and About `1e446a38`, based on canonical `4d614ee2`.
  - The isolated combined worktree owns this entry. Earlier unit entries describe
    their individual snapshots; all four units are included here.
  - Sol 6.1/high reconciled menu, scripts, HTML and proof-registry seams.
    Fresh independent Sol 6.1/high and Luna 6/high reviewed the full base delta
    and accepted the corrected affected revision in immutable `review-r4`.
  - Sol found the empty-list metadata hang; Luna later agreed. Actual Marked
    tokens and bounded execution prove the terminal-position guard, R1053.
  - Luna found stale-path/refused-admission rollback could re-enable actions.
    Sol initially missed it, then agreed. R1062/R1063 prove captured-owner
    restoration and the absence of a bogus watcher reassertion.
  - Reload/Edit are natively disabled without an admitted document, with command
    guards as well. TOC remains global; admitted empty files remain actionable.
    Repeated Edit preserves draft, history, selection, both scroll axes, render
    state and focus. Existing no-op behavior is preserved, not replaced.
  - Combined About cases retain two dirty editors, shared TOC, zoom and modal
    focus. Child failure/timeout/footer checks reject incomplete receipts.
  - `test:features` runs before legacy tabs in `npm test` and Windows CI.
    Final state/UI updates are `42/42` and `139/139`; toolbar `38/38`,
    editor `60/60`, scrolling `221/221` and panels `59/59`.
  - Startup `13/13`, source packaging `427/0` with two built-asar skips, and
    the directly affected reload/dialog/TOC/responsive/zoom/theme/table/visual
    suites pass. Standard `npm test` then exits 1 at the known baseline
    SEC-08 tab failures (`21/26`); no full-chain pass is claimed.
  - Required exact reverts `R169`, `R932` and `R985-R1063` are PROVEN.
    All anchors resolve. Earlier failed proof/test/performance receipts remain
    preserved; final assertions and footer parsing were not weakened.
  - Astra-guided corrections avoid repeated unchanged-tree verification,
    discarded non-table rows and unused synchronous semver range-module loading.
    Work-count/cache controls protect them without weakening validation.
  - Matched R5 passes every original timing budget on the final product bytes.
    The final settled callback p95 is 0.20 ms, with no rebuilds or Range reads.
    Small samples and retained first-open outliers limit tail claims; see
    `docs/PERF-AUDIT.md`. Final light/dark, narrow/zoom, multi-editor/About
    and disabled-Welcome screenshots were actually viewed.
  - Evidence: session `7c3d5e2b`, `files/final-combined-result.json`,
    `final-review-manifest.json` and the preserved immutable review snapshots.
  - Published with the accepted release above. Earlier unit entries retain
    their isolated gate evidence; final packaged/release checks are above.
- `grouped-toc-toolbar` - **PUBLISHED IN 0.9.0** (2026-10-21).
  - Isolated toolbar stream based on reviewed editor/scroll `e8b41f8b`.
    The separate About unit is not included.
  - Reload and Open editor remain document-scoped. A separated TOC button
    changes the shared drawer choice across all tabs.
  - Reuses `setSidePanel` and `readingSidePanel`; preserves Welcome's pending
    default, Notes exclusivity and independent document editors.
  - Sol 6.1/high implementation and fresh independent Sol 6.1/high and Luna
    6/high acceptance are complete. Neither final review has a blocker.
  - Both reviewers accept the shared-state design and final behavioral coverage.
    Sol's first-round reverse-scroll concern is corrected: distinct targets
    require real movement in both panes after every drawer/zoom change.
    No final disagreement remains.
  - Gates: real production-preload multi-tab/lifecycle tests, responsive and
    split/zoom geometry checks, individual exact revert proofs, viewed light/
    dark captures and a clean reviewed local commit.
  - Production-preload toolbar is `37/37`, panel lifecycle `59/59` and theme
    `404/404`. TOC `30/30`, responsive `28/28`, document editor `45/45`,
    editor scrolling `182/182`, zoom `54/54`, reload `56/56` and dialogs
    `53/53` pass. Source packaging is `416/0`; built-asar checks are skipped.
  - R1046-R1050 and inherited wrapping R1026 are individually exact PROVEN.
    All anchors resolve. Light/dark normal/narrow/high-zoom captures were viewed.
  - Standard toolbar command runs before the legacy chain in Windows CI and
    inside `npm test`. No full-chain, packaged-app or cross-platform claim.
  - The first keyboard probe omitted Enter's native character event and failed;
    the corrected native-input probe passes without changing product behavior.
    The original failure receipt is retained.
  - Evidence: session `b98cc07c`, `files/toc-toolbar-accepted.log`,
    `toc-toolbar-final-r2.log`, `toolbar-final-exact-proofs.log` and
    `toc-toolbar-*.png`.
- `document-owned-editor` - **PUBLISHED IN 0.9.0** (2026-10-21).
  - User-directed priority ahead of scroll acceptance, in this same worktree.
  - Each document owns whether its editor is open. Switching tabs restores
    that document's state; it does not enable editing in every tab.
  - Menu and new toolbar action only open the current document's editor.
    Repeated activation keeps edits, selection and history. The editor's
    explicit exit action retains save, discard and cancel protections.
  - Multiple documents may keep editors open. No forced closure of another
    document or shared-config change.
  - Bounded Astra/high lifecycle design, Sol implementation and fresh independent
    Sol 6.1/high and Luna 6/high review are complete.
  - Production-preload lifecycle coverage is `45/45`, including refused dirty
    admission and minimum-width toolbar hit testing. TOC is `30/30`, reading
    panels `47/47`, responsive layout `28/28`, dialogs `53/53`, tables `215/215`
    and theme `398/398`.
  - Late Exit cannot clear a newer session's checkpoint. Clean Exit flushes its
    pending preview. Both behaviors have production-preload regressions.
  - R56, R94-R97, R100 and R1016-R1026 are individually exact PROVEN.
    The restored Alpha/Beta editors and minimum-width toolbar captures were
    viewed. Two final full editor runs pass `45/45` after test-only frame
    scheduling was made independent of desktop occlusion. An earlier watchdog
    failure remains in the evidence; its cause is not conclusively established.
    The timeout was not enlarged.
  - One local editor/scroll unit; no risky partial staging of shared files.
    No full-suite, packaged-app or cross-platform certification.
  - Evidence: session `bcd79899`, `files/editor-scroll-final-receipt.json`
    and `files/document-editor-*`.
  - The separate TOC toolbar unit is tracked above. About is not included.
- `content-aware-editor-scroll` - **PUBLISHED IN 0.9.0** (2026-10-21).
  - Sole writer: this isolated scroll stream, stacked on reviewed TOC `02108b98`
    and canonical main `4d614ee2`. The separate About unit is not included.
  - Parser-bound source spans, measured textarea layout, cached bidirectional
    geometry and direct-input ownership are implemented and independently reviewed.
  - Two-way edit/preview scrolling follows content, including tall diagrams,
    wrapped prose and other unequal-height blocks. User input owns scrolling;
    selection, undo, document authority and normal reading remain unchanged.
  - Fixed budgets before candidate runs: settled sync callback p95 <= 4 ms
    and no full source/DOM scan per scroll; no self-sustaining scroll feedback.
    Open/render and split-entry p50/p95 may add at most 20% or 50 ms,
    whichever is larger, on the same mixed-height and existing plain fixtures.
  - Gates: reproduced mismatch, viewed before/after content landmarks in both
    directions, lifecycle/layout regressions, exact individual revert proofs,
    bounded timings and clean local commit.
  - Current TOC `30/30`, responsive `28/28`, panels `47/47`, zoom `54/54`,
    reload `56/56` and shared visual helpers `34/34` pass. Source packaging is
    `416/0`, with built-asar checks skipped.
  - Legacy tabs `21/26`, security `115/124` and render patch `105/109` fail
    identically by assertion name on the exact TOC base with the same fixtures.
    Their early exits do not certify the remaining legacy scenarios.
  - Reproduced and viewed mixed-height landmarks differ by 3,941.74 / 4,721.66
    pixels before, and 0.14 / 0.06 pixels after, in the two directions.
  - User-approved separate metadata keeps canonical HTML unchanged. A separate,
    inert metadata copy verifies complete structure/text, single-use identities,
    token ownership and source order before bindings cross to the real DOM.
    Parser-sensitive HTML gets one bounded opaque retry. Provenance and the
    scrolling controller are retained.
  - Checked-in cases cover full/light SVG, raw-text and table HTML equivalence,
    rejected metadata, repeated source occurrences, native input, layout and
    document transitions. Both suites run in `npm test` and Windows CI.
  - Long physical-line paragraphs have a linear work-count guard. Short-source
    tall images, hidden prefixes and shared preview rows have rejecting controls.
  - Fresh Sol 6.1/high and Luna 6/high independently accept the product/test
    design. Exact frozen-source scrolling runs both pass `182/182`.
  - R1005-R1045 and inherited R530 are individually exact PROVEN. R1019
    requires the three coupled history/selection failures and unrelated passes.
    Anchor and changed assertion-name inventories resolve.
  - Matched open/render and complete split-entry gates pass unchanged budgets.
    Settled callback p95 is 0.1 ms, with no rebuilds or source Range reads.
    Method, samples and honest limits are in `docs/PERF-AUDIT.md`.
  - Evidence: session `bcd79899`, `files/editor-scroll-final-receipt.json`
    and `files/scroll-*`. No full-suite, packaged or cross-platform claim.
- `toc-default-visible` - **PUBLISHED IN 0.9.0** (2026-10-21).
  - Sole writer: this isolated TOC stream, based on canonical main `4d614ee2`.
  - Missing, invalid or unreadable `readingSidePanel` uses TOC. Valid saved
    `closed`, `toc` and `notes` choices keep their behavior.
  - Sol/high implemented the focused fallback, reading-fixture updates and
    current-state docs. Fresh independent Sol/high and Luna/high reviews are
    complete.
  - Gates: disposable-profile first open/restart, exclusive panels, headings,
    accessibility, storage refusal, exact revert proofs and viewed fresh capture.
  - This unit adds no preference migration, per-document state or About feature.
  - Corrected fallback and focused fixture pass. Panel route is `47/47`
    (`panels-final.log`); TOC is `30/30` (`toc-final.log`); source packaging is
    `414/0`, with built-asar checks skipped (`packaging-final.log`).
  - R932 and R1000-R1004 are individually exact PROVEN
    (`panel-proofs-welcome-fix.log`). Fresh Welcome-open and document-argument
    startup captures were viewed. All anchors resolve (`anchors-final.log`).
  - Full baseline reading timed out on unchanged source (`reading-baseline.log`).
    No full-reading-green or packaged/installed/cross-platform claim.
  - Before repeated first-open measurements: fixed budget is +20% or +50 ms
    (whichever is larger), for both p50 and p95 on this disposable heading fixture.
  - Corrected first-open p50/p95: baseline `112.96/113.11 ms`, candidate `116.99/117.71 ms`;
    within the fixed budget. Method and limits are in `docs/PERF-AUDIT.md`.
  - Evidence: session `f9bc2d56`, `files/panel-*`, `panels-*`, `toc-final.log`.
  - Round one: Sol found no blocker; Luna found the unsaved fallback opened
    TOC over empty Welcome. Corrected that no-document regression by deferring
    only the unsaved default until document admission. An explicit Welcome
    choice cancels the pending default. Exact proofs, measurements and clean
    targeted suites repeated on the corrected source.
  - Fresh GPT-6.1 Sol/high and GPT-6 Luna/high round-two reviews both found no
    significant issues. No remaining disagreement. Failure/supersession during
    open was reviewed from control flow, not newly exercised by this unit.
  - Unit commit `02108b98` is included in the combined release above.
- `about-update-status` — **PUBLISHED IN 0.9.0** (2026-10-21).
  - Sole writer: isolated `users/vinma-microsoft/about-and-update-status`,
    based on canonical main `4d614ee2`. No primary-checkout changes.
  - Design: GPT-6 Astra/high. Implementation/evidence: GPT-6.1 Sol/high.
    Final fresh GPT-6.1 Sol/high and GPT-6 Luna/high reviews found no significant
    issues and no remaining disagreements.
  - Actual menu: File and View flyouts; Edit Mode is in File. About follows
    that existing Edit Mode item. No native menu or unrelated menu redesign.
  - About and the startup notice share Main-owned state. Only validated newer
    version metadata persists in the existing profile settings file.
    Cached availability never grants download readiness or install permission.
  - Opening About does not check. Explicit checks, downloads and protected
    installation use fixed commands; concurrent actions coalesce. A lower live
    offer leaves a newer remembered version explicitly unconfirmed.
  - All platforms disable ordinary-quit installation. Safe installer failures
    allow a retry with fresh status. Ambiguous portable handoffs require restart
    and block another launch. Genuine cancellation preserves dirty documents.
  - Disposable-profile/provider tests use the production preload. State is
    42/42; Windows UI/provider/restart/portable phases are 119/119. Shared dialogs
    are 53/53; independent Main host is 104/104; startup is 11/11.
  - Source packaging is 419 passed, 0 failed, with two built-archive checks
    skipped. Controlled diagnostic FAIL lines are intentional negative controls,
    not failed packaging assertions.
  - R169 and R985-R999 are individually exact PROVEN. All anchors resolve.
    R997 first hit a fixture watchdog; its clean rerun is exact PROVEN. The
    failed receipt is retained rather than counted as a pass.
  - Light/dark and narrow 150% screenshots are viewed. Compact About keeps
    Check, status and Download visible, with keyboard dismissal/focus covered.
  - Fixed measurement budgets: startup p50/p95 no more than +100/+200 ms;
    representative plain-document open p50/p95 no more than +30/+60 ms.
    Final samples stay within them; PERF-AUDIT records the method and limits.
  - Reviews agreed on Main authority, safe/ambiguous portable boundaries and
    disabling install-on-quit. Sol's retry/platform findings and Luna's lower-
    offer finding are corrected and independently accepted.
  - Evidence: session `4d62cd4c`, `files/final-*.log`,
    `review-fixes-proofs.log`, `retry-proof-final.log` and retained screenshot/
    JSON batches under this worktree's `tmp/about-updates`.
  - The legacy tab suite stopped at the same SEC-08 control-subscription point
    on canonical baseline and candidate. Both were explicitly terminated after
    no progress. Old event-only/raw-IPC updater fixtures are not a protection
    certificate; the readiness gate remains intact.
  - These isolated unit checks do not certify the full suite, packaged UI,
    live installation or macOS/Linux runtime. Final release checks are above.
    No real profiles/documents/logs or installer execution.
- `release-0.8.1` — **PUBLISHED AND VERIFIED** (2026-10-19).
  - Release: [Markaloo 0.8.1](https://github.com/lostinsea/markaloo/releases/tag/v0.8.1).
  - Exact tag source: `5633221d4205fc59fb84f80256a74083418add30`.
    Annotated tag object: `1c8959daa08c2230986b36faaec46888c52053f6`.
  - [Workflow 39322514065, attempt 1](https://github.com/lostinsea/markaloo/actions/runs/39322514065)
    succeeded for Windows, Linux, macOS, provenance and publication.
  - All nine downloaded assets match API sizes and SHA256. All three updater
    manifests match version, filenames, sizes and SHA512. Provenance for every
    runnable download matches the exact source, tag, signer workflow and run.
    Windows/macOS remain unsigned; macOS updater limitations are unchanged.
  - Evidence: session `f908fe61`, `files/release-081-source-receipt.json`,
    `release-081-workflow.json`, `release-081-asset-verification.json`,
    `release-081-provenance-summary.json` and the retained verification outputs.
  - User requested version 0.8.1 with all current completed work, including zoom.
  - Sole release writer: this isolated dialog stream. Includes reviewed reload/
    dialog commits `6b876066` and `7d97a8eb`, installer `cccf6b51` with its
    cancellation-status note `a767b9c6`, and reading zoom `70ab9947`.
  - Integrated from canonical main `54b8ddd8`. Publication used an explicit
    canonical destination and the existing owner login. Shared Git configuration
    and the primary checkout were not changed.
  - Installer and zoom were integrated serially. Existing/custom installation
    folders stay unchanged; new installs default to Markaloo. No PC installation
    or cancelled updater investigation.
  - Combined zoom/reload input check found modifier-wheel changed the reading
    preference behind a modal. Dialog capture now blocks that shortcut; normal
    and split reading at 160% cover cancel, approval and the persisted value.
    R984 owns the exact sensitivity proof.
  - Gates: independent release-delta review, matching package/lock versions,
    packaging check, tag-source verification, successful build/attestation/
    release jobs, downloaded asset hashes and updater-manifest checks.
  - Integrated source: reload `56/56`, document dialogs `53/53`, Main-owned
    host `104/104`, real quit/relaunch zoom `54/54`, themes `398/398`.
    Windows portable and NSIS builds succeeded; strict built-archive packaging
    is `426/0`. No installer was executed.
  - Installer R946/R953/R952, zoom R954-R959 and modal interaction R984 are
    individually exact PROVEN on the combined source; all anchors resolve.
    R955 needed a rerun after its child watchdog expired. The first theme run
    also timed out; its unchanged rerun passed. Both failed receipts remain.
  - Fresh independent GPT-6.1 Sol/high and GPT-6 Luna/high combined-source
    reviews found no significant issues and no disagreements. They reviewed
    source, not installed behavior or future hosted build results.
  - Combined normal/split 160% reload screenshots were viewed. Evidence:
    session `f908fe61`, `files/release-081-*`. The app was not installed;
    built-archive checks are not packaged-UI or live-upgrade certification.
- `reload-dialog.all-dialogs` — **PUBLISHED in 0.8.1** (2026-10-19).
  - All inventoried app-owned messages and confirmations use shared themed
    cards or an independent Main-owned themed host. Existing themed input
    editors keep their behavior and gain responsive bounds. Image, Mermaid
    and table child windows use canonical app palettes and bundled fonts.
  - Reviewed unit `7d97a8eb` builds on `6b876066` in the same isolated branch.
    The 0.8.1 integration above preserves both commits.
  - `docs/DIALOGS.md` records entry-point coverage, authority and exclusions.
    Native file/directory pickers, platform security/authentication and
    installer UI remain native. Only failure of the independent themed host
    permits native shutdown or terminal-error fallback.
  - Retained-context Astra's authority/design pass and Sol/high implementation
    are complete. Independent Sol/high and Luna/high final reviews have no
    remaining blockers.
  - Review corrections protect private controls and screen-reader labels from
    document ID collisions, and retain current Main questions after document
    renderer loss. Luna's additional expiry-control concern is covered without
    allowing the polling timer to satisfy the assertion.
  - Queued answers stay bound to their question. Async paths revalidate their
    state; Main retains approval, evidence and shutdown authority. Genuine
    unsaved edits and exact save/discard/cancel outcomes remain protected.
  - Passes: document-window dialogs `53/53`, Main-owned host `104/104`,
    retained reload `48/48`, document sessions `68/68`, themes `398/398`,
    source packaging `413/0`, with built-asar checks skipped.
  - R966-R983 are individually exact PROVEN. R320, R349, R361, R454, R820,
    R821, R832, R854 and R960-R965 are reproven. Receipts:
    `dialogs-exact-proofs-r1.log`, `dialogs-exact-proofs-r2.log`,
    `dialogs-retained-proofs-r1.log`. Failed initial proof receipts are retained;
    the corrected tests bind AX results to the actual dialog and do not wait
    for evaluation replies from a destroyed child. Mutation writes are restored.
  - Light/dark action, error, input, independent-host and retained reload
    screenshots have been viewed, including narrow windows at 150% zoom.
    Popout palette/font screenshots have also been viewed.
  - Evidence is under this session's `files/dialogs-final` directory. Legacy
    raw-IPC tab/owned-read and popup paths still have their known missing-bridge
    limits. No full-suite, packaged-app or cross-platform certification.
  - Included in the user-authorized 0.8.1 publication above. No primary-checkout
    changes, PC installation or cancelled updater diagnosis.
- `reload-dialog` — **PUBLISHED in 0.8.1** (2026-10-19).
  - Isolated branch: `users/vinma-microsoft/clear-themed-reload-dialog`.
  - Base matches canonical `lostinsea/markaloo` main at `54b8ddd8`.
  - The protected reload confirmation uses an accessible light/dark dialog.
    Its reason distinguishes disappearance/reappearance with the same name,
    a changed location, and a separate protected earlier copy.
  - Main keeps the original transaction and repeats its full validation after
    the fixed asynchronous response. Ordinary commits stay synchronous.
    Genuine unsaved-edit protection and historical retirement are unchanged.
  - Astra's bounded design handoff and Sol/high implementation are complete.
    Fresh independent Sol/high and Luna/high final reviews found no code issues.
    Both requested direct Main race coverage, which is present. Sol's separate
    background-owner, frame-identity and invisible-focus findings are corrected.
    Luna's final evidence-status correction is reflected in this entry.
  - Production-preload suite is `48/48` (`reload-focus-final.log`);
    source packaging `404/0`, with built-asar checks skipped
    (`reload-packaging-wording-final.log`). Light/dark and narrow/150%
    screenshots, including a long literal filename, have been viewed.
  - R854 and R960-R965 are individually exact PROVEN. Receipts:
    `reload-exact-proofs-r1.log`, `reload-wording-focus-proofs.log`.
    All mutation writes were restored; `reload-anchors-final.log` resolves.
    The wording proof was repeated after the user's correction.
  - The old owned-read focused route still stops on its missing raw `invoke`
    test bridge (`reload-owned-core-r1.log`). It does not certify F22's updated
    legacy observers. R854 uses the same named controls in the new
    production-preload route. Large-file/startup performance and built or
    installed application behavior are not certified by this unit.
  - Session `f908fe61` artifacts hold the logs; `files/reload-final/` holds
    viewed final screenshots, the bounded ordinary-reload samples and source
    hashes. Current behavior and timing limits are in CUSTOMIZATIONS/PERF-AUDIT.
  - Included in the user-authorized 0.8.1 publication above. No PC installation.
  - The original focused scope did not include installer/reading work; the
    later release authorization above includes both reviewed units. Cancelled
    updater diagnosis remains excluded.
  - Baseline: packaging `404 passed, 0 failed` (built-asar checks skipped);
    full tabs `33/34`, stopping on the existing missing `invoke` test bridge.
    The isolated real watcher reproduced the native warning after deletion and
    recreation; Cancel kept the original clean document. Receipts:
    `reload-*-baseline.log`, `baseline-native-options.json`, `baseline-app.png`
    in session `f908fe61` artifacts. The baseline app screenshot was viewed.
- `installer-directory-followup` - PUBLISHED in 0.8.1: the v0.8.0
  Windows installer defaults even a fresh installation to a folder named
  `Folia`. Current source defaults to `Markaloo` and preserves a recognized
  existing location, as the user chose. The installer compiled, packaging
  passed 417/417, R946/R953/R952 were proven, and independent Sol/Luna reviews
  found no significant issues. No installer was run and no existing install
  was moved. A separate check found that v0.7.1 checks for updates once after
  startup, with no periodic retry; the old feed detects 0.8.0 today. The user
  ended the notification investigation after it worked on another machine;
  the original report was not diagnosed and no updater behavior was changed.
  Included in the user-authorized 0.8.1 release above.
- `persistent-reading-zoom` - PUBLISHED in 0.8.1; originally reviewed in isolation from canonical
  `main` at `54b8ddd8`. One app-wide reading percentage must survive document
  opens, new reader windows and quit/relaunch. Existing steps, reset, diagram
  zoom and export behavior stay unchanged.
- Zoom handoff: Astra traced controls, startup, mode changes and preference
  storage; Sol/high implemented synchronous validated preference restore,
  shared user-input persistence and same-profile reader synchronization.
  Disposable-profile regressions reproduced the missing persistence on baseline
  source (36/44). Zoom is 54/54; existing reading 296/296, responsive layout
  28/28, tables 215/215 and source packaging 404/0 (built-archive checks skipped).
  R954-R959 are individually exact PROVEN; anchors resolve. Normal/split 160%
  screenshots were viewed. Bounded before/after timings meet their fixed budgets;
  method, numbers and limits are in `docs/PERF-AUDIT.md`.
  Responsive layout timed out twice before a 28/28 rerun; its baseline is also
  28/28. The patch suite is 105/109 on both baseline and changed source, with
  the same external-opener setup failures and harness exception; not full green.
  Fresh independent GPT-6.1 Sol/high and GPT-6 Luna/high reviews found no
  significant issues; no reviewer disagreements or corrections were raised.
  Final unmutated zoom rerun is 54/54. Included in the user-authorized 0.8.1
  release above; combined source also passes 54/54. This is not a full-suite-green
  or installed-upgrade claim. No real profiles are used.
- The Markaloo rebrand, feather icon, and reviewed table/TOC and Mermaid-label
  work are published together as [v0.8.0](https://github.com/lostinsea/markaloo/releases/tag/v0.8.0).
  The repository is `lostinsea/markaloo`; old release links still redirect.
  Existing installs keep their profile, app ID, updater cache and install folder.
- The combined source was reviewed independently by Sol, Terra and Luna; the
  final round found no significant issues. Release and verification receipts
  are below. No PC installation or old-to-new upgrade was performed.
- `reading-improvements` is published as v0.7.0.
- `mermaid-dark-boundaries` is published as v0.7.1 after the user's local test.
  Completed release and verification records are below.
- Existing P2 and nonblocking follow-ups keep their recorded scope and status.

## Update protocol

Read this before editing the file; the value of the register is entirely in it
being current and stable.

1. **Update this file whenever an item starts, finishes, or splits.** Not at the
   end of a wave, not "when things settle" — at the transition. An item that
   changed state in the tracker but not here has already begun rotting.
2. **IDs are stable and are never reused.** `w2-sec08` means the same thing
   forever. If an item is dropped, mark it `DROPPED` with a one-line reason
   rather than deleting the row; a silently vanished ID is indistinguishable
   from a forgotten one.
3. **Splitting keeps the parent.** When an item is broken into subtasks, the
   parent ID stays and gains a nested list. New subtask IDs are namespaced under
   the parent in prose (`w2-f22` → `design-review`, `main-protocol`, …) so the
   totals stay honest — see *Counting* below.
4. **One item, one place.** An item lives in exactly one group. If it plausibly
   belongs to two, pick the one that owns its completion criteria and
   cross-reference from the other.
5. **Evidence, not assertion.** Any number in this file must cite where it was
   measured. This repository's standing rule is *measure; do not reason from the
   code* (`.github/copilot-instructions.md`), and it applies to the tracker too.
   If there is no measurement, say so explicitly rather than estimating.
6. **Completed items move to "Completed recently"** with their commit SHA, and
   are pruned from there once the detail has landed in a permanent document.
7. **Scope decisions are recorded, not just applied.** When the maintainer
   narrows, defers or splits an item, add a dated row to *Maintainer decisions on
   record* and state what the decision costs as well as what it saves. A scope
   change with no recorded reasoning gets re-litigated by the next reader.

## Status legend

**Current continuation model policy (explicit user correction).** Latest GPT
Sol with high reasoning implements; latest GPT Astra performs deep research;
two independent latest GPT Sol/high and GPT Luna/high contexts review.
This supersedes the historical Folia role table for this continuation only.
Substantive proof, performance, source-ownership and release rules remain.

**2026-10-12 release priority correction (explicit user decision).** The
identified Save-alias edge case, hosted shutdown failure and ordinary hosted
CI repair/full-green run are P2, deferred and nonblocking for this release.
This narrows the earlier all-Wave2 release contract only for those cases; it
does not mark their evidence passed or the historical register complete.
The native cross-check remains 501/506, separately from the retained alias
506/506 result. The unfinished alias implementation/tests/reverts are preserved
outside the shipping tree in the continuation's
`wave2-identity-p2-retained-20261012.patch`; its interrupted proof has no verdict.
The mutation was restored and the renderer again matches the committed Mermaid
source. Primary checkouts and failed/skipped hosted evidence are unchanged.

**Renderer isolation remains release-blocking, including responsiveness.**
The user explicitly retained isolation and required no visible performance
regression. The first production bridge consumer is implemented: existing
owned clean-tab disk read, fixed validated method, unchanged main authority and
synchronous no-read fast path. Focused real-Electron baseline is 26/26,
source packaging 360/0; R714-R718 and R735-R737 are individually exact PROVEN,
and the changed test-publication anchor's R675 retains its declared two failures
with product controls passing. Evidence: `owned-bridge-focused-r3-20261012.log`,
`owned-bridge-packaging-r2-20261012.log`,
`owned-bridge-exact-proofs-r2-20261012.log` in the continuation artifacts.
Fresh Sol/Luna reviews converge after Sol identified and the writer corrected
malformed/positive probe counter coupling. Main-window Node/isolation/sandbox
flags are not yet changed; remaining authority/browser/harness transitions and
final-source representative performance measurements are still pending.
Neither functional passes nor the skipped historical comparison certify final
isolation performance. Existing numerical contracts are unchanged.

**Second production bridge consumer — IMPLEMENTED / PROVEN.** One-use
main-issued multi-select extra-file grants now cross fixed `readDialogExtra`;
main's grant/session/sender and post-read checks remain authoritative.
The original batch/replay/stale-read scenarios are reused in a bounded focused
route, with malformed-envelope/response, fixed-field and subsequent ordinary
open controls. Baseline evidence is `dialog-bridge-focused-r1-20261012.log`
and the final split-stream run; R710-R712, R736 and R738-R740 are exact PROVEN
in `dialog-bridge-exact-proofs-r3-20261012.log`, with source restored.
Source packaging is 361/0. Final unmutated focused baseline is 59/59
(`dialog-bridge-focused-final-20261012.log`). Initial review disagreement:
Sol caught a virtual suite property typo that Luna missed; the writer corrected
it. Luna subsequently identified that the isolated probe's missing-batch
refusal did not prove live-grant sender isolation; that evidence claim is
corrected, and live-grant cross-sender coverage remains an isolation gate.
The first
mutation attempt exposed the already deferred lone shutdown diagnostic after
an empty-window teardown. The focused route now also verifies an ordinary
authenticated open after the refusals; no transcript rule was relaxed for it.
Main-window security flags and performance qualification are still pending.

**Document control-plane transition — IMPLEMENTED / PROVEN, unintegrated.**
Actual selection, watcher, quarantine, deletion-query and retirement consumers
now use fixed validated preload methods, including the dynamic tracking-intent
branch. Main authority and send/synchronous ordering are unchanged; this adds
no IPC, content read or digest. Both independent Sol/Luna design reviews
requested nullable query/retirement results, ordinary versus adopted selection,
background quarantine and live-state retirement controls; Sol additionally
identified the dynamic caller outside the original read ranges. Registration
is still provisional: this port tranche does not justify changing production
security flags or claiming qualified responsiveness. Focused boundary and
actual deletion/close evidence is 72/72, including main's live unacknowledged
retirement refusal and the actual reader-confirmed close. Source packaging is
364/0. R753-R755 and affected shared R736/R746/R747 are individually exact
PROVEN in `document-control-exact-proofs-r1-20261013.log`; source restored.
Fresh independent implementation reviews both found no blockers or
disagreement. Boundary spies and the temporary bridge observer remain
transitional Node-enabled test instrumentation, not final isolated-production
evidence. Next is main-issued admission and restore authority: moving these
calls alone does not authorize renderer-chosen paths. Legacy session
compatibility and the hot-path metadata IPC must be preserved and measured,
not renamed into an authority or performance certificate.

**Main-issued admission/restore authority — IN PROGRESS (2026-10-13).**
Independent Sol/Luna design feedback agrees that permission, a byte/version
snapshot and deletion retirement are separate facts. The implementation must
bind physical identity to the actual read, require admitted references at
every authority sink, retain history separately from retired Save ownership,
and make legacy import crash-safe and private before document processing.
The exact legacy session may be grandfathered once with explicit provenance;
that is compatibility, not a claim of historical main approval. No current
page-supplied path list or corrupt-manifest fallback may reopen import.
Restore ordering, unavailable entries and pending-Save settlement/queue tails
remain required. Production security flags and performance acceptance are
still open; the coding handoff is bounded and has a single product writer.

**Admission implementation review — CORRECTIONS ACTIVE, not qualified.**
The frozen real-Electron consumer run is 81/81, private startup/migration
47/47, and source packaging 364/0 in
`.context-viewport-evidence/admission-frozen-*`; these are pre-correction
results, not final acceptance. Both fresh Sol/Luna reviews found permanent
history quota exhaustion. Sol additionally identified superseded-reference
resurrection, a Save-tail ABA window, loss of the newest queued layout on
ordinary quit, executable-bit directory misclassification and an incomplete
alternate-spelling read observer. Luna identified retired historical IDs
accepted into live layout and synchronous Main persistence; Sol also requires
persistence coalescing and measurements, without claiming an observed slowdown.
The single writer is correcting lifecycle fences, live-layout authority and
durable asynchronous persistence in a bounded phase. Prior profiles/evidence
remain retained. The newly introduced quit/layout defect is in scope; it is
not the deferred hosted-shutdown campaign. Existing restore proofs need
equivalent new anchors and actual reproof, and the private session suite needs
normal test wiring. Provisional path routes, remaining privileged consumers,
production security flags and final responsiveness remain open.

**Admission R2 correction — frozen for targeted validation/review.** Both
independent reviewers found the invalid adopted-baseline cleanup and an
unawaited legacy-localStorage frozen-restore oracle. These are corrected without
weakening the preload validator or sentinel. Sol additionally found restored
entry protection surviving a close during held persistence; authenticated
live layout/retirement now consumes that protection before disk acknowledgement,
and successful obsolete writes do not reject merely because a submitted tab
closed. Luna additionally found packaged README incorrectly pointing inside
the excluded archive; both handlers now share the extra-resource/dev helper.
The focused race starts from actual Main restore snapshots, holds the rename
and closes the protected tab. Frozen restore uses approved saved IDs and awaits
the real consumer. Quit captures its final viewport before freezing later layout
submissions. Initial corrected focused evidence is 101/101
(`admission-correction-focused-r6.log`); subsequent README/viewport additions,
equivalent R647/R648 controls, new exact proofs and fresh independent reviews
are pending. Private migration now has a definitive controller aggregate footer.
This is not final isolation, performance qualification or release acceptance.

**Admission R3 correction — targeted baseline passed; proofs/review pending.**
Sol additionally found older provisional owners stranded by spelling-less
retirement-floor lookup, native alternate spellings bound to the wrong logical
tab, and quit acknowledging an old layout while restore was pending. Luna
found the ordinary-suite persistence fixtures still treating localStorage as
session authority. Both reviewers support authenticated spelling lookup,
separate exact logical tabs for differently spelled admitted opens, and
cancelling pending restore before submitting a fresh acknowledged quit layout.
The shared physical target and Save/deletion protections remain unchanged;
opening an alias does not rebind or overwrite a dirty existing tab.
The targeted real-Electron baseline is 122/122
(`admission-r3-correction-focused-r2.log`), private startup/migration is 47/47
(`admission-r3-private-r1.log`), and source packaging is 365/0
(`admission-r3-packaging-r1.log`). The first corrected run was 119/122: its
reopen wait was already true, its held-restore fixture reused historical
approval, and a fixture junction prevented cleanup. The corrected tests await
a new reference, use a genuinely new admitted file and unlink their owned
junction. Neither failure nor the previous interrupted audit is qualification.
Ordinary-suite Main-owned fixtures, exact new/affected reverts and fresh final
reviews remain pending. The Node-enabled transitional suite is not final
renderer isolation or responsiveness evidence.

**Admission R4 correction — behavioral baseline passed; not qualified.**
Fresh Sol found a persistent layout-write failure automatically reissuing quit,
and already-delivered unbound restore references revoked by a concurrent native
open. Luna found the native-ticket consumer silently ignoring a resolved-false
acceptance. Both support explicit refusal notification and delivered-reference
protection with bounded reclamation. Main now protects the successful returned
batch across epoch/same-path pruning, reclaims its unused references on the next
authenticated restore without dropping adoption-grant holders, and permits a
bounded transient reference only for readmission of an existing batch entry.
Binding clears the delivered marker; retired/dead-scope cleanup stays unconditional.
The race parks the native delivery after real admission, releases the successful
restore first, and executes actual restored-owner registration, Save and close.
The full-batch and repeated-unused-batch controls cover retention and capacity.
Persistence failure now enters the existing explicit Main fallback question,
with accurate layout-loss and unsaved-work warnings and Cancel as both default
and Escape. It does not automatically authorize exit, clear the import latch,
overwrite a corrupt manifest or reimport legacy page state. The explicit
fallback follows the existing document-session/continuation checks; it does
not claim a durable layout or a normal renderer phase-two success.
The healthy baseline is 134/134 (`admission-r4-correction-focused-r3.log`),
private startup/migration 47/47 (`admission-r4-private-r1.log`) and source
packaging 365/0 (`admission-r4-packaging-r1.log`). The earlier 41/42 run caught
a misplaced helper extraction at runtime; the subsequent 132/133 run caught
the test assuming closeTab returned a boolean. Both are retained failures,
not qualification. The ordinary generation-matrix reset fixture now begins
from a real native admission; its complete cross-check is pending.
Final independent reviews and exact new/affected mutations are still pending;
draft anchors resolving is not proof. Isolation flags, remaining ports and
representative final-source responsiveness remain open.

**Admission R5 correction — focused follow-up active.** The frozen focused run
passed 134/134 (`admission-r5-focused-r1.log`); the ordinary cross-check ended
346/351 (`admission-r5-ordinary-tabs-r1.log`), retaining the three deferred
navigation/shutdown failures and aborting at a legacy unadmitted restart fixture.
Sol found relative native arguments missing absolute logical tab matches, and
final quit saving fresh scroll alongside an obsolete heading anchor. Luna found
no significant issue; this is not unanimous approval of those defects.
Logical matching now normalizes absolute spellings without resolving aliases or
folding case. Final quit captures both position fields using the existing anchor
helper. Controls exercise an actual relative open/reopen and an overflowing
document restored after a real renderer restart. The affected ordinary terminal
fixtures now obtain a native admission before testing restart recovery. R779/R780
are drafted, not proven; R765/R770 anchors were updated with their mechanisms
preserved. The first follow-up passed 139/140; its setup used integer equality
against a scroll position quantized to 523.2 CSS pixels on this display. The
one-pixel setup tolerance matches the actual-restoration control; that control
and both corrected behaviors already passed. The failed log is retained.
The corrected focused run passed 140/140 (`admission-r6-focused-r2.log`).
Both the restored viewport and native refusal captures were actually viewed.
The latest anchor audit resolves; it is not proof. Fresh independent reviews,
the ordinary cross-check and exact proofs remain pending.

R6 Sol found no new product defect, but caught the ordinary fixture creating a
second provisional tab after its native admission (345/351, retained). Its two
producers now reuse the actually admitted active tab; the strict restart oracle
is unchanged. Luna found no significant issue. Sol also identified R250's
activation mutation colliding with the new restore supersession fence, and
R779's duplicate-layout error reaching the global sentinel. These draft-proof
defects need bounded empirical correction, not new product behavior or blanket
diagnostic suppression. The selected live-name audit passed for private session,
packaging and focused controls; it does not prove a mutation.
R250-R253 now reuse the existing focused batch journey rather than the deferred
ordinary shutdown campaign. R250 explicitly neutralizes its own activation's
restore supersession as a compound probe, retaining token/open-intent/freeze
checks and the complete-batch positive control. This mechanism and R779's exact
additional sentinel evidence are being checked empirically in a serialized
mutation phase. No draft or failed attempt is marked proven.

**Admission proof correction — serialized, product bytes restored.** The first
mutation window qualified R251/R252, but R250/R253/R765/R780 timed out and R779
was collateral; all product hashes were restored exactly. The batch-only
selector reuses the same existing batch tests without the unrelated quota and
admission journeys. Its actual window destruction now precedes the footer,
rather than weakening transcript-tail acceptance. R250/R251/R252 subsequently
qualified (`admission-r7-batch-proofs-r2.log`); R250 is explicitly compound.
R253 exposed two coupled oracles: ordering wrongly depended on active selection,
and unreadable-extra recovery combined retention with selection. Ordering and
retention now remain independent controls; selected-document preservation has
its own assertion. R779 constrains the observed duplicate-layout sentinel hit,
without any mute. The restart oracle now compares against the captured live
viewport, not mutated persisted scroll, after fonts and real paint frames settle;
it does not wait for the desired answer to become true. Corrected exact reruns
and independent test/proof reviews remain pending.

**Admission foundation — reviewed and proven on retained product bytes
(2026-10-13); remaining isolation sinks are still transitional.** Main-issued
native descriptors/tickets, private one-time legacy capture, approved-ID
restore and asynchronous coalesced layout persistence are implemented. R8
fixed a real synchronous bootstrap defect: assigning `event.returnValue`
at handler entry sent a refusal before the accepted branch could reply.
Every branch now sends exactly one verdict. The private test observes the
actual first preload request in Main, verifies the sender/frame/application
URL/nonce setup without exposing the nonce, and R760 fails exactly its declared
replay assertions when the one-use guard is removed. Final private startup
and migration is 54/54 (`admission-r11-private-r1.log`); source packaging is
365/0 (`admission-r11-packaging-r1.log`), not installed-artifact qualification.

The delivered-owner Save/close oracle now owns strict live-layout checks;
the independent same-path native-open control performs an actual owned read.
R761/R772 accurately name their coupled consequences. R769's dedup control
begins from its own real exact logical admission and requires an observed new
reference, not a discarded wait result. R8/R9 exact mutation logs qualify
the new/affected records, including R250-R253, R647/R648 and R756-R780.
R250 and R647/R648 remain explicitly compound probes. Failed setup, vacuous,
collateral and timed-out attempts stay retained; R733/R734 have no verdict.
Each completed proof window verified exact source restoration.

The final lifecycle-only baseline is 117/117 and R769/R102 are individually
exact PROVEN in `admission-r11-selected-proofs-r1.log`. This selector ends before
capacity stress and the subsequent final-quit viewport, persistence-failure and
packaged-README scenarios; those retain their earlier full-run/proof evidence,
not coverage from the final lifecycle run. Real ordinary-open, sentinel and
teardown controls remain. The full focused selector's
120s functional watchdog is unchanged: its R10 attempt timed out at quota
open 408 after 113 passing checks and is not a pass or performance result.
The earlier complete R9 baseline remains 143/143. All product hashes are
unchanged since the converged R8 review; only the later oracles/selectors changed.

The ordinary R9 cross-check was 514/525. Its concurrent-Save assertions sampled
while Main still reported two pending operations; both completions arrived
afterward. The test now proves two synchronous dispatches and awaits the
existing correlated settlement promise with a finite bound, never desired
content. The corrected ordinary R11 run is 524/527: all eight additional
Save/reload/late-edit assertions and installed-restart controls pass; only
the three explicitly deferred navigation cases fail. The intervening R10
early-switch abort remains retained, not attributed to the environment or
declared reproduced/fixed by the fresh passing diagnostic probes.
Fresh Sol/Luna feedback converges on the final oracle changes; Sol's ignored
reopen-wait finding was accepted and corrected, while Luna had not identified
it. Sol also caught an understated description of the lifecycle selector's
omitted scenarios; that evidence-scope wording is corrected. No outstanding
review disagreement remains on this tranche.

**Save/reload transport — IMPLEMENTED / PROVEN; review converged, unintegrated.**
The actual Save/reload/result-acknowledgement callers now use three fixed
validated preload methods. Save and reload retain same-stack dispatch; result
acknowledgement retains asynchronous rejection and exact boolean retry replies.
Metadata is copied and validated; document text is type-checked and passed
through verbatim, with no new IPC, read, digest or content scan.
Both fresh Sol/Luna design reviews support the bounded transition; Sol additionally
required restoring unsent reload bookkeeping and retaining its update prompt.
The actual caller now surfaces delivery errors and restores only its own sequence.
Boundary controls preserve full Unicode/CRLF/NUL document text and empty content;
real queue controls prove pending-before-dispatch, Main serialization, acknowledged
outcomes and rejected delivery without disk writes or lost edits. Independent
Sol/Luna implementation reviews found no product blockers. Sol's nonblocking
queue-byte/reentrant coverage gaps and Luna's underlying-send-throw gap are
corrected, with no outstanding disagreement.
The final owned baseline is 46/46 (`transport-owned-final-r3.log`); final queue-only
is 12/12 (`transport-queue-final-r4.log`). An earlier existing F22 focused
cross-check is 75/75
(`transport-queue-baseline-r3.log`); its filename does not make it the narrow
queue-only selector. R782 and R784-R788 are individually exact PROVEN in
`transport-exact-proofs-r2.log`. That combined attempt remains nonpassing:
R102 exposed the later refusal test reusing the conflicted queue tab.
The refusal test now uses a separate actual native-dialog-admitted editable
document, with explicit descriptor/DOM/editor setup and unconditional chooser
restoration. R102, R781 and R783 are individually exact PROVEN in
`transport-queue-exact-proofs-r4.log`; each completed window restored source
hashes exactly. The failed plain-path fixture attempt remains retained; it did
not supply Main approval and cannot prove admitted setup.
Both independent reviews also converge on the final decoupled native fixture
and its unconditional cleanup. This is not final isolation,
installed-artifact acceptance or a measurement of responsiveness.
Final source packaging is 365/0 (`transport-packaging-final-r1.log`), and the
final anchor dry run resolves (`transport-final-anchors-r2.log`); a dry run is
not a semantic proof.

Next: remaining fixed result/event and browser path consumers,
then production Node-off/context-isolation/sandbox and genuine live-grant
foreign-sender coverage. Provisional/raw compatibility paths still exist;
this foundation is not full path-authority closure. Representative final-source
responsiveness remains unqualified. The retained old hosted comparison did not
run and cannot certify these or future bytes. No performance contract changed.

**Document result/event transition — IMPLEMENTED / PROVEN; review converged,
unintegrated.**
Five fixed preload subscriptions now feed a browser-only local registry used by
the actual renderer/tab consumers. Tab-first takeover, duplicate/last-occurrence
removal, snapshot delivery, renderer delegation and frozen-operation replay
remain intact. One shallow mutable ingress copy is shared across listeners,
preserving Save's object-keyed memoization without deep copying document text.
No Electron event object, public emit or generic IPC capability is exposed.
Recognized fields are projected without coercing or dropping legitimate
uncorrelated refusals or repairing malformed echoed identities into absence.
Main event production and authority stay unchanged, with no new read or IPC.
Independent fresh Sol/Luna implementation reviews found no blockers and agreed
on projection, shared-object delivery and the bounded migration. Sol identified
nonblocking retained-field and synchronous-listener-error coverage gaps; Luna
did not identify those gaps independently. Both improvements were implemented
and both reviewers accepted the final controls, with no outstanding disagreement.
The final owned baseline is 58/58 (`document-events-owned-r3.log`); unchanged
product-byte queue and F22 focused evidence remains 12/12 and 75/75
(`document-events-queue-r1.log`, `document-events-f22-r1.log`). Source packaging
is 371/0 (`document-events-packaging-r1.log`), not installed-asar acceptance.
R789-R802 and affected R252 are individually exact PROVEN on final controls
(`document-events-exact-proofs-r2.log`); repaired equivalent R681/R684/R688/R703
script-order controls are exact PROVEN in `document-events-exact-proofs-r1.log`.
R254 now uses the existing real batch selector, which already executes its
original scenario and must-pass controls; its exact proof is retained in
`document-events-accepted-reopen-proof-r1.log`. Every completed mutation window
restored its source hashes exactly. No legacy full-suite failures were waived
or relabeled. R98's ordinary background-Save record has not been reproven in
this tranche; retain it for the final consumer/harness integration, rather than
infer qualification from the registry identity probe. Other command/quit/
clipboard/path consumers, production flags and final measured responsiveness
remain subsequent gates; these results do not qualify responsiveness or full
isolation.

**Fixed app UI requests — IMPLEMENTED / PROVEN, unintegrated.** The bounded browser-privilege
transition covers native file/image choosers, existing PDF request/ready/results,
Mermaid/table/image popups, update download/install and app-version lookup.
Use fixed request/subscription methods, preserving same-stack delivery and
the existing Main normalizers; do not add arbitrary path opens, generic IPC,
extra reads or payload scans. The permanent PDF theme hold and one-shot popup
result forwarding must retain ordering, independent unsubscription and
observable failure. Independent Sol/Luna design feedback agrees on this scope;
the owned boundary/actual BroadcastChannel controls are 66/66
(`ui-ports-owned-r3.log`), actual PDF theme/popup integration is 398/398
(`ui-ports-theme-r2.log`), and source packaging is 373/0
(`ui-ports-packaging-r2.log`), all in `.context-viewport-evidence`.
R803-R811 are individually exact PROVEN; affected R336/R346/R347/R360/
R377/R378/R381 are PROVEN under their existing declarations
(`ui-ports-exact-proofs-r2.log`), with source hashes restored exactly.
The earlier theme mutation transcripts remain UNUSABLE in the retained r1
log: their terminal footer preceded actual renderer destruction. The fixture
now observes owned destruction before reporting, using an unloaded sandboxed
keepalive to prevent automatic quit racing the observation. Its single-flight
finish reports teardown errors explicitly. No diagnostic is muted and no
transcript rule is weakened; this is not a product shutdown fix.
Fresh independent Sol/Luna implementation reviews converge without blockers.
Both accepted the teardown correction; Sol additionally required the
single-flight/fail-closed completion guard, which was implemented and reviewed.
There is no outstanding disagreement.
The existing PDF protocol has no result on dialog cancellation or request
correlation. Registering the popup waiter before dispatch does not fix canceled
or concurrent exports; the existing unpaired-refusal theme-hold limitation is
also retained, not falsely certified. Local dispatch failure now cleans only
its waiter and reports directly without synthesizing a shared PDF result.
Clipboard/path/physical-metadata/quit consumers, final Main admission gates and
production flags remain subsequent work; no responsiveness conclusion follows.

**Remaining shutdown/notice ports — IMPLEMENTED / PROVEN, unintegrated.**
Actual shutdown request/commit/verify/thaw consumers, their synchronous replies,
deletion acknowledgement/notices, native-open tickets, error/update notices and
newline diagnostics now use fixed production methods. Main's validators and
existing single startup generation invoke remain unchanged. Malformed/absent
refusal identities, null versus empty dirty-file snapshots, nested deletion
ownership, subscriber-before-readiness order and scalar errors are preserved.
No new filesystem work, document-string scan or authorization handshake is
introduced. Actual startup readiness and the extracted original same-id cache
scenario run in the final owned focused route, measured 76/76
(`remaining-control-owned-r8.log`); source packaging is 376/0
(`remaining-control-packaging-r2.log`). The corrected actual F22 route and the
pre-unit product archive both pass 75/75 (`remaining-control-f22-r3.log`,
`remaining-control-f22-pre-unit-r2.log`). This is a functional comparison,
not responsiveness evidence. Earlier 72/75 evidence remains red: two mixed-
newline Save timeouts are retained without an asserted cause, and stale
raw-listener introspection was corrected to select the unique preload wrapper.
The first archive attempt lacked generated vendor runtime and failed before
scenario setup; it is not comparison evidence.
Fresh independent Sol/Luna implementation feedback converges. Sol found a
test-created unhandled rejection in the async-response mutant; Luna initially
did not. The exact campaign confirmed the collateral failure. Its probe now
consumes the rejected Promise while still requiring a same-stack refusal,
without muting the sentinel or widening expected failures; both reviewers
accept the correction. R572 and R812-R818 are individually exact PROVEN in the grouped final campaign
(`remaining-control-exact-proofs-r3.log`), with source hashes restored exactly.
The later positive r6 run remains red (24/26): its tab switch timed out and
fixture cleanup reported EPERM. A bounded diagnostic run passed 76/76
(`remaining-control-owned-r7.log`); no cause or product fix is asserted for the
earlier timeout. Switch diagnostics now observe the actual Promise without
silencing a rejection. Both reviewers accept those diagnostics and the factual
evidence disposition; there is no outstanding review disagreement.
Clipboard and large-render confirmation are the next bounded browser
transition; folder/history/physical metadata, final authority gates and
production flags remain subsequent, with responsiveness still unqualified.

**Clipboard and large-render browser transition — IMPLEMENTED / PROVEN,
review converged; unintegrated.**
Independent Sol/Luna design feedback agrees on a shared browser-native
clipboard helper and a fixed synchronous confirmation method, without new
clipboard IPC or work on the ordinary nonlarge path. Capture exact strings
before menu state clears, preserve existing success feedback only after the
write resolves, and report failures. Main must validate sender/envelope before
the modal and reply once: cancellation stays `false`, transport refusal is
nonboolean and reaches the existing uncached tab fallback. Sol specifically
identified the immediate synchronous reply setter; no provisional reply is
assigned before the modal. Actual code-button/image/code/recent/tab commands
now use browser clipboard writes; exact snapshots, empty code, deferred
success and observable refusal run without changing the system clipboard.
The real owner/isolated-foreign confirmation boundary, scalar validation and
actual tab cancellation/refusal/retry/acceptance/silent paths pass 91/91
(`browser-ui-owned-r2.log`); source packaging is 378/0
(`browser-ui-packaging-r1.log`). R247 now shares its original scenario with
the focused route; R247 and R819-R825 are individually exact PROVEN in
`browser-ui-exact-proofs-r1.log`, with source hashes restored exactly.
Both fresh independent Sol/Luna implementation reviews found no significant
issues; no review disagreement remains. The later restored-source r3 run is
red (28/30): the existing Alpha tab switch timed out before the new consumer
scenarios, and cleanup reported EPERM. Its pending-Promise/readiness diagnostics
are retained in `browser-ui-owned-r3.log`; no cause, environment attribution
or product fix is asserted. Earlier passing and exact proof evidence is not
rewritten as a final green run. Retain the
earlier R247/R823 anchor failures as failures, not passing sweeps. Mocked
clipboard evidence is not actual final sandbox clipboard feasibility.
Folder/history/physical metadata, production flags and actual isolated
responsiveness remain subsequent gates.

**Browser primitive transition — IMPLEMENTED / PROVEN, unintegrated.** Removed
renderer Node crypto and Buffer dependencies using native Web Crypto/TextEncoder for the existing
attestation and an allocation-free shared UTF-8 byte counter for explicitly
enabled diagnostics. Independent Sol/Luna design feedback agrees on the bounded
plan and requested Unicode in the actual adopted-disk journey, not only in a
helper oracle. No additional IPC or default-path diagnostic scan is introduced;
actual final-source responsiveness and remaining main authority are still open.
The Node-free/CommonJS helper route is 9/9; the actual owned-read/dialog journey
is 59/59 with complete BMP/astral Unicode adoption; source packaging is 362/0
(`browser-primitives-loader-r1-20261012.log`,
`browser-primitives-tabs-r1-20261012.log`,
`browser-primitives-packaging-r1-20261012.log`). R743-R745 and the affected
R714-R718 are individually exact PROVEN in
`browser-primitives-exact-proofs-r1-20261012.log`; all source was restored.
Fresh independent Sol/Luna implementation reviews both found no blockers or
disagreement. Byte counting stays within opted-in diagnostics; no latency
neutrality for enabled diagnostics or final isolation is inferred.

**Next isolation transition — ACTIVE design/implementation.** Replace the
remaining browser privileged consumers and provisional path authority with
fixed main-owned operations, preserving restore/basic Save and unchanged-tab
fast paths. Node-off/context-isolation/sandbox and live-grant foreign-sender
controls follow the production ports, not a test-only Node facade.
Approved history/recent/native-fallback opens and tab/recent folder reveal are
**IMPLEMENTED / PROVEN, unintegrated**. They reuse Main's approved-entry/live-native
permission and its existing failure correlation; browser paths are selectors,
never new filesystem authority. Preserve same-stack transport, precise
case-preserving logical targets, existing unsaved guards and relative native
spellings. Actual first-time trusted link/drop capture already exists and is
not duplicated. Unapproved stale recents must be refused visibly and can be
opened through the native chooser, not imported as blanket new permission.
Independent Sol/Luna design feedback agrees on lexical exact-path lookup,
same-stack ports, existing channels and dispatch/correlation cleanup. Both
identified missing private provenance on admission-only reopens; Sol additionally
identified the asynchronous reissuance scope fence, and Luna the invalid
correlation/visible-error distinction. Those corrections are implementation
requirements, not expanded scope. Actual consumer implementation is frozen for
fresh independent implementation review and exact proofs. Focused consumers
pass 105/105 (`approved-request-owned-r3.log`); the actual reload scope fence
holds a successful old-page body read, obtains a genuinely bound new-page
admission, then proves the old read issues nothing into the replacement scope.
Private startup/migration passes 57/57 (`approved-request-private-r1.log`),
including native admission-only reopen and retirement with a corrupt manifest.
Both logs are in `.context-viewport-evidence`. The initial 71/72 failure came
from a legacy close fixture opening a never-approved path; it now uses the real
native chooser and refuses to proceed without a painted admitted document.
First-round Sol found an undelivered result admission retaining permission
after the native tab closed with corrupt history; Luna found no implementation
issue. Sol's finding was accepted. Both browser and native-chooser failed sends
now discard only their newly issued reference, retaining durable history and
the existing live tab. Private corrected evidence is 61/61
(`approved-request-private-r3.log`), including both real refused deliveries.
R827-R831 proved exactly on the first frozen bytes; R826 was UNUSABLE after
the retained earlier Alpha-switch timeout, before its scenario. All source
hashes restored. The same request actors now have a narrow existing-suite
selector, 21/21 (`approved-request-narrow-r2.log`); their full-route 105/105
evidence remains separate, not waived or replaced with a passing label.
R826-R832 are individually exact PROVEN on the final controls in
`approved-request-final-exact-proofs-r5.log`, with source restoration drift zero.
The post-cleanup scope oracle observes issuance as well as retained admissions,
without reading secret values; otherwise cleanup could hide temporary reissuance.
The earlier r2 campaign's R828 WRONG-GUARD is retained: a version-query reply
was not an event-delivery fence. The bounded wait now awaits the exact invalid
correlation error, not an unrelated notification count. Sol identified that
predicate distinction; Luna initially accepted the count-based wait.
Both fresh correction reviews accepted product bytes and the final exact-error
test predicate with no new blockers or remaining disagreement. Nonblocking dedicated post-modal
replacement and in-flight admission-revocation controls remain outside this
bounded actor set; no claim that those scenarios were individually proven.
The first anchor audit found R831's wrong line shape; packaging caught an
undefined source variable then a CRLF-specific census. Corrected source
packaging is 380/0 (`approved-request-packaging-r4.log`). The first narrow
launcher omitted the focused dispatch branch and reached the deferred updater
campaign (55/56); the corrected route preserves the original focused dispatch
and 90-second bound. Final narrow positive is 21/21
(`approved-request-narrow-final-r4.log`), private is 61/61, and source packaging
380/0 (`approved-request-packaging-final-r5.log`). All failed logs remain retained.
This does not close the
subsequent provisional document-owner or renderer physical-metadata routes.

**Native-reference authority closure — IMPLEMENTED / PROVEN, unintegrated (`f9ca5c0`).**
This is the prerequisite for exposing fresh physical metadata without granting
arbitrary filesystem probes. Production native/startup/restore opens already
issue Main references; remove the remaining missing-reference owner route,
bind manual reload to its actual admitted owner and retained read target,
and authorize adoption source paths before their existing filesystem checks.
Preserve current native Save/reload, deletion retirement and held-read
supersession. Browser recents/path strings and a fabricated same-page tuple
must not become read/write/metadata authority. Reuse the actual native chooser,
corrupt-manifest and isolated foreign-window controls; no Node test facade.
Main-owned physical/browser logical helpers follow this authority boundary,
then genuine production security flags and final measured responsiveness.
No new stat/read/IPC is authorized merely to make the boundary easier to test.
Owner normalization, closing identity and retained-owner/Save checks now require
a current Main reference rather than a provisional same-page tuple. Independent
adoption sources use the existing lexical native/history permission before
probes; grants retain and recheck permission/proposed/old-owner authority at the
read, commit, confirmation and completion boundaries. Nullable old owners and
native ticket settlement remain distinct from live-owner authority.
Manual reload carries its reference through the fixed request/event and actual
tab validators, uses the existing owned stable reader, and preserves background
settlement without changing the foreground watcher.

Final focused native controls are 43/43 (`native-authority-positive-final-r9.log`):
actual chooser/Save/reload/deleted-close, independently approved nullable
preparation, genuine foreign-reference refusal, and successful held adoption
and reload bodies revoked by actual same-page owner closure. Source packaging
is 380/0 (`native-authority-packaging-final-r3.log`); private startup/corrupt-manifest
compatibility is 61/61 (`native-authority-private-final-r4.log`), and approved
selectors remain 21/21 (`native-authority-approved-final-r3.log`). These are not
final isolation or responsiveness qualification.
Both design reviewers accepted the boundary; Luna initially over-constrained
background reload and accepted Sol's document-owned compatibility correction.
In implementation round one, Sol found a persistent retargeted link could be
read before the eventual refusal; Luna reported no significant issue. The
writer accepted Sol's finding and restored the existing owned-target check
before the body read, retaining missing-file deletion handling. The real
retargeted-link body observer passed on the preceding reader bytes.
In round two, Sol identified a retarget during asynchronous open, and Luna
identified missing-target deletion hidden by a still-existing file symlink.
Both findings are accepted: the reader now opens its retained case-preserving
physical target and attests descriptor/target identity before body I/O; refusal
checks the retained target, not the link itself. Actual queued-open retarget and
watcher-stopped dangling-file-link controls pass. The safety attestation adds
one pre-body target stat per owned read; its performance is not yet measured.
It adds no body read or metadata IPC and does not change the synchronous
unchanged-tab path. R651 and R833-R841 are exact in
`native-authority-reader-exact-proofs-r4.log`, with restoration, on those bytes.
Round three Sol found no significant issue; Luna found deletion could still be
hidden if the admitted target disappeared while its logical alias retargeted
after descriptor acquisition. The accepted correction classifies a refused
reload against a still-current retained target and checks that target on close,
not the replacement now occupying the logical alias. Actual watcher-stopped
queued deletion and retargeted-close controls pass in
`native-authority-positive-r8.log` (43/43). Fresh independent Sol/Luna correction
reviews and the evidence-only follow-up converge with no blockers or remaining
disagreement. Final R651, R714-R718 and R833-R843 are individually exact PROVEN
in `native-authority-final-exact-proofs-r7.log`, with zero restoration drift.
R841's preceding campaign was correctly COLLATERAL: its logical-open mutation
also bypassed a target-only fixture hook. The real descriptor-acquired actor now
recognizes both admitted spellings, preserving setup, and the compound reader
revert declares its exact queued-open and deleted-target failures. That failed
campaign remains retained. The final native rendered capture was opened and
viewed (`screenshots/tabs-native-authority-final.png`); it is not performance evidence.
R651 and R833-R839 were individually exact in
`native-authority-final-exact-proofs-r3.log` on the preceding reader bytes;
these historical results are superseded by the final-byte proof above.
R651's first
campaign was UNUSABLE after its later native setup failed; the foreign actor
now drains any mutation-created descriptor before proceeding. Updated compound
R651 and R839 are exact in `native-authority-corrected-exact-proofs-r2.log`.
R767/R768 are consumed historical IDs, not current proofs: their former
provisional-owner compatibility contract is intentionally removed, replaced
by the missing-reference refusal controls and R833/R834. Retained outcomes
are unchanged. The broader native scenario now checks mandatory-reference
refusal and the admitted layout instead of expecting provisional Save authority.
The initial native baseline also retained an invalid saved-preview expectation;
the actual Save oracle is disk write plus terminal settlement, followed by a
fresh manual-reload paint. The first foreign actor omitted its real selection
generation and failed transport validation. The first retarget fixture left
only a dangling junction after its target was swept; explicit owned-junction
cleanup fixes the current run, while that failed root/log remains retained.
The legacy owned-reader route now opens its initial fixtures through the actual
native chooser, rather than inventing unadmitted tabs. The former timeout
reported zero known owners; the native-backed core is 81/81
(`native-authority-owned-core-final-r5.log`), preserving unchanged-path, read authority,
held-currentness and atomic-replacement controls. R715's old fallback-only
mutation became vacuous because native binding independently refused it;
its current compound removes both binding protections. R717 now proves both
physical-stat fences using an actually admitted alternate logical spelling.
The existing broader confirmation fixture still creates provisional tabs;
its full route is not green. The narrow core selector keeps all reader controls
and the sentinel, and does not change or certify that broader fixture.
The attempted native-descriptor-only confirmation fixture did not bind a real
adoption and poisoned its later layout; that experiment was restored, not
integrated, and its 99/105 log is retained separately from the earlier 100/105.
The remaining isolated-production harness must replace such provisional
fixtures rather than restore provisional authority.

**Conditional clean-tab version gate — IMPLEMENTED / PROVEN, unintegrated.**
Both independent Sol/Luna design reviews accept one fixed conditional Main RPC:
metadata-only when the freshly inspected version is unchanged, otherwise the
existing owned stable body reader, without a metadata-plus-body round trip.
Both require explicit unavailable/refused outcomes, memory-only live-owner
authorization before probes, preserved ctime policy, and local mutation/ref/
generation witnesses spanning the entire new asynchronous window. The renderer
version/physical gate is removed, not replaced by cached physical success.
The unchanged branch now necessarily crosses IPC; no synchronous/zero-overhead
or responsiveness qualification is claimed. Remaining browser/adoption helpers,
real isolated harness, production flags and final measurements stay open.
Final restored controls are 99/99 native-backed core, 61/61 private document
session and 380/0 source packaging (`conditional-refresh-*-final-*` logs).
R714-R718, R735-R737 and R844-R851 are individually exact PROVEN in
`conditional-refresh-exact-proofs-r2.log`, with source restored; final anchors
resolve and the actual restored-Alpha capture was viewed.
Fresh independent Sol/Luna implementation reviews agree on no blockers.
Their distinct nonblocking findings were corrected: Sol's async switch-oracle
timing and changed-receipt descriptor forwarding; Luna's raw-receipt field-set
gap before preload filtering. Both correction reviews converge without blockers.
The earlier 79/81 inventory mismatch, 93/94 intentional refusal/sentinel mismatch
and failed freeze fixture remain retained, not passing evidence. That freeze
fixture had coupled its wait to an acknowledgement held by layout persistence;
the current hook identifies the actual named conditional metadata stat, and
the real phase-two freeze/thaw is independently observed.
The first exact campaign retains R716 COLLATERAL (four newly covered currentness
legs also failed) and R844 UNUSABLE (the unsafe probe mutant aborted a legitimate
missing-file case). Their corrected exact contracts, not a success-shaped rerun,
are what the final campaign proves. Broader provisional fixtures remain nongreen.

**Adoption post-approval metadata fence — IMPLEMENTED / PROVEN, unintegrated.**
This bounded browser migration removes only `verifyDiskAdoption`'s raw
physical/version probes. Its proposal uses an admitted descriptor; Main retains
fresh preparation/commit/completion checks, now including a version/physical
fence before either confirmation dialog. A fixed non-consuming committed-grant
check replaces the renderer's post-commit probe, while all local mutation,
selection, generation and freeze witnesses remain. Sol/Luna design feedback
agrees on capability-only transport and fail-closed metadata; Sol identified
the missing pre-dialog version fence, which is included rather than accepting
a stale prompt. Other raw selection/post-completion/path helpers, production
flags and final responsiveness remain open. The real native-backed core is
109/109 (`adoption-fence-core-final-r3.log`), including fresh/non-consuming grant
checks, authority refusal before probes, actual late disk changes and actual
deletion-consent positive/stale-before-dialog controls. The first 108/109 run
retains a probe observer that missed the event-emitter-qualified callback name;
the positive probe control exposed that vacuous observation. The first source
oracle also searched for a stripped comment; it now uses function boundaries.
Fresh independent Sol/Luna implementation reviews find no blockers or
disagreement. The first exact campaign retains R853 UNUSABLE (removing the
fresh probe also intentionally fails its observed-positive control) and R856
VACUOUS (the second call overwrote the first forwarding observation). R853 now
declares both exact failures; R856 preserves and checks both calls' actual
field sets. Their corrected exact-count inventory is maintained by the existing
harness self-check; its interim inventory mismatch correctly failed before any
mutations. R714-R718 and R852-R857 are individually exact PROVEN in
`adoption-fence-exact-proofs-r2.log`, with all product/test/proof bytes restored
and matching the immutable r2 review snapshot. Independent Sol/Luna oracle
correction feedback converges without blockers or disagreement.
Final private-session/native-authority/source-packaging controls are 61/61,
43/43 and 381/0 (`adoption-fence-*-final-*` logs). Final anchors resolve, which
is not proof. The restored Alpha/ALPHA_V2 capture was opened and viewed
(`screenshots/adoption-fence-final.png`). These are functional/source controls;
broader provisional fixtures, production flags and responsiveness remain open.

**Pending-Save reopen consumer — IMPLEMENTED / PROVEN, review converged, unintegrated.**
The next bounded migration refuses a missing/malformed native open ticket
after the actual Save wait, rather than reading the caller's path in the
renderer. The normal ticket-backed Main read and its queue/epoch/revision
checks are unchanged; no normal-path IPC or body read is added. Independent
Sol/Luna design feedback agrees on this scope and requires a genuinely held
Save/missing-admission refusal plus the actual returned native snapshot in the
positive control. Reader helpers temporarily remain for the existing explicit
R711 legacy-reader mutant, not a production fallback. The focused consumer
selector must preserve the default correction campaign while excluding its
separate deferred Save-alias edge cases only from this bounded route.
The bounded actual-native consumer route is 28/28 and source packaging 382/0
(`settled-reopen-focused-sealed.log`, `settled-reopen-packaging-final.log`).
R858-R860 are individually exact PROVEN (`settled-reopen-proof-*-sealed.log`),
with product/docs restored to their pre-proof normalized hashes. The legacy
fallback mutant actually performs its body/stat reads; the receipt oracle is
independently sensitive to incorrect returned metadata rather than saved RAM.
Both missing-document and missing-open-ticket deliveries originate in Main
while a real authenticated Save is held. Their exact post-settlement error is
forwarded and observed, not hidden by a silent sentinel. Default corrections
remain intact and their original baseline is restored before that campaign.
The first focused run retains issuance-ticket and forwarded-source oracle
failures; resolved descriptors legitimately omit the issuance ticket and an
empty forwarded console source is not evidence of a silent error. The first
R858 proof's post-footer shutdown tail was fixed by restoring an actual ordinary
authenticated final open, not relaxing transcript rules. The first R860 RAM
substitution also triggered Main's real attestation refusal; its narrower
receipt-metadata mutation isolates the intended oracle. The initial exact-count
inventory mismatch remains retained. Fresh independent Sol6.1/high and
Luna6/high implementation reviews both found no significant issues, with no
remaining disagreement. Parent verification reproduces 28/28 and source
packaging 382/0 on the sealed proof/review bytes; parent also viewed both
restored captures. The final anchor audit resolves, not proof. Broader metadata
helpers, Node-off production and responsiveness stay
open, without a performance qualification.

**Post-render owned metadata consumer — IMPLEMENTED / PROVEN, review converged, unintegrated.**
The accepted independent Sol/Luna design now has one fixed Main/preload
`checkOwnedTabDiskSnapshot` and its first `completeFileOpen` consumer. Main
authenticates the actual retained native owner and a distinct lexical source
permission before filesystem probes; both case-preserving bindings fence one
regular-target stat. Permission/owner currentness is rechecked between probes.
The receipt is strict match/refusal metadata, never a body, FD or new grant.
The consumer retains sequence/freeze, conflict/report/notification and scroll
ordering, with a further sequence/freeze fence after the synchronous port.
This replaces this phase's two renderer checks, not the remaining raw helpers.
Syntax checks pass. Initial anchors fail R844's now-ambiguous short owner-check
anchor; narrow it to its existing conditional handler and reprove, rather than
weakening its exact contract. Genuine native positive controls found that the
entry `event.returnValue` refusal replied before the checks; later assignment
could not replace it. The corrected handler replies once per terminal path.
Both reviewers agree this supersedes their initial no-blocker static result.
The corrected actual production metadata route is 37/37, authority route
22/22, owner-probe retirement route 24/24, and preserved native Save consumers
28/28 (`owned-metadata-runs-r1/green-r2-*.log`). Product/docs restore exactly to
the corrected r2 hashes and no owned Electron remains at this handoff.
R861-R877 and affected R844 are individually exact PROVEN, restored to the
complete review snapshot (`owned-metadata-runs-r1/final-evidence-r3.json` and
its referenced logs). R844's unmutated route reaches 109/109 and its individual
mutant has exactly its declared failure; the earlier tab-switch timeout and
popup-notification collateral stay retained without product popup changes or
baseline-only attribution. R872's accidental registry nesting was corrected
only in the registry; final anchors resolve, not proof.
Final metadata is 37/37; owner/source/stat-probe retirement routes are 24/24
each; source packaging is 383/0. Parent reproduces metadata 37/37, source-probe
24/24 and packaging 383/0 on byte-identical product/test/proof files and viewed
the approved-RAM captures. Fresh complete-unit Sol6.1/high and Luna6/high reviews
converged without blockers. Luna's initial canonical-preflight finding was
retracted after both traced the actual lexical closing-parser path rather than
the adjacent I/O reader; no preauthorization probe occurs on this endpoint.
This adds one small synchronous
RPC to this approved completion phase; latency and final responsiveness are
unqualified. No body read/serialization is added and the clean-tab unchanged
fast path does not take this port.

**Renderer adoption boundaries — IMPLEMENTED / PROVEN, review converged, unintegrated.**
Independent Sol6.1/high and Luna6/high agree that deferred local generations
do not supersede Main's old native owner before selection. Reuse the committed
capability check before selection, with authenticated owner/source spelling
association checks before alias seeding; use the actual retained selection
owner's metadata port afterward and at fallback reload boundaries. They
converged on preserving Main's already-selected sticky baseline aliases even
when later freshness fails: these are correlation, not permission or fresh
binding. Preselection refusal rolls back; a superseded completion must not
overwrite newer aliases. No new Main endpoint/framework is needed.
The preceding metadata unit is committed as `3e369e83`; its proof window is
closed. `beginFileOpen` now verifies the committed capability and lexical
owner/source association before alias seeding, then checks the actual retained
selection owner after Main spends the capability. Delegated reload uses that
same metadata port before display and after render, preserving native-selected
baseline aliases even on freshness refusal. Captured selection/sequence/path/
tab witnesses and freeze guards prevent stale visual completions from updating
newer aliases or conflicts. This replaces these consumer filesystem probes,
not the remaining raw helpers or Node-enabled production flags.
Performance is not qualified.
Native consumer controls reach 98/98; the earlier completion-focused route
reaches 51/51 with explicit begin/completion attribution and actual retained
owner/spent-capability witnesses. Parent reproduces 98/98 and source packaging
387/0 on restored checkpoint bytes and viewed approved-RAM conflict captures.
The initial 23/37 run remains retained: newly added postselection checks were
being counted as completion calls. Corrected assertions separate phases while
still requiring zero completion calls for frozen/superseded outcomes. Separate
source coverage changes only the shared helper input after genuine native
selection and has a real Main positive witness; it is not an independently
produced native reload-source delivery. Other failed fixture assumptions stay
retained.
R878-R891 and affected R871/R876/R877 are individually exact PROVEN; the R1
R878/R888 transcripts were initially UNUSABLE because teardown did not await
Main's actual `webContents destroyed` producer. Their corrected R3 reproofs
and fixture records R892-R894 are individually exact PROVEN. The freeze
fixture also used `__shutdown.reset`, clearing native baselines while leaving
authenticated owners; awaiting close did not prove removal. The source-only,
non-packaged exact-ID `abortCommit` now uses the existing decline/thaw path
without clearing document authority. Wrong/double abort, actual thaw,
preserved native refs/baselines and exact tab/ref retirement are witnessed.
The original restored combined 62/63 timeout remains unexplained; the
instrumented 98/98 pass despite contamination is diagnostic only. R3's sole
writer combined run failed 75/77 on an overstrict historical recognition-row
count; its correction checks the actual live identity and native ref, not
superseded recognition rows. Corrected open/reload selectors are 47/47 and
69/69; the earlier metadata route is 53/53. Parent's direct PowerShell GUI
launch lost stdout and is retained as UNUSABLE, not a passing suite. The
installed Electron CLI wrapper then retained the actual child's lifetime and
transcript: combined 119/119, source packaging 390/0, zero Electron, matching
sealed R3 product/test/proof hashes, syntax/encoding/diff checks and resolving
anchors (not proof). Parent viewed the approved-RAM/conflict captures.
Evidence is retained under `renderer-boundaries-execution-r1`,
`renderer-boundaries-fixture-execution-r2/r3` and
`renderer-boundaries-parent-final-r3`. Fresh independent complete-unit
Sol6.1/high and Luna6/high R3 reviews both found no significant issues or
remaining disagreement. Remaining tab/path consumers, Node-off production
and final measured responsiveness stay open.

**Tab authority consumers — IMPLEMENTED / PROVEN / REVIEW CONVERGED, unintegrated.**
Independent Sol/Luna agree on one coherent custom-tab migration: committed
capability before Main completion, actual retained owner afterward, composing
consecutive synchronous staging checks rather than adding RPC at each former
filesystem line. Post-render relevance precedes quarantine, and rollback
freshness is decided before abandonment. Restore/create must retain its old
stale-snapshot refusal even for background restored entries; successful Save
bookkeeping must retain moved-to-null without requiring the old owner to stay
retained. Both use the existing non-null ref-bound native query: reserve once
and reuse that reservation for restore creation; use the matched decision
identity for Save. Pure snapshot, null-tab and unconditional owned-check
suggestions were corrected after tracing the actual bridge copy shape and
admission lifetime. No new path-key gate or alias rebind is added to the old
nonapproval version gate. Save success/dirty behavior and unchanged refresh
remain untouched. This adds bounded metadata RPCs whose latency is still
unqualified, not a new endpoint or deferred Save-alias campaign.
The renderer boundary unit is committed/pushed as `a0966b46`. Its mutation
window is closed. This dependent custom-tab unit now has actual native
creation 55/55, reload/Save 120/120, background 20/20 and extras/restore 24/24
controls; the bounded terminal selector is 62/62. Parent independently
reproduces the four full selectors, with the definitive footer last, actual
child exit and zero Electron processes, on matching final product/test/proof
bytes. Source packaging is 390/0; syntax, CRLF/diff checks and resolving
anchors pass (resolution is not proof). Parent viewed its retained normal
captures. Fresh independent complete-unit Sol/Luna reviews converge with no
significant product findings. Both distinguish function from performance,
Node-off and repeated-run stability. Sol clears the closure-doc delta; Luna's
narrow wording/evidence corrections are applied: rejected continuations still
run local relevance checks, and historical runtime preparation is cited rather
than offered as runtime qualification. No remaining product disagreement.
Both independent product reviewers found the omitted-timestamp creation
regression; Sol also identified creation without a usable version. Actual
native controls reproduce both on the initial draft, with a complete-metadata
positive control. The correction carries the existing body-read version on
the copied admission descriptor and native-open event projection; a ticket
reread returns its own body version. Later mutable bookkeeping cannot
relabel an older body receipt; ordinary watcher checks do not themselves
assign the admission snapshot version. Null/omitted explicit creation versions may use this
attested fallback; malformed versions and finite timestamp mismatches refuse.
The derived timestamp still goes through the same ref-bound native freshness
query and reservation. Save retains its matched decision identity. This adds
bounded metadata to existing receipts, not a body read or endpoint.
Actual Save ACK acceptance releases delivery/correlation pins before the
matched native query; no physical owner-row deletion or capacity campaign is
claimed. Verified Save advances genuine bookkeeping while the earlier body
receipt remains historical. Rejected native renders after freeze/supersession
perform no late metadata/quarantine/visual work. Rollback checks a real live
capability before abandoning it, for both unchanged and disk-drift cases,
preserving earlier RAM and refusing spent replay.
R895-R903 and affected R860/R893/R899 are individually exact PROVEN. The
initial receipt/rollback fixture mistakes and unusable older-permutation
proof remain retained, not replaced by their corrected results.
The R3 teardown review exposed incomplete read-lifetime observation and a
missing post-yield recheck. Sol agreed with Luna's finding after adjudication.
R4 preserves and de-registers the private root and registered ancestors
before diagnostics, independent of observer counters; a genuine delayed
Main continuation after window destruction and closed observed handles
still resolves/reads its fixture. R900's exact revert removes that protection
and produces the intended preservation/ENOENT failures. Cleanup outside the
native process requires verified child/descendant termination. Both reviewers
converged on this correction. The original intermittent issuance delay remains
unexplained; these functional results are not repeated-run stability or timing
evidence. Parent's initial footer matcher expected the wrong grammar; its
correction validated the existing native creation transcript without retrying it.
Evidence is retained in `tab-authority-controls-r1`,
`tab-authority-full-review-r5` and `tab-authority-parent-final-r5`.
Remaining browser/path helpers, production Node-off/context isolation/sandbox
and measured responsiveness are still release gates.

**Browser identity / privileged fallback cleanup — IMPLEMENTED, qualification active.**
The independent Sol/Luna implementation reviews converge on product R2:
Main-issued descriptor spellings/keys seed correlation before incoming-tab
ownership, while the committed/retained checks remain the freshness authority.
Native absolute-path lexical normalization replaces page filesystem resolution,
without CWD/URL decoding or a general filesystem bridge. Remove unused raw
readers and link/drop fallbacks; preserve anchor handling and total cancellation
of synthetic/invalid links. Relative images require the admitted document base,
and fixed boolean visibility subscription replaces raw IPC. Production Node-off,
context isolation and sandbox are wired together. Earlier product review:
Sol initially finds no significant defect; Luna traces
relative native CLI paths reaching the browser unchanged while admissions are
absolute. Sol independently confirms and retracts that initial conclusion.
Main open ingress now resolves the case-preserving absolute logical spelling
once, without a browser CWD or filesystem bridge. The corrected actual
relative first-launch/event, genuine private link/drop and ordinary Save route
is 32/32; creation/background/receipts are 55/55, 20/20 and 24/24. The complete
reload/rollback/ordinary authenticated Save/ACK/drift route is 106/106,
terminal controls 48/48 and source packaging 398/0. Evidence:
`browser-isolation-controls-r1/handoff-r2-phase-complete-paused.json`.
Both fresh final-unit reviewers find no new significant product defect.
Current exact proofs protect the isolated flags, browser globals, lexical
paths, typed visibility and trusted gestures. R886/R887 remain UNUSABLE,
R891 is now individually exact PROVEN in
`browser-isolation-controls-r1/r2-r891-final-exact-proof.log`, with renderer
bytes restored. Corrected R914 is individually exact PROVEN in
`browser-isolation-controls-r1/r2-r914-final-exact-proof.log`, including its
three declared failures, constrained error evidence and passing controls;
Main bytes are restored and Native processes exited. Historical proof evidence
is not silently renewed. Source is restored and all owned Native processes
exited. The observed 12,986-ms open and later distinct proof timeouts remain
unclassified, not attributed to environment or waived.
Real historical and isolated native-action smokes complete with live error
sentinels; their before/after Mermaid captures were actually viewed.
The historical 100% fixture clips labels, while current labels wrap fully and
the centered diamond is compact at 100% and 150%. This does not assert the
representative source is the user's unavailable original.
Final action automation now checks the complete saved editor body, preserves
watchdog failures and pins the source set; R918-R920 are individually exact
PROVEN. Paired source/dependency-pinned responsiveness measurements, remaining
affected proofs, built-asar/installed qualification and integration remain open.

The original paired action phase stopped at its declared 45-minute ceiling:
73/84 launches completed exit 0, with the exact unexecuted set retained and no
automatic continuation. Complete small open/tab medians remain close, but the
partial large Save median is 814 ms current versus 371 ms historical, with
multi-second Main and renderer stalls on both sources. This is a responsiveness
blocker/diagnostic concern, not a no-visible-effect certificate or an isolation-
only attribution. The independently reviewed raw analysis explicitly leaves
historical FCP/load and conditional clean-tab gates unqualified by the new
endpoints. See `docs/PERF-AUDIT.md` and
`native-action-comparison-r1/phase-outcome.json`. At that paired-phase stop,
shipping source was restored/frozen, Electron had exited and separate bounded
CPU diagnostics were prepared; no automatic missing-job phase, packaging or
publication had begun.
The separate historical CPU diagnostic failed before readiness, with no action
samples; its actual reviewer executor and timestamps are retained in
`docs/PERF-AUDIT.md` and `stall-diagnostic-r1/reference`. Candidate diagnostic
did not run and no stall cause is inferred. The user now authorizes only this
stream owner to execute one current-only large-Save diagnostic, starting
profiles after actual did-finish-load and positive normal readiness. Existing
deadlines, frozen production and the no-visible-slowdown release gate remain.
Reviewers are explicitly read-only; they may not execute diagnostics.
The authorized owner-only current diagnostic now completes exit 0 with
complete disk equality, correlated accepted ACK, both post-readiness profiles
and no Electron survivors. Save is 152.57 ms in this one profiled observation;
it does not explain or supersede the earlier 814-ms partial paired median.
An 11-second control-tab setup stall precedes profiling and remains
unexplained. No justified new isolation root fix is established, and
responsiveness remains unqualified. See `docs/PERF-AUDIT.md` and
`native-action-comparison-r1/current-save-diagnostic-r1`. No automatic
profiling expansion or replacement comparison is authorized.
Independent read-only Sol/Luna review confirms the diagnostic's bounded timing
and correlation interpretation without performance qualification. Both source
reviews identified completion/cleanup issues in the private driver and these
were corrected before the sole app launch; their distinct startup/correlation,
missing-profile evidence and atomic-claim findings were also corrected.
Both missed the Boolean-literal pre-dispatch error, which the owner corrected
and retained honestly. The mutation screenshot for R914 was actually viewed.
Final anchors resolve; this is anchor health, not renewed proof of other units.
Windows packaging preparation now builds both portable and NSIS artifacts
without publication or version change. The first default-output build failed
at an extracted-runtime rename (`EPERM`); its log remains retained and no lock
cause is asserted. The separate fresh-output build completes, and its exact
artifacts are mirrored into the owned `dist` for the existing strict oracle.
Its observed completed tool handle records exit 0 in
`packaging-preparation-r1/build-exit-record.json`. `PACKAGING_STRICT=1` passes
398/0; every archived product source matches the
frozen final-source hashes. Artifacts are still unsigned preparation version
0.4.0, not a new release. Evidence: `packaging-preparation-r1` beneath the
continuation artifacts. Performance qualification, R886/R887 disposition,
viewed packaged/installed smoke, final version, integration and publication
remain open; no additional performance launch is authorized by this build.
The subsequent coordinator autonomy decision follows the actual unavailable-
user reply ("Work autonomously and make good decisions"), not a specific
user option or waiver. It authorizes only this owner for one separate
current-only tab diagnostic: normal startup/readiness, then both profilers
before the previously unprofiled setup-control-tab action, once through its
normal usable endpoint. Original inner guards and 300-second outer bound
remain; no historical retry, synthetic Long Task or replacement comparison.
Independent Sol/Luna source feedback is read-only. Isolation remains in the
release and no-visible-slowdown remains required.

The authorized tab diagnostic is complete, exactly once, owner
22:33:23.407-22:33:30.016 -07:00, exit 0/6.609 seconds and no native survivors.
Both profile starts precede the actual control-tab action. Its usable interval
is 342.306 ms, Long Task 245 ms and Main-loop maximum 20.283 ms; it did not
reproduce the earlier 11-second stall or identify a justified NEW isolation
root fix. Independent read-only Sol/Luna interpretation agrees, with no
disagreement. Source hashes are unchanged. The partial paired results remain
unqualified and unexplained; performance is still a release blocker and no
additional performance launch is dispatched.
The subsequent authorized correctness slot proves R887 exactly (its declared
three failures and positive controls), with byte-exact renderer restoration.
R886 remains UNUSABLE: its after-source setup never reaches the delegated
helper, emits reloadConflict and times out under the existing eight-second
guard. This is not proof, a pass, or a timeout waiver. Full transcript is
`browser-isolation-controls-r1/owner-r886-r887-final-exact-proofs.log`.
R886 specifically removes renderer.js's predisplay refusal branch after the
fixed native snapshot check. Its adversarial cases move the approved version,
owner binding or independently approved source binding before display; the
required outcome is refusal before RAM replacement/render, conflict reporting,
quarantine and retained aliases. The unusable run expires later, before the
after-source control receives a native delivery: no metadata/helper call or
adversarial mutation has occurred, and its target open is still pending.
The observer and authenticated watcher-setup source establish no justified
fixture correction; no speculative wait, guard or expected-failure change is
made. This is a dedicated mutation-sensitivity proof gap, not an established
product defect. Valid R887 explicitly requires the SAME predisplay
before-source exact native refusal as a passing control with that guard
intact; it supplies behavioral coverage, not R886's missing sensitivity proof.
The retained unmutated `r2-native-normal-complete.log` additionally records
PASS for all before-version, before-owner and before-source forwarding and
exact-refusal assertions (lines 49-50, 64-65 and 79-80), with native setup
witnesses and a completed 106/106 footer. Its renderer hash and saved test
source hash equal the current shipping renderer and current test; the later
R3 diagnostics-capability change does not alter the native metadata guard.
The unusable mutant summary does not retain its full assertion stdout:
the harness rejects unhealthy transcripts before enumerating expected
failures. Reaching the later after-source setup therefore does not establish
that every intended R886 failure occurred, nor that any were missing.
The coordinator accepts the scoped native behavior evidence and dispositions
R886 as an open proof-harness/sensitivity follow-up, not an independently
evidenced product/security defect or reason for further app launches now.
The record stays UNUSABLE; the historical proof register is not complete.
Publication remains held on actual user-visible performance acceptance.

Actual private packaged smoke R1 reached a normal native document with the
production Node-off/isolation/sandbox flags and separate userData, then its
harness incorrectly assumed Electron 43 exposed preferences.preload. It
failed before UI checks; its missing native exit remains null, not zero, and
no native process remains. Logs/result/tooling are retained, not replaced.
Its startup stderr independently exposed a real caller/registration mismatch:
the production preload queried a newline diagnostic endpoint that Main
intentionally registers only for development. The narrow R3 correction keeps
that production exclusion: Main advertises availability only in development
through existing native additionalArguments; preload explicitly returns false
without IPC when the capability is absent. No production diagnostic endpoint
is added. Source packaging is 402/0; R921's complete rollback is exact PROVEN
with its declared failures and positive controls, both product files restored.
The first packaging-oracle attempt selected the earlier popup argument array;
its failure is retained and extraction now scopes to the actual Main window.
The new exact record is also included in the harness's pinned self-check
inventory; the earlier self-check failure remains retained.
Changed Main/preload bytes are R3, not the earlier profiled/frozen R2.
Prior R2 performance evidence is not recertified or called final-source
acceptance. Distinct private rebuild and separately declared corrected
ordinary packaged smoke are authorized correctness preparation, not profiler
expansion, a replacement comparison or a performance waiver.
The private R3 rebuild completed exit 0 and matches every archived source;
strict actual-asar packaging is 402/0, artifacts remain unsigned 0.4.0.
Corrected ordinary smoke R2 verifies packaged source/capability/flags,
separate userData, no page Node or marked test control, disabled diagnostic
query and an actually live Electron 43 console observer. Its native-open
screenshot was viewed and is legible. It then fails before Save because its
setup oracle inspects immediate tab.hasUnsavedChanges, while the real input
handler updates renderer dirty state before the later tab fold. The stale
oracle is being corrected separately; no product change is justified by it.
Save/reload/Mermaid/menu/clipboard were not executed. Its own synthetic dirty
document did not close inside the cleanup guard; exact owned PID/creation
cleanup and actual 4294967295 exit are retained, not treated as a green smoke
or assigned to the deferred hosted-shutdown cause. All R1/R2 evidence and
tooling remain separate; no process or proof mutation remains.

Ordinary smoke R3 confirms the live dirty editor, complete exact native Save
body and settled clean baseline. Immediate Save/Exit then leaves the viewer
stale: its saved marker never appears under the original guard. Native exit is
0 with no forced cleanup or survivors; this is not a passed aggregate smoke.
Exact normalized source comparison with actual pre-isolation
`f87aa779b4d402c5c3b398880dd1c2adb313dd26` finds the complete clean-exit
cancellation/discard block and debounced input-preview block unchanged.
The clean exit cancels pending preview and renders only the discard branch.
This historical Save limitation is recorded under the coordinator's deferred
Save disposition, not fixed, hidden by a sleep, or attributed to isolation.
Remaining independent Mermaid/menu/clipboard checks use an explicitly recorded
normal reload precondition in a separate ordinary smoke; they cannot convert
the retained rapid-exit failure into a pass. Evidence and exact source
comparison are in `packaging-preparation-r1/smoke-r3` and
`packaging-preparation-r1/rapid-exit-source-comparison.json`.

Separate remaining-action smoke R4 completes normal native open, explicit
correlated reload, two fresh diagram-bearing manual reloads at higher zoom,
return to 100% without restart, the top-level toolbar menu and actual complete
code copy with the original-clipboard restoration API completing. Original
clipboard formats were not independently read back after restoration.
Both independent read-only
Sol/Luna reviews clear that bounded scope without disagreement. All five
captures were viewed: the representative decision and answer labels fit their
shapes at 100%; the higher-zoom decision is complete, but the answer extends
below that capture's viewport and is not fully visually certified there.
The menu capture verifies its top level, not every nested menu. Native exit is
0 without forced cleanup or survivors. Current packaged diagnostics startup
has no missing-handler error and the post-readiness live console sentinel
reports no other errors. This is private unsigned unpacked 0.4.0 preparation,
not installed verification, a passed rapid-exit case, or performance acceptance.
The actual result and viewed limitations are retained separately under
`packaging-preparation-r1/smoke-r4`. R886's sensitivity follow-up remains open;
unresolved comparative responsiveness continues to hold publication.

**2026-10-14 end-to-end resumption — measured Save fix implemented, revalidation ACTIVE.**

- The user explicitly authorized continued blocker repair, verification and
  eventual integration/release. No further generic Continue is required.
  No-visible-slowdown and isolation remain mandatory; the existing P2,
  F03/kbscroll and R886 dispositions are unchanged.
- Corrected R3 obtained one matched pair, then a real manifest-rename `EPERM`;
  no comparative acceptance follows. The bounded I/O diagnostic located
  multi-second pauses inside truncate-to-zero and stdout writes. Underlying
  OS causes and the earlier rename failure remain unresolved.
- The reviewed Save writer retains every final guard, no-yield boundary,
  descriptor/inode, UTF-8 bytes, fsync and verified readback. It avoids
  unnecessary truncation for equal-sized/growing documents and rejects
  zero-progress writes. Source controls are 414/0; R922 is individually exact
  PROVEN and Main restored. Independent latest Sol/high and Luna/high feedback
  converged after correcting one proof-control mismatch.
- Source-frozen R4 stopped on a harness fixture reset, not an app Save;
  R5 retained ten complete pairs before a hidden-document setup timeout.
  Both remain incomplete, with positive median Save deltas, not passed.
  The user resumed after PC restart; preserved source identities match.
  The bounded existing-tool diagnostic completed both normal journeys:
  current metadata callbacks reached 4.98 ms during open/reload/setup, with
  none in the measured Save windows. Neither its faster immediate singleton
  nor its absent long stall clears R5's positive paired medians. Retained
  post-ACK interval attribution continues; no guard or deadline was weakened.
  This is not selected-sample replacement or a performance certificate. The prior private
  407-check package is now older than Main. Final stable-source package/usability,
  performance acceptance and legitimate integration/publication remain open.
- Evidence and exact limitations: `docs/PERF-AUDIT.md`, section
  "2026-10-14 Save syscall diagnosis and guarded writer correction".

**2026-10-15 current-package verification — scoped visuals complete, performance still open**

- Shipping source is `d52fd0aa`; production bytes did not change in this
  phase. The current ordinary private 0.4.0 package matches those bytes,
  passes strict actual-asar checks 414/0 and excludes private evidence.
  It is unsigned, unpacked preparation, not installed or final-version evidence.
- The corrected packaged Save phase retained twelve complete pairs and
  144 exact Saves before reference 13's natural-draft timeout. Seventeen
  declared launches are unexecuted. Standard renderer medians are
  122.60 -> 122.65 ms settled and 247.80 -> 247.80 ms immediate.
  This does not qualify responsiveness or replace earlier failed phases.
- The separate successful reference witness does not explain the failed
  run. Hiding and continued visibility are both unestablished in that failure.
- All ten declared current-package scenes now have actually viewed accepted
  images: six schemes/table/list/code/inline styles, Search, TOC, short
  Insert Table, and complete 150% Mermaid labels. R2's two transition-time
  captures remain rejected; separate R3 recaptures only those scenes after
  natural animations settle. No product fix or repeated private build.
- Prior source-matched native correctness, toolbar/clipboard and unchanged
  surface evidence remain scoped to their actual results. R886 sensitivity,
  F03/kbscroll and P2/full-run exceptions keep their recorded dispositions.
  No full ordinary/proof chain, installed verification, final version,
  integration, tag or publication is invented.
- Method, exact source/archive identities, all timing endpoints and retained
  failures: `docs/PERF-AUDIT.md`, "2026-10-15 actual default-package Save
  comparison and viewed preparation". No-visible-slowdown remains required.
- The concrete enclosing-setup actor deadline gap is corrected, with actual
  callback controls, corpus 335/335 and exact R923 proof. Both authentic
  packages complete the repaired normal modes; product bytes are unchanged.
  This does not attribute or erase reference 13's timeout.
- The separate repaired R2 completed all 42 declared launches / 21 matched
  pairs / 252 exact Saves in 1,125.210 seconds, without failures, missing jobs,
  reporting errors or survivors. Earlier phases remain separate.
  Renderer medians are 123.3 -> 123.2 ms settled and 236.5 -> 238.2 ms immediate;
  sample p95 is 124.3 -> 124.2 / 295.8 -> 279.9 ms. Full-setup median increases
  of 58.489 / 21.056 ms and real subsecond outliers remain recorded.
  Independent Sol/Luna reviews agree this workload does not demonstrate a
  consistent noticeable Save median/p95 penalty, not practical equivalence
  or whole-app acceptance. Actual cold startup/first paint and cold Mermaid
  remain unqualified; no final release is claimed. Full endpoint definitions
  and distributions are in the complete-comparison subsection of the audit.
- A distinct actual-package cold/Mermaid comparison completed 42/42 launches
  and 21 pairs in 330.558 seconds. Contentful-paint intervals improve; no old
  multi-second Mermaid stall reproduced. Adverse results remain: return-100%
  reload median +29.9 ms / paired +30.0 ms, cold Mermaid paired +20.1 ms and
  multi-open paired +30.6 ms. This is not no-visible-slowdown acceptance.
  Source and a separate boundary witness expose an empty Prism idle callback
  keeping the loading overlay active. The narrow pending-work gate preserves
  all security checks and genuine deferred highlighting. Isolated native
  controls are 40/40; R924 is exact PROVEN/restored. Independent Sol/Luna
  final reviews converge after correcting the older idle test's plain-text
  fixture without changing its timeout outcome. Source-matched package
  revalidation remains before performance disposition.
  The old d52 package is not post-fix evidence. See the audit's cold-path section.

**2026-10-15 post-fix 0.5.0 preparation — measured and viewed**

- Product `676e274f`, version/lock `e2909a95`; ordinary build strict-asar
  414/0, source matched, private evidence excluded, local feed/digests verified.
  Portable/installer remain unsigned; no installed or published pass claimed.
- Separate unchanged-method post-fix comparison: 42/42 launches, 21 pairs,
  323.861 seconds, no failed/missing observations or survivors. Large open and
  cold/warm/return Mermaid improve in every pair. Multi-open retains +32.9 ms
  / +8.8% median, paired +16.8 ms; actor fixture-write outliers remain separate.
  Both independent Sol/Luna evaluations found no remaining observed noticeable
  penalty in these representative journeys. No waiver, global equivalence,
  environment attribution or deletion of earlier failed evidence follows.
- Final-package functional smoke completes six exact normal Saves and actual
  code/token/copy-button/overlay controls. Three fresh captures were viewed:
  code, settled TOC and short Insert Table. Unchanged prior wave views reused.
  Full ordinary/proof history and P2 exceptions are not relabelled as passes;
  R886 sensitivity, F03/kbscroll and feature dispositions remain unchanged.
- Coordinator delegated serialized main integration/publication ownership to
  this isolated child once readiness is real; primary checkout remains untouched.
  At this pre-install boundary, installed verification and final delivery
  remained. The installed follow-up below closes only the former. See the
  audit's post-fix subsection.
- Installed follow-up: user-approved machine-wide 0.5.0 installation, exact
  exe/asar match, same native six-Save/three-view smoke complete in 19.955 seconds.
  All three installed captures were viewed; no errors or surviving runtime.
  Private profile/copies preserve normal user state. This is not deferred
  updater/shutdown/association acceptance. Ready for serialized normal
  integration and tag-bound delivery, with the recorded P2/nonblocking
  dispositions unchanged; no published-release claim yet.

**2026-10-15 serialized main integration**

- Main fast-forwarded from `c61fb365` to `63ecad62` through the normal owner
  connection, without force, a protection bypass or primary-checkout writes.
  Live rules/check state was refreshed first; no concurrent main work diverged.
- Integrated shipping bytes are unchanged from the checked 0.5.0 package.
  Post-integration native controls pass 40/40 and strict actual-asar checks
  414/0. Tracked tree is clean; intentional private evidence remains untracked
  and excluded, not deleted to manufacture cleanliness.
- Mandatory implemented wave units are now on main. Recorded P2 exceptions,
  R886 sensitivity and F03/kbscroll dispositions remain as above. Tag-bound
  release execution and actual published artifact verification remain.

**2026-10-15 Wave 2 release published — v0.5.0**

- Published [Folia 0.5.0](https://github.com/lostinsea/folia/releases/tag/v0.5.0)
  from tag commit `f5b219818a9846a3ca2ddcc3ad7d79fe27c6d744`.
  Normal tag push triggered successful
  [release run 38676428597](https://github.com/lostinsea/folia/actions/runs/38676428597);
  no redundant dispatch, force push or v0.4.0 replacement.
- Windows portable/installer, Linux AppImage/deb, macOS arm64 DMG and all
  three updater feeds are published. All actual downloads match GitHub SHA256
  and sizes; feed SHA512/size checks pass. Each runtime artifact's provenance
  verifies against this exact tag/source digest and release workflow.
- The downloaded portable's complete decoded runtime matches the tested
  ordinary build byte-for-byte, including the installed executable and asar.
  Reuse the actual installed/unpacked functional and viewed evidence; do not
  invent another published-installer execution. The SFX tail warning remains
  in the extraction log; every decoded payload file was compared.
- Windows executables are unsigned; macOS signing/notarization is not supplied.
  GitHub attestations do not make either OS trust claim.
- In-scope implemented Wave 2 changes have shipped. Accepted P2 Save-alias,
  shutdown/full-run/hosted-CI exceptions, R886 sensitivity and nonblocking
  F03/kbscroll remain follow-ups, not passed tests or newly completed features.
  Private evidence/worktree/history are retained; primary checkout untouched.
- Published evidence:
  `.context-viewport-evidence/release-050-published-verification-r1/`,
  including final release/workflow records, downloads/feed checks, individual
  tag-bound attestations and complete runtime-identity comparison.

The capability-protocol unit is IMPLEMENTED / PROVEN, unintegrated: preparation, commit, completion and abandonment
of existing disk-adoption capabilities to four fixed preload methods. It
preserves async/sync ordering, nonce/digest/version/owner provenance and
historical-deletion resolution. Main handlers and their authority remain
unchanged, with no added read or IPC. Independent Sol/Luna design feedback
required preserving nullable initial identities, distinct prepare/commit
envelopes, historical replies and completion's advanced evidence revision;
implemented with focused malformed/positive controls. Final actual owned/dialog
journey is 63/63 (`adoption-bridge-focused-r2-20261012.log`); source packaging is
363/0. The initial 61/63 run retained an obsolete exact API inventory; its
correction now pins the six fixed production methods, not arbitrary IPC.
R746/R747 and affected shared-response R736 are exact PROVEN in
`adoption-context-exact-proofs-r1-20261012.log`. R748's compound rollback was
misdeclared under unsupported `edits`, so its earlier partial run does not prove
the stated full rollback; the corrected complete rollback is exact PROVEN in
`adoption-context-compound-proofs-r3-20261012.log`.
Independent fresh Sol/Luna
implementation reviews found no blockers or disagreement. Remaining metadata,
restore, event/command, main path-authority and test-harness migrations precede
the final security-flag and responsiveness gates.

| Status | Meaning |
|---|---|
| **ACTIVE** | Being implemented right now. **At most one ACTIVE item per delivery stream** (see *Parallel delivery without reducing quality*); the number of ACTIVE items equals the number of live streams. Today that is one. |
| **PENDING** | Accepted, specified well enough to start, not started. |
| **DEFERRED** | Accepted and specified, but deliberately scheduled *after* the current milestone by a recorded maintainer decision. Always PENDING as well, and always says which decision deferred it. Not the same as BLOCKED: nothing technical prevents it. |
| **BLOCKED** | Cannot start until a named dependency lands. The dependency is always named. |
| **GATE** | Cannot proceed without a decision from the maintainer. See *Decision gates*. |
| **DONE** | Landed on `main` with its tests and, where applicable, its revert proof. |
| **DROPPED** | Deliberately abandoned. Kept as a row with the reason. |

An item may be both PENDING and GATE: the work is understood, but the shape of
it is a decision that has not been made.

## Counting

The register holds **25 work items**: 1 active parent and 24 not-started — of
which 20 are PENDING (two of those additionally marked DEFERRED by recorded
maintainer decision) and 4 are BLOCKED on a named dependency. The active count
tracks the number of live delivery streams; it is one today because only Stream A
is editing source. `w2-f22` is
additionally broken into **6 subtasks**, which are *steps within* that item and
not separate work.

A naive row count of the underlying tracker therefore reports **31 open rows**
(1 parent + 6 subtasks + 24 not-started). Both numbers are correct; they answer
different questions. Quote "24 items" for scope and "30 rows" only when
reconciling against the tracker.

## Current active milestone

**Wave 2 — close the remaining audit findings, then release once.**

**Maintainer scope decision, 2026-10-12:** "Complete all of Wave2 before
releasing" supersedes the earlier clean-refresh-only scope: complete the
canonical Wave-2 release obligations, then merge and publish one usable
application release, with no interim release or performance-threshold waiver.
This records scope and authorization, not completion of any acceptance or
release gate; explicitly deferred and non-blocking register items retain
their recorded disposition. `w2-release` is the milestone's exit and is
blocked on the five open `w2-*` items **and on `fullrun`, `shots` and
`final-cleanup`** — eight blockers in total, listed under *Dependencies and
order*. `w2-f03` and `w2-kbscroll` are `w2-*` items that are deliberately **not**
release blockers — do not infer the dependency from the ID prefix.

Active integration work: **`w2-sec08`**; the identified Save/shutdown/ordinary
hosted-CI campaigns are deferred by the explicit priority decision above.
`w2-privacy` implementation/proof is closed; final integrated release checks
remain pending. SEC-08 is incomplete and has no new performance certificate.

**2026-10-12 hosted-CI history repair — implementation/proof reviewed.** The
failed frozen run could not read the theme oracle's historical CSS commit.
Both ordinary CI jobs now request full checkout history; the frozen golden
bytes and commit remain unchanged. The packaging oracle binds depth to each
job's own checkout, with bad-input controls; R725 and R726 individually prove
the corresponding shallow-checkout failure without losing the mate job or
action-pin controls. Source packaging passed 356/356; fresh independent Sol and
Luna reviews found no blockers or disagreements. This is source-config
evidence, not a successful hosted fetch: other observed ownership/setup and
shutdown failures remain open, and the old comparison run is not repeated.

**2026-10-12 logical/physical CI probe and filename corrections — reviewed.**
The owned-read case probe now varies the registered logical spelling, not
its physical realpath; the synchronous delivery witness independently resolves
its expected physical identity. A fresh private junction-alias correctness
run reached and passed the case probe; render-patch passed 198/198 through
that alias. Tabs reached 496/501, reproducing the separate deleted-owner Save
identity failure, cropped failure notification and companion scratch-accounting
failure. The latest R717 reproof refused COLLATERAL because the notification
failure accompanied its intended target; main source was restored. The
basename-first notification correction retains the bounded, sanitized filename,
with a deliberately long parent-path regression. Final native-root tabs passed
503/503; R717 and R727 each individually PROVEN with exactly their intended
failure, and both product sources restored. Source packaging passed 356/356.
Fresh independent Sol and Luna design/implementation reviews found no blockers
or disagreements. The earlier alias deleted-owner and companion failures,
and the hosted shutdown failure, stay open; this is not a green CI or performance
result.

**2026-10-12 user-added Mermaid release requirement — implementation/proof reviewed.**
Full labels and compact, normally padded boxes/decision shapes are in this
release; balanced multiline wrapping is preferred when it shrinks a decision
node. This does not absorb the remaining Mermaid backlog. Representative
captures were opened: at 150% app zoom, Mermaid confuses viewport-scaled HTML
measurements with SVG coordinates and clips labels; the same cold fixture fits
at 100%. The user's add/reload/reset journey is now also reproduced: add
diagrams to a plain document, reload successfully at 150%, repeat reloads, then
return to 100% without restarting. The opened capture still clips full text
against the invalid foreignObject geometry and shows a left-offset, oversized
decision diamond; a fresh reopening of the same source at 100% fits. This
connects the scaled-measurement defect to that transition, without claiming a
separate cache or font cause. Drawing now uses hidden, inert, unzoomed staging
with the original logical width and typography, generation/source/identity
checks and adopted-only caching. Actual SVG children move intact so native
bindings survive. Live zoom-cancellation prototypes were rejected for measured
theme-scroll displacement; they are not the implementation. The supported
160px flowchart wrapping budget keeps the decision balanced, with existing
font/padding and emergency wrapping for identifiers; longer prose and explicit
breaks can gain lines, without post-layout polygon shrinking.

The final targeted Mermaid baseline passed 139/139
(`mermaid-staging-final-independent-scroll-suite-20261012.log`). Complete roomy 100% and
constrained/130% captures were opened: full labels, centered multiline decision,
modest shape padding and connected, labeled edges are visible. Fresh Sol and
Luna feedback agreed on the staged native-output witness for rejected batches.
Sol also found a Gantt test selector that excluded legitimate outside-bar
labels; the corrected baseline verifies both task labels and matching native
dimensions. Sol identified those proof/test blockers where Luna's review did
not; both final focused correction reviews are clear.

R103, R104 and R110 are individually PROVEN with the staged producer witness
separate from live adoption. R728-R732 are individually exact PROVEN. The first
R728/R730 run refused COLLATERAL: incorrect zoom also displaced the reading
point, while an unwrapped identifier made the split-view scroll setup vacuous.
R728 now names exactly both coordinate-related behavioral failures; independent
ordinary paragraphs keep the scroll setup live regardless of identifier width,
and R730 retains its single intended failure with that setup required to pass.
The corrected records passed in
`mermaid-staging-r728-r730-corrected-20261012.log`; other records are in
`mermaid-staging-final-reverts-20261012.log`. Product bytes were restored.
Source packaging passed 356/356; anchors and CRLF audit are clean. Preserved,
opened final visual evidence is `mermaid-label-fit-final-roomy100.png` and
`mermaid-label-fit-final-constrained130.png`. This is isolated-stream closeout,
not completion of Wave 2, performance acceptance, integration or publication.

---

## A. Active

### `w2-f22` — protect unsaved tabs during shutdown · ACTIVE

Unsaved tab content must survive — or at least prompt on — every way the app can
go away: the native window close button, `Ctrl+Q`, an ordinary application quit,
and an update installation. Today those paths differ.

This is the fork's own subject matter. The tab model (`src/custom-tabs.js`) is
fork-owned and the reason Markaloo exists; a shutdown path that discards a dirty tab
is the same class of data loss as the stale-refresh bug the fork was created to
fix.

**Subtasks** (steps within `w2-f22`, not separate items):

| Subtask | What it covers |
|---|---|
| `design-review` | Independent review of the shutdown state machine *before* implementation — the states, the transitions, and which of them can be re-entered — by Sol and Luna, as specified in *Model roles and the delivery handoff*. |
| `main-protocol` | The main-process side: intercept close / quit / update-install, ask the renderer for approval, honour the answer. |
| `renderer-protocol` | The renderer side: snapshot the tabs, detect which are dirty, return an approval decision. |
| `tests` | Live Electron shutdown scenarios — every path above, exercised for real, not simulated. |
| `reverts` | Isolated revert proofs in `scripts/prove-table-fixes.js`, one per independently breakable behaviour. |
| `code-review` | Final independent review by the latest Sol and Luna in fresh contexts. Sol at high reasoning effort owns all corrections, including tests and automation. See *Model roles and the delivery handoff*. |

**Completion criteria.** All four shutdown paths prompt (or preserve) for a
dirty tab and do not prompt for a clean one; every fix carries a revert with
`expect` *and* `mustPass` entries; `npm run test:tabs` and the affected suites
pass; `--anchors` resolves clean afterwards; **and the mandatory close-path
performance gate below is closed — that is, a final benchmark run evaluated
against a budget declared in advance, not the initial characterization alone.**

**Historical criteria status (2026-09-05): all of the above were met for the
then-current implementation.** Suites, revert proofs, anchors and the
performance gate are recorded below. The later file-lifecycle reconstruction
reopened the execution gates; this historical result must not be used to
approve the current working tree.

**Current extension (2026-09-29): still ACTIVE and not landed.** The expanded
active-editor shutdown gate first failed at raw p95 **90.654 ms (LF)** and
**117.275 ms (CRLF)** against the predeclared **16.7 ms** budget. After correcting
the tab fold, the product-source run passed all **42 observations**, with
**9.633 ms (LF)** and **12.0271 ms (CRLF)** active-editor p95; a further
product change to preserve the failed-Save guard on an ordinary tab switch was
re-attested at **10.9407 ms (LF)** and **12.0808 ms (CRLF)**; a subsequent
review-corrected background-disk-adoption path was re-attested at
**9.6951 ms (LF)** and **11.7335 ms (CRLF)**, each with all 42 observations
under budget. The expanded render-patch fixture passes **193/193**. Its
ordinary-switch failed-Save revert R654 and the separate accepted-disk-adoption
revert R656 are individually **PROVEN** on the current product and test bytes;
the transcript reader now accepts only the exact normal shutdown teardown
after the suite footer and keeps unexpected output fatal. The added regression
proves a renderer-only failed Save survives an unchanged-disk switch, while
accepted external disk adoption clears the stale failure. Earlier independent
Sol and Luna reviews disagreed: Sol found no product defect, while Luna found
this missing disk-adoption case;
Sol subsequently validated Luna's finding. A fresh full review is pending. The
earlier `test:tabs` run to reach the companion checks recorded **317/326**
assertions on the disposable integration tree; it was not a pass. A
before/after query proved that the
**test-only** `__shutdown.reset()` cleared a restored physical tab's
authoritative deletion baseline after its renderer had registered: the same
owner changed from `known:true` to `known:false` while the retained-owner
count stayed unchanged. Reloading to a new renderer generation after the reset
restores a known owner with no unresolved deletion, and the installed
scenarios' first ordinary tab cleanup now passes without bypassing
`closeTab()`. The phase-two exact-positive fixture had withheld the real
renderer commit before forging its reply; delivering the held commit now
proves the renderer froze. Its subsequent clean-close and duplicate-replay
controls also pass after moving their test-only reset before the next renderer
reload and proving the restored physical-tab setup. Another exact-owner
diagnostic found the first gap tab was unfrozen with deletion `known:true`
before a test reset and `known:false` afterward; its close refused, leaving
the older same-path tab behind to contaminate later tests. Closing it through
the existing public path *before* that reset now passes, as does the
post-edit cleanup, without weakening the owner guard. A shared
fail-loud cleanup check exposed a separate test teardown that tried to close
a still-frozen tab after an approved absorbed-user close. A test-only restart
now requires an exact clean or explicitly user-approved terminal response,
matching commit and freeze, and restores every physical owner in a new
renderer before public cleanup and reset; all four absorbed window-close
replay rows pass. A successful final updater quit also passes a distinct
two-approval and positive-launch gate before the same owner restoration.
The absorbed app-quit rows now pass a reason-specific terminal gate as well.
The final absorbed close is drained before the installed suite resets, so
the following semantic cleanup now leaves no restored tabs. The semantic
fixture's cooked renderer script now parses, and its dirty/undo CRLF oracles
match the product's deliberate cache spelling. Deferred-continuation fixtures
now deliver a real renderer verification before injecting loss; the isolated
teardown continuation companion passed **7/7**. The latest full
`test:tabs` run on those fixture bytes reached **333/335**: the installed
updater-error seam, semantic cleanup and ordinary continuation checks passed,
but the dangling-symlink Save button timed out and a missing-file save-race
fixture could not select an authoritative physical tab. That run stopped
before the isolated companions and is **not** a suite pass. Later focused
checks passed save-path races, pending-save/close, edit-mode CRLF and
mixed-newline cases. The initial pending-save conflict was test-induced:
`__shutdown.reset()` cleared an already registered owner baseline; moving it
before registration and re-adopting the same live owner after a later
necessary reset preserved the product's fail-closed guard. A fresh control
tab, exact deletion warning and scoped replacement approval let the deletion
classifier check pass; the focused harness reached **27/27** before timing out
at later inactive/stale-selection fixtures. That is a timeout, **not** a
passing suite. The maintainer chose to retain fail-closed selection of
deleted tabs and not add a new-document/Save As workflow. Opus and Luna agree
deleted-A replay is unreachable; Opus proposed a direct reassertion for the
stale-selection retry, but Luna found that it would test a seam rather than a
user-reachable workflow. The conservative fixture correction will retain the
first owner-inactive refusal and drop both unsupported replay claims; it will
not claim to prove the unreachable `wx+` creation branch. That test-only
correction removes a later forbidden re-selection of frozen deleted A. The
subsequent focused run advances through frozen thaw to the lost-ACK fixture
before timing out after **27/27** checks; the deferred deletion assertions
have not yet run. Scoped diagnostics measured a retry at **4.636 s** and a
consumed ACK at **8.667 s**, then isolated the stall to the test's unbounded
`observeNoFurtherDeliveries` renderer evaluation; no unexpected synchronous
main dialog fired. The observer must fail loudly rather than hanging before
its saved-result oracle can run. After bounding that observer, a later focused
run reached the same lost-ACK case but stalled in the shared
`waitForDeletionAckQuiescence` helper, whose renderer-count evaluation is
also unbounded. Both evaluators are now bounded, but another focused run
reached the **90 s global harness watchdog** before either could return a
pre-watchdog failure: it reported a destroyed window only *after* teardown.
The 90 s focused budget must be measured against the mandatory retry and
quiescence intervals before treating these runs as modal hangs.
A provisional longer focused-only watchdog yielded a definitive **35/47**
run in **111.437 s**; the F22-only watchdog is now **150 s** from that
measurement, while other watchdogs are unchanged. Its first cluster of
deletion assertion failures shared `deletedAOwner: null`: the test observer
recorded asynchronous `ipc.send` owner announcements but missed the
production `select-file-tracking` accepted through `ipc.sendSync`. Capturing
only the real accepted synchronous decision, with exact IPC descriptor
restoration, yielded a definitive **37/47** focused run under the new
watchdog. Its first failure is now the owner-path-moved ACK fixture: it sends
eight intentionally forged ACKs before delivering the real one, but selects
the first forwarded ACK by event ID and reason, which is a forged one that
main correctly rejects. The exact production ACK needs a full-envelope
correlation rather than that partial lookup. The later stale-save-order
fixture still throws `FOLIA_PENDING_SAVE`: its snapshot invokes the shutdown
dirty-list oracle while intentionally holding an earlier Save reply, although
that oracle correctly refuses a pending Save. A test-only correction must
witness the exact refusal while pending and read the dirty list only after
settlement. That exact pending-save witness is now in the disposable fixture,
but the next **37/47** focused run exposed a separate renderer-evaluation
`SyntaxError: Identifier 'tab' has already been declared`. Scoping those
renderer scripts and correlating the owner-path-moved ACK against every
field of the real envelope yielded **38/53** focused assertions. Main now
accepts and retires that exact ACK, but the test's 4.25-second quiescence
window still observes a change in that event's delivery/ACK counts; that
change must be diagnosed, not waived. The later
ordered-save fixture fabricates `tab.content` while its live editor still
contains the base bytes; its B Save consequently fails disk conflict rather
than proving newer-success ordering. A fresh-file disk version also needs
settling before adoption. After those assertions, another fixture refers
to `closeFile` outside its lexical scope; it needs a separately owned reload
tab. None of these runs or partial prefixes is a suite pass.
The next focused run produced five real ordered-save opens, including B's
successful main-process write and the three controlled failures; the first
ordered-save production assertion and pending-save refusal passed. Its stale
A and duplicate C assertions still apply a *global* reload-conflict-empty
condition even though earlier scenarios left unrelated conflict keys, and
the stale-A no-control condition includes B's delayed watcher-resume IPC.
The dedicated foreground reload tab then passed its stale-result and
single-toast check. A later background-reload toast check failed, and the
run reached the close/reopen tab-generation fixture but exceeded the
focused watchdog before any final footer. The owned Electron process tree
was stopped; this is an incomplete run, not an updated pass count.
An exact, one-shot, restored deleted-file confirmation let the subsequent
same-path close/reopen generation fixture pass for both old success and
old failure replies. The background failure-owner check also passed. The
run then reached the separate closed-failure-reply case and timed out at
**43/55 checks** under the 150-second watchdog: this second deleted-file
close uses the same synchronous warning without a scoped test answer.
That established the need for a shared exact close-warning fixture;
**43/55 is a timed-out prefix, not a suite result**.
The shared exact one-shot responder cleared that second hang. The focused
run reached a definitive **45/58**, including passing same-path generation,
closed-success/closed-failure reply, and background-failure-owner checks.
Its next independent phase-two composite fails: a synthesized `file-opened`
payload with no authoritative disk metadata is deferred while frozen but
does not become the active tab after thaw; the fixture also compares a
`replayedOperations` counter that the production shutdown snapshot does
not expose. Opus and Luna independently agree that a real main-produced
`open-file-path` request during this *renderer-only* freeze is the honest
producer and must be observed in the frozen queue before thaw. Three absent
counter comparisons can never pass, and a fourth (`undefined === undefined`)
is vacuously true. Replace them with queue drain, unique tab/owner adoption
and exact content/notification effects; a real main shutdown commit instead
blocks file-open ingress, so this fixture must not claim that boundary.
The other outstanding deletion, ordered-save
and background-toast assertions remain red; **45/58 is not a pass**.
The next focused attempt stopped earlier at **37/47** because a new
ordered-B setup witness incorrectly required the global file-tracking-active
flag, which edit mode keeps false even for a selected owner. That test-only
condition now requires B-correlated `set-active-file` and
`resume-file-watching` controls plus a real selected-owner witness instead.
The next **37/47** attempt proved the selected B owner but exposed a
deadlock in that test requirement: A's reply is deliberately held, so
the pending-save gate correctly emits only B's `pause-file-watching` until
A settles. The `set-active-file` and `resume-file-watching` controls belong
*after* A retires, with a new selection generation; the fixture must prove
that exact transition and no extra controls on duplicate delivery. The
stale-A/C conflict checks are scoped to this document's path key; the
failed-reload toast check
accounts separately for the deletion watcher notification. Those final
edits have **not yet been exercised** by another run, so the 37/47 prefix
must not be read as a regression of the prior 45/58 fixture bytes.
The newest complete focused run is **48/58**: B's selected owner and
pending-save watcher transition, stale-A and duplicate-C invariants,
background reload notifications and closed-reply cases now pass. The real
main-produced `file-opened` event queues once during the renderer-only
freeze, produces one authoritative tab/owner after thaw, and stays
one-shot on a second thaw. The phase-two composite remains red for an
additional test-oracle mistake: its `getActiveDocumentIdentity()` result
has no `selectionGeneration`, and `tabSnapshot()` calls the baseline
`originalContent`, not `original`. Its actual success/failure content,
queue drain, toasts, and second-thaw idempotence match the intended
behavior; the selection check must use a real accepted tracking owner
instead of removing that requirement. Nine deletion assertions remain
red as separate fixture work. No integrated `test:tabs` pass or product
change follows from this focused result.
The accepted-owner witness and corrected `originalContent` checks now
pass in a complete **49/58** focused run, including the full phase-two
renderer-only freeze and thaw composite. All nine remaining failures
are in the deletion-protocol fixture; its first is owner-path-moved ACK
quiescence after an exact main-accepted ACK. This is **not** a full
`test:tabs` pass or a wave-2 release approval.
The deleted-A fixture has since been restructured to keep tombstoned A
active through its Save conflict and explicit reload, rather than switch
to B and make unreachable reselection claims. The first run witnessed
the real main `SaveConflictError` but stalled at main's synchronous
replacement-consent dialog: the exact test responder had been restored
immediately after the asynchronous reload request, before main raised
the dialog. Its lifetime now covers the adoption wait; that revised
fixture has **no complete runtime verdict yet**. Product fail-closed
selection and Save guards remain unchanged.
The final A bytes then passed in a complete **54/58** focused run. The
real A Save conflict, cached tombstone, single watcher across deletion
and recreation, guarded replacement bytes and explicit reload adoption
all passed without allowing deleted-tab reselection. Exactly four ACK
fixture assertions remain red: owner-path-moved no-retry quiescence,
terminal owner-close/replacement-owner delivery observation, inactive
watcher-owner observation, and frozen refusal timing. Main accepted and
retired the exact owner-path-moved ACK, but that event's delivery/ACK
counts changed during the mandatory 4.25-second quiescence window;
the source of the change must be distinguished before changing its
oracle. The complete focused result is not an integrated `test:tabs`
pass or release gate.
Failure-only diagnostics on the next **54/58** focused run found the
exact change: after the accepted terminal attempt 1, main sent the
*same* event ID and watcher generation as attempt 2; the renderer
forwarded one `consumed:true` ACK for that second attempt. The test
restores the owner's path before observing quiescence, so independent
review is checking whether a still-missing file legitimately reactivates
the retained tombstone after that restoration. The diagnostic alone
does not establish either a scheduled-retry product bug or a passing
no-retry oracle; the measured window remains 4.25 seconds.
Opus and Luna independently classify the second delivery as a
post-terminal reactivation of retained deletion evidence, not an
in-flight or timer-driven retry. They differ on the proposed quiet
window: Opus suggests holding the renderer owner path moved until after
quiescence; Luna points out that main's missing-file poll can re-report
the tombstone while the path is still moved. The no-*scheduled-retry*
oracle must therefore distinguish the poll producer from the retry
timer without disabling either the poll or the measured window.
Opus verified Luna's poll counterexample and withdrew the quiet-window
proposal. An honest 4.25-second oracle must positively observe that no
retry timer arms and pair any additional send with re-insertion of the
durable record into the active-delivery map; a count-only zero-traffic
check cannot distinguish the two mechanisms.
Separately, terminal owner-close/replacement-owner ACK checks are being
split from the live owner-keyed acceptance oracle: close retires both
records *before* the held ACK, whereas replacement must positively
witness whether its id-keyed tombstone survives adoption before its
ACK is released. No status has been promoted on that correction.
A later **54/58** focused run witnessed both terminal paths' real
before/after map state and inert late ACKs. Complete disk adoption
synchronously removes the replacement-owner tombstone and delivery,
just as close does for its own owner; no asynchronous adoption message
is emitted. The fixture's last remaining expectation of one such
message was corrected to zero **after** that run; three other ACK
fixtures remained independently red.
The terminal correction and a main-boundary synchronous selection
witness for inactive B now pass in a complete **56/58** focused run,
independently repeated on the same test bytes. Main's accepted B owner
has a distinct tab/path/selection generation and no scheduled retry;
the probe no longer infers main ownership from renderer-only messages.
Only owner-path-moved activation-versus-retry and frozen-delivery timing
remain red. The focused run exits nonzero and does not approve landing.
The owner-path-moved test-only oracle now records ordered same-record
active-map insertions and positive unarmed retry-timeout state, while
retaining the entire 4.25-second observation and exactly matching any
later delivery/ACK to an insertion. Its static checks and R655 anchor
resolve passed; **no Electron verdict on these changed bytes yet**.
Opus and Luna agree the frozen test must hold an authentic main
watcher-produced envelope *before* freezing, release it well inside the
four-second ACK deadline, then witness the renderer's exact `frozen`
refusal and main's parked live record before thaw. Their initial
disagreement about post-thaw delivery was resolved by tracing the
thaw-time owner reassertion; neither proposal licenses a forbidden
ordinary reselection of deleted A.
Luna traced `thawDocument()` to the renderer's accepted tracking
reassertion, which increments selection generation and reaches main's
replay path without a `switchToTab` call. Opus independently traced the
generation guard again and **withdrew** the parked-without-replay
reading: after a genuine frozen ACK, thaw reoffers the same event with
attempt 2 and a later selection generation, then the unfrozen renderer
consumes it. The old run changed the owner's generation but had no
frozen ACK, so it cannot prove this post-thaw replay. The fixture must
prove `frozen` and parked/no-retry before thaw, then that exact
same-event reoffer, consumed ACK and retired record after thaw, without
an ordinary reselection of deleted A.
The first exclusive focused run of both changed test-only oracles exited
nonzero at **55/58** (`f22-frozen-replay-focused-integration-tabs.log`);
owner-path-moved, frozen ACK and a newly red lost-ACK assertion failed.
The main-record `Map.set` snapshots the *prior* attempt before the
subsequent send increments it, so the new activation probe found zero
although the later delivery had attempt 2. Freezing calls
`assertFileTrackingOwnership(..., false)`, which reoffers the missing
owner's event before the held attempt 1 is released: the observed
frozen ACK was attempt 2 and the delayed first delivery was refused as
`stale-selection`; thaw then consumed attempt 3. The lost-ACK main
probe saw `inFlight:true` and a simultaneously armed retry timeout on
its last attempt, so its strict accepted-attempt check failed even
though main retired the record. These are **diagnoses, not approved
oracle relaxations or product changes**; distinguish the timer's source
and review the freeze sequence before correction. An earlier command
accidentally ran the root checkout's 18/18 tabs instead of the
integration worktree and is not F22 evidence.
Opus's read-only freeze review confirms the freeze itself sends
attempt 2 at the newer generation and its exact `frozen` ACK parks the
record with retry unarmed; the test's later hand-delivery of held
attempt 1 is refused as stale, without un-parking, and thaw consumes
attempt 3. The current index-1 post-thaw assumption cannot hold.
Terra owns the bounded test-only correction on the disposable
integration fixture; owner-path and lost-ACK diagnoses remain separate.
Luna's independent owner-path review agrees this is a test-probe
timing defect: `Map.set` snapshots the retained record *before*
`deliverDeletionReport` increments its attempt, so the insertion
appears as attempt 1 although the causally subsequent production
delivery is attempt 2. Preserve the 4.25-second interval and correlate
the insertion to the later delivery rather than demanding attempt 2
on the insertion snapshot. Luna separately found a genuine product
timer invariant violation in the lost-ACK observation: a repeated
producer reoffered a live record with its retry timeout still armed,
so the new attempt was simultaneously `inFlight` with
`retryTimeoutActive:true`. The strict test probe correctly rejects
that state. Main's retry callback clears the timer before sending,
and explicit selection replay clears it before sending; repeated
producer reactivation must likewise not send while a retry remains
armed. Product correction and fresh performance/behavior gates are
pending, not yet approved.
Opus's independent timer trace agrees with Luna on the product
violation: the retry callback, new-record producer and explicit
selection replay enter the sender with retry unarmed, but the
existing-tombstone producer can enter with it armed. Guarding the
sender on the retry handle defers that redundant report until its
bounded backoff expires; clearing the entire attempt in the
producer would instead double-send a genuinely in-flight report.
That latency trade must be documented at the guard and proved in
the focused suite without relaxing the ACK-state oracle.
Sol made the narrow product edit to `deliverDeletionReport` in the
disposable integration worktree: refuse a send while its retry
timeout remains armed. Syntax, CRLF and diff checks passed; the global
`--anchors` run still identifies the **38 inherited** rotted setups
and none names this guard. Terra's revised frozen fixture now keys
the freeze/release/thaw sequence to attempts 2/1/3, respectively,
and statically passes. Neither change has a new runtime verdict;
Terra is correcting the remaining owner-path insertion-to-send
correlation before the next exclusive focused run. Since product
bytes changed, reattest the 16.7 ms active-editor gate rather than
reusing the unchanged-product 42/42 measurement.
The first focused run on the product retry guard plus the corrected
owner-path/frozen attempts reached **56/58**; the lost-ACK case now
passes with its strict unarmed-retry assertion intact. In
owner-path-moved, the independent activation/accepted-ACK witness is
valid but a global ACK-list slice uses the count of *this event's*
ACKs, pulling old forged ACKs into the one-to-one comparison and
terminating quiescence after 2059 ms. In frozen, attempts 2/1/3,
frozen/stale/consumed ACKs, parked state and final main retirement
all occur; whole-snapshot equality across the freeze incorrectly
rejects the intended `isFileTrackingActive:true` to `false`
transition. The test-only comparisons are being corrected while
retaining exact state/ACK and 4250 ms gates. No 58/58 verdict yet.
The guarded product was remeasured in the exclusive process-isolated
F22 shutdown gate: **42/42 observations**, 0 failures, budget **16.7
ms**, worst-case active-editor raw p95 **8.987 ms LF** and **12.1789 ms
CRLF** at 2 MB × 25 tabs; the persistent local result is
`f22-retry-guard-attestation.json`. The next focused run reached
**57/58**: frozen and lost-ACK checks both pass, while owner-path
quiescence still ended after 2059 ms despite a valid same-record
reactivation/accepted-ACK witness. The adapter projected incomplete
delivery/ACK objects and passed `undefined` delivery properties to
the strict one-to-one comparator; it must carry canonical envelopes
and the activation's complete `.identity`, without relaxing the
comparator or the 4250 ms window.
The owner-path adapter now forwards the complete canonical
delivery/ACK envelopes to the strict matchers. The exclusive focused
integration run exited **0, 58/58** with owner-path, frozen and
lost-ACK assertions all passing (`f22-complete-focused-integration-tabs.log`).
Its owner-path assertion requires `observedMs >= 4250`, the exact
post-terminal activation-to-send/ACK provenance, and the forged-ACK
rejections; the frozen assertion retains the pre-thaw parked/no-retry
proof and three exact lifecycle attempts. The **complete non-focused**
`test:tabs` and fresh independent Sol/Terra/Luna reviews are in
progress; neither the focused nor the benchmark pass closes the
remaining integration, individual-revert or release gates.
Fresh independent Terra review found the new retry-timer guard has
**no deterministic break-code witness yet**: the lost-ACK fixture
allows at least three deliveries and does not force a real production
re-entry while `retryTimeout` is armed. Mutating away the guard could
leave 58/58 green. Before landing, add a bounded producer-re-entry
scenario at the live timer boundary with a positive setup witness,
assert no early attempt/send, and individually prove the guard's
revert fails that exact assertion while unrelated legs pass.
The fresh independent **Sol/Terra/Luna** round agrees the active
retry guard cannot be approved from the 58/58 focused result alone:
Terra and Luna both independently require a deterministic duplicate
production attempt while the retry timer is armed. Sol also found
two distinct owner-path oracle gaps: `every()` makes an empty
reactivation list appear valid, and one active-map insertion followed
by a synchronous send failure and a later timer-driven retry could
masquerade as a direct watcher reoffer because the probe only checks
retry handles at insertion and ACK, not during delivery. Terra/Luna
did not report those two additional gaps; no reviewer found a
product stranding path in the retry guard. Preserve the recorded
agreements *and* Sol's additional findings for correction and a
fresh round after changed bytes. The full non-focused tabs run was
already running on the pre-review bytes and must finish before its
test file is edited.
The complete non-focused `test:tabs` run on those bytes has since
finished **426/428, exit 1** (`f22-full-integration-tabs.log`).
All focused ACK cases pass; its two independent failures are the
suite-wide sentinel collecting 11 console errors from intentional
F22 negative cases that ran outside a scoped mute, and the later
renderer-dies-mid-commit fixture reaching neither a pending commit
nor the crash (`crashedDuringCommit:0`, `commitPendingAtCrash:null`,
`settleWhy:fallback-unresponsive`). Neither may be waved away as
focused-only or declared a full-suite pass. Opus is tracing the
commit setup; Luna is checking that any sentinel muting remains
strictly audited rather than hiding unrelated errors.
Luna independently rejects a long F22-wide sentinel mute: generic
`[object Object]` errors cannot be attributed to their intentional
fixture merely by matching their family/source. Use narrow negative
case mutes with awaited failure witnesses, exact suppressed-entry
checks, `unmute()` in `finally` and the existing sentinel liveness
and final no-hits gates.
The mid-commit fixture's no-answer behavior has a source-backed
candidate cause: the F22 frozen test injected renderer-only shutdown
request ID **97001**; `custom-tabs.js` retains that as its highest
request ID for the page. Main's later real request ID **157** is
lower and could be dropped as stale, explaining the absent commit
and `fallback-unresponsive`. The renderer replay-cache seam can
positively confirm the high-water mark; Opus is checking page
navigation between those fixtures before changing test setup.
Opus confirmed the renderer's shutdown-request high-water ID is
module-scoped and only rises until an actual page navigation; it
withdrew its earlier speculative save-latch and preflight theories.
The F22 injected ID 97001 can therefore starve main's later
request 157. Prefer a test-owned synthetic ID derived from the live
renderer cursor and a positive check that main's next real ID still
exceeds it in the full chain; a page reload would rehydrate persisted
tabs and risks a blocking large-render dialog. Any new isolated
fixture must also work under the fresh focused-harness ID range.
The first focused run of the deterministic retry-guard fixture
stopped **28/29** on its *diagnostic*, not a product assertion:
`deletionDetail()` was called before initialization. It also only
compared renderer counts where it promised to prove the main attempt
unchanged. Terra is moving both new assertions below the diagnostic
declaration and adding a before/after main-record witness before
another exclusive verdict; the result is not a retry-guard proof yet.
The corrected deterministic fixture now passes **60/60** in an
exclusive focused run: a live missing-file poll sees the retained
record while a genuine captured retry callback is parked, cannot
advance the main attempt or send an early envelope, and releasing
that callback delivers/ACKs attempt 2. This is **not yet an
individual revert proof**. The first R657 attempt exited
`UNUSABLE` although it restored the product bytes: `test:tabs`
enforces a tagged companion transcript, while the externally
selected focused harness has no companions. Terra is wiring a
harness-owned virtual focused suite, following the existing F22
newline-evidence pattern, so R657 can prove the exact guard without
weakening transcript certification.
The virtual-suite R657 mutation reached the intended assertion but
returned **COLLATERAL**, not PROVEN: automatic missing-file polling
raced the dedicated fixture's parked-retry setup under the reverted
guard and advanced its main attempt before the controlled poll;
the existing lost-ACK assertion also failed from the same removed
guard and is not a valid `mustPass` for this revert. Product bytes
were restored. A test-only suspension of *automatic* polling for
the dedicated path, retaining the captured real poll callback for
the controlled re-entry, and independent surviving setup controls
are required before re-running R657. Do not count either unusable
or collateral attempt as proof.
The dedicated fixture then passed **60/60** after suspending only
automatic 2-second polling on its exact missing-file path while
retaining and invoking the captured real poll callback. R657's
harness-owned virtual suite individually returned **PROVEN, exit
0** (`f22-r657-controlled-proof.log`): with only the retry guard
removed, its positive armed-timer/real-poll setup stayed green and
the exact no-early-send assertion failed. The mutation additionally
broke the older lost-ACK assertion, an unlisted but printed genuine
consequence, not a required independent must-pass. The product
source hash matched before and after the proof; the earlier
`UNUSABLE` and `COLLATERAL` runs remain historical failures, not
proofs.
The first focused run of the bounded synthetic freeze ID stopped
**28/29 before freeze** with a precise setup witness: focused main
and renderer cursors were already **1**, so its asserted zero
baseline/id 1 was false. Terra is correcting the focused-only
premise to allow its actual cursor while preserving the strict
full-chain requirement that main's next real ID exceed the
synthetic ID. No new full-suite verdict on these bytes yet.
Terra's focused/full-chain split now passes the exclusive focused
tabs run **60/60, exit 0** on fixture SHA-256
`300BF6FDF0F2F33F62FEEF9E4DC676D81D3964E6A7253901A60F569BD44BE4D2`.
Focused setup accepts a pre-existing real request while preserving
the full-chain main-cursor inequality. The complete non-focused
mid-commit and suite-wide error-sentinel verdicts remain pending.
The first complete non-focused run on the corrected focused bytes
stopped **353/354, exit 1** before the frozen fixture: main and
renderer cursors were both **156**, and the proposed synthetic
ID **157** would equal main's next real ID, not precede it. The
strict safety gate correctly rejected the injection; this is
neither a frozen-ACK nor a mid-commit verdict. The fixture now
needs a way to freeze without poisoning the later main request,
not another relaxation of the full-chain inequality.
Terra's read-only source trace found that the frozen-deletion case
can drive the real renderer commit listener with the latest
**already-issued** main/renderer request ID and current revision,
without emitting a new phase-one request. It will require equal
positive cursors and assert both remain unchanged after the
commit; the next real main ID then necessarily outranks the
freeze's ID. This tests frozen deletion, not fresh phase-one
consent. Terra is making this bounded test-only correction;
the full suite and sentinel still require a new verdict.
The first complete suite with real-cursor commit-only freeze got
past the frozen fixture (**frozen-ACK and retry-guard cases pass**)
but ended **427/430, exit 1**. Its suite-wide sentinel still caught
intentional errors; the later renderer-dies-mid-commit case still
recorded no intercepted commit, and the isolated portable updater
companion ended **12/13** with `harness threw`. These are three
separate failures, not a passing full suite. The commit-only freeze
removed the demonstrated 157/156 cursor collision; the later
failure now needs its own actual route/fixture-state diagnosis.
The later mid-commit failure is not evidence that the first
commit-only correction failed: a **second** F22 replay fixture
still emitted renderer-only shutdown IDs **910001–910004** after
that case, without advancing main's cursor. Main's subsequent
real request **157** was again discarded by the renderer's
monotonic stale-ID guard. Terra is applying the same bounded
commit-only, existing-real-ID treatment to that replay fixture;
the full suite must be rerun afterward. Source audit found no
other renderer-only `quit-approval-request` emissions in the
tab fixture.
After converting all four late replay freezes to commit-only
real-ID reuse, the exclusive full tabs run reached **428/430,
exit 1**. The renderer-dies-mid-commit case now **passes with an
intercepted real commit**; both frozen-ACK and phase-two replay
fixtures pass. Remaining failures are the suite-wide intentional
console-error sentinel and the portable updater companion's
**12/13 `harness threw`** result. The sentinel still requires
per-operation attribution and bounded suppression; the
companion is a separate blocking fixture failure.
The portable companion's renderer exception was a fixture-state
failure: later cases dereferenced an active tab after successful
hand-off freeze, child-error retry or dead-child reload had left
no such tab. Terra restored and positively witnessed a real
selected fixture tab at each boundary; the exclusive standalone
portable companion now passes **47/47**. Its test-only bytes need
the complete non-focused suite to establish that the parent
companion also passes. Remaining sentinel errors include
pre-F22 file-open/owner-selection scenarios (visible in the
captured screenshots), so attribution must cover the full
suite rather than only F22.
The complete suite on the repaired portable fixture still exits
**428/430**: the child companion is now green **47/47, exit 0**,
and mid-commit still passes, but the parent transcript oracle
still expects the pre-repair **44** checks and correctly rejects
the extra three setup witnesses. Terra is updating that exact
expected inventory. The other failure is the suite-wide
intentional-error sentinel; **no** full-suite green is claimed.
Terra updated the parent portable companion's exact expected
footer to **47/47**, preserving its child-exit and no-fail-line
checks; the complete run on those bytes remains pending. A
read-only attribution pass proves only **three** of the eleven
unmuted console hits by unique F22 save error/path
(appeared-file, deleted-owner, ordered EACCES). Five other
source families account for eight hits but have no reliable
operation label in the aggregate transcript; screenshots
support possible contexts, not proof. Terra is scoping exact
suppression to those three witnessed negative saves first;
the others remain visible until independently attributed.
The first complete run with those three bounded save mutes ended
**431/433, exit 1**. The portable parent companion and the
deleted-owner and ordered-EACCES exact mute assertions passed,
but the appeared-file mute captured **zero** errors even though
its expected `Save failed: The file changed while the save was
starting` remains unmuted in the final sentinel. This disproves
the assumed emit window; Terra is locating the actual producer
before changing its scope. The sentinel retains nine hits:
the escaped changed-file error plus eight unattributed adoption,
tracking, and invalid-save errors. No empty mute is acceptable.
Opening/viewing the escaped error's actual `tabs-error-6.png`
shows the active dirty tab **`f22-producer-save-race.md`**, not
the earlier proposed `f22-save-appeared.md`. Generic changed-file
error text did not uniquely identify its producer: the
appeared-file attribution above is disproven, and the producer
race remains a candidate pending a matched operation/result
witness. Do not count this as a third proven mute yet.
Source/visual tracing then established the changed-while-starting
renderer error comes from the *producer-save-race* (`saveMarkdownFile`)
rather than the appeared-file raw IPC helper; the corrected narrow
mute passed in its first full run. That run nonetheless stopped
**371/376, exit 1** before the suite-wide sentinel: edit-mode CRLF,
mixed-newline and spelling Saves received unexpected on-disk
conflicts, and ordered B did not refresh its settled tracking
owner. The earlier complete run on the old mute bytes passed
these cases. Whether this is timing from the new drain or
independent fixture instability is unproven; do not relax
file-version assertions or claim the scoped-mute patch complete.
An exact-byte complete-suite repeat reproduced mixed-newline
and ordered-B conflicts (**372/376**). More decisively, the
exclusive F22-focused run on the same test bytes, with **no
sentinel or mute active**, failed CRLF/mixed/spelling/ordered-B
version witnesses (**44/49**). That rules out sentinel draining
as a necessary cause. Initial diagnostics indicate a later
metadata-only `ctimeMs` change while other version components
remain equal, but the first transition and its ownership
baseline are not yet located. Terra is instrumenting the
seed→selection→pre-Save path for a discriminating fixture
verdict; do not change disk-version comparison on speculation.
The focused diagnostic now reproduces **44/49** with
post-selection `ctimeMs` moving while dev/ino/size/mtimeMs
remain equal in CRLF, mixed-newline and ordered-B. Mixed and
ordered-B retain the old accepted owner baseline and refuse
unchanged disk bytes; CRLF receives a later reselection and
succeeds. Opus's source trace confirms main's shared version
predicate includes `ctimeMs` and stores **no selection-time
digest**. Simply dropping `ctimeMs` would avoid false conflicts
but lose detection of same-size content changes with restored
mtime, a data-integrity trade-off. The next product investigation
will preserve that protection while addressing ctime-only
drift, with fresh performance attestation required for any
source change. Diagnostic instrumentation is currently gated
behind `F22_CTIME_DIAGNOSTIC=1`.
The role handoff is active: GPT-6 Sol (high) owns the bounded
product correction, preserving metadata-change detection and
the save/path security boundary; Terra owns a separate read-only
test design until product bytes settle. Its proposed controls
are exact ctime-only/same-byte acceptance, same-size changed
bytes with restored mtime rejection, denied-read and unknown
baseline failure, an unchanged fast path, and an individual
revert that breaks acceptance without breaking those
refusals. No new product perf or focused-suite pass exists yet.
Sol's first product iteration retains an owner raw-byte
witness and confines ctime-only acceptance to a checked Save
boundary, keeping the global version predicate strict. The
first exclusive focused run on those bytes stopped **8/9**
before Save: `createActiveTab` could not establish the
producer-race file's physical identity (`identity:null`,
selection generation 1). This is a new product/selection
regression until disproven, not a ctime fix verdict. Sol is
diagnosing within the bounded product assignment; tests,
performance gate and security-negative controls remain
unproven on these bytes.
Moving the witness read until *after* physical selection
removed the first failure, but the next focused run stopped
**17/18**: reselecting `f22-edit-mode-crlf.md` left the other tab
active with no owner. A read that advances ctime can still
poison a subsequent strict selection. This refutes a Save-only
patch as sufficient for these measured bytes; Sol is tracing
the shared selection/owner boundary rather than relaxing
the fixture or assuming a later Save attestation fixes it.
Sol stopped the bounded product experiment and byte-restored
`src/main.js` to its pre-assignment Git blob
`d36976a443a9590a0ad2a94b8ce12c1da01` (including the
earlier retry guard). The version predicate and tab
re-selection/adoption paths also judge ctime, so adding a
baseline read in main can itself advance metadata and cause
the next owner selection to fail. A reliable content-based
exception requires an end-to-end raw-byte witness from the
original read/adoption through main owner authority and
through watcher/reselection, with tamper and performance
controls. Changing only Save or ignoring ctime would be an
unverified scope/security trade-off. This is a genuine
maintainer design gate before another implementation attempt.
**Maintainer decision, 2026-10-01:** ignore ctime-only
differences now, document the loss of same-size changed-byte
protection when mtime is restored, and track a stronger
content-witness design under `ctime-byte-witness` after wave 2.
This resolves the design gate, not the execution gates:
the ctime policy still needs code, exact fixtures and revert
proofs, a focused/full suite, independent reviews and fresh
performance measurement before `w2-f22` can close.
Sol applied the chosen policy at the three shared equality
surfaces in main, tabs and renderer, leaving the version
payload, validity checks, deletion and path-identity guards
unchanged. On those exact product bytes an exclusive F22
focused run returned **60/60, exit 0**, including CRLF,
mixed-newline, spelling and ordered Saves that had failed on
the strict ctime comparison. This is a first behavioral
check, not proof of a controlled ctime-only setup, the
retained non-ctime guards, complete-suite health or perf.
Terra now owns the explicit two-drift selection/Save fixture
and individual per-surface revert records.
Terra's controlled policy fixture now passes in an exclusive
focused run **62/62, exit 0**. On a fresh file it uses a
reversible Windows read-only attribute transition, positively
witnesses ctime-only drift with identical raw bytes and
unchanged dev/ino/size/mtime, then independently proves
real tab re-selection and real correlated Save after a
second drift. Ordinary reads were empirically not a
deterministic trigger; no skip or fixed wait substitutes
for the observed version shape. Individual main/tab/renderer
reverts, complete-suite health and fresh perf remain
pending on the current product bytes.
The process-isolated F22 gate then ran on the same ctime-policy
product bytes and passed **all 42/42 observations with zero
failures** against the predeclared **16.7 ms raw-p95** budget.
At 2 MiB x 25 tabs, worst-case active-editor raw p95 was
**10.1539 ms LF / 13.4979 ms CRLF** (20 samples each);
the exact raw samples and per-point verdicts are in
`f22-ctime-policy-attestation.json` with transcript
`f22-ctime-policy-benchmark.log` in the current session files.
This closes the measured ctime-policy performance gate only
while its product bytes remain unchanged; it does not close
the failing complete-suite/revert/review gates.
The first complete non-focused run on the controlled fixture
ended **420/435, exit 1**. Both new ctime selection and Save
assertions pass and the portable companion passes. Eleven
phase-two malformed-revision cases began with **no held
request** instead of their required clean-commit setup; this
intermittent full-chain fixture problem was known before
the ctime policy and needs its own positive-control diagnosis.
Three narrow intentional-Save mute assertions captured the
right error but failed solely because their expected literal
`renderer.js:4893` source line shifted to **4894** with the
product edit. Those source locations must be asserted by
file/path and valid line shape, not a brittle fixed number;
the final sentinel still reports seven other unattributed
errors. No full-suite pass is claimed.
Terra then added a stronger clean-live setup before each
phase-two malformed-revision case and corrected the three
mute checks to require the exact renderer source file with
a valid numeric line rather than a brittle fixed number.
The first complete run on those test bytes stopped
**213/214** in the renderer setup before any malformed case,
with Electron's generic `Script failed to execute` and no
underlying JS exception detail. This does **not** prove the
phase-two setup is repaired. Terra is surfacing the actual
exception before changing setup logic; product/performance
bytes remain unchanged.
The exception was test-only: the new witness called nonexistent
`getActiveTabId()` instead of reading the exported active
tab's `id`. After correction, the exclusive complete suite
reached **434/435, exit 1**: all phase-two malformed replies,
both controlled ctime policy legs, all three exact
intentional-Save mutes, the mid-commit crash, and the portable
companion pass. **Only the suite-wide sentinel remains red,**
with seven unmuted adoption/tracking/invalid-identity errors
whose operation provenance is not established by the aggregate
log. No broad mute or full-suite green is claimed.
The ctime-policy product bytes now have a fresh independent
Sol/Terra/Luna review round in progress; the Sol author of
the change and the Terra author of the test are not counted
as those reviewers. In parallel, Terra is collecting a
non-suppressing, per-operation sidecar for the seven
remaining console errors. The existing sentinel remains
fully live and red until each event is causally classified;
review and diagnosis do not advance `w2-f22` by themselves.
Fresh independent ctime-policy review round: Sol and Terra
reported no actionable production findings; Luna agreed
the three product comparators are consistent but alone
identified a **cross-platform test blocker**. The new
controlled ctime fixture calls Windows `attrib`
unconditionally, so Linux/macOS `test:tabs` would abort
before either ctime assertion. Terra must supply a
positively witnessed POSIX metadata-only trigger or
report an unsupported environment explicitly; no silent
skip or green cross-platform claim. The reviewers agree
on the product boundary and disagree only in the
test-coverage finding (found by Luna, missed by the other
two). A material test correction requires another
fresh review round.
Terra repaired the cross-platform fixture: Windows still
uses proven reversible `attrib`, while POSIX reversibly
toggles only owner-execute via `chmod`, with the same
byte/version/write-access setup oracles and no skip. The
POSIX path is static-checked but has no runtime verdict yet.
A diagnostic-only full tabs run on the preceding test bytes
again reached **434/435**, with all five hypothesized narrow
console-error windows recording **zero** events. The seven
remaining sentinel hits across five error/source signatures
(with repeats in the raw stream) were *unscoped*: the candidate quit-alpha/beta
clean open, ctime Save, replacement-owner adoption/stale
delivery, and frozen thaw did not emit them within their
drained boundaries. Terra is adding arrival-time
assertion adjacency rather than treating screenshots or
family names as sufficient provenance.
The first arrival-time diagnostic run did **not** reach the
sentinel verdict: it stopped at **212/214** when the phase-two
clean-live setup refused to mutate the document; that initial
error alone did not prove a standing freeze. A second exclusive
diagnostic run stopped at **213/214** and discriminated the state:
freeze clear, zero deferred operations, writable editor, but
**no active tab** after the invalid-revision reload sequence.
Terra added a conditional normal open of the established
quit-beta fixture and an awaited active-tab/path witness;
the next exclusive complete run passed every phase-two case
and returned **434/435, exit 1**, with only the suite-wide
console sentinel red. Immediate
event records placed
one disk-adoption refusal after the negative shutdown-revision
case and before its next assertion, but the other error
families remain unattributed; an attestation refusal during
failed-run cleanup is not evidence about a test operation.
That complete run retained **six** deduplicated sentinel hits
across disk-adoption, tracking-selection/reassertion and
invalid-identity-Save signatures; its diagnostic sidecar
recorded **24** raw console arrivals, including expected
negative cases already scoped by existing mutes. One Save
identity refusal is positively tied to the dangling-symlink
negative case; adoption errors cluster across invalid-revision
reloads, while tracking errors also occurred after unreadable
approval and during deletion-owner exercises. Timing alone
does not establish their decision payloads or justify suppression.
No console errors have been muted on the basis of assertion
adjacency alone.
Independent Opus/Luna sentinel feedback agrees that the
dangling-symlink Save is a controlled negative and that a
suite-wide mute would hide failures. They disagree on the
other families: Opus considers all reload/selection refusals
intentional and proposes exact scoped mutes; Luna finds the
adoption reasons unproven and the tracking/reassertion
failures potentially actionable until owner recovery is
witnessed. The complete transcript supports Luna's caution:
the committed-navigation cluster includes two main-process
`Refusing watcher selection without a valid disk version`
logs, so treating every selection refusal as a deliberately
rejected deleted-file owner would be unsound. The symlink
oracle proves no old-target write and a refused Save, but its
current lexical link-key witness does not exclusively prove
which renderer identity guard triggered; refine its cause
before attributing a new mute to that guard. Terra will
diagnose the navigation owner/version boundary before
changing the sentinel.
The first attempt to capture that navigation witness stopped
earlier at **213/214**: after the invalid-revision reloads,
the clean-live helper's reopen of `quit-beta.md` sent a real
`open-file-path`; main logged a successful read and send,
but the renderer logged both adoption-commit and attestation
refusals and remained without an active document for the
five-second wait. This is not proof of a standing freeze or
a timeout that should simply be lengthened. Terra is
capturing the structured refusal reasons without suppressing
errors before changing the setup again. No navigation-owner
verdict is claimed from this failed run.
The next exclusive run reproduced the early **213/214** stop.
A scoped, non-suppressing renderer diagnostic captured
`capability-target-mismatch` from main's adoption commit,
then `invalid-adoption-identity` (`known:false`, no
capability) on attestation of the reused `quit-beta.md`
path; `currentFilePath` and the selection cursor remained
unset. Both are fail-closed product replies, not proof that
a five-second wait is too short. The fixture repeatedly
resets main's owner baselines while reloading the renderer
and trying to reopen a previously registered path. Terra
must establish a fresh, real owner and a positive selected
document witness without masking either rejection before
the navigation diagnosis can continue.
Terra's fresh physical phase-two fixture then passed every
malformed-revision and commit case with a selected owner
whose physical version, canonical key, tab and page session
were positively matched. The exclusive complete suite
reached **434/435, exit 1**; the only failure was the console
sentinel (**seven** deduplicated hits, **24** raw arrivals).
The navigation witness reached both generation boundaries:
the first had no subsequent tracking refusal; the second
sent two `invalid-selection-disk-version` replies when the
fixture created and switched to a synthetic relative
`f22-navigation-edit.md` tab with **no physical file**.
This does not establish watcher loss for a stable file, nor
justify muting a refusal. Terra is replacing that synthetic
stand-in with a real disk-backed tab and proving its accepted
owner before drawing a sentinel verdict.
The first exclusive run on the disk-backed navigation
fixture passed phase two and the first generation case,
then stopped at **238/239** because a diagnostic referenced
`replacementTracking` outside its block. Terra corrected
that test-only scope error without a second Electron run.
Before repeating it, the positive owner oracle also needs
to respect main's two distinct success reply shapes:
an ordinary accepted `select-file-tracking` reply carries
`accepted`/`trackingActive`, whereas a disk-adoption reply
additionally carries `approvedOwner`; requiring
`approvedOwner` for every normal tab can create another
vacuous timeout. No navigation or sentinel verdict is
claimed from the interrupted run.
After the oracle correction, a fresh exclusive complete
suite reached **434/435, exit 1**. The navigation witness
proved no active file/selection at the first intentionally
empty boundary; the second used the real physical
`f22-navigation-edit.md` owner with a finite disk version
and a main `select-file-tracking` decision of
`accepted:true, trackingActive:true`. Its subsequent
close-state selection was accepted with tracking inactive.
The original dirty-close assertion passed. The remaining
sentinel retained **eight** deduplicated hits from **25**
raw arrivals, including the still-unresolved
invalid-revision-reload adoption cluster, prior-owner
tracking/reassertion clusters and the dangling-symlink
Save refusal. The diagnostic console wrapper contributes
one alternate `?:56` source signature; it is not a separate
product error. No mute has been added.
An attempted normal tab-close cleanup before the malformed
revision reloads failed its own setup at **207/209**:
two fixture-owned tabs remained open despite `frozen:false`,
no deferred operations and no renderer exception. This
was rolled back, not treated as a successful empty-page
setup. `closeTab` also requires an authenticated document
identity and deletion-state answer, which test-only
`__shutdown.reset()` can invalidate while retaining the
renderer tabs. The earlier strategy of closing those tabs
at that boundary cannot be assumed to work. The next
candidate is to clear only the fixture's persisted-tab
state immediately before each *deliberate* renderer reload
and verify the replacement starts empty; no product
refusal will be suppressed.
The first persisted-tab-clear attempt stopped at **207/209**
on an overbroad setup oracle. It positively observed storage
clear from three keys to zero and the replacement renderer
with **zero tabs, no active tab, no current path**, but
then failed because the new page held one localStorage key.
`custom-tabs.js` persists tabs specifically under `openTabs`
and `activeTabPath`; the renderer and theme code also persist
unrelated UI settings. The generic `localStorage.length === 0`
test therefore cannot prove tab restoration and rejects a
valid empty page. That unproven helper was rolled back.
The next verdict must test the two tab keys' *contents* and
the actual renderer tab/active state, not all storage keys.
With that exact oracle, the next exclusive suite passed
**446/447, exit 1**. Both cancel/confirm replacement pages
in all six malformed-revision cases proved zero restored
tabs, no active/current path, and empty-or-absent
`openTabs`/`activeTabPath`; phase two and the physical
navigation owner still passed. The adoption-*commit*
refusal family vanished without a mute. One adoption
*attestation* refusal remains after a separate valid
phase-two commit's deliberate reload. The sentinel retained
**six** hits from **14** raw arrivals, including paired
tracking/refusal errors after the unreadable-response and
deletion-owner scenarios, and the dangling-symlink Save.
Do not claim the remaining events have the same cause
as the eliminated malformed-revision contamination.
The next exclusive complete run again reached **446/447**,
with **five** deduplicated sentinel hits from **13** raw
arrivals; the intermittent valid-commit-reload adoption
attestation did not occur on those bytes. A scoped,
non-suppressing diagnostic around the unreadable-response
operation and real-handler restoration saw **zero**
tracking errors and the same active physical
`phase-two-reopen-1.md`, finite version and owner identity
before/after. Two selection refusals and a failed
prior-owner reassertion appeared 5–6 ms *after* that
scope ended, before the next staleness PASS. The next
fixture operation resets test-only main state and creates
a `quit-alpha.md` tab with synthetic `cached-answer` bytes
unrelated to the disk. Terra is testing whether that
unnecessary tab creation, rather than the unreadable
response, generates the three errors. No mute is justified
by the earlier assertion adjacency.
After removing that artificial tab creation, an exclusive
run passed the physical same-ID cache, fresh/stale and
duplicate-response assertions, and reached **447/448,
exit 1**, sentinel-only. The unreadable-response tracking
cluster disappeared without a mute; the remaining
**three** deduplicated sentinel hits came from the
dangling-symlink Save and a selection/refusal pair after
the inactive-deleted-owner scenario. In the latter,
main's exact log names `f22-deleted-inactive-a.md` as
`ENOENT` while verifying a watcher selection. The fixture
then calls a shared `clearTabs()` that closes all tabs
concurrently; if B closes while missing A remains, ordinary
selection can try A and fail. Terra must prove the ordering
and close missing A before B with positive live-owner and
no-reselection witnesses, or report the actual different
cause; no broad deletion mute is justified.
The first sequential-cleanup run stopped at **370/372**
on a test-probe cardinality assumption, not a watcher
refusal: main's `recordSnapshot()` projected the same
owner-keyed deletion record twice (`count:2`, one
ID tombstone) before close, then zero records/tombstones
afterward. It observed the exact deletion warning for
A, A removed, B still active with its real owner, and
**zero** missing-A watcher selections during that
interval. Terra changed the oracle to require matching
identity/state for every projection and complete retirement
rather than one projection only; this correction has not
had an exclusive complete-suite verdict yet. The
three-hit sentinel state above still applies only to
the earlier fully completed run.
The corrected sequential cleanup then passed in an
exclusive complete suite, **449/450, exit 1**:
the exact deletion warning retired missing A and its
owner-keyed record while B remained selected, B closed
only afterward, and all downstream frozen/replay checks
passed. **Zero** tracking-selection or prior-owner
reassertion refusals remained. The sentinel's **one**
retained hit is now the dangling-symlink Save's
`Refusing save with invalid document identity` at
`renderer.js:4462`; the sidecar recorded eight raw
events including already-scoped intentional negatives
and its self-proved liveness probe. Do not call the
complete suite green or mute this final hit until the
exact Save guard cause and selected symlink owner are
positively witnessed; the current test's lexical
link-key comparison is weaker than renderer's actual
alias-aware document state key.
An exclusive focused symlink diagnostic then passed
**65/65** and established the exact missing cause:
the Save button returned in the renderer before sending
any main Save IPC; its alert was exactly `Failed to save
file: Document identity is unavailable.` The actual
`canonicalReloadPath(currentFilePath)` resolved to the
dangling link spelling, while the selected identity still
named its removed old target. The mismatch triggers
renderer.js's invalid-identity guard *before* its
selection-generation checks; the public identity does
not expose `selectionGeneration`, so no unproved
generation claim is needed. Terra is tightening that
actual-key witness and adding one awaited, exact-source
sentinel expectation limited to this Save. The alternate
main refusal branch remains valid only if it raises no
renderer diagnostic. A focused pass does not itself
close the complete-suite sentinel gate.
Sol rechecked the owner-path reviewer finding: requiring at least
one activation and exact accepted attempt = the activation's
pre-send attempt + 1 closes both its empty-replay and synchronous
send-failure/timer-retry counterexamples for the current product;
returning a missing ACK must be null-safe and fail the oracle, not
throw. Sol qualifies that this arithmetic alone would not rule out
a hypothetical future timer armed before the first send, so the
unarmed-at-insertion and ACK-state controls still matter.
Independent Opus/Luna fixture reviews agree that the test's unawaited
deleted-A to B to A switches leave B active, so a subsequent Save and
explicit reload cannot prove anything about A. A must remain active until
its tombstone Save refusal and explicit reload have been witnessed; the
forbidden ordinary reselection claim must go. Both reviewers also require
the inactive-owner probe to observe main's actual accepted watcher owner,
and the frozen-ACK case to witness a still-standing freeze at delivery.
Opus initially proposed using an id-keyed tombstone for both terminal ACK
reasons; Luna noted that owner close retires that tombstone too, and Opus
confirmed the correction. The owner-closed late ACK must be proved inert
after its records have been retired at close; the replacement-owner case
needs a separate positive pre-delivery record-presence witness rather
than the shared owner-keyed acceptance assumption.
An earlier full run also saw phase-two negative cases unexpectedly enter a
user dialog instead of the expected clean commit, so that intermittent fixture setup
still needs a discriminating witness; other full runs passed those cases on
the same product bytes.
`test:packaging` passes **271 checks**
with one expected built-asar skip. The global `--anchors` audit identified
**38** older records whose mutations need repair and individual reproving.
Final independent reviews, remaining suites, permanent measurement records
and serial integration are also pending.

**F22 fixture update (2026-10-01, isolated integration worktree).** The
phase-two, navigation, same-ID cache and inactive-deletion fixtures now use
physical selected owners and ordered cleanup rather than silencing watcher
refusals. A misplaced symlink-test `finally` initially made the portable
companion fail to parse; it was removed before any further Electron run.
After a focused **65/65** pass, full runs exposed two intermittent
reload/reset races: main's test reset could clear an owner baseline before
the reloaded physical tab's tracking selection completed. The valid-revision,
valid-dirty and sender-gate paths now each prove the new renderer's exact
restored owner and accepted tracking decision before reset. The symlink
Save fixture captures the actual prepared identity, requires its selection
generation and owner fields to match, and distinguishes the exact
renderer-refusal and main-failure diagnostics without a broad mute. Its
raw console observer does not wrap `console.error`, which would change
Electron's source to `?:111`; both focused and full runs now require the
exact native console error before a bounded boundary completes. Both
named symlink fixtures are cleaned up on every outcome. The latest
machine-exclusive focused and complete tabs runs passed **67/67** and
**460/460** respectively, with **zero full-suite sentinel hits**, on test
SHA-256 `610851160F8F6C0A3565EC7FE49619BF1DCA73AC28A847C29166D160F99CB1DE`;
the complete record is `files/f22-final-oracle-correction-full-tabs.log` in
the current session. These are suite verdicts, not revert or release verdicts.
The subsequent R658 isolated mutation removed only renderer's pre-IPC
path-key guard. Its focused run failed the precise renderer-refusal assertion
while the valid-target symlink Save remained green; the record returned
**PROVEN** and restored the renderer source hash exactly. The clean focused
suite on those newer test bytes passed **67/67**. The **460/460** full-suite
verdict above predates R658's tightened branch oracle; it must be repeated
on final bytes. The older rotted anchors and the remaining independent
revert proofs are still open.
R659 individually returned **PROVEN** with the unchanged owner assertion
rejecting a controlled early wait that had seen a tracking selection but
had not captured a restored physical owner. The three nonempty persisted
physical-path setup controls remained green; valid-dirty and sender-gate
selection assertions also failed as expected collateral. The harness
restored the test source hash exactly. Neither R658 nor R659 resolves the
older rotted anchors or substitutes for a complete post-proof tabs run.
The final-byte R657 retry-guard proof returned **PROVEN** again. R661
(CustomTabs' ctime equality) and R662 (renderer comparator's directly
observed ctime-only equality, with non-ctime and invalid-input controls)
also returned **PROVEN** individually, with product bytes restored. R660
(main's ctime equality) was initially **UNPROVEN**: an isolated proof-only
checkpoint reached its controlled assertion and collateral controls, but
the harness correctly rejected the mutation transcript because delayed
unprefixed Save diagnostics followed the terminal suite footer. Waiting
for the main Save queue to drain did not resolve that transcript failure;
that unsuccessful probe was removed. Do not treat a checkpoint or an
anchor dry-run as an R660 revert proof. The complete tabs suite on the
current test bytes passed **464/464** with no sentinel hits or stalls
(`files/f22-ctime-sentinel-confirm-complete-tabs.log`); one prior green
run reported a sentinel stall, so only the later clean-instrument run
supports this current verdict.
The next proof-only checkpoint before the intentional path-race Saves
eliminated those delayed Save diagnostics, but R660 still returned
**UNUSABLE**: the terminal transcript was followed by an exact Electron
`console-message` deprecation warning alongside the ordinary destroyed-
renderer shutdown diagnostic. Product source was restored. At that point R660
was time-boxed as a transcript-protocol blocker; do not widen the global
post-footer allowlist merely to produce a green proof. On the present
test bytes, R662 and R657 each re-proved **PROVEN** with source hashes
restored, and a repeat full tabs run passed **464/464** with zero sentinel
hits and zero stalls (`files/f22-ctime-sentinel-confirm-complete-tabs.log`).
The subsequent bounded correction converted the two tab-suite
`console-message` listeners to Electron's modern event object, eliminating
the deprecation warning. The R660 proof-only record, not the global
transcript rule, now permits only the observed single exact shutdown line;
synthetic checks reject that line on ordinary runs and reject added or
fatal output. The renderer-side observer captures the actual synchronous
tracking reply, since the main event's `returnValue` could not be read back.
The checkpoint requires a byte-identical ctime-only transition, one
correlated selection, unchanged cached version, and the exact
`disk-or-deletion-moved-before-selection` rejection when the target
assertion fails. It fails closed on missing setup or unrelated failures.
**R660 is now individually PROVEN** on the final test bytes: both the
reselection and its dependent Save fail under the mutation, with the
independent controls passing and the main source restored byte-for-byte
(`files/f22-r660-guarded-final-proof.log`). The unmutated focused path
passed **18/18**; the complete tabs run passed **464/464** with zero
sentinel hits or stalls (`files/f22-r660-guarded-complete-tabs.log`).
An earlier complete run on intermediate test bytes passed **462/464**:
one false failure came from the unreadable main-side reply and was
corrected; an updater-commit timing failure did not recur in the next
complete run and is not claimed fixed. Fresh independent Sol, Terra and
Luna reviews of the corrected proof gate found no blocking defects.
Sol notes that the main rejection reason also covers other disk or
deletion changes; the controlled metadata-only transition and correlated
reply constrain, but cannot make that reason uniquely ctime-specific.
R621's unresponsive-commit revert now anchors the production fallback-cause
argument. Its individual break/restore proof is **PROVEN** with exactly the
commit-refusal and frozen-document assertions failing, the independent
question controls surviving, and the main source restored byte-for-byte
(`files/f22-r621-complete-expect-proof.log`). Fresh independent Sol, Terra
and Luna reviews found no blocker. R552 is **not proved**: moving its older
silent-approval mutation to the current fallback entry caused a repeated
commit/refusal loop, filled the harness output buffer and left a test child
running. The exact child process tree was identified and stopped by PID;
the production source hash was restored. That unsafe record change was
reverted, leaving R552 `SETUP-FAILED` until a bounded, finite mutation can
be designed and individually proved. The current `--anchors` audit still
fails on older records (`files/f22-r621-final-anchor-audit.log`); it does
not substitute for any individual proof.
R63's scroller implementation had moved from main to CustomTabs. Merely
updating its file target initially yielded a misleading **PROVEN** result:
both failing assertions tested whether the *mutated* helper could find a
scrollable pane, while the actual reading-position assertion stayed green
at zero scroll. The 5c2 test now parks and reads the physical scroller
through the unmutated renderer helper; that setup must stay green under
the paired tab-helper/CSS mutation. R63 then individually **PROVEN** the
reading-position regression, with the zoomed scenario's setup failure
reported as an expected consequence rather than as restoration evidence
(`files/f22-r63-physical-clean-proof.log`). The complete unmutated tabs
suite passed **464/464** (`files/f22-r63-physical-complete-tabs.log`).
An earlier mutation run also encountered an unrelated updater-boundary
timing failure; the clean individual reproof did not. Fresh independent
Sol, Terra and Luna reviews found no blocking issue in the corrected
R63 proof. The older anchor audit remains a release blocker; derive its
live failure inventory from `--anchors`, not from the status prose.
R570's first restored anchor was **VACUOUS**: its forged wrong-generation
READY omitted `pageSession`, so the later session guard still rejected
the request after the generation guard was removed. The fixture now
supplies the current valid session and separately proves an open request
and a distinct safe generation. Two mutation runs reached the intended
assertion but also failed unrelated updater checks; those are not clean
proofs. R570 alone now opts into exact-failure accounting and requires
both of its `mustPass` controls to appear as actual PASS records.
Its subsequent individual break/restore run is **PROVEN** with only the
target assertion failing (`files/f22-r570-observed-controls-proof.log`),
and the unmutated complete tabs run passed **465/465** with zero sentinel
hits or stalls (`files/f22-modern-sentinel-clean-tabs.log`). Sol identified
the absent-PASS gap in the first review round; after its correction,
fresh independent Sol, Terra and Luna reviews found no blocker.
R454 now anchors only the unique `will-download` registration, preserving
the expanded listener body and the independent policy predicate. It is
**UNPROVEN**: its popup mutation transcript remained `UNUSABLE` because
native popup-navigation diagnostics followed the terminal footer
(`files/f22-r454-modern-sentinel-proof.log`). The shared test sentinel
now uses Electron's modern single-event console signature; that removed
the separate deprecation warning but did not cure those late diagnostics.
The ordinary popup suite passed **93/93**, render-security **192/192**,
and the latest complete tabs suite **465/465**. Do not accept arbitrary
post-footer popup output to turn R454 green. Independent Sol, Terra and
Luna reviews found no bug in the changed R570/R454 fixtures or sentinel;
Terra raised the generic harness's permissive unlisted-failure policy,
which was addressed with an R570-only opt-in rather than changing other
records' deliberate semantics. The older anchor audit still fails
(`files/f22-r570-r454-anchor-audit.log`).
A bounded R454 handoff to Terra is checking whether the three exact
known after-footer popup diagnostics in the mutation transcript can
be accounted for by a mutation-only tail contract, as R660 does for
its separate diagnostic. The control popup run put the two deliberate
blocked-navigation messages **before** its footer. No generic
acceptance of arbitrary late output or claim of R454 proof follows
from this handoff; the independent policy-predicate PASS control,
exact wiring failure, product restoration and fresh reviews are
still required.
Terra found the two blocked-navigation messages were in a separate
diagnostic stream, not the parent stdout tail. A mutation-only R454
contract now admits **only** the exact terminal parent line
`Shutdown approval renderer unusable: webContents destroyed`; synthetic
controls reject reordered, added and fatal late lines, and prevent a
clean run from using the allowance. The popup baseline passed
**93/93**; R454's individual mutation failed just the wiring check
while the independent policy-predicate check was an observed PASS,
and product bytes were restored (`files/r454-tail-proof-20261003.log`).
Terra is adding R454-only exact-failure enforcement and reproving it
before this provisional result is promoted to reviewed evidence.
R454-only `requireExactFailures` is now in place. Its individual
break/restore rerun is **PROVEN** with exactly the one named wiring
failure, the independent policy predicate observed PASS, a resolved
anchor and byte-restored `src/main.js`. Fresh independent Sol, Terra
and Luna reviews of the final scoped verifier change are in flight;
the popup run and this proof do not stand in for the complete harness.
A subsequent full read-only `--anchors` audit resolved every record
(`files/f22-r454-full-anchor-audit-20261003.log`); it did **not**
execute or prove any other revert.
Fresh independent Sol and Luna reviews found no blocking issue in
R454's scoped verifier change. Terra agreed the tail contract rejects
extra/reordered/fatal stdout and fatal stderr, but flagged a duplicate
copy of the *same* expected failure name as a possible false proof:
exact matching is name-set, not occurrence-count based. That
hypothetical is not an R454-specific blocking path: the popup suite
calls its wiring `check()` at one site once per run, and the recorded
mutation has exactly one such failure with a correctly accounted
footer. Adding a per-record duplicate counter to certify an
unreachable second check would expand the general harness for a
low-ROI edge case. The disagreement is retained here rather than
misreported as three unanimous approvals; the R454 individual
break/restore result is accepted within its single-run scope.
R569's shutdown snapshot revert now uniquely anchors the all-tab scan
rather than another active-tab snapshot call. Its active-view setup must
appear as an observed PASS; the individual break/restore run was
**PROVEN** with only the reading-anchor assertion failing and product
bytes restored (`files/f22-r569-observed-setup-proof.log`). Fresh
independent Sol, Terra and Luna reviews found no blocker. A subsequent
full `--anchors` audit confirmed R569's anchor resolves but still found
older `SETUP-FAILED` records (`files/f22-r569-final-anchor-audit.log`);
this dry-run does not prove those records.
R209 and R526 now anchor the current shared renderer guards rather than
their former call-site shapes. Their individual break/restore runs are
**PROVEN**: R209 names exactly the four failed-save guard assertions
that fail under its mutation, and R526 names both navigation-prompt
failures. Both records require their independent `mustPass` controls
to appear as actual PASS records; R209 also rejects any unlisted
failure. The unmutated patch suite passed **193/193** and the renderer
source was restored byte-for-byte
(`files/f22-r209-observed-controls-proof.log`,
`files/f22-r526-observed-controls-proof.log`). Initial independent
Sol and Luna reviews accepted the causal, visible R209 consequences,
while Terra required them to be inventoried and both records' controls
to be observed. After that correction, fresh independent Sol, Terra
and Luna reviews found no blocker. R209 proves the combined
unsaved-work guard is load-bearing, not every clause independently;
R526 proves the prompt/send boundary, not completion of the file open.
The refreshed full anchor dry-run still reports older `SETUP-FAILED`
records (`files/f22-r209-r526-final-anchor-audit.log`).
R210's failed-write mutation now targets the unique current
`failedSaves.add(stateKey)` operation, leaving the separate dirty-state
applier intact. The patch fixture waits for the observed held Save to
settle through its pending-save lifecycle rather than waiting on the
failed-save record that this revert removes. Its individual
break/restore run is **PROVEN** with exactly the recorded failed-save
and dependent cross-tab assertions failing; the injected-failure
console control must appear as a PASS, no unlisted failure is accepted,
and renderer bytes were restored. The unmutated patch suite passed
**193/193** (`files/f22-r210-bounded-proof.log`). Fresh independent
Terra and Luna reviews found no blocker. Sol's first review mistakenly
examined the untouched root checkout; that finding did not apply to
the integration worktree, and a new Sol review verified the correct
worktree and found no blocker. The full anchor audit still finds older
`SETUP-FAILED` records (`files/f22-r210-final-anchor-audit.log`);
R210's dry-run anchor resolution is not its proof.
R212 now anchors the current per-document success cleanup. Its
individual mutation changes the path-scoped failure and conflict
deletions back to global clears and is **PROVEN**: saving document B
loses A's failed-save record, the independently checked pre-switch
failure state is absent, and returning to A finds its guard disarmed.
All declared controls appeared as PASS under the mutation, no
unlisted failure was accepted, renderer bytes were restored, and
the ordinary patch suite passed **193/193**
(`files/f22-r212-bounded-proof.log`). Fresh independent Sol, Terra
and Luna reviews found no blocker. This fixture directly proves
failed-save scoping, not conflict scoping: it does not create a
reload conflict even though the mutation also clears conflict state.
The latest full anchor audit still finds older `SETUP-FAILED`
records (`files/f22-r212-final-anchor-audit.log`).
R213 now targets the current failed-save insertion, conditionally
omitting it when an outstanding Save fails after the user enters edit
mode. Its individual break/restore run is **PROVEN** with only the
late-failure recording assertion failing; observed controls establish
the held write, dirty pending document and injected console error.
The restored patch suite passed **193/193**, and the renderer source
was byte-restored (`files/f22-r213-bounded-proof.log`). Fresh
independent Sol, Terra and Luna reviews found no blocker. The full
anchor dry-run still fails on older records
(`files/f22-r213-final-anchor-audit.log`); it is not a complete
revert-harness pass.
R208 now reverts the current edit-mode dirty-state setter, preserving
its notification route while unconditionally clearing dirtiness. Its
individual break/restore run is **PROVEN**: both the failed-write and
still-pending-write transitions lose the unsaved state, and the late
failure remains recorded but cannot restore that lost dirty flag.
The failure inventory is exact, the independent failed-open and
console controls appeared as PASS, and product source was restored
(`files/f22-r208-bounded-proof.log`). Fresh independent Sol, Terra and
Luna reviews found no blocker; this does not separately prove the
reload-conflict branch of the original condition. The full anchor
audit still fails on older records
(`files/f22-r208-final-anchor-audit.log`).
R545 now has a unique shutdown-snapshot anchor, but remains **UNPROVEN**.
The first individual run could not wipe a held Electron test profile;
after the identified child processes were stopped by PID, a clean retry
aborted before its live-only-edit assertions because installed-updater
fixture cleanup attempted to close a still-frozen tab. Both transcripts
were `UNUSABLE`, not mutation detections
(`files/f22-r545-bounded-proof.log`,
`files/f22-r545-clean-retry-proof.log`). A subsequent unmutated,
machine-exclusive tabs suite passed **465/465**
(`files/f22-r545-unmutated-baseline-tabs.log`); that does not prove
R545. Fresh independent Sol, Terra and Luna reviews agreed that the
source mutation is scoped to the shutdown snapshot and the evidence
does not prove it. Luna identified a plausible already-true thaw wait
in the installed fixture; whether the mutation contributes to the
earlier freeze remains unestablished. Do not weaken the frozen-document
guard or accept the fatal cleanup as an expected failure.
R234's large-tab guard revert now calls the real confirmation but
ignores a declined answer, rather than bypassing the confirmation
entirely. A separate restored-tab probe establishes a visible ordinary
document before the click, then checks both the active tab and visible
document after refusal. Its corrected individual break/restore run is
**PROVEN** with the declined-create and restored-click failures
accounted for exactly, the independent setup and passive-restore
controls observed passing, and product bytes restored
(`files/f22-r234-decline-proof.log`). The first corrected run had
misclassified two state-dependent assertions as must-pass; it was
`UNUSABLE`, not proof. The unmutated tabs suite passed **465/465**.
The independent review initially disagreed about trying this mutation:
Sol advised stopping with the old record, while Terra and Luna favored
the ask-then-ignore correction with a self-contained visible-document
probe. Fresh independent Sol, Terra and Luna reviews of the final
record found no blocker; the later main-fixture assertions still
cascade from an initial forced activation, while the restored click is
the independent refusal witness. The latest full anchor audit still
finds older `SETUP-FAILED` records
(`files/f22-r234-r545-final-anchor-audit.log`).
R254 now anchors the current already-open-file acceptance memo. Its
individual mutation omits only the renderer's `largeConfirmed` entry
after an authenticated re-open. It is **PROVEN** with exactly the
duplicate renderer confirmation assertion failing: the re-open
completed on the existing tab, while the separate main-confirmation
and multi-select controls appeared as PASS
(`files/f22-r254-bounded-proof.log`). Product source was restored,
the ordinary tabs suite passed **465/465**, and fresh independent
Sol, Terra and Luna reviews found no blocker. This proves the
renderer does not ask again for a document main already approved;
it is not a substitute for the remaining old anchor proofs.
The latest full anchor dry-run still fails on older records
(`files/f22-r254-final-anchor-audit.log`).
R251 now uniquely removes only `silent: true` from the active-tab
restore switch, leaving document-identity adoption and error handling
intact. Its individual break/restore run is **PROVEN**: an expensive
active document raises the confirmation, is declined, and consequently
does not render or announce itself passively. Ordinary-restoration and
large-sample setup controls appeared as PASS, failures were accounted
for exactly, and product bytes were restored
(`files/f22-r251-bounded-proof.log`). Fresh independent Sol, Terra
and Luna reviews found no blocker; the later revisit assertion is a
dependent consequence, since a declined restore leaves no active tab
to revisit. The first unmutated tabs run after the proof was
**464/465**: a later updater commit was refused as unresponsive.
One separate, machine-exclusive repeat passed **465/465**
(`files/f22-r251-independent-baseline-tabs.log`); the intermittent
updater failure has not been diagnosed or fixed. The full anchor
audit still fails on older records
(`files/f22-r251-final-anchor-audit.log`).
R252 now reverts only the `confirmed` bit on the authenticated new-tab
creation, preserving activation, disk version and adoption identity.
Its individual break/restore run is **PROVEN**: main's large-document
confirmation remains an observed passing control while the renderer
asks a second time on the selected file; the batch still opens and
renders only the selected document, and product source is restored
(`files/f22-r252-bounded-proof.log`). Fresh independent Sol, Terra
and Luna reviews found no blocker. The subsequent unmutated tabs run
was **464/465**, failing a distinct pre-install updater assertion
after a commit was refused as unresponsive. This is not attributed
to R252 or claimed fixed; the ordinary-suite gate remains open.
The full anchor audit still fails on older records
(`files/f22-r252-final-anchor-audit.log`).
R549 now mutates only the lower-request-id rejection predicate, leaving
the same-id response cache and equal-id pending-retry condition intact.
The earlier whole-guard mutation returned `COLLATERAL` and is not proof.
The narrowed individual break/restore run is **PROVEN**: exactly the
fresh/stale request and cancelled-request replay assertions fail, each
with an observed response to a lower ID; the selected physical-owner,
same-id replay and clean native-close controls are required to have
emitted PASS, and unlisted failures are rejected
(`files/f22-r549-lower-only-proof.log`). Product source was restored
byte-for-byte, and the following unmutated tabs suite passed **465/465**.
Fresh independent Sol, Terra and Luna reviews found no blocker. The
retained mutation log reports only failures, not each control's PASS
line; the record-local harness policy supplies that guarantee. It
also does not separately prove the upstream updater assertion emitted
PASS, nor do these results diagnose the earlier intermittent updater
`unresponsive` events. The refreshed full `--anchors` audit confirms
R549 resolves but still reports older `SETUP-FAILED` records
(`files/f22-r549-final-anchor-audit.log`).
R250 now anchors the current restore call and reverts only
`activate: false` to `true`, retaining its stable disk snapshot and
version metadata. Its individual break/restore run is **PROVEN**:
restoring four tabs raises three unwanted questions and renders five
times instead of one, with five named restore/guard assertions failing
and the expensive-sample, restored-tab and live-sentinel controls
observed passing (`files/f22-r250-sentinel-presence-proof.log`).
Forced activation sometimes also produces a disk-adoption console
error. The record accepts that suite-wide sentinel failure only with
the two known, distinct error signatures; if no error is reported, the
sentinel must instead have emitted PASS. A missing, repeated or mixed
sentinel outcome, or an unrelated reported error, cannot prove R250.
The sentinel deduplicates identical raw errors, so this is a check of
distinct reported hits, not a count of raw repetitions. Fresh
independent Sol, Terra and Luna reviews found no blocker after this
correction; product source was byte-restored. An unmutated tabs run
was **464/465**, failing a later updater assertion when an in-flight
commit was refused as unresponsive
(`files/f22-r250-unmutated-tabs.log`); this does not invalidate R250's
scoped proof or establish the cause of the intermittent ordinary-suite
failure. The full anchor audit still has older `SETUP-FAILED` records.
R253 now reverts only `activate: false` on trailing multi-select tabs
in the current verified background-adoption path, preserving the disk
snapshot, version, approval and reserved identity. Its individual
break/restore run is **PROVEN**: two extra renderer questions, three
renders and the wrong active tab fail the two batch assertions exactly;
main confirmation and independent session-restore controls must have
emitted PASS (`files/f22-r253-bounded-proof.log`). The earlier
`COLLATERAL` run in that log is not the proof. Fresh independent Sol,
Terra and Luna reviews found no blocker. Sol noted that R253's
failure of the assertion named for an already-confirmed file shows
unwanted *batch* prompts, not a second prompt for the same file;
R252 separately proves the latter. Product source was byte-restored.
The ordinary tabs suite has not been rerun since the R253 harness-only
change; its latest run remains **464/465** on the updater refusal above.
R544 now anchors the current all-tab shutdown scan and substitutes
only the active tab as its input, retaining the snapshot and the
existing dirty/deletion predicate. The first individually retained
attempt was `COLLATERAL` because an unrelated updater assertion also
failed; the next machine-exclusive break/restore run is **PROVEN**
with exactly seven named background-dirty and dependent failures,
while the active-edit and clean-close controls must have emitted PASS
(`files/f22-r544-independent-proof.log`,
`files/f22-r544-final-bounded-proof.log`). The maintained-state and
renderer-recovery failures are downstream witnesses of the same
omitted background tab, not seven independent defects. Fresh
independent Sol, Terra and Luna reviews found no blocker; product
source was byte-restored. This proof does not resolve R545's separate
live-edit snapshot blocker or the intermittent updater failure.
R568 now uniquely anchors the current tab-content setter, removing
only its maintained-dirty assignment while retaining the content
write, revision bump and freeze guard. It is **UNPROVEN**: two bounded
break/restore attempts ended `UNUSABLE` before their target or control
assertions ran because installed-updater fixture cleanup attempted to
close a still-frozen tab (`files/f22-r568-bounded-proof.log`). The
freeze guard correctly refused both the content setter and tab close;
the cleanup failure is not mutation detection. Source bytes were
restored. Fresh independent Sol, Terra and Luna reviews found no
blocker in the scoped anchor and agreed no proof can be claimed.
The follow-up, test-only diagnostic found that the abort was at a
*later* cleanup, not the initially instrumented thaw/close pair:
main had no pending question or commit, but still had an installed
attempt in `awaiting-updater-boundary`, and the renderer retained its
freeze (`files/f22-r568-state-capture-proof.log`). That observation
does not establish whether the failed installed transition is
mutation-induced or a fixture ordering problem. Temporary diagnostic
instrumentation was removed after capture; do not weaken the
retained-tab assertion or the production freeze guard. R545 remains
separately unproven on this same boundary.
A bounded read-only follow-up confirmed the existing installed-fixture
thaw wait stores a false timeout but calls the shared `clearDocuments()`
anyway. The latter tries to close a frozen tab, throws before the thaw
assertion can report the actual failure, and the installed attempt is
still `awaiting-updater-boundary` with no open question. Forcing a
renderer thaw in shared cleanup would hide the unresolved
preceding transition and make the unfrozen-before-cleanup witness
vacuous. Keep R545/R568 unproven; first determine why the installed
attempt never advances, rather than adding an unsafe cleanup reset.
A narrower follow-up corrected the *location* of that problem: the
fatal `clearDocuments()` runs in the next installed scenario's
**preamble**, before its own reset and `install-update` send. The
`awaiting-updater-boundary` attempt and frozen renderer were inherited
from the preceding scenario; `pendingId` and `commitPendingId` were
both zero. It is **not established** that the next installed attempt
stalled, nor that main has an open question. The unmutated suite
cleared the same preamble, but one healthy run does not establish
whether the inherited freeze is mutation-induced or intermittent.
Do not change production thaw/adoption semantics on that inference;
the prior scenario's transition needs a directly correlated witness
before either R545 or R568 can be scored.
R214's first repaired anchor was **VACUOUS**: the existing two-save
fixture makes the first result stale by sequence, so it never enters
the newer view-mode mismatch branch. A new single-save fixture holds
one real disk write, moves the document with `commitViewModeEdit`,
observes a switch to a control tab and back to the physical owner,
then checks that the first authorized result *applied* without
clearing the later local edit. The first review found that merely
recording an authorized decision did not prove application and that
the tab-switch calls lacked selection witnesses. After correction,
the ordinary patch suite passed **197/197**, and the individual R214
break/restore run is **PROVEN** with only the intended dirty-state
assertion failing; the three independent setup/application controls
must have emitted PASS and product bytes were restored
(`files/f22-r214-first-application-proof.log`,
`files/f22-r214-first-application-baseline.log`). A repeated delivery
of the same immutable decision returns false by design; the fixture
retains the first, mutating application result rather than allowing
the duplicate to overwrite its witness. Fresh independent Sol and
Terra reviews found no blocker. Luna's final objection was that the
Electron executable named another worktree in `process.argv[0]`;
this worktree's `node_modules` junction points there, but the test
script and its `require("../src/main.js")` resolve within the
integration worktree. The executable location is not the tested
source location. R211 now separately reverts *content preservation*
at that same latest-save mismatch, assigning the older saved bytes
while leaving the dirty-state call intact. Its individual
break/restore run is **PROVEN** with only the newer-content assertion
failing and the one-request, actual-application and physical-owner
controls passing (`files/f22-r211-bounded-proof.log`). R214 was
reproved after the fixture split: its dirty-state mutation fails only
the dirty assertion while the new content-preservation assertion
must PASS (`files/f22-r214-after-r211-proof.log`). The updated
unmutated patch suite passed **198/198**
(`files/f22-r211-r214-patch-baseline.log`); product bytes were restored
after both individual proofs. Fresh independent Sol, Terra and Luna
reviews found no blocker. The earlier **197/197** and R214 proof
above are historical, not the final executed fixture state. The
full anchor audit remains blocked on other records.
R604's maintained-dirty shutdown-scan anchor was repaired after
`saveFailure` joined the production return. The first rerun exposed
five scan-cost failures, not just the two named by its old record;
its `PROVEN` footer alone did not establish exact failure accounting
or positive controls. Initial independent Sol and Luna reviews then
caught a more important proof defect: replacing the whole return
also dropped `reloadConflict` and `saveFailure`, silently changing
shutdown protection. The final revert preserves both flags and the
unknown-tab fallback, replacing only the maintained `state.dirty`
read with a document comparison. Its bounded break/restore run is
**PROVEN** with exactly five named scan-cost failures (including a
33,554,432-byte bulk scan), both required controls observed as PASS,
a complete suite transcript and restored product bytes
(`files/f22-r604-guarded-proof.log`). Fresh independent Sol, Terra
and Luna reviews found no remaining blocker; these five observations
are linked consequences of one recomputation, not five defects.
R604's individual proof does not close the still-failing full
anchor audit or the intermittent unmutated updater test.
R555's denied-navigation anchor now changes only the event boundary,
leaving all newer shutdown-state resets intact. Initial independent
reviews rejected the old "unclosable" claim: under the mutation the
fixture actually observed a main-process fallback question. They also
required this exact navigation's cancellation to be witnessed. The
corrected fixture records the main-frame start and `will-navigate`
for the same URL, observes `defaultPrevented` *after* the production
guard and confirms the original file URL survives. R555's individual
break/restore is **PROVEN**: the only failed assertion observes
renderer `"loading"` and one needless fallback; the setup and three
controls must actually PASS, extra failures are rejected, and
`src/main.js` bytes were restored
(`files/f22-r555-cancellation-proof.log`). The preceding run was
**COLLATERAL** on an unrelated updater-commit failure and was not
counted as proof (`files/f22-r555-witness-proof.log`). Fresh
independent Sol, Terra and Luna reviews found no remaining blocker;
this proves the narrower fallback regression, not an unclosable
window. The sporadic updater failure remains unresolved.
The post-fixture unmutated tabs run passed **465/466**, including
both new denied-navigation assertions; its sole failure was the
separate missing-paired-updater-quit expiry scenario, again following
`unresponsive-during-commit`
(`files/f22-r555-postfixture-clean-tabs.log`). The fresh full
read-only anchor audit finds **13 SETUP-FAILED** records, including
R552 and R645 (`files/f22-r555-current-anchor-audit.log`). Neither
result is a clean integrated gate.
R645's old anchor was stale and its old expected assertion was
**WRONG-GUARD**: it did not exercise the snapshot comparison. The
replacement mutates only `sameDocument(currentSnapshot,
request.snapshot)` and requires a newer live edit on the same physical
owner. Initial reviewers rejected a first green-looking run because
the fixture sampled the tab immediately after dispatching an async
reply; it did not prove an overwrite. The corrected fixture waits for
the held reply's rejection or acceptance, then checks the edit. Under
the mutation, the early `document-moved-after-request` classification
is lost, but a *later* `tracking-selection-refused` guard rejects the
reply and the newer note survives. The record's claim is accordingly
**only** early conflict classification, not data loss. Its bounded
break/restore is **PROVEN** on that narrowed claim with two exact
expected failures, passing live-edit and retained-note controls, a
complete transcript and restored `src/custom-tabs.js` bytes
(`files/f22-r645-early-guard-proof.log`). Fresh independent Sol,
Terra and Luna reviews found no blocker; the global rejection counter
is attributed to that held reply by fixture ordering, not by a
request-tagged diagnostic. The old overwrite claim is **not proven**.
The post-R645 unmutated tabs run passed **468/469**, including the
new settled-reply checks; the only failure was a different updater
assertion, "an updater error leaves an ordinary commit active with its
exact commit identity"
(`files/f22-r645-postfixture-clean-tabs.log`). This is further
evidence that updater failures are intermittent across assertions,
not a clean gate. The subsequent full read-only anchor audit still
finds **12 SETUP-FAILED** records; R645 now resolves
(`files/f22-r645-current-anchor-audit.log`).
R102's stale save-queue anchor was narrowed to the current
`prior.then(execute, execute)` scheduling boundary. Its individual
run is **UNUSABLE, not proven**: the mutated two-write case emitted a
real write-boundary Save refusal but then stopped before the parent
suite footer, likely on a modal; after more than twelve idle minutes
the verified test Electron PID was stopped, allowing the harness to
restore `src/main.js` byte-for-byte
(`files/f22-r102-bounded-proof.log`). Neither the Save refusal nor
the interrupted transcript is evidence that the intended overlap
assertion failed. Do not rerun this mutation unchanged until the
blocking dialog/fixture boundary is isolated.
Fresh independent Sol, Terra and Luna reviews agree the repaired
R102 scheduling mutation removes same-path serialization without
damaging the queue's diagnostics, but that the interrupted run
proves nothing. Luna identified the fixture's unstubbed `alert()`
on the Save-failure path as a plausible cause of the stall, **not**
an established diagnosis. The full read-only anchor audit now
reports **11 SETUP-FAILED** records
(`files/f22-r102-current-anchor-audit.log`); R102 resolves but is
still an open behavioral proof.
Following the later R552 watchdog diagnosis, R102's old interrupted
run is likewise not evidence of a hung modal: it was externally
stopped without the tab suite's own timeout footer. A single
machine-exclusive, unchanged R102 mutation is being allowed to
reach that internal watchdog or a complete suite footer, with
product restoration and PID-scoped cleanup. This diagnostic does
not promote R102 until exact failures and positive controls are
accounted for; no global alert interception is justified.
That one unchanged R102 run reached the **suite's own 1,820-second
watchdog**, and the complete parent transcript ended
`=== TIMED OUT after 88/88 checks ===`
(`files/r102-proof-20261003-0619.log`). The watchdog's generic
"blocking dialog is most likely" is **not** a diagnosis, and no
R102 target or control assertion was reached. The harness
restored all product source bytes without external killing or a
surviving Electron process. R102 is still **UNUSABLE / UNPROVEN**.
Opus is mapping the last completed check and next awaited
operation read-only; no second unchanged R102 mutation is
justified until the stalled boundary is identified.
Opus's read-only trace localized the unresolved wait **between**
R102's second positive control and its queue-serialization check:
scenario 9d's `await exec(...)` runs two Save clicks with only
`window.confirm` stubbed, leaving a real renderer `window.alert`
on Save-refusal paths. The earlier write-boundary refusal supports
that hypothesis, but no transcript proves an alert actually fired.
The supervising process probe matched zero test Electron processes
throughout and is therefore not a valid no-modal witness. Terra
has a bounded fixture-only handoff to capture alerts **inside
scenario 9d**, first prove the stub sees its own sentinel, report
any Save refusal as an explicit failed assertion, and restore both
dialog hooks. Only after a healthy unmutated suite should another
R102 mutation run be interpreted; no broad mute or production
change is justified.
The scoped scenario-9d alert fixture proved its own sentinel,
restored both dialog hooks, and passed the unmutated tabs suite
**478/478**. One R102 mutation then completed naturally, not after
a watchdog: same-path active writes overlapped **1 → 2** and the
renderer captured an explicit write-boundary Save refusal instead
of blocking on its alert. The queue assertion failed as intended,
but six additional assertions failed, including retained disk
bytes, dependent scenario 9e checks and the visible-error
sentinel (`files/r102-s9d-proof-20261003-0706.log`).
The harness printed `PROVEN` under R102's older non-exact policy;
**do not accept that verdict yet**. Opus is classifying every
extra failure before requiring exact membership, and product
source bytes were restored. The generated screenshot was opened
and viewed, showing raw `S9D_SECOND` beside rendered `S9D_FIRST`;
the temporary PNG was then removed.
Opus's read-only audit separated the six additional failures:
the Save-refusal alert, retained first-write disk bytes, dirty
store/disk mismatch and global visible-error sentinel follow
directly from two same-path writes overlapping. The other **two**
are inherited scenario-9e failures: it assumes 9d left a clean
disk/session, so its reload never acquired a different document
under the R102 mutation, making an R101-related discard check
degenerate. Do not list those two as R102 detections or accept the
non-exact harness verdict. Scenario 9e needs its own disk-backed
reload setup before R102 can require exact failures; a focused
read-only trace is checking whether a small reset is sound when
9d left a refused, dirty Save.
The follow-up found no cheap disk-marker reset: under R102 the disk
already differs from 9e's stale text, yet the reload is not adopted.
The dirty edit itself does not block reload; ownership/selection and
main-process Save authority remain unsettled. A sound independent 9e
fixture needs a correlated clean-owner reload and is a substantive
change, so do not invent a passing 9e setup or count its two inherited
failures as R102 detections. A narrower, explicitly reported 9e skip
when 9d's witnessed precondition fails is under read-only evaluation;
R102 remains UNPROVEN pending a sound exact-failure run.
Opus confirmed the existing harness records `SKIP  <name> - <reason>`
as live but **unobserved**, not PASS or FAIL. Terra now owns the narrow
R102 fixture and revert-record handoff: skip exactly the two dependent
9e assertions with an explicit blocked reason only if 9d's existing
clean-Save setup fails; keep 9e fully exercised and zero-skipped on a
healthy run and under R101's separate mutation. R102 must require the
five causal failures exactly, independent observed PASS controls and
the global visible-error sentinel; the deferred independent 9e rebase
is not silently claimed by this narrower proof.
Terra's conditional 9e skip preserved the unmutated **478/478**
with **zero skips** and made the two inherited checks explicitly
unobserved under R102; the R102 mutation again reached same-path
overlap, Save refusal, retained first-write bytes and the visible-error
sentinel. Exact accounting now correctly reports **COLLATERAL**:
six additional downstream F22 checks fail (active-document restore,
three held-reload/ownership checks, late-edit commit and editable
refusal), so the five-name record remains **UNPROVEN**. R101 was
not rerun; source was byte-restored and an R102 anchor dry-run
resolved. Fresh independent Sol, Terra and Luna reviews of the narrow
fixture and evidence are pending. Do not broaden `expect` to claim
the six downstream failures or claim that 9e's reload adopted bytes.
The fresh independent Sol, Terra and Luna reviews agree: keep the
explicit 9e skip as an interim fixture boundary and keep exact
accounting, but R102's five-name `expect` is not a valid final proof:
disk order, renderer refusal and store outcome can vary with the
unqueued write schedule, while the direct queue-overlap diagnostic
does not have its own independent two-write setup witness. The six
downstream failures must not be absorbed. Sol additionally found that
the printed skips are not counted in the suite footer (although the
revert catalogue does recognize them as live/unobserved); Terra
flagged malformed `SKIP` lines accepted by the existing catalogue
parser; Luna highlighted the missing two-save positive control.
These observations differ in emphasis, not in the verdict: R102
requires a bounded, isolated deterministic queue fixture before
promotion. Do not extend the current whole-suite mutation to chase
downstream collateral on an already invalid schedule-dependent
record.
To check that the interim 9e skip did not weaken the distinct R101
proof, R101 was rerun individually after the fixture change. Its
own reload setup saw a different document, its baseline-discard
assertion alone failed, the source bytes were restored, and the
harness reported **PROVEN**
(`files/r101-after-r102-skip-proof-20261003.log`).
The maintainer chose **bounded F22 proof work** rather than
documenting the remaining gaps and moving to another wave-2 stream.
The next handoff is a single read-only Opus design pass for an
isolated deterministic R102 queue observation; any implementation
remains capped to one reviewable fixture unit, with no whole-suite
revert rerun to chase incidental disk order or downstream state.
R545/R568 will get a separate bounded attempt at the preceding
freeze transition after R102's disposition. No release gate is
waived by this prioritization.
In parallel, a read-only Opus check found that both R545's live-only
dirty checks and R568's semantic setter checks (including their
independent PASS controls) live in `runShutdownScenarios()` and
`runSameDocumentShutdownScenarios()`. The freeze-producing
generation/installed-updater scenarios own **none** of those named
checks. A single focused, self-proving virtual suite invoking just
the two relevant scenario functions is a bounded alternative to
force-thaw or broad cleanup; it still needs live error-sentinel,
both-function reach and complete-footer evidence before either
record can be rerun. This is only a design, not proof. It must wait
until Terra releases the focused test-dispatch region after R102.
With R102's focused unit reviewed, Terra now owns **one capped shared
R545/R568 fixture attempt**. It must first prove a clean standalone
shutdown+semantic mode actually reaches both target functions with
their independent controls and live error sentinel, then run the two
mutations separately with source restoration. If either function
depends on broader fixture state or a mutation again leaves an
unresolved freeze, stop rather than adding a forced thaw or widening
the expected failure set. No previously reported `UNUSABLE` run has
been reclassified by this handoff.
The shared focused baseline showed why the two functions cannot
simply be composed: it reached a complete parent footer but passed
**117/121**, with four failures in the *semantic* fixture. The
preceding shutdown scenarios left `phase-two-reopen-1.md` live; the
semantic fixture could not close it. R545's two targets and both
controls, as well as R568's two protocol controls, each appeared
once as PASS; R568's semantic targets did not run. Its console and
DOM sentinels proved live, but a clean baseline is required before
mutation. Terra removed the temporary shared focused dispatch and
suite registration; **neither R545 nor R568 was mutated**, product
bytes were unchanged and the full anchor dry-run resolved
(`files/f22-shutdown-semantic-focused-baseline-20261003.log`).
The next bounded handoff is R545-only, using the demonstrated
shutdown scenario without the contaminating semantic extension.
R568 must have its own independent clean semantic fixture; no
force-thaw or broad cleanup reset is justified by this result.
The R545-only focused baseline then passed **115/115** with its two
targets, live-only/background controls and sentinel each observed
PASS. One R545 mutation completed with a restored product source and
failed both intended checks, but **six further lifecycle assertions**
also failed (late-edit commit, editable refusal, retry-safe thaw,
Cancel default and clean cancellation). The exact record correctly
reported **COLLATERAL**, not proof
(`files/f22-r545-focused-proof-20261003.log`). No extra failures
will be listed as R545 targets merely to turn the run green. Terra is
removing the temporary focused route while keeping the R545
exact-failure guard, so future contaminated mutation runs cannot
promote themselves under the older permissive policy. R568 has not
yet been mutated in this focused attempt.
The R545-focused route was removed after that rejected run; R545
returned to `test:tabs`, keeping only the new fail-closed
`requireExactFailures` setting. The full anchor dry-run still
resolved (`files/f22-r545-cleanup-anchor-audit-20261003.log`).
The final bounded proof attempt is **R568 only**: a fresh,
semantic-only focused mode may be tried if it proves its own clean
setup, both R568 target checks, at least two genuinely independent
PASS controls that survive the setter mutation, sentinel liveness and
a complete footer. Otherwise the temporary mode is removed and R568
remains unproven. This attempt will not replay the prior inherited
installed freeze or weaken its guard.
The R568 semantic-only focused baseline passed **27/27** with
both target checks, independent editor-mode/pool-closure controls,
live two-channel error sentinel and host-file cleanup. Its one
mutation run emitted a **17/27** suite footer followed by
`Shutdown approval renderer unusable: webContents destroyed` on
parent stdout. The harness correctly marked the transcript
**UNUSABLE** before scoring the ten failed assertions, and restored
`src/custom-tabs.js` byte-for-byte
(`files/f22-r568-focused-proof-20261003.log`). No tail allowance,
reclassification of unseen failures, forced thaw or second mutation
was attempted. The temporary unproved focused mode is being removed;
R568 remains individually **UNPROVEN**. The full anchor dry-run
resolved after the attempt.
The semantic-only temporary route and its changed R568 control
selection were removed; R568 is back on `test:tabs` with its
original `mustPass`, `requireMustPassAssertions` and
`requireExactFailures`. A final full read-only anchor audit again
resolved every setup
(`files/f22-r568-cleanup-anchor-audit-20261003.log`).
Fresh independent Sol, Terra and Luna are reviewing the only
lasting R545 revert-record change (`requireExactFailures`) and this
bounded evidence disposition. F22 remains active, not integrated;
these two unresolved proofs are not release approvals.
The fresh independent Sol, Terra and Luna reviews found **no
blocker** in that R545 fail-closed guard or the R545/R568 evidence
disposition. They agree the guard rejects collateral, not that R545
or R568 is proved. A normal, unmutated tabs regression run after the
retained focused R102 fixture is the next verification step; it is
not a clean-tree milestone run.
That normal, machine-exclusive tabs run completed **478/478** with
zero failures after the focused-proof changes
(`files/f22-postfocused-integrated-tabs-20261003.log`). This is an
unmutated affected-suite check on the still-uncommitted F22 worktree,
not the mandatory clean-tree full suite, full revert harness,
strict built-asar packaging or viewed release screenshots.
The two pre-agreed bounded R545/R568 proof attempts are exhausted:
R545 has a clean standalone setup but six additional downstream
failures under its mutation; R568 has a clean standalone semantic
setup but an unusable post-footer mutation transcript. Neither
should be called a proof or rerun unchanged. Any further isolation
requires a fresh scoped decision; documenting these explanations
alone does not make the complete revert harness pass or release
F22 from its mandatory gates.
The maintainer authorized **one more bounded target-only isolation
round**, one record at a time, rather than switching workstreams.
Opus is tracing whether R545 can end its existing shutdown scenario
immediately after both target and independent control assertions,
before the six later lifecycle checks, without a forced thaw, broad
reset or incomplete footer. Terra will edit only if the design is
small and self-contained. R568 follows R545's verdict, not in
parallel. No prior collateral or unusable run has been promoted and
no release gate is waived.
Opus's read-only R545 target-only trace found a **structural stop**.
Returning after the second target would still execute a `finally`
assertion about update-borrow IDs whose witnesses are populated only
by later updater scenarios; even an unmutated focused run would fail.
The caller also enters several state-dependent later scenarios.
Relocating that assertion and gating the callers would exceed the
agreed small-fixture bound and change unrelated test ownership.
There was no new R545 edit or mutation. Keep its exact-failure guard
and **UNPROVEN** status; evaluate R568 separately under the same
bounded target-only criterion.
The read-only R568 target-only trace also reached a **structural
stop**. Its semantic function emits the maintained-dirty checks
among many dirty-dependent sibling assertions in one monolithic
result; omitting the siblings would suppress real failures. The
earlier focused log's **27/27** raw footer had the same late
`Shutdown approval renderer unusable: webContents destroyed` line as
the mutation, so even the clean focused transcript would fail the
strict parent-tail rule; an R568-only mutation-tail exception would
not certify a healthy baseline. The mutation footer's **17/27**
already implies more failures than R568's two named targets, but
their exact names were not retained by the unusable proof log and
must not be guessed. Another mutation solely to chase those names
would exceed this bounded round. No R568 code, source or fixture was
changed in this second design pass. Both R545 and R568 remain
individually **UNPROVEN** and continue to block the F22 execution
gates; completing them now needs a broader reviewed test redesign
or an explicit reprioritization, not another identical mutation.
The maintainer subsequently chose that explicit reprioritization:
**defer R545 and R568's individual proofs, switch to independent wave-2
work, and do not let these two deferred proofs alone block release.**
This supersedes the preceding blocking disposition, not its evidence.
R545 remains COLLATERAL/UNPROVEN and R568 UNUSABLE/UNPROVEN; neither
becomes PROVEN or a behaviorally withdrawn `skip`. The release harness
must account for exactly these two explicit exceptions separately
from proofs and fail closed on all other records. F22 is still
unmerged, and all other individual, integration and release gates
remain in force. In particular, no release was authorized.
Opus found the existing focused F22 virtual-suite pattern can run a
clean, standalone two-Save queue observation without carrying 9e or
later F22 state. Terra now owns a capped fixture/revert-record
implementation and one individual proof. The record must require an
observed two-enqueued/two-completed setup and live alert-capture
control as PASS, and only same-path queue overlap as the deterministic
FAIL. One detail of the read-only proposal was corrected before
handoff: a no-refusal `mustPass` would be invalid, because the earlier
R102 mutant *did* trigger a legitimate write-boundary refusal. Neither
disk ordering nor Save refusal may be required as deterministic
mutation evidence; no global sentinel may be claimed unless the
focused runner actually installs and proves one.
Terra implemented the standalone queue-only virtual suite in a
bounded pass. Its clean focused run passed **6/6**; under the R102
mutation both Save requests were enqueued, started and completed,
the alert-capture sentinel was proved live, and same-path queue
max-active rose **1 → 2** with one overlap. The sole failed name was
the direct queue-serialization check, with both setup controls
observed PASS; product bytes were restored and the full read-only
anchor audit resolved. This individual R102 proof is **provisional**
until fresh independent Sol, Terra and Luna reviews of the focused
fixture complete (`files/r102-queue-focused-proof-20261003.log`).
It does not claim that disk bytes were overwritten, that 9e adopted a
reload under the mutant, or that a global error sentinel ran in this
focused mode. The ordinary tabs suite's earlier **478/478** healthy
run and R101's individual proof are separate evidence, not part of
the focused R102 mutation verdict.
In the fresh independent R102-focused review, Sol found no blocker.
Terra noted that the queue's `completed` counter also counts failed
Save operations: two enqueued/completed requests do not by themselves
prove two successful physical disk writes. Luna noted that the
focused runner does not exercise the full console/DOM error sentinel.
Both are valid *scope* concerns; a global zero-error `mustPass` or a
no-refusal requirement would incorrectly reject the observed
write-boundary failure under this mutant. Terra owns a bounded
correction/claim-disposition for these findings before R102 is
accepted. Do not claim disk overwrite, successful dual writes, or
global visible-error absence from this focused transcript.
Terra corrected both review points without requiring an impossible
no-refusal control. The fixture and R102 record now claim two
same-path Save **operations settled in main**, not two successful
physical writes. A deliberate `ErrorEvent` proves the focused
`window.__e2eErrors` listener live; the focused suite then checks for
no uncaught JavaScript errors. It still does **not** claim that the
normal suite's console/DOM sentinel ran, and the expected
write-boundary refusal remains diagnostic-only. The corrected clean
focused run passed **8/8**; the individual R102 mutation again failed
only the queue overlap check with all four controls PASS and
byte-restored source
(`files/r102-queue-listener-proof-20261003.log`). The full anchor
dry-run resolved. Fresh independent Sol, Terra and Luna review of
this material correction is in progress.
The fresh second round by independent Sol, Terra and Luna found no
remaining blocker. **R102 is individually PROVEN for the narrow,
deterministic same-path queue-serialization invariant**: the
mutation makes overlapping Save operations observable while the
two-operation setup and focused uncaught-JS-error listener remain
live. There is no overwrite/data-loss, dual-successful-write, 9e
reload or global console/DOM-cleanliness claim. The interim full-tabs
9e skip remains conditional; R101 separately remains PROVEN. This
closes R102's individual revert gate, **not** F22's full-suite or
release gates.
R94's old tab-switch rebaseline anchor was repaired to the current
indentation, but its individual run is **WRONG-GUARD**: the expected
second-tab undo assertion did not fail; an unrelated updater
commit/error assertion did. Product bytes were restored
(`files/f22-r94-bounded-proof.log`). Do not infer this hook remains
load-bearing from the historical record or rerun the same mutation
unchanged; isolate whether another path now captures the baseline.
The isolation found that normal switches use `beginFileOpen`, which
captures the arriving tab's edit baseline; the old hook runs only on
the legacy fallback. R94 now reverts this *active* capture, and the
fixture positively checks that physical tab B was selected and edited.
Its bounded break/restore is **PROVEN** with exactly the intended
second-tab undo resurrection failure, passing setup and A-tab
round-trip controls, and restored renderer bytes
(`files/f22-r94-active-path-proof.log`). Fresh independent Sol, Terra
and Luna reviews found no blocker. The earlier WRONG-GUARD run is
historical, not proof of the active hook.
The post-R94 unmutated tabs suite passed **469/469**, including the
second-tab setup and undo assertions
(`files/f22-r94-postfixture-clean-tabs.log`). This clean repeat does
not resolve the preceding intermittent updater failures. The full
read-only anchor audit now reports **10 SETUP-FAILED** records
(`files/f22-r94-current-anchor-audit.log`).
R100's old order-swap anchor also targeted the legacy fallback,
not the active `beginFileOpen` capture. Its repaired revert captures
the arriving tab's baseline *before* its dirty state is restored;
the original later capture then no-ops for a preserved baseline. The
fixture now witnesses tab A dirty and tab B selected and clean before
editing B. The first individual run was **COLLATERAL**: R100's
intended dirty-state failure occurred, but two later F22 Save controls
failed on ctime-only metadata drift despite successful saves and
matching disk bytes (`files/f22-r100-active-order-proof.log`). A
bounded retry with unchanged exact-failure policy was **PROVEN**:
only the intended "clean B inherits dirty A" assertion failed;
required setup and content controls passed and product bytes were
restored (`files/f22-r100-bounded-retry-proof.log`). R94 was separately
reproved after the shared setup witness changed, with only its
second-tab undo failure (`files/f22-r94-after-r100-setup-proof.log`).
Fresh independent Sol, Terra and Luna reviews found no blocker;
Luna corrected its initial reading of the Save-control version
evidence: mtime was unchanged, only ctime moved. The cause of that
metadata-only drift is not established by this proof.
The post-R100 unmutated tabs suite passed **470/470**, including
both dirty-to-clean arrival controls
(`files/f22-r100-postfixture-clean-tabs.log`). The full read-only
anchor audit now has **9 SETUP-FAILED** records
(`files/f22-r100-current-anchor-audit.log`); neither this clean
repeat nor the anchor count resolves the intermittent updater issue.
R92's discard anchor was retargeted to the current
`setDocumentDirtyState` path without removing history or dirty-state
restoration. Its first run had a linked but unlisted replay failure;
the corrected, strictly accounted individual break/restore is
**PROVEN** with two exact failures: the discarded text remains on
screen, then is replayed from the tab record. The round-trip setup
must PASS and renderer bytes were restored
(`files/f22-r92-exact-proof.log`). Fresh independent Sol, Terra and
Luna reviews found no blocker; these are two observations of one
baseline-restoration defect, not separate fixes.
R101's reload-baseline anchor was retargeted to the current forced
capture. Its bounded individual break/restore is **PROVEN** with only
the named discard failure: after a witnessed different-content
reload, removing the capture restores stale pre-reload text instead.
The different-content setup must PASS; renderer bytes were restored
(`files/f22-r101-bounded-proof.log`). Fresh independent Sol, Terra
and Luna reviews found no blocker.
R98's retargeted background-save mutation is **VACUOUS**: the
ordinary suite stayed green after dropping replies for an inactive
tab (`files/f22-r98-bounded-proof.log`). Independent Sol, Terra and
Luna reviews agree that the existing fixture proves disk write but
does not witness the *first* reply arriving and settling while the
other tab is active; a main-process ACK retry after returning can
mask the drop. Terra owns a bounded test-only first-delivery witness
and individual reproof in the integration worktree; no result is
claimed before that handoff returns. R98 is still open.
Terra's first delivered fixture produced two named failures and a
**471/471** unmutated tabs run
(`files/f22-r98-first-delivery-proof.log`,
`files/f22-r98-tabs-baseline.log`), but the fresh independent Sol,
Terra and Luna review **did not accept it yet**. The fixture holds
attempt one only; main may retry the same unacknowledged result after
four seconds, before release or after returning to the saved tab,
making a valid mutation appear green. Luna also identified that the
fixed-sleep elapsed assertion does not measure async Exit completion.
Terra has the bounded correction handoff. R98 remains **UNPROVEN**
until that feedback is resolved and reproved without a retry race.
Terra's bounded follow-up held every correlated retry, released
attempt one on the background tab, retained retries through return
and Exit, then released and settled them in cleanup. It replaced the
fixed-sleep claim with an observable Exit transition and six-second
deadline. The individual R98 mutation now reports the same two
named failures with held and released attempts `[1, 2]`, no extra
failures, and an unmutated **470/470** tabs baseline
(`files/f22-r98-retry-bounded-proof.log`,
`files/f22-r98-retry-bounded-tabs-baseline.log`); product source hashes
were restored. Fresh independent Sol, Terra and Luna reviews of
these corrected bytes are underway. Do not count R98 as accepted
until those verdicts are adjudicated.
Those three independent reviews all **blocked acceptance** of the
retry-bounded fixture. Sol and Terra agreed that renderer pending-save
settlement precedes the asynchronous main-process ACK: the fixture
could remove its interceptor while main still owns a delivery and
retry timer. Luna additionally found that a retry arriving before
the stage returns can escape while the first request ID has not been
assigned, and that zero captured retries bypasses the cleanup check.
The observed `[1, 2]` proof remains useful evidence, but does not
make those paths deterministic. Terra has the narrowly scoped
follow-up to capture the request ID on the first intercepted send,
and to await both renderer settlement and main delivery/correlation
quiescence before removing interception. R98 is still **UNPROVEN**.
That follow-up's individual run ended **UNUSABLE**: while enforcing
main delivery/correlation and renderer pending-count baselines, the
held attempts did not settle those counts, so the fixture threw before
a complete parent-suite footer
(`files/f22-r98-main-correlation-proof.log`). Product bytes restored.
Do not treat the earlier green R98 mutation as accepted. Stop
expanding this timing fixture; restore its last tested ordinary-suite
version and leave the R98 proof open for a separate bounded design.
That prior fixture has been restored without the unproven ACK hooks.
One unmutated machine-exclusive tabs run passed **470/470**
(`files/f22-r98-restored-fixture-tabs-baseline.log`); product source
hashes matched before and after, and no test processes remained.
This confirms an ordinary baseline, **not** an R98 proof; R98 stays
open.
Opus's later read-only retry trace established a key constraint
for a bounded reproof: main ACKs only the **current** attempt
number; holding every retry indefinitely cannot settle its
delivery, and a one-time `finally` snapshot can miss a later
attempt. The failed main-quiescence log is consistent with that
shape but cannot exclude a try-body error masked by teardown.
A safer candidate is to intercept only attempt one, restore
ordinary delivery **before** releasing it, enforce a measured
release inside the four-second ACK deadline, and witness main's
delivery/correlation counters returning to baseline before a
stronger Exit claim. This is a design hypothesis, **not** a proof;
the mutant must also clean up without an unacknowledged retry
leaking into later tests.
Opus's follow-up excluded the tempting `__shutdown.reset()` cleanup:
main explicitly forbids resetting before the Save result and ACK,
and renderer has no reset for its pending-save map. There is a
production-path candidate instead. R98 drops results only while
the saved tab is **not** active; after witnessing that attempt one
was dropped on the background tab, switch back and let a later
natural retry pass the guard, settle renderer pending Save and ACK
main. This may make the older Exit/discard symptom pass under
the mutation, so a bounded revised record must honestly require
only the initial background-delivery failure and prove both
renderer and main cleanup before later suite cases. The post-switch
ACK leg is not yet witnessed, so this remains **UNPROVEN**.
Terra has since produced a bounded first-delivery candidate:
attempt one is held for under three seconds, main's send hook is
restored before release, and both renderer pending count and main
delivery/correlation counters must return to baseline. On the
mutant, returning to the saved tab allows the *production retry*
to settle, rather than using a test-only reset. The individual
R98 run reports exactly one first-background-delivery failure;
the old Exit/discard and disk/tab controls remain required PASS,
and the restored ordinary tabs run passed **475/475**
(`files/f22-r98-bounded-*.log`). This proves at most the
**immediate delivery** boundary, not inevitable data loss or
Exit failure. Fresh independent Sol, Terra and Luna reviews are
underway before counting this proof.
Fresh independent Sol, Terra and Luna reviews all **accepted** the
bounded R98 proof with no blocking disagreement. A timed attempt-one
delivery settles while the other physical tab is active on healthy
bytes; under the mutation it does not, but the saved tab's later
natural retry settles after return. Renderer pending Save and both
main delivery/correlation counts return to baseline in either case,
with the old Exit/return behavior retained as PASS controls.
R98 is **PROVEN for prompt first-background-delivery only**;
it does not demonstrate that removing this guard inevitably loses
data or that Exit must fail despite retries.
The current read-only full `--anchors` audit reports exactly six
unresolved records: R86, R87, R96, R97, R99 and R552
(`files/f22-current-full-anchor-audit.log`); R102's anchor resolves
but its individual stalled proof remains unusable.
R86's old source anchor has since been retargeted to the active
`prepared.content` save path, changing only the view-mode source to
the stale textarea while preserving edit-mode saves. Its individual
run detected the named stale-disk-write failure but also six
collateral failures (including later F22 Save controls and CRLF view
saves), so the exact-failure policy correctly rejected it as
**COLLATERAL / UNPROVEN**
(`files/f22-r86-individual-proof.log`). The anchor resolves and
product bytes restored; no new ordinary-suite run was claimed.
Recount unresolved anchors on current bytes rather than reusing the
pre-R86 inventory. Do not narrow this mutation to a fixture-specific
special case merely to make the proof green.
R87 has also been retargeted to the successful view-mode Save-result
adoption, without changing edit-mode or failure handling. The
in-memory-document assertion failed as intended, but two F22
pending-save/close assertions also failed. Their relation to the
mutation has not been established; the exact proof verdict is
**COLLATERAL / UNPROVEN** (`files/r87-individual-proof.log`).
Product bytes restored, the anchor resolves, and no post-mutation
ordinary-suite result is claimed.
R96 has been retargeted to the active successful edit-mode
Save-result assignment while retaining the saved-byte dirty
comparison. The individual run reached an unrelated fixture
precondition in subsequent scenario 9c and threw before a complete
suite footer: scenario 9b's mutation left its store different from
disk, and 9c requires a clean disk baseline. It is **UNUSABLE /
UNPROVEN**, not a detection
(`files/r96-retarget-proof.log`; see the retained `r96-retarget-*`
transcripts). The source anchor resolves, product bytes restored, and
no healthy result is inferred from the interrupted mutation.
R97's narrow edit-mode dirty-state revert also stopped on the
**same** scenario-9c clean-baseline precondition and is
**UNUSABLE / UNPROVEN** (`files/f22-r97-bounded-proof.log`).
Both R96 and R97 mutate scenario 9b state intentionally; scenario
9c assumes that earlier scenario left a pristine store. This is now
a shared fixture-isolation problem, not a reason to add new
failure names or widen either revert. Terra has a bounded handoff to
restore scenario 9c's independently checked disk baseline after
recording 9b's assertions, then reprove R97 before reconsidering R96.
The bounded isolation attempt still hit 9c's clean-baseline fatal,
so it was **not kept**. The fixture was byte-restored to the last
tested version, then one unmutated machine-exclusive tabs run
passed **470/470** with product bytes unchanged and no test
Electron left running
(`files/f22-r97-fixture-isolation-proof.log`,
`files/f22-r97-restored-fixture-tabs-baseline.log`).
R96 and R97 both remain **UNPROVEN**; repeating their unchanged
mutations would only reproduce a fatal, not supply evidence.
Opus's read-only follow-up located the precise shared obstacle:
scenario 9c's clean-baseline check still asserts scenario 9b's
**pre-reset** dirty and saved-store values. R96 changes the
pre-reset store and prevents the old reset gate; R97 changes the
pre-reset dirty flag, so the bounded post-test reset could not
make either assertion true. A 9c-only physical-disk fixture with
its own post-reload owner/content checks is the narrow structural
alternative; its design is not yet implemented or proven. Do not
weaken 9b's own saved-store/dirty assertions to make this pass.
Terra has now separated 9c's physical-byte setup from 9b's
pre-reset renderer state while retaining the real reload and
post-reload identity/disk/version checks. Its first R97 mutation
reached a complete suite footer: exactly the renderer dirty assertion
failed; the tab remained dirty independently, so the old record's
second expected failure was a **WRONG-GUARD**, not a second detected
bug (`files/f22-r97-independent-9c-baseline-proof.log`).
The R97 record is being corrected to require that tab assertion
as a passing control, then reproved with an unmutated baseline.
Neither the new fixture nor R97 is accepted yet.
The corrected individual R97 run reports **exactly the one
renderer-dirty failure** with the tab still dirty, the saved-store,
disk/race setup and other-tab controls passing. Its restored
unmutated tabs run passed **470/470**, product bytes were restored,
and no test Electron remained
(`files/f22-r97-corrected-proof.log`,
`files/f22-r97-corrected-tabs-baseline.log`). Fresh independent Sol,
Terra and Luna reviews of the fixture and proof are in progress;
R97 is provisionally proven, **not yet accepted**.
Fresh independent Sol, Terra and Luna reviews all **accepted** the
independent 9c fixture and R97's narrow proof. They found no
blocking disagreement: 9c still requires an accepted real reload
and independent disk/owner/version witnesses; R97 alone breaks
the renderer dirty answer while the tab baseline and other controls
remain intact. R97 is **PROVEN** for that renderer-level behavior.
The same fixture can now be tested against R96 separately; R96 is
not promoted by R97's result.
R96's separate individual mutation has now reached a complete
footer: exactly the named saved-store failure occurred while the
disk still held `S9B_SENT`, later editor text remained dirty,
the tab baseline and other tab remained correct, and the positive
controls passed. The restored ordinary tabs run passed
**470/470** (`files/r96-followup-*.log`); product bytes restored.
Fresh independent Sol, Terra and Luna review is underway before
accepting R96, and its result does not change R98's status.
All three fresh reviews **accepted** R96's independent saved-store
proof with no blocking disagreement. The R96 mutation alone copies
later keystrokes into the document store while disk and the tab
baseline remain on the written bytes; R97's separate dirty-state
mutation leaves that store intact. R96 is **PROVEN** for this
saved-byte boundary.
Opus's read-only R86/R87 collateral trace found that the later F22
failures use their **own** file content, not scenario 6's `V_EDITED`
fixture bytes. The reverted code is a global view-mode save path;
its wrong textarea source/re-adoption remains active in later F22
tests. Ctime-only drift is not evidenced in either transcript.
Do not use a scenario-6 cleanup to hide those real downstream
effects. The bounded next step is to enumerate and independently
reprove all causally linked failures in each record under the
existing exact-failure policy, retaining independent passing
controls; R86/R87 remain **UNPROVEN** until then.
R86's revised record now names the scenario-6 disk failure and
all six measured downstream view-mode save-source failures without
loosening exactness. Its individual run reports exactly those seven
failures and passing divergent-store, in-memory and unaffected
edit-mode CRLF controls; restored ordinary tabs passed **470/470**
(`files/f22-r86-corrected-individual-proof.log`,
`files/f22-r86-corrected-tabs-baseline.log`). Fresh independent Sol,
Terra and Luna reviews must still verify that each added failure
really follows from the same wrong source before R86 is accepted.
R87 remains unproven.
The R86 reviews did **not** converge. Sol and Luna blocked counting
scenario 7's discard assertion as an R86 failure: scenario 6's bad
view-mode save leaves the renderer dirty, scenario 7 fails to
establish a clean initial dirty baseline, and its discard correctly
restores the inherited value. Terra regarded this as a downstream
consequence. Sol also requested local stale-textarea witnesses for
the later F22 view-mode Save fixtures; Terra considered their
captured wrong request bytes sufficient. The exact seven-failure
transcript remains evidence, **not accepted proof**. A bounded
test-ownership correction will make scenario 7's baseline clean
and witnessed, make those later Save fixtures locally demonstrate
their divergent sources, and then remeasure R86's exact failure
set without weakening the harness.
That first correction repaired and witnessed scenario 7's clean
baseline, but the next R86 mutation was **UNUSABLE**: all four new
producer-race/pending-close stale-textarea setup assertions failed
to appear as required `PASS`
(`files/f22-r86-hygiene-individual-proof.log`). No exact R86
verdict or post-change healthy result can be inferred. An
unmutated baseline is being run before deciding whether to repair
or roll back the new fixture; do not run another mutation until its
own setup is demonstrably alive.
The unmutated tabs run made this a measured fixture bug, not an
R86 effect: **471/475 passed**; precisely the four new witnesses
failed. Their captured active path/tab, target content and distinct
stale textarea were sound, but they required a
`selectionGeneration` field that `getActiveDocumentIdentity()` does
not return (`files/f22-r86-hygiene-unmutated-tabs-baseline.log`).
Terra has the bounded correction to witness the renderer's separate
active-selection generation instead. R86 remains **UNPROVEN** until
an unmutated green setup, exact individual proof and restored green
run establish it.
The corrected shared setup witness now reads the renderer's
active-selection generation separately from its tab owner. On these
fixture bytes the unmutated tabs suite passed **475/475** before
mutation, R86 failed exactly **six** locally supported view-mode
save-source assertions while scenario 7's discard remained PASS,
and the restored suite passed **475/475** afterward. Product bytes
matched before/after (`files/f22-r86-selection-generation-*.log`).
Fresh independent Sol, Terra and Luna reviews of this material
fixture correction are underway. R86 remains provisionally proven,
not accepted until they adjudicate the prior blockers.
The fresh independent Sol, Terra and Luna reviews **all accepted**
the corrected R86 proof. Sol and Luna explicitly confirmed their
earlier blockers are gone: scenario 7 has its own witnessed clean
baseline, and each later F22 view-mode Save witnesses its own
selected owner and divergent textarea before dispatch. The six
exact failures, required PASS controls and pre/post **475/475**
baselines now establish R86 as **PROVEN** for the global view-mode
save-source boundary. R87 remains a separate, unproven
view-mode Save-*result* boundary.
R87's separate mutation now reports exactly the scenario-6
in-memory overwrite and two F22 pending-save/close failures, with
locally witnessed divergent textarea setups, correct disk bytes
and edit-mode controls all passing. Renderer bytes were restored
and the ordinary tabs run passed **475/475**
(`files/r87-followup-proof.log`,
`files/r87-followup-tabs-baseline.log`).
Fresh independent Sol, Terra and Luna review of those linked
failures is underway before accepting R87; this does not promote
any other open revert.
Fresh independent Sol, Terra and Luna reviews all **accepted R87's
narrow stale-adoption proof**. They agree the later F22 assertions
fail because the view-mode Save result overwrites the correct
in-memory document with an independently witnessed stale textarea,
despite correct saved disk bytes and correlated results. These
downstream failures do **not** demonstrate broken pending-save
deferral or close sequencing themselves: both still waited for
results. R87 is **PROVEN** for the in-memory Save-result boundary,
not for an unrelated sequencing claim.
R99 has been retargeted to the renderer's live current-owner guard.
Its one individual run reported exactly the named foreground
contamination failure while the disk-write, first-delivery and
saved-tab controls passed; the restored ordinary tabs run passed
**470/470**, with renderer bytes restored
(`files/r99-*.log`). Fresh independent Sol, Terra and Luna review is
underway before this proof can be accepted. On the current bytes a
full read-only anchor audit now finds **only R552**
`SETUP-FAILED` (`files/f22-post-r99-full-anchor-audit.log`);
anchor resolution is not a proof, and R552's previously unsafe
silent-approval mutation is not to be run unchanged. Opus is tracing
a safe execution boundary read-only.
The fresh independent Sol, Terra and Luna reviews **all accepted
R99's narrow foreground-contamination proof**: the identity guard
alone is removed, exactly one named assertion fails, and the disk,
delivery, saved-tab and restored-suite controls hold. They differed
on the shared 9c fixture's retry qualification: Sol and Luna retain
the unresolved ACK/quiescence caveat, while Terra judged it excluded
by the observed first delivery. This does **not** promote R98's
first-attempt settlement or cleanup claim; R98 stays **UNPROVEN**.
Opus's read-only R552 trace located the moved fallback guard and
proposed mutating it to a fail-safe *decline* rather than an
auto-approval, avoiding the destructive updater/close continuation.
This is a candidate design, **not proof**; it must be exercised and
reviewed independently before accepting R552.
R552's unsafe auto-approval revert has now been replaced with that
fail-closed, post-latch decline candidate. It is deliberately
**UNPROVEN**: suppressing shared fallback dialogs in the full tabs
suite could cause collateral timeouts, so no mutation or ordinary
suite run was claimed. A fresh full read-only `--anchors` audit on
current bytes reports **all anchors resolving**
(`files/f22-post-r552-full-anchor-audit.log`). This closes the stale
anchor inventory only; it does **not** close R552, R98, R86/R87,
R96/R97, R102, R545/R568 or the complete-harness release gate.
One later machine-exclusive **fail-closed** R552 run was allowed,
but it exceeded a six-minute watchdog with no completed parent
suite footer. Only its verified test Electron PID was stopped; the
harness then restored `main.js` byte-for-byte and classified the
run **UNUSABLE** (`files/r552-individual-proof.log`). A deleted-file
Save conflict appeared in the tail, but its cause is not proven.
Do not mistake the truncated run or resolved anchors for a revert
proof. R552 remains **UNPROVEN**.
Opus's read-only comparison of R552 and R102 showed the six-minute
stop was an **external limit**, not the tabs suite's own watchdog:
the parent watchdog starts at 420 seconds **plus** companion and
teardown budgets, over 900 seconds. The deleted-file
`SaveConflictError` in R552 is a main-process console error, and
that scenario already has a scoped renderer-alert stub; the R102
tail is a different renderer failure. Neither transcript proves a
shared hanging modal or even that the suite had stopped making
progress. A single machine-exclusive R552 run allowed to reach
the suite's own watchdog or complete normally is a justified
diagnostic, without altering or globally swallowing alerts.
The justified full-watchdog R552 run **completed naturally in
555.9 seconds**, well before its computed **1,820-second** internal
watchdog (`files/r552-rerun-*.log`). The four declared fallback
questions failed as intended and all existing `mustPass` controls
held; another sixteen assertions failed outside the exact
`expect` set. The harness correctly called this **COLLATERAL**,
not proof. Product bytes restored and no test processes survived.
No re-raise storm or hanging modal is established. Opus is
independently classifying the extra failures before any decision to
enumerate them; R552 remains **UNPROVEN**.
Opus found the additional failures all route through the **same
shared fallback-question funnel**; the fail-closed mutation
suppresses every caller, including invalid-revision and installed
commit cases. Widening the record to all twenty names would make a
very broad proof of the funnel, not a discriminating proof of
R552's original intent. A narrower call-site mutation is being
traced read-only before making another code or test change; the
current run remains **COLLATERAL / UNPROVEN** despite a complete
suite footer.
Opus's narrower trace corrected its earlier call-site count to
eleven and showed that R552's four declared assertions arrive by
**different** routes. The bare page with no tab overlay reaches
the unique trailing `dispatchShutdownRequest` fallback after the
loading branch; unreadable-answer and crashed-renderer cases take
other branches. Terra has a bounded R552 retarget to that single
call site, replacing only its question with a fail-closed decline,
retaining adjacent loading controls and requiring the bare-page
failure exactly. The broader four-route claim is withdrawn for
this record; other routes need their own evidence rather than
being implied by its result.
The narrowed R552 run completed naturally in **385.7 seconds**.
The intended bare-page fallback assertion failed, all three
required controls passed, and product bytes restored; however two
other assertions failed, so the exact harness verdict is
**COLLATERAL / UNPROVEN** (`files/r552-narrow-*.log`).
The deferred-commit failure recorded the mutation's decline
reason, but the synchronous overlay-probe failure recorded
`settleWhy: null`; it is not yet attributable to the same call
site. Opus is tracing these two routes read-only before any
expectation is widened or another run is attempted.
Opus traced the two extras to the same narrowed call site. The
deferred-commit case carries the mutation's unique decline reason.
The probe-throw case snapshots `settleWhy` **before** emitting
`close`, so its `null` does not refute the route; the actual close
finds an unusable but live renderer and reaches that trailing
dispatch branch. That latter link still lacks a post-close runtime
witness. Terra has a bounded handoff to capture it, positively
prove the fresh close and live-unusable owner, and require exactly
the three linked failures with independent passing controls.
No R552 proof is accepted yet.
The bounded correction added a **post-close** runtime witness to
the probe-throw case: request ID advanced, the renderer was
unusable, its webContents remained live/non-crashed, and the
mutation's decline reason was observed. The narrowed R552 run
finished naturally with exactly the bare-page, probe-throw and
deferred-commit failures, all four required controls passing,
`main.js` restored, and healthy tabs **476/476 both before and
after** (`files/r552-live-unusable-*.log`,
`files/r552-witness-*.log`). Fresh independent Sol, Terra and Luna
reviews are underway before this scoped live-unusable dispatch
proof is accepted; the old broad fallback-funnel claim remains
unproven.
Fresh independent Sol, Terra and Luna reviews all **accepted the
narrow R552 proof**. The mutation can only decline the live-unusable
renderer at the trailing dispatch call; it cannot approve an
updater or close action. The bare-page, probe-throw and
deferred-commit-loss cases each reach that exact branch, with
post-close evidence for the non-obvious probe route and zero
destructive continuations. The individual run failed exactly
those three assertions, required four independent PASS controls,
and restored `main.js`; pre/post tabs runs passed **476/476**.
R552 is **PROVEN for this dispatch fallback only**. The former
whole-funnel claim is not accepted by this scoped proof.
Remove diagnostic sidecars, finish the remaining individual proofs,
repair and reprove the older rotted
anchors, obtain fresh independent final reviews, and complete strict
built-asar packaging, clean-tree suites, viewed wave screenshots,
performance gates and serialized integration before promoting F22.

**Mandatory close-path measurement — CLOSED (2026-09-05).** This item adds an IPC
round trip on shutdown and a renderer-side scan of every open tab, so it falls
squarely inside the *Performance acceptance gates* below: IPC and DOM traversal
are both named there, and the gate applies whether or not the change looks cheap.
Predicting the cost instead of measuring it is exactly what this repository's
*measure; do not reason from the code* rule forbids.

**The budget was declared before the run that was judged by it: raw p95 <=
16.7 ms**, one frame at 60 Hz, applied to every observation including the
worst-case dirty ones. The permanent record — full method, all three runs, the
durability limitation of the second, and what the gate deliberately does not
measure — is `bench/BASELINE.md`, *The F22 shutdown-approval gate*; the defect
the gate found and the fix it drove are `docs/PERF-AUDIT.md`, PERF-10.

**Three runs, each executed exactly once. None is an average or a best-of.**

| Run | Runtime | Cold worst | Warm worst | Single CRLF | All-dirty LF | All-dirty CRLF | Verdict |
|---|---:|---:|---:|---:|---:|---:|---|
| 1 — pre-optimization | 352112 ms | 2.538 | 0.993 | 1.048 | **22.4936** | **98.1947** | **FAIL** |
| 2 — optimized | 351318 ms | 2.5598 | 1.0094 | 0.4962 | 0.9079 | 1.1272 | pass, 0 failures |
| 3 — attestation | 354850 ms | 2.5902 | 1.0375 | 0.7076 | 1.002 | 1.2792 | pass, 0 failures |

All figures are **raw** p95 in milliseconds, nearest-rank, at 2 MB × 25 tabs for
the dirty rows and worst-of-nine-points for cold and warm. The lifecycle control
reached real application termination on runs 2 and 3.

**Run 1 is a result, not a discarded outlier.** It is the measurement that found
the defect — the close path recomputed every open document's dirtiness, so a
shutdown after editing every tab re-read and re-normalised 50 MB — and it is what
drove the maintained-dirty-state architecture. Recording only the passing runs
would hide the reason the passing runs exist.

**Evidence durability, stated rather than glossed.** Run 2's raw samples were
**not persisted**: the durable-output path did not exist when it was taken, so
its figures are the reported statistics and nothing else — there is no sample
array behind them to re-derive. Run 3 carries the exact raw arrays, each
observation's point and mode, its raw and rounded statistics, the budget and the
per-observation verdict, and the all-dirty filename oracles, in
`f22-final-benchmark-attestation.json` with its console transcript alongside.
**It does not carry** the fixture byte counts and SHA-256 digests, the envelope
token, or the setup and lifecycle validation records: those checks ran and a
failure in any of them fails the run, but they were performed transiently during
`validateResult()` and execution, and only their consequence — **0 failures** —
survives in the file. Re-deriving them means re-running the gate. The artifacts
are **machine-local closure artifacts, not repository files**, and are
deliberately not committed; a later run reproduces the shape via
`F22_RESULT_FILE` (`docs/BUILD.md`).

**Suites, both before and after the revert harness ran:** `test:tabs` **205/205**
plus the isolated portable companion **25/25**; `test:security` **189/189**;
`test:packaging` **265 passed / 0 failed / 1 expected skip**.

**Proofs.** `--expects` audited **545 records across 11 suites** with **3
excused** and **no orphaned regexes**, over **1,697 assertions**. `--anchors`
resolved **545/545 before and after**. Every one of the **58 F22 records
R543–R604** was proven **individually** (R575, R576, R581 and R587 do not exist),
with the tree byte-restored after each. No leftover processes, markers, locks or
temp residue; the diff check came back clean.

**No screenshot evidence is claimed for this item, and none exists.** F22 is
interaction, state-machine and performance work; its visual surface is the
platform's own modal dialog. The *Wave-2 exit criteria*' `shots` requirement is a
separate item covering the theme surfaces.

---

**Historical — the withdrawn first characterization (2026-09-02/03).** Kept
because the reasoning that rejected it is the reason the gate above is
trustworthy, and because the numbers themselves were never in dispute. It is
**superseded** by the three runs above.

**Method.** `bench/bench-f22-shutdown.js`, Electron **43.4.1** / Node
**24.18.1**, **two full runs**. Renderer snapshot + all-tab dirty scan: **n=200**
after **20 warmups**. Clean native-close approval-to-continuation: **n=40**.
Fixture: the repository `README.md`, **25,762 characters per tab**. The modal
count was asserted **zero** on every clean run — the prompt-free path raises no
dialog, which is what makes these numbers the *clean* shutdown cost.

Ranges below span the two runs; where a single figure is given, both runs agreed.

| Measurement | Tabs | p50 (ms) | p95 (ms) |
|---|---|---|---|
| Renderer `snapshotActiveTab` + all-tabs `isDirty` | 1 | 0.3 | 0.4–0.5 |
| Renderer `snapshotActiveTab` + all-tabs `isDirty` | 10 | 0.8–0.9 | 1.1–1.4 |
| Renderer `snapshotActiveTab` + all-tabs `isDirty` | 25 | 1.9–2.0 | 2.2 |
| Clean native-close approval → continuation | 1 | 1.15–1.26 | 1.42–1.61 |
| Clean native-close approval → continuation | 10 | 1.67–1.75 | 1.88–2.87 |
| Clean native-close approval → continuation | 25 | 2.64–2.73 | 2.97–3.09 |
| Bare IPC round trip (reference floor) | — | 0.165–0.177 | 0.21–0.30 |

Worst single sample observed across both runs: **3.78 ms**, at 25 tabs.

**On the absence of a "before" number.** There is no pre-F22 baseline for the
approval path, because that path did not exist — the protocol is what this item
introduces. The figures above are therefore not a delta against a measured prior
state; they are the cost of the new path as measured. That is a real limitation
of this evidence, not a technicality: with no before-number there is nothing to
regress against, which is precisely why the gate has to be closed against a
budget instead. The bare IPC row is included as the floor the protocol cannot go
below, so the protocol's own share is visible. **This limitation still stands**;
it is why the closed gate above is judged against a predeclared budget rather
than against a delta.

**Why that was characterization and not a passed gate — and how each defect was
closed.** Three defects, none of them in the numbers themselves:

1. **One fixture.** Every figure in the historical table uses the repository
   `README.md` at 25,762 characters per tab. The *Performance acceptance gates*
   call for representative content sizes, and this is a single point.
   **Closed:** the gate now runs 50 KB / 500 KB / 2 MB across 1 / 10 / 25 tabs,
   plus all-dirty worst cases at 2 MB × 25 tabs in both LF and CRLF.
2. **No before-path and no prior figure** to compare against, as set out above.
   **Not closed, and it cannot be** — the path did not previously exist. This is
   why a predeclared budget carries the verdict.
3. **No budget was declared before the measurement was taken.** Reading a
   threshold off an observed result and then declaring the result acceptable is
   post-hoc acceptance, which the gate policy exists to prevent. The earlier
   framing of these numbers as a pass did exactly that and is withdrawn.
   **Closed:** 16.7 ms was fixed before the judged runs, and run 1 failing
   against it is the evidence that the budget was real rather than decorative.

**What closing the gate required — all met.**

- **An objective UX budget recorded before the next run** — met: raw p95 <=
  16.7 ms, one frame at 60 Hz, declared ahead of the runs it judged.
- **A fixture matrix beyond the single README** — met: **50 KB / 500 KB / 2 MB**
  across **1 / 10 / 25 tabs**, plus the all-dirty LF and CRLF worst cases.
- **The final run after the review gate's product fixes are in the working tree**
  — met: runs 2 and 3 were taken after those fixes.
- **The budget is not chosen in this document** — respected: it was proposed and
  accepted before the runs, and appears here only as a record of what was
  applied.

**Do not overgeneralise this result.** The gate covers **up to 25 tabs** and
documents **up to 2 MB** each. Nothing here measures 100 tabs, or documents
larger than the matrix. The all-dirty observations are the worst case *within*
those bounds, not beyond them. Any change that raises either bound re-opens this
measurement.

**Status.** The implementation, the executed suites, the proven reverts and the
closed performance gate all exist in the **uncommitted working tree**; they have
**not landed on `main`**, and nothing here is merged. `w2-f22` remains
**ACTIVE**. What is complete: implementation, tests, revert records, the
execution gates (suites, anchors, `--expects`, individual proofs) and the
performance gate. What remains: the final independent Sol/Luna round over the executed
state, and serialised integration. The permanent record required before landing
is now written — `bench/BASELINE.md` (method and runs) and `docs/PERF-AUDIT.md`
(PERF-10, the defect and the fix) — so an uncommitted bench file is no longer the
only place the evidence lives.

**Review round — corrections applied, nothing re-run (2026-09-04).** A sealed
three-reviewer round returned ten findings against the working tree. All ten
were validated against the current source and fixed; one carried a mistaken
mechanism, corrected below, and two implementation decisions taken while fixing
them are recorded in *Maintainer decisions on record*. The corrections, all
uncommitted:

- **Product** (`src/main.js`, `src/custom-tabs.js`) — the portable updater now
  confirms **twice against the live document**: once at the child's `spawn`
  event, before the release gate is written, so a decline still stops an
  installer that has not started; and again at the **acknowledgement**, before
  the quit, because everything between those two points — spawning, polling,
  `start`, the write-back — is time in which the reader can type. Both are
  silent on a clean document. It quits only on an acknowledgement written by
  the batch *after* it has started the installer, carrying a per-hand-off
  secret, with a fail-closed timeout. Every failure and cancel path now removes
  the private temp directory. The shutdown state machine gained an `onDeclined`
  channel so an asynchronous hand-off is told when its intent will never run.
  The renderer's shutdown snapshot now compares the live document against the
  **cached** copy rather than the on-disk one — undoing a view-mode edit used to
  leave the abandoned text in the tab — and its replay cache is bounded to the
  one answer that can still be replayed.
- **Benchmark** (`bench/`) — budgets are compared against **raw** p95 samples,
  with rounding confined to presentation; the worker parent settles exactly once
  on error/close/timeout, so a failed spawn can no longer crash it and leak the
  exclusive lock; and two **worst-case all-dirty observations** (2MB × 25 tabs,
  LF and CRLF) were added, gated against the same budget, each proved
  non-vacuous by an exact filename oracle.
- **Verification** — `.github/workflows/ci.yml` gained a second, read-only job
  running `prove-table-fixes.js --expects`, the audit that catches a renamed
  assertion; `test/test-packaging.js` asserts both audits run and that no
  workflow runs the tree-rewriting mode. Thirteen revert records were added
  (R590–R602), six repaired against moved anchors, and **R560 was replaced** —
  its previous mutation was behaviourally inert and could not fail anything.

**A second review round found seven more defects, all fixed here.** Two
independent read-only reviews (Claude Opus 5 and GPT-5.6 Luna) were run over the
corrections above before they were reported. Both found real defects, and one of
them was introduced by this round:

- **HIGH, introduced by the snapshot fix** — five test fixtures assigned
  `tab.content` on the ACTIVE tab and only then called `switchToTab`, leaving
  `window.originalMarkdown` holding the pristine text. The corrected fold does
  exactly what it should with that and folds the edit away, so four existing
  assertions would have measured a clean tab they believed was dirty. The
  fixtures now move the live copy first; the product change is unchanged.
- **HIGH** — an acknowledged portable hand-off quit on consent that could by
  then describe a different document. It now re-asks when a question is already
  open or the document session has changed.
- **MEDIUM** — a hand-off that timed out *after* its gate was open cleared the
  retry latch, so a second Install press could launch a second installer over
  the first. Only a pre-release cancel or the batch's own failure report — both
  of which prove nothing started — clear it now.
- **MEDIUM** — `attachShutdownGuards()` and the `__shutdown.reset()` seam
  dropped pending and queued intents without declining them, stranding a parked
  hand-off.
- **MEDIUM** — the benchmark's `listener` control sent no renderer generation,
  so every one of its 40 samples timed the handler's stale-request early return
  rather than the scan. It now passes the generation and refuses to report
  unless all 50 calls were answered.
- **MEDIUM** — the benchmark's exclusive lock survived a Ctrl+C or an uncaught
  exception, making the gate unrunnable until the file was found by hand.
- **LOW** — a duplicate-replay assertion could no longer distinguish a cache hit
  from a recompute; the portable `error` handler lacked the terminal-state guard
  every other path has.

Two of Luna's findings were **rejected**, with reasons recorded in *Maintainer
decisions on record*: the ack token being readable by another same-user process,
and `%`-expansion in batch-interpolated paths.

**A third round found one more, and it is the sharpest of them (2026-09-04).**
Luna, reviewing the post-fix snapshot, blocked on the acknowledgement boundary:
it quit outright whenever the document *generation* was unchanged and no other
question was open. That test cannot see the case it most needs to. An edit typed
after the gate opened and before the acknowledgement came back involves no
navigation and raises no question, so the generation is unchanged and the edit
was discarded by a quit that believed it had consent — the same defect `w2-f22`
exists to remove, moved one boundary later. The acknowledgement now always takes
a fresh renderer approval, silent on a clean document, with a **quit-only**
continuation: it never re-enters the installer path, never re-releases the gate,
and a decline leaves the app running, unauthorized and still latched, because an
installer that is already running must not be joined by a second one. Covered by
two new assertions (decline and approve) and by the rewritten **R601**.

**Round 4 — Terra's final execution FAILED, and the correction is architectural
(2026-09-05).** `npm run test:tabs` returned 200/204 (portable companion 25/25),
revert record **R567** returned WRONG-GUARD, and the benchmark failed honestly:
all-dirty 25 × 2MB raw **p95 22.49 ms (LF)** and **98.19 ms (CRLF)** against the
16.7 ms budget. Cold max 2.538 ms, warm max 0.993 ms, single-dirty CRLF
1.048 ms. Three root causes, none of them in the numbers:

1. **The fold could not tell which side moved.** Comparing the live document
   against the *cached* copy fixed the resurrection defect but broke its mirror
   image: a value written straight into `tab.content` — a reload takeover, a
   completed background save, a test seam — is *newer* than the live copy, and
   the fold reverted it, after which the tab read clean and was clobbered by the
   next disk refresh. Both situations present the identical state, so no pair of
   values can separate them. The tab now records the live document its fold last
   observed and adopts only when that witness has moved. All three failing
   product assertions are this one defect.
2. **The measurement window did not contain the work.** The `sameDocument`
   assertions wrapped their scan counters around the *shutdown handler*, but the
   comparison had already been made — and memoised — by the snapshot inside
   `switchToTab`, so they counted zero whatever `sameDocument` did. That is why
   "finds a one-character edit" failed, and why **R567** could delete the
   CR-free fast path without breaking the assertion that names it. The counters
   now wrap the **assignment**, which is where the comparison happens.
3. **Dirtiness was recomputed on the close path.** The memo was keyed on the
   *values*, so its own validity check was itself a full document comparison —
   25 × 2MB of scanning and, for CRLF, of re-normalisation, on every shutdown.
   The answer belongs to the edit, not to the close: `content` and
   `originalContent` are now accessors that settle dirtiness once, at the moment
   the text changes, and shutdown reads one boolean per tab plus at most one
   active-tab reconciliation. Accessors deliberately, not a convention — this
   file, `renderer.js`, the suites and the benchmark all assign those properties
   directly, so a rule that had to be called by hand would be one refactor from
   a stale flag, and a stale flag here reads as "nothing unsaved".
   `setCleanDocument()` states the clean case atomically instead of comparing
   twice on the way to an answer that is already known. **The budget, the
   fixtures, the tab counts, the CRLF observation and the exact filename oracle
   are unchanged; nothing was trimmed, filtered, or moved out of the timed
   window.**

**Durable evidence — Terra could not save the raw samples.** The run deleted its
working directory and printed only rounded figures. Every run now prints one
greppable `F22-RESULT-JSON` line carrying the **raw** p95 of every observation,
and `F22_RESULT_FILE` writes the full record — every raw sample, both
statistics, the budget verdict and the oracle — atomically to a caller-chosen
path, before the lock is released, so a Ctrl+C still leaves its numbers behind.
Nothing is written by default and no artefact lands in the repository. Both
halves are asserted by `test:packaging`.

**One finding's stated mechanism was wrong; its conclusion was not.** The
benchmark finding attributed the free dirty scan to the cold/warm *fixtures*
being reference-identical. They are separate files, read separately. What
actually makes the scan free is `createTab()` storing **one string reference in
both `content` and `originalContent`** (`src/custom-tabs.js`), so `sameDocument`
returns on its identity check before reading a byte. The observation stands and
the worst-case observations were added; the reason recorded here is the measured
one.

**These corrections have not been executed.** No suite, benchmark, revert
harness or build was run in the session that made them; static syntax and anchor
checks only. Treat every claim above as *written*, not *verified*, until Terra
re-runs the affected suites, `--anchors`, `--expects` and `npm run bench:f22`.

**Two consequences that need a decision when it is re-run.**

1. The all-dirty observations apply the **clean-path** budget to a path that
   ends in a modal dialog. They may well exceed it; that is a real number to
   act on, not a defect in the harness, but whether a dirty close is bound by a
   frame budget at all is the maintainer's call and is still open.
2. `--expects` has never run in CI. Its first run audits all 500-odd records,
   not just this item's, so it may surface pre-existing orphaned regexes
   elsewhere in the register.

**Trap to respect.** A modal dialog raised in the **main** process cannot be
dismissed by any test — the process that would run the rescue is the process
that is blocked (`.github/copilot-instructions.md`, "Traps in this repository").
Any approval prompt this item introduces must be designed around that, or the
suites hang instead of failing.

**2026-10-04 full-harness exception handoff.** The F22 worktree now has a
reviewed no-argument release path that first rejects a dirty tree, audits every
anchor and live assertion name, and then reports only fingerprinted R545/R568
as **DEFERRED/UNPROVEN** without applying those individual mutations. Explicit
ID runs still attempt the ordinary proofs; a skipped-only deferred assertion,
orphaned name, unusable baseline, failed non-deferred proof or un-restored edit
cannot produce a release-success result. The initial design that matched
R568's incomplete mutant-failure signature was rejected by all three
independent reviewers; the corrected design received a fresh Sol/Terra/Luna
round with no blocker. A focused clean tabs name audit found both records'
`expect` and `mustPass` names live, and the full read-only anchor audit resolved.
The dirty-tree negative control exited before any suite. These are **not**
a clean-tree complete revert run, full integration, strict built-asar packaging,
or authorization to release. The no-Electron and machine-exclusivity
preconditions remain operator checks immediately before the eventual full run.
The first **full** live-name audit then **failed closed**
(`files/f22-full-name-audit-20261004.log`): several clean suite transcripts
end with a shutdown-destruction line after their footer, R135's built-asar
assertions were not observable without a build, and R543 still names an old
navigation assertion. A direct clean startup and popup run confirmed the
single shutdown line after passing footers; this is not permission to ignore
arbitrary or fatal output. Terra owns a bounded test/harness correction;
neither the complete name audit nor the release preflight was green at that
point. Terra's correction now admits only that exact lone line on clean
passing baselines, emits R135's two unavailable built-asar assertions as
**named SKIPs**, and retargets R543 to the current denied-navigation
assertion. The first complete audit on those bytes still exited 2 when its
clean tabs suite returned 477/478; it correctly left that suite's catalogue
UNAUDITED, but did not retain the failing assertion name. A separate clean
tabs run passed **478/478**, and one machine-exclusive complete `--expects`
retry exited **0** (`files/f22-full-name-audit-retry-20261004.log`):
no orphaned names or unusable suites. R135's two built-asar names are live
but **SKIPPED/unobserved without a build**, not execution or proof. The
independent Sol/Terra/Luna repair reviews agreed on the named-SKIP and
current R543 behavior; Sol found no blocker. Terra raised the existing
release-workflow gap (the tag workflow does not itself run the manual full
suite/revert gates), and Luna raised the existing generic exact two-line
mutation teardown allowance and lockfile-only asar freshness check. None
was introduced by this narrow repair; keep the manual wave-2 exit gates
mandatory and run strict packaging against the actual new build. This
audit pass does **not** close the complete revert, clean integrated suite,
strict built-asar packaging or viewed-screenshot gates.
On the reviewed F22 bytes, the complete `npm test` chain exited **0**
(`files/f22-full-suite-20261004.log`); its packaging leg still reported
the same two absent built-asar SKIPs, so this is not strict packaging.
A fresh independent Sol/Terra/Luna round over the current F22 lifecycle,
owner and test/revert evidence found no additional blocker; all three kept
the explicit R545/R568 deferrals and remaining wave exit gates visible.
The F22 stream was then committed as `ade3073` on
`feat/w2-f22-reviewed-20261004`, leaving that worktree clean. This is a
stream commit. With explicit maintainer approval, the integration
checkout's earlier one-line removal of the `dirtyTabNames()` active-tab
snapshot was restored before fast-forwarding F22 through `ade3073`.
The combined anchor audit resolved. The post-landing `npm test` run
finished **nonzero**, with theme at **355/363** (PDF-ready, theme-menu
and OS-colour-scheme setup failures); its other legs, including tabs
**478/478**, passed (`files/f22-integrated-full-suite-20261004.log`).
One separate quiet theme run then passed **363/363**
(`files/f22-integrated-theme-repro-20261005.log`). The failed aggregate
is retained, not reclassified as a green full suite. No clean-tree
combined suite, full release revert inventory, strict fresh built-asar
verification or visual release inspection has yet been claimed.

---

## B. Security and wave-2 hardening

### `w2-sec08` — context-isolated renderer · ACTIVE

Turn off `nodeIntegration` in the main window, turn on `contextIsolation`, and
put a minimal validated `contextBridge` preload in front of it. The four popup
windows are already done; the main window is the deliberate, documented
remainder (`docs/SECURITY-AUDIT.md`, SEC-08).

This is the largest single item in the register and it is not a flag flip. The
audit records the measured size of it: **40** distinct IPC channels to re-expose,
**70** `ipcRenderer` call sites, **18** synchronous `fs`/`path`/`os` calls that
become asynchronous IPC round-trips, and **6** renderer-only CommonJS modules
with no loader once `require` disappears (`docs/SECURITY-AUDIT.md`, the SEC-08
inventory table).

> **The audit's inventory is a snapshot and has already drifted.** It records
> `renderer.js` at **8,631** lines; at `db7b960` the file is **9,319**. Re-take
> the counts against the tree before planning the work — do not budget from the
> table above.

**2026-10-05 first-unit design check; no implementation at that point.** A minimal
Electron 43.4.1 window with the main window's current
`nodeIntegration: true, contextIsolation: false` settings printed
`{"bridge":null,"preload":"contextBridge API can only be used when contextIsolation is enabled","requireType":"function"}`
when its preload called `contextBridge.exposeInMainWorld`. The proposed
first-unit test preload therefore cannot use `contextBridge` until the
later flag flip: it must use a narrowly scoped, main-gated plain global
for interim test access, **not** claim isolation or a security fix, and
switch its exposure mechanism along with the eventual flag flip. Opus
and Luna agreed on harness-first sequencing and a test-only mode; Luna
correctly narrowed the first migration from all injection sites to one
fixed-purpose, non-security suite route. Their uncertainty about
whether the current flags let `contextBridge` attach at all is resolved
by the observed runtime exception. SEC-08 is still PENDING, the main
renderer remains Node-privileged, and the complete migration and
performance gates below remain mandatory.

**First harness-unit handoff.** A clean isolated worktree
`feat/w2-sec08-harness-one-20261005` was created from the combined
integration HEAD `7cc985a`. Sol (high) has implemented only the
main-window test-preload selection gate there, uncommitted: the
nonpackaged, explicitly marked `--markaloo-test-preload` path selects
`test/test-preload.js`, and a marked launch with a missing file fails
loudly. Terra then added the test-only preload, one PDF-restoration signal
migration with a current-window, fresh-token, post-result witness,
the exact test-only packaging exception, and two individual reversions.
The targeted Mermaid suite passed **120/120**, the unmarked security
suite **193/193**, and packaging **304 passed** with **two built-asar
SKIPs**; R674 and R675 each reported PROVEN with their named failures
and passing controls, and all 616 anchor setups resolved. This does
not substitute for a freshly built strict asar or complete suite.
Three **fresh**, independent Sol/Terra/Luna reviews of the entire
unit, including its untracked preload, completed a first round:
Terra found no blocker; Sol and Luna independently found that the
new signal can be sent before the renderer finishes its awaited PDF
theme restoration. Sol's follow-up established that the missing
post-restore observable was also present in the old test, but the new
path removes its 2.5-second delay and exposes the race. Terra owns a
bounded correction using the existing post-restore notification,
and that correction now passes Mermaid **122/122**, individually
PROVEN R675 with the expected three bridge failures and passing
pre/post-result controls, and **616/616** anchor setups. In the fresh
second review Sol and Terra reported no new blocker, but Luna found
that the scenario's stored light preference may skip the very awaited
dark-theme restore the new notification is meant to witness. Both
the Terra role owner and Sol reviewer independently confirmed this:
the old fixture also had the conflicting preference, but the new
completion claim requires an exercised restore. Terra revised the
PDF fixture to a late dark preference, light prepare, exact
success-notification-time restored hold and all-node dark-fill
checks, and fresh bridge token only afterward. The targeted Mermaid
suite passed **126/126**, R675-R679 each reported individually
PROVEN with exact named failures and required passing controls, and
all **620** anchors resolved. R674 was already PROVEN against its
separate packaging gate. This was substantially more test/proof
machinery than the initial one-route design (roughly 450 changed
tracked lines); a new independent Sol/Terra/Luna round is now
checking both correctness and whether that scope earns its
maintenance cost. That round found no remaining correctness blocker:
all three agreed the late dark preference and event-time all-node
snapshot are meaningful; Sol and Terra identified the synthetic
stale/fresh-token exchange as unnecessary harness machinery, while
Luna did not regard it as a vacuity. Sol and Luna also found the
separate frozen/exact-one-key test-global reverts R678/R679 low ROI
for a non-isolated, test-only global; Terra considered them distinct
contract proofs. The integration owner is keeping the real
gate/delivery/dark-restore/all-node controls while requesting a
bounded trim of the synthetic exchange and R678/R679. Sol
incorrectly treated R674 as not yet individually run; its earlier
targeted packaging proof is recorded above. Terra's bounded ROI trim
removed that synthetic stale/rejected-token exchange and the
test-global shape reverts R678/R679 while retaining R674-R677,
the single fresh-token/sender bridge delivery witness and
notification-time all-node restore probe. Mermaid passed **125/125**;
the four remaining records were each run and PROVEN with exact
failures and passing controls; all **618** anchors resolved. A new
independent Sol/Terra/Luna review of this **reduced** final diff is
complete: all three found no new significant issue, and Luna
confirmed the late dark-restore/event-time controls survive the
trim. A before/after cold-start and first-paint check against the
unchanged integration tree is now underway because the gate touches
main-window creation. The first probe was rejected before producing
a window (Electron 43's immutable `BrowserWindow` export prevented
instrumentation), so it supplies **no samples or gate clearance**.
One bounded fallback will observe `browser-window-created` instead
of replacing the export. That fallback measured seven fresh,
before/after-interleaved Electron 43.4.1 launches from **different
worktree paths** and crossed the predeclared material-regression
budget: first-contentful-paint proxy p50 **805.3 to 906.9 ms**
(+101.6 ms, +12.62%), and main-window load p50 **843.0 to
940.3 ms** (+97.3 ms, +11.54%). Both p95 deltas were smaller
(+15.2 and +26.7 ms, respectively); raw sample pairs varied in
sign, with a paired FCP median delta of about +17 ms. This is a
**failed/unexplained performance gate**, not evidence that the
unmarked preload branch alone costs 100 ms and not permission to
waive the budget. One final same-path, balanced-order diagnostic
initially failed before Electron launched because its positive
control removed the declaration block but overlooked the associated
`...testPreloadPreferences` spread; a read-only diff confirmed these
were the only 12 main.js insertions. That guard is being corrected
once to allow the planned same-path measurement to distinguish code
from worktree-path/order effects. The corrected same-path experiment
then observed **seven AB/BA-interleaved pairs** under one identical
worktree filename, renderer URL and Electron 43.4.1 runtime:
FCP-proxy p50/p95 HEAD **1168.0/1203.0 ms**, candidate
**1161.6/1190.5 ms**; load p50/p95 HEAD
**1203.3/1234.5 ms**, candidate **1193.9/1230.7 ms**.
Neither metric crossed the fixed **both >10% and >25 ms** regression
budget in the controlled comparison. This clears only the
**unmarked, harness-only selection gate** under the stated empty
window/in-memory-compile limitations, not the complete SEC-08
benchmark set. Both experiments and their uncertainties are recorded
in `docs/PERF-AUDIT.md`. The source unit is reviewed, measured for
its bounded scope, and its six named files were committed as
`6be9311` on the clean isolated
`feat/w2-sec08-harness-one-20261005` stream after the targeted
startup suite passed **11/11**. The stream then fast-forwarded
serially into the integration checkout at `6be9311`. Post-landing
startup **11/11**, Mermaid **125/125**, security **193/193** and
packaging **313 passed, 0 failed, 1 packaged-feed SKIP**; all **618**
combined anchors resolved
(`files/sec08-integrated-anchor-audit-20261005.log`; setup only, not
proof). One complete integrated `npm test`
subsequently exited **0** with all 13 suites completing, including
tabs **478/478** and theme **363/363**
(`files/sec08-integrated-full-suite-20261005.log`). This result was
on the integration checkout with documentation changes pending,
**not** the final clean-tree release run; its packaging leg still
did not strictly verify a freshly built asar. The old failed tabs
and combined `--expects` observations are retained. One complete
machine-exclusive, read-only `--expects` run on the newly landed
tree then exited **0**: all **618** records' assertion names were
live across **15** suite catalogues, with the three existing
mutation-only names excused and one packaged-update-feed assertion
SKIPPED/unobservable without a new build
(`files/sec08-integrated-live-name-audit-20261005.log`). This audit
does **not** execute the reverts or replace the prior failed runs.
The full clean-tree revert inventory, fresh strict packaging, viewed
screenshots and complete SEC-08 isolation remain open.
Opus found that the existing packaging scanner only matches
direct single-literal `preload: path.join(__dirname, "...")`
references and that `test/` is not shipped. Do not evade the scanner
by changing `path.join` shape: the new conditional test-only
reference must be explicitly covered by a packaging assertion and
must never be selectable in a packaged or unmarked launch. The
first harness unit has completed independent Sol/Terra/Luna review
and integration; the remaining renderer migration has not. This
is a harness migration, not completion of SEC-08.

**Next unit handoff (2026-10-05).** The integration owner created clean
`feat/w2-sec08-loader-one-20261005` from `1d088ab` to migrate exactly
one renderer-only module's loader. Opus mapped module dependencies;
Luna independently checked the smallest safe dual-mode design.
Both found pure, already-packaged modules suitable for a first unit,
but Opus preferred `mermaid-config.js` with a renderer `require`
fallback and a separate no-Node probe, whereas Luna preferred
`utils.js` without the fallback. The integration owner selected
`utils.js`: it has one product importer and no dependencies, and
using its browser global directly makes an absent or misordered tag
fail instead of succeeding through Node. Preserve its CommonJS API,
wrap classic-script declarations to avoid collisions, and have Terra
prove browser-without-Node behavior and existing Node behavior
independently. Sol (high) now owns the three product-file edits in
the isolated worktree; Terra follows with tests, automation and
individual revert proof. No isolation flag change is authorized.
Sol completed the three-file product edit, preserving the CommonJS
API and making `renderer.js` fail loudly without the preceding local
script; source syntax and the diff check passed. Terra's independent
test design preferred a dedicated new suite, whereas the integration
owner requested reusing the existing security suite if its isolated
no-Node window can prove the same browser behavior without adding
another full-suite catalogue. Terra now owns that bounded test,
packaging, post-merge and individually reverting proof work; at that
handoff, neither targeted tests nor reviews were claimed.
Terra's focused security suite passed **199/199**, its no-Node
loader leg **6/6**, and packaging **309 passed, 0 failed** with
two absent-asar SKIPs. The **621** combined anchor setups resolved;
R680-R682 each individually reported PROVEN with the intended exact
failure and passing controls, and their source bytes were restored.
Three fresh Sol/Terra/Luna read-only reviews of the complete eight-file
unit (including the new fixture) are now in flight. They must finish
before any performance attribution or integration; the full SEC-08
benchmark matrix, clean-tree release suite, fresh strict asar, full
revert inventory and wave screenshots remain open.
The first fresh review round found no product blocker: Sol and Terra
reported no significant issue, while Luna identified an overclaim in
the fixture's hard-coded terminal marker. It proves that the isolated
test document loaded, not that `utils.js` executed; the separate
representative-behavior assertion proves script execution. Terra is
renaming that independent R680 passing control to reflect its actual
meaning, without making it depend on the very global-publication
branch R680 removes. The reviewers agreed the main renderer remains
Node-enabled and the missing asar and startup evidence remain open.
Terra corrected the label and its exact R680 passing-control matcher
without altering the static marker: it now says the **document reached
its terminal DOM marker**, while the separate behavior assertion alone
proves utility execution. Focused **6/6**, full security **199/199**,
individual R680 **PROVEN**, and **621** anchor setups still pass.
Fresh-review follow-ups are checking that correction. Terra is
running a machine-exclusive, same-path real-file seven-pair startup
comparison in a disposable session probe; until it produces complete
samples, the loader unit's performance gate remains open.
All three independent Sol/Terra/Luna follow-ups found the corrected
test control accurate and no new blocker. Their code-review agreement
does not independently execute the claimed suites or reverts; the
test owner's focused results above remain the execution evidence.
The first real-file same-path A/B run stopped at pair 3B: Chromium had
no FCP entry when its complete page fired `did-finish-load`; only
three baseline and two candidate observations were valid, with two
complete pairs too few for the predeclared seven-pair p50/p95 gate
(`files/sec08-loader-fcp-probe-20261005/results.json`). Source
hashes matched, the disposable app was restored to candidate bytes,
and the reviewed worktree was unchanged. This is **inconclusive**,
not a pass or attributed regression. One bounded session-only
measurement correction will await the actual buffered FCP entry
without changing its recorded timestamp, then repeat the full
balanced run; another failed collection will be recorded rather
than retried blindly.
The corrected real-file run completed all seven alternating AB/BA pairs
with valid original-timestamp FCP entries. Under the predeclared
**both >10% and >25 ms** criterion, candidate FCP p95 crossed the
gate: baseline **1601.0 ms**, candidate **1812.4 ms**
(+211.4 ms, +13.20%); FCP p50 was 1214.2 to 1221.0 ms
(+6.8 ms, +0.56%). Load p50/p95 did not cross it.
Paired FCP deltas changed sign and ranged from -453.2 to
+674.5 ms; this is a **blocked startup gate**, not a proved
module-loader cost or permission to integrate. The unchanged
candidate worktree, restored disposable app and raw samples are
recorded in `files/sec08-loader-fcp-probe-v2-20261005/results.json`
and `docs/PERF-AUDIT.md`. Before further measurement, Terra
predeclared one machine-exclusive confirmation with 14 further
balanced pairs and a pooled 21-per-variant p50/p95 decision
against the **same** budget, retaining both runs and stopping
if collection or the pooled gate failed. Read-only research of
the next module did not waive this unit's performance gate.
That single confirmation completed **14 further balanced pairs**,
with no excluded samples. V3 FCP p50/p95 baseline to candidate
was **1202.1/1660.9 to 1167.9/1534.6 ms**. The predeclared
pooled **21 A/21 B** decision produced FCP p50/p95
**1213.8/1601.0 to 1211.9/1534.6 ms** and load
**1216.47/1790.43 to 1218.36/1585.58 ms**: no pooled
metric crossed the unchanged both >10% and >25 ms budget.
The original seven-pair p95 failure remains an observed failure,
**not** silently relabelled as a pass. Nearest-rank p95 is the
maximum at seven observations but the second-highest at 21,
so the failed candidate's 1812.4 ms outlier remains in the
pooled data but not in its p95 value. Even the pooled maxima
compare **1660.9 to 1812.4 ms** (+151.5 ms, +9.12%),
below the >10% half of the material-regression rule. The
pooled comparison combines two runs, each path-controlled
within its own A/B pair (pooled p95 A from V2 and B from V3);
it clears only the bounded startup gate, with substantial
per-launch noise;
it does not clear packaged startup, file-open/render or the
complete SEC-08 benchmark matrix. All original and disposable
source hashes matched candidate B after the run, with no
probe-owned process left; raw results and the fixed pooled
decision are retained at
`files/sec08-loader-fcp-probe-v3-20261005/results.json`.
The isolated loader unit was committed as `839e1f8` on the
clean `feat/w2-sec08-loader-one-20261005` stream after the
three independent correction follow-ups, then fast-forwarded
serially into the integration checkout at `839e1f8`.
Post-landing impacted startup, Mermaid, security, tabs, packaging
and combined anchor checks then passed: startup **11/11**,
Mermaid **125/125**, security **199/199**, tabs **478/478**,
packaging **318 passed, 0 failed** with one packaged-feed
SKIP (no auto-updatable build), and all **621** anchor setups
resolved. Packaging inspected an existing built `app.asar`,
not a fresh build from this commit. The anchor result is
a setup audit, not proof that
the full revert inventory ran. Full clean-tree suite,
strict freshly built asar, full revert inventory, viewed wave
screenshots and complete SEC-08 isolation remain open.

**Next loader handoff (2026-10-05).** After the utility loader
landed and its impacted checks passed, the integration owner
created clean `feat/w2-sec08-loader-mermaid-20261005` from
`839e1f8`. Independent Opus architecture research and Luna
design assessment agree `mermaid-config.js` is the smallest
next dependency-free module with one renderer importer.
Both require an IIFE, preserved CommonJS API, one fail-loud
browser-global consumer and a real no-Node proof; neither
supports reviving a renderer `require` fallback. Luna
additionally identified existing R319 source-anchor sensitivity
and theme geometry checks as relevant; Terra should assess
whether a separate IIFE revert proves distinct value instead
of adding redundant machinery. The prior six-module inventory
is a snapshot: the `notification-helpers.js` packaged module
has no current product importer, so count active imports afresh
before calling loader migration complete. Sol (high) now owns
only the three product-file edits in the isolated worktree;
Terra's test, proof and performance handoff follows. The
main-window isolation flag remains unchanged.
Sol completed the three-file Mermaid config product migration
without changing config values or call sites, keeping the
existing R319 theme-selection anchor intact. Syntax and
diff checks passed; no Electron suite or mutation proof had
run at that handoff. Terra now owns focused no-Node and Node
behavior tests, theme/Mermaid controls, packaging and post-merge
guards, and individual reverts in the isolated worktree.
The fresh independent review and startup performance attribution
remain pending; no second-unit integration is authorized yet.
Terra's no-Node loader leg passed **12/12**, Mermaid **125/125**,
theme **363/363**, and packaging **315 passed** with two absent-`dist`
asar-notice SKIPs. The preceding integration run had an existing
built asar and passed more artifact assertions; neither result
is the required strict check against a fresh build. All **625**
anchor setups resolved. R683-R686
each reported one intended named failure with restored product
hashes. The first R681 adaptation only duplicated `utils.js`,
losing its original script-order proof; the integration owner
caught that after the initial review. Terra restored R681's
three-tag **Utils-before-renderer** order mutation. The
mutated source now fails exactly the two coupled script-order
assertions, leaves package and direct-consumer controls passing,
and was individually PROVEN with product hashes restored;
packaging and all 625 anchors still pass. R319's
existing theme-selection anchor resolves, but a separate
individual mutation is **UNUSABLE**, not PROVEN: theme reached
the expected 361/363 failure state, then the harness rejected a
post-footer `Shutdown approval renderer unusable: webContents
destroyed` diagnostic also observed after the normal 363/363
theme run. It is not assigned a release-proof exception;
investigate it within a bounded follow-up. The R681 correction
triggered a new fresh independent Sol/Terra/Luna review round;
startup attribution, commit and serial integration of this
second unit remain pending.
The fresh GPT-6 Sol, GPT-5.6 Terra and GPT-6 Luna read-only
round found no further significant implementation or test
issue; Sol explicitly confirmed the corrected R681's two
ordering failures and independent controls, while Luna
retained R319's UNUSABLE status and the pending performance
gate. None independently executed suites or reverts.
Terra now owns one machine-exclusive, real-file, same-path
21-pair AB/BA startup comparison (baseline `839e1f8` vs
the three reviewed product files), with a predeclared material
rule of **both >10% and >25 ms** at FCP or window-load
p50/p95. It must report raw samples, the original buffered
FCP timestamps and restored-source integrity; no result
or integration is claimed until it completes.
The fixed **21-pair / 42-launch** real-file same-path
comparison then completed with all buffered FCP entries present
and no excluded samples or retries. Baseline-to-candidate
entry-to-FCP p50/p95 was **978.3/1141.8 to
988.8/1089.1 ms** (+10.5/-52.7 ms); entry-to-load was
**999.989/1125.363 to 1005.036/1127.190 ms**
(+5.046/+1.827 ms). Neither metric crossed the fixed
**both >10% and >25 ms** budget. The paired FCP
median/mean were **-11.40/-19.63 ms**, opposite in sign to
the unpaired p50, with 21 pair deltas spanning
**-213.5 to +231.5 ms**. Nearest-rank p95 at 21 samples
selects one second-highest launch per variant; that tail
estimate is noisy. This does not show zero module cost or
clear file-open/render, packaged startup or the full SEC-08
benchmark set. Original worktree hashes matched and the
disposable product bytes were restored to candidate.
Raw results, snapshots and logs are retained in
`files/sec08-mermaid-loader-fcp-20261005/results.json`;
the method and limitations are recorded in `docs/PERF-AUDIT.md`.
The second loader unit is ready for a named-diff check,
reviewed stream commit and serial integration, followed by
post-landing impacted checks. R319 remains UNUSABLE as
recorded above **at that handoff**, not a new proof exception.
The nine-file reviewed unit was committed as `05f7862` on
clean `feat/w2-sec08-loader-mermaid-20261005`. The integration
branch had since committed the prior utility-loader evidence
as `a7449ac`, so fast-forward was unavailable; the same
reviewed patch landed serially by cherry-pick as `28b4dcf`,
without a product/test merge conflict. At landing, startup,
Mermaid, theme, security, tabs, packaging and anchor checks
were still pending; no integrated suite pass was then claimed.
Those checks then completed serially on integration `28b4dcf`
with exit **0** throughout: startup **11/11**, Mermaid
**125/125**, theme **363/363**, security **205/205**,
tabs **478/478**, packaging **324 passed, 0 failed** with
one packaged-update-feed SKIP (no auto-updatable build),
and all **625** anchor setups resolved. The anchor run is
setup only, not behavioral revert execution; packaging
inspected the existing asar, not a fresh strict release
artifact. Documentation alone is pending in the integration
checkout. At that handoff, the full clean-tree 13-suite
run, R319 resolution and complete revert inventory,
fresh strict asar, regenerated-and-viewed wave screenshots
and complete SEC-08 isolation were still open.
The R319 individual-proof blocker was later resolved by
the separate harness-only stream recorded under `fullrun`;
this historical post-landing status does not supersede
that later result. The **complete** revert inventory
remains open.
**Next SEC-08 loader design, read-only (2026-10-05).**
Independent Opus architecture research and GPT-6 Luna
design assessment selected `context-menu-utils.js` as the
smallest remaining *complete-module* loader unit. It has
no Node dependency but two live product consumers,
`renderer.js` and `custom-tabs.js`; migrate **both** in
one unit so a Node-enabled fallback cannot silently mask
an unmigrated tab client. Luna observed that a split
consumer unit is technically safe while the module remains
dual-mode, but agreed the complete-module migration is
the coherent boundary. Keep the renderer's own
`hideContextMenu()` separate; its imported hide alias
is unused, while `custom-tabs.js` uses both aliases.
Use an IIFE, preserved CommonJS exports and one fail-loud
browser global, with an actual no-Node viewport-clamping
proof and the bounded startup measurement. No third
product unit is started while R319's harness-only stream
holds the shared revert file; the main window remains
Node-privileged and SEC-08 remains pending.
After targeted R319 proof landed, the integration owner created
clean `feat/w2-sec08-loader-context-20261005` from `97e66cc`.
Sol (high) now owns only the four product files
`context-menu-utils.js`, `index.html`, `renderer.js` and
`custom-tabs.js`, including removal of both CommonJS
consumer fallbacks. No product test, no-Node fixture,
startup verdict, review or integration is claimed at
this handoff.
Sol completed the four-file product-only edit in its isolated
stream: the IIFE preserves CommonJS and publishes
`MarkalooContextMenu`, the local tag precedes both consumers,
and the renderer and tabs consume that browser global
without a Node fallback. Independent read-only Opus/Luna
product checks found no blocking issue; syntax and diff
checks passed, but no behavior or startup gate is thereby
proven. Terra now owns the bounded no-Node behavior and
CommonJS tests, both-consumer packaging/order guards,
post-merge checks and individually discriminating reverts.
The new HTML tag also invalidates the contiguous R681/R684
anchors, which must be repaired without weakening R681's
original order sensitivity. No test, revert, performance
verdict or integration is claimed at this role handoff.
Terra completed the test/automation unit without changing
Sol's four product files: a real no-Node fixture exercises
viewport clamping, visibility, hiding, CommonJS parity and
live error sentinels; packaging and post-merge guards cover
both consumers and their ordered classic scripts. R681/R684
retain their original distinct order mutations; R687-R692
pin the new loader and consumers, including renderer before
tabs. Terra reported focused no-Node **18/18**, security
**211/211**, and packaging **322 passed** with two absent-asar
skips; those pre-landing suite transcripts were not retained.
All **631** anchors resolved. R680-R691 were individually
PROVEN in the first retained run; after Luna found a missing
renderer-before-tabs guard, Terra corrected that gap and
individually reproved R681/R684/R686/R688/R691 plus new R692.
The second proof log confirms restored source hashes. Evidence:
`files/sec08-context-loader-r680-r691-proofs-20261005.log`
and `files/sec08-context-loader-order-correction-r681-r692-proofs-20261005.log`.
Three fresh independent Sol/Terra/Luna full-unit reviews agreed
there is no remaining significant issue. Sol noted the helper
fixture is not a live right-click UX check; the script-order
guards and passing tab suite do not amount to visual proof.
The first predeclared, serial **21-pair** real-file startup
run passed only the numeric material-regression rule
(**both >10% and >25 ms** at p50 or p95):
FCP p50/p95 **936.5/1026.0 -> 943.4/1124.0 ms**,
load **938.171/1064.835 -> 960.077/1115.381 ms**.
Its FCP p95 worsened **98.0 ms (+9.552%)**, close to
the 10% limb, and the candidate's **1979 ms** maximum
remains in the 42 raw launches. Exclusivity was not
monitored throughout; a second numeric-pass comparison
also could not classify helper processes without parentage.
Both runs and the failed monitor remain retained. The
third run used the same fixed rule and **21 pairs**,
scheduled with no other Folia tests, harness, screenshots
or benchmarks. Preflight found no Electron process;
an ancestry-based monitor took **78 samples over 70.2
seconds**, finding no outside Electron or Folia test
process. Its FCP p50/p95 was **1010.4/1104.8 ->
1023.8/1120.9 ms** (+13.4/+16.1 ms); load
**1033.097/1140.885 -> 1037.735/1117.770 ms**
(+4.638/-23.115 ms). All 42 FCP entries were valid,
source hashes restored, and the monitored per-unit
startup gate **PASSED**. This is bounded, noisy
nonpackaged evidence, not a zero-cost claim: process
sampling can miss brief competitors and unrelated CPU
work was not instrumented. See `docs/PERF-AUDIT.md` and
`files/sec08-context-loader-fcp-lineage-20261005/`.
The reviewed nine-file stream committed as `7f27df8` and
landed serially via cherry-pick `b039eb7`. Post-landing,
security **211/211**, tabs **478/478**, startup **11/11**,
theme **363/363**, packaging **331 passed, 0 failed** with
one packaged-update-feed SKIP, and all **631** anchor
setups passed (retained `files/sec08-context-integrated-*-20261005.log`).
The packaging run reused an existing asar,
not a newly built strict artifact. SEC-08 isolation,
the complete clean-tree release suite and revert inventory, fresh
strict asar, and viewed screenshots remain open.
**Next loader design, read-only (2026-10-05).** Opus and
Luna independently selected the complete
`emoji-map.js` -> `emoji-parser.js` dependency pair. The
parser is the remaining non-builtin local renderer import;
the map is its pure-data prerequisite. Both scripts must
precede `renderer.js` in dependency order, preserve their
Node/CommonJS interfaces, and fail loudly if a required
browser global is missing. This is one coherent unit rather
than loading the parser without its map. The alternative
`file-helpers.js` mixes Node `fs`/`path` I/O with
renderer-used helpers and spans the main process; it needs
a separate boundary design, not an eager script tag.
Luna identified R681/R684/R688's contiguous HTML anchors
as order-sensitive repair work. The integration owner
created clean `feat/w2-sec08-loader-emoji-20261005` from
`b039eb7`; no product or test implementation, review or
performance result is claimed for that stream yet.
Sol (high) completed only the four product files in the
isolated emoji stream. IIFE-scoped map and parser retain
CommonJS, publish `MarkalooEmojiMap` and `MarkalooEmoji`, and
the renderer consumes the latter without a Node fallback.
The script tags load map -> parser -> renderer; emoji data,
parse behavior and isolation flags are unchanged. Syntax,
diff and CRLF checks passed; independent Opus/Luna product
feedback found no blocker. Terra now owns the bounded
no-Node known/unknown-shortcode fixture, Node parity and
both render paths, packaging/post-merge order controls
and individually proven reverts. No targeted suite, revert,
startup result or integration is claimed at this handoff.
Terra then added one real no-Node fixture and checks for
map/parser publication, known and unknown shortcodes,
missing-map failure, CommonJS parity, live error sentinels,
single-load/order packaging and post-merge guards. The
focused security leg passed **27/27**, packaging **332
passed** with two absent-asar skips, and the render-patch
suite **198/198** including full/light emoji behavior
(retained `files/sec08-emoji-loader-*-20261005.log`).
R681/R684/R688 preserved their original distinct order
mutations; R693-R701 each reported individually **PROVEN**
with intended failures and passing controls in their
per-record logs. Sol's four product-file hashes matched
before and after the reverts. The final anchor log reports
**640** setups resolved, not proof of all 640 behaviors.
Three fresh independent Sol/Terra/Luna full-unit reviews
found no significant regression. Sol observed that the
helper's inherited-object-property lookup for certain
unknown shortcodes already existed in baseline, not a
defect introduced by this loader unit.
One operator-scheduled, process-monitored, same-path
**21-pair** real-file
startup comparison passed the predeclared regression rule
(**both >10% and >25 ms**): FCP p50/p95 **1288.9/1571.1
-> 1224.2/1431.5 ms**, load **1321.728/1624.677 ->
1266.897/1475.644 ms**. Preflight had zero Electron
processes; 76 ancestry-based process samples across 82.7
seconds found no external Electron or Folia test process.
No other Folia harness, screenshot, suite or benchmark was
scheduled during that window; unrelated machine workloads
and sub-sample process lifetimes were not instrumented.
All 42 FCP entries were valid and candidate bytes restored.
This is a bounded noisy startup gate, not proof of a speedup
or the full SEC-08 matrix (`docs/PERF-AUDIT.md`,
`files/sec08-emoji-loader-fcp-20261005/`).
The reviewed nine-file stream committed as `3444485` and
landed serially via cherry-pick `04e1d14`. Post-landing
security **220/220**, render patch **198/198**, tabs
**478/478**, startup **11/11**, theme **363/363**,
packaging **341 passed, 0 failed** with one
packaged-update-feed SKIP, and all **640** anchor setups
passed (retained `files/sec08-emoji-integrated-*-20261005.log`).
The packaging run inspected an existing asar, not a newly
built strict artifact. Main-window isolation, the complete
clean-tree release suite and revert inventory, fresh
strict asar and viewed screenshots remain open.
**Next SEC-08 boundary design (read-only, 2026-10-05).**
Opus and Luna independently selected a renderer-safe
`file-helpers` core split before IPC migration, preserving
the audit's fixed module-loader-first order. Only
`custom-tabs.js` still imports a local Node-backed module;
its BOM/Mermaid normalisation must not drift from the main
process during refresh, restore or multi-open. The pure
shared logic and extension checks belong in a browser-safe
core; `readMarkdownFile` and `sendIPCResult` stay in the
main-process adapter with its existing CommonJS API.
The extension helper must match Windows and POSIX
`path.extname` cases, including dotfiles and trailing dots.
Do not turn the tabs' synchronous stat/read/stat snapshot
loop into async IPC in this loader unit or retain its
silent BOM-only fallback. Luna suggested moving two
renderer-side test probes from Node `require` to the new
global now; Opus said they can wait until the flag flip.
The integration owner chose to migrate those two test
probes with this unit, so they cannot mask a missing
browser loader. An isolated clean worktree
`feat/w2-sec08-file-helpers-core-20261005` was created
from `04e1d14`. No implementation or gate result is
claimed yet; Node integration remains enabled.
Sol (high) completed only the four product paths in that
isolated stream: a new IIFE-scoped dual-mode core publishes
`MarkalooFileHelpers`, the existing main-process adapter
retains the 13-key CommonJS API and its Node I/O helpers,
the local script precedes its consumers, and tabs use the
fail-loud global with no BOM-only fallback. The sync
stat/read/stat snapshot loop and fitted estimator constants
are unchanged. A first direct probe exposed POSIX
backslash-filename drift; Sol then made extension parsing
follow Node's Windows/POSIX separator rules using
`process.platform` for CommonJS and `navigator.platform`
without Node. Its direct **4,851-case** comparison per
OS mode passed; this is not a suite or revert proof.
Terra now owns bounded no-Node and Node parity, tab
normalisation, renderer-side test probe migration,
package/order guards and individually discriminating
reverts, including R681/R684/R688 anchor repairs.
No targeted suite, startup verdict, review or integration
is claimed at this handoff.
Terra's first bounded test/proof pass exposed two product
blockers rather than closing the unit. The 20-case Windows
extension matrix catches `C:.mmd` classified as Mermaid
although `path.win32.extname("C:.mmd")` is empty; focused
security **11/13** and full security **231/233** fail only
on that difference. Packaging **337 passed, 3 failed**
with two absent-asar skips because `package.json` omits
`src/file-helpers-core.js` from `build.files`. Corpus
**316/316**, tabs **478/478**, all then-existing anchors and
individual R702/R705/R707 proofs passed with source
restored, but neither anchors nor selected proofs close
the remaining individual records. Terra has frozen test
edits and Sol now owns those two narrow product corrections;
the required targeted rerun, remaining individual proofs,
fresh independent full-unit reviews and startup gate remain
open. No integration is claimed.
Sol corrected the two product blockers in place: the
new core is now included in `package.json`'s `build.files`,
and the Windows extension extractor treats a bare drive
prefix as the basename boundary (`C:.mmd` is no longer a
Mermaid file on Windows). Direct **5,283-case** parity
checks per OS mode and the Node packaging oracle
**340 passed, 0 failed** with absent-asar skips; these
do not replace Terra's targeted security rerun, remaining
individual reversions, full-unit reviews or startup
measurement. Terra now owns only those bounded reruns;
no integration is claimed.
The frozen correction then passed focused security
**13/13**, full security **233/233** and packaging
**340 passed, 0 failed** with two absent-asar skips;
the anchor setups resolved. R703/R704/R706/R708
each reported individually **PROVEN** with one intended
failure; their retained group transcript has no separate
before/after hash attestation.
R702/R705/R707 were proven before the correction and
their anchors still resolve. Retained transcripts are under
`files/sec08-file-helpers-rerun-20261005/`. Because the
HTML script block changed, R681/R684/R688's original
order discrimination still needs individual execution
before the fresh full-unit review. No benchmark,
integration or release gate is claimed yet.
R681/R684/R688 subsequently each proved its original
ordered-loader failure shape against the new HTML block,
with intended failure counts **4/3/2** and restored
`index.html`. R702/R705/R707 were re-proven on the
final corrected product bytes with exact failures,
live passing controls and restored hashes. Together
with R703/R704/R706/R708, every new core record is now
individually **PROVEN**; the anchor audit remains
setup-only, and the complete inventory is still open.
Three fresh independent Sol/Terra/Luna full-unit reviews
found no shipped-use blocker. Terra noticed that invalid
non-string CommonJS helper paths now throw plain
`TypeError` instead of Node `path.extname`'s incidental
`ERR_INVALID_ARG_TYPE` code/message; Sol validated it,
and all three reviewers agreed it is a low-priority
internal API deviation, not a SEC-08 blocker: shipped
callers pass strings, and preserving exact Node error
fields would add adapter wrappers solely for unsupported
input while breaking core/adapter function identity.
Do not describe this as exact error-object parity.
One operator-scheduled, process-monitored **21-pair**
same-path startup comparison passed its predeclared
material-regression rule (**both >10% and >25 ms**):
FCP p50/p95 **932.1/1193.8 -> 960.0/1004.7 ms**,
load **962.334/1489.661 -> 987.720/1033.688 ms**.
Its A variant omitted the new core file; all **42** FCP
entries were valid, candidate bytes restored, and 69
process samples over 59.5 seconds found no outside
Electron or Folia test process. The positive paired
medians and noisy baseline tail preclude a speedup
claim (`docs/PERF-AUDIT.md`,
`files/sec08-file-helpers-core-fcp-20261005/`).
The reviewed 12-file stream committed as `225baef`
and landed serially as `cbe233f`. Post-landing security
**233/233**, tabs **478/478**, corpus **316/316**,
startup **11/11**, theme **363/363** passed. The
first packaging run **350 passed, 1 failed** because
an older `app.asar` lacked the new core. A fresh
`npm run build-all` generated Windows portable and
NSIS artifacts; with `PACKAGING_STRICT=1`, packaging
then passed **352/352** against the new archive
(`files/sec08-file-helpers-fresh-build-20261005.log`,
`files/sec08-file-helpers-integrated-strict-packaging-20261005.log`).
The fresh `app.asar` SHA-256 is
`01255C5E9FCC81ACF8C0D8CE309D49E4773E2BBDDB4EB2220876B0CF4AA80CF7`.
This proves a local Windows package, not signing,
Linux/macOS artifacts or published release attestation.
Main-window Node isolation, the clean-tree complete
suite/revert inventory, regenerated-and-viewed wave
screenshots and published-artifact verification remain
open; no release is authorized.
The manifest inclusion itself had no dedicated individual
revert. Terra added R709 in the isolated file-helper stream:
removing the browser core from `build.files` must produce
exactly three named packaging failures while five independent
guards continue to pass. Fresh Sol and Terra reviews found
no issue; Luna found that exact failure names alone did not
reject repeated failures, so Terra added the explicit count
and extended the harness's counted-record self-check without
weakening R319's synthetic controls. A fresh independent
Sol/Terra/Luna round found no further issue. R709 was proven
individually with the manifest hash restored, then committed
as `e122da2` and landed serially as `a917faf`. The integrated
R709 proof passed with exactly its three intended failures,
the anchor audit resolved, and a self-attesting
`PACKAGING_STRICT=1` run at `a917faf` against the fresh local
asar passed **352/352** (`files/sec08-file-helpers-rerun-20261005/
r709-post-landing-20261005.log`,
`files/sec08-file-helpers-r709-strict-packaging-20261005.log`).
No clean-tree full-suite, complete non-deferred revert inventory,
viewed screenshot or published-artifact gate is claimed.
**Next SEC-08 IPC boundary (read-only).** Opus and Luna
independently prefer an on-demand, main-issued one-use grant
for each extra path from the native multi-select dialog over
eagerly reading every selected file. This preserves sequential
per-file failures and avoids new blocking size dialogs for
extras; the renderer must never supply an arbitrary read path.
Opus initially proposed invalidating grants with
`fileOpenDeliveryEpoch`; Luna identified that a failed newer
open advances that pending-open epoch without superseding the
renderer batch. Use a separately scoped delivered-batch identity
and revoke on a later successful `file-opened` delivery or page
session/generation change. Keep main's stable read and the
existing independent disk-adoption attestation; preserve the
current unguarded-extra behavior rather than silently adding
per-extra main-process modals. This is design evidence only:
no extra-file IPC migration or main-window isolation has landed.
An isolated clean stream `feat/w2-sec08-dialog-extras-20261005`
started from `a917faf`. Terra's first baseline could not exercise
the intended scenario: the new worktree lacked the generated,
gitignored `libs/vendor/` and `fonts/` runtime assets (and initially
had no Electron dependency link), so renderer bootstrap failed
before the multi-select tests. After linking the existing dependency
tree and running `npm run vendor` in that worktree, the unchanged
targeted baselines passed tabs **478/478** and security **233/233**
with no competing Electron process. The initial failures are not
product regressions (`files/sec08-dialog-ipc-20261005/`).
Sol (high) now owns only the dialog-selected extra-file product
slice; Terra owns the subsequent targeted tests and independent
revert proofs. No implementation, changed-suite verdict, benchmark
or integration is claimed at this handoff.
Sol changed only `src/main.js` and `src/custom-tabs.js` in the
isolated stream: main retains each extra path and issues an opaque,
single-use read grant with the delivered dialog batch. Its handler
checks the main frame, page identity and batch before and after the
asynchronous stable read; a failed newer open leaves the active
batch alone, while a delivered newer open or page replacement
retires it. Tabs now invoke this read sequentially before their
independent disk-adoption attestation and suppress an error toast
if another delivered open overtakes the batch mid-read. The primary
dialog path, open-time size guard and other synchronous snapshot
callers are unchanged. Both product files passed `node --check`;
no changed-product Electron test, revert proof, performance verdict
or review is claimed. Terra now owns bounded targeted tests and
individually discriminating proofs, with any product defect
returned to Sol.
Terra added bounded real-main multi-select coverage in
`test/test-tab-refresh.js` and two individual R710/R711
records in the revert harness. An initial changed tabs run
was reported green without a retained transcript. R710
rejected a replayed grant; R711 initially reported `PROVEN`
after restoring renderer-side reads, but the first review
round later found its downstream failure non-discriminating.
Those initial verdicts did not close the proof gate.
The scenarios exercise ordered main-owned reads, the absence
of extra open-time modals, forged/replayed grants, failure
continuation, failed-later-open preservation and superseded
held reads. This is isolated-stream evidence only; fresh
independent full-unit review, cross-suites, performance
comparison and integration are still pending.
The first fresh independent Sol/Terra/Luna full-unit round
found no product defect. Sol and Terra agreed the R711
renderer-read revert was not a discriminating proof: its
mutated snapshot lacked `path`, so an unrelated shape
guard could fail instead, and unlisted collateral failures
were not excluded. Terra also called out R710's missing
exact-failure guard. Sol separately found the supersession
scenario held the renderer invoke before main began reading,
so it never exercised main's post-read batch check. Luna
reported no blocker. Sol validated that a held second
`fs.stat` callback in main's stable read is a narrow way
to test that missing boundary. Terra owns these bounded
test/proof corrections; the first review round does not
close the unit or authorize integration.
Terra's corrected R710/R711 each requires exactly its one
intended failure with independent passing controls: R711
now injects a renderer disk read without breaking the normal
main-granted snapshot or the batch's shape. A narrow
main-process test also holds the stable read's second
`fs.stat` callback after grant consumption, delivers a
newer open, then verifies the pending IPC rejects the
superseded batch; R712 reverses the post-read check and
fails that assertion alone. The final isolated tabs run
passed **491/491** and R710/R711/R712 were individually
**PROVEN** with source restored; the anchor audit resolved
(`files/sec08-dialog-ipc-20261005/`). One intermediate tabs
run had **488/489** on the existing F22 updater identity
assertion; intermediate R711/R712 proof attempts also
reported `COLLATERAL` before their exact-failure corrections.
The final clean runs passed. Fresh independent
full-unit re-review, the per-unit performance comparison,
serialized integration and release gates remain open.
In the second fresh Sol/Terra/Luna full-unit round, Sol and
Luna found no product or proof blocker after the corrected
in-flight scenario. Terra questioned why the harness
self-check does not separately fingerprint the new
exact-one proof declarations, then retracted the finding
after checking the individual verdicts: changing the count
or adding collateral cannot yield `PROVEN` in these runs.
R319's special transcript-role pin is not a template for
fingerprinting every record against future manual edits.
The three fresh reviewers converge with no blocker. The
reviewed stream remains uncommitted and unintegrated until
its measured file-I/O/IPC performance gate is settled.
The first bounded performance-runner attempt **did not run a
measurement**. Reusing the existing startup/FCP runner for
dialog multi-open requires deterministic dialog injection,
extra-tab/content timing, IPC-call controls and repeatable
three-size fixture state. Independent Opus and Luna
assessments found that the proposed small adaptation would
not supply those controls; Terra stopped before producing
a success-shaped proxy (`files/sec08-dialog-ipc-perf-20261006/
run-not-started.json`). The product/test stream is still
uncommitted, the performance gate remains open, and no
startup or multi-open regression verdict is claimed.
The maintainer chose the complete bounded real multi-open
comparison rather than deferring this IPC slice. Terra now
owns a disposable, session-artifact-only baseline/candidate
runner with the required size variants, real dialog/extra
tab witnesses, IPC-call discrimination and machine-level
exclusivity. No performance result is claimed at this handoff.
That bounded comparison subsequently completed without a
material regression under the **both >10% and >25 ms**
rule, predeclared for p50 or p95. Across 21 actual
multi-open repetitions per variant at each extra-file size,
the baseline-to-candidate p50/p95 values were **40.1/48.8
-> 42.0/61.7 ms** at 50 KiB, **45.2/65.5 ->
51.2/67.4 ms** at 500 KiB and **53.6/102.2 ->
68.1/108.4 ms** at 2 MiB. Candidate invokes occurred
exactly once per extra; the baseline made none, and every
extra tab's unique content was verified after the timed
arrival. Six fresh-profile launches used 2 AB and 1 BA
size pairs, with sampled process monitoring finding no
unrelated Electron process. The 2 MiB p50
rose **14.5 ms (+27.1%)**, below the rule's absolute
25 ms limb; it is not a speedup or zero-cost result.
Launch-level noise, post-arrival rendering and packaged
startup remain outside this per-unit measurement. See
`docs/PERF-AUDIT.md` and retained raw samples in
`files/sec08-dialog-ipc-perf-20261006/`. The reviewed
unit is now eligible for a named-file stream commit and
serial integration, not for SEC-08 isolation or release.
The reviewed four-file stream committed as `f74ae75` and
landed serially as `c44308c`. Post-landing tabs **491/491**,
security **233/233** and startup **11/11** passed; all current anchor
setups resolved (`files/sec08-dialog-ipc-20261005/
tabs-post-landing-20261006.log`,
`security-post-landing-20261006.log`,
`startup-post-landing-20261006.log`,
`anchors-post-landing-20261006.log`). No post-landing
individual revert run or new packaged archive is claimed.
Other renderer disk reads, main-window Node isolation,
the full 13-suite clean-tree chain, complete non-deferred
revert inventory, regenerated-and-viewed wave screenshots
and published-artifact verification remain open. No release
is authorized.

**Order of work is fixed by the audit** (each step independently shippable):
rebuild the harnesses' renderer access on a test-only preload → give the 6 local
modules a dual-mode loader → move the 18 `fs`/`path`/`os` sites to IPC one at a
time → replace the 70 `ipcRenderer` sites with a validating bridge → only then
flip the flags, and `sandbox: true` last.

**Path validation lands *inside* this item, not after it.** Several handlers
accept renderer-supplied paths with no validation — `save-markdown-file` writes
any path, `reload-file` reads any path, `start-file-watching` and
`set-active-file` watch any path, `open-folder-in-explorer` calls
`shell.showItemInFolder` on any path. Today that is not an escalation, because
the renderer already has unrestricted `fs`. The audit is explicit that it *"does
become a real path-traversal/arbitrary-write vulnerability class the moment
SEC-08 is fixed — so path validation must be added **as part of** that refactor,
not after it"* (`docs/SECURITY-AUDIT.md`). Deferring it to `w2-f03` would open
the class it is supposed to close.

**Completion criteria.** Main window runs `nodeIntegration: false`,
`contextIsolation: true`; every channel crossing the bridge validates its
arguments, **and every renderer-supplied path is validated**; all impacted
cross-suites pass on the reworked harness and the full 13-suite `npm test` runs
at the next declared milestone boundary; the full benchmark set in *Performance
acceptance gates* is recorded; SEC-08's section in the audit is rewritten from
*deferred* to *fixed*.

### `w2-f03` — validate sender and frame on every IPC handler · BLOCKED on `w2-sec08`

Every `ipcMain` handler should verify which `webContents` and which frame sent
the message rather than trusting any sender. The audit enumerated the full
surface and found no privilege escalation beyond what the renderer already holds;
that last clause is precisely why this is sequenced *after* SEC-08. While the
renderer is Node-privileged, sender validation defends against a frame, not
against an attacker who already has the renderer.

> **Count the handlers freshly; do not quote a number from anywhere.** The
> audit's heading says "all 31 handlers reviewed" while the enumeration on the
> same line lists **29** line numbers, and a direct count of `ipcMain.*`
> registrations in `src/main.js` at `db7b960` agrees with neither. The surface
> is "every `ipcMain` registration", and the first task of this item is to
> establish that set and reconcile the audit.

**Scope boundary.** *Sender and frame* validation belongs here. *Path*
validation belongs to `w2-sec08` — see the note there.

**Completion criteria.** Every handler validates sender and frame; a probe
proves an unexpected sender is rejected; reverts pin it; the audit's handler
count is corrected to the measured one.

### `w2-privacy` — turn the packaged diagnostic log off by default · ACTIVE · wave-2 release blocker

**2026-10-12 implementation handoff — ACTIVE.** The isolated integration
owner selected the existing minimal privacy contract while the frozen hosted
clean-refresh validation runs, before the next SEC-08 Node-operation migration.
Live `main.js` opened an append stream unconditionally, including packaged
defaults. The implementation now gates sink creation on exact opt-in, preserves
existing logs when disabled, and keeps development console output.

**2026-10-12 product/proof handoff — IMPLEMENTED / PROVEN.** The existing
plain-Node profile suite executes the shipped logging block and startup calls
against native file streams: 52/52 passed, including fresh and retained logs,
strict opt-in, stream-close/error sentinels and disabled serialization. R719–R724
are individually PROVEN with exact intended failures and independent passing
controls; source bytes were restored. Live isolated Electron startup passed
11/11 and source packaging passed 352/352. Fresh independent Sol and Luna
implementation reviews found no significant issues; BUILD documents temporary
use and unredacted-log limitations. No active diagnostic-file-dependent launcher
was identified, so normal launches were not opted in. Final rebuilt/installed
application and integrated Wave-2 checks remain release obligations, not evidence
supplied by these source-level results. No performance, integration or release
gate is claimed. Diagnostic-log hardening remains deferred.

> **Markaloo uploads no logs. There is no telemetry, and this item does not add
> any.** No first-party code sends document content, usage data, or log content
> anywhere. Every rendering library is vendored under `libs/`, so no CDN is
> contacted at runtime (`docs/SECURITY-AUDIT.md`, SEC-10 — *"Runtime libraries
> vendored locally; no CDN load"*).
>
> **Two things do reach the network, and both are stated in `README.md` rather
> than buried:** `electron-updater`'s check against this project's own releases
> feed, gated on `app.isPackaged` and carrying no document content; and **any
> image a document itself points at with an `https:` URL** — the CSP keeps
> `img-src … https:` deliberately so remote images in markdown keep working
> (`docs/SECURITY-AUDIT.md`, SEC-09), and the resulting read-receipt exposure is
> recorded there rather than traded away. That request is the document's doing,
> not Markaloo's, and it is not a log upload.

What this item actually is: **`src/main.js` opens an append-only write stream to
`<userData>\debug.log` at module load and writes to it unconditionally** —
including in packaged builds, where the console half is suppressed
(`if (!app.isPackaged)`) but the file half is not. The work is therefore **local
data minimisation and disk hygiene**, and nothing to do with remote telemetry.

**What the file actually accumulates, and why it outlives the app** (evidence
gathered during review, all read from the tree):

- **It records filesystem paths and the full command line.** `log("Attempting to
  open file:", filePath)`, `log("Extracted file path:", filePath)`,
  `log("handleFileArgument called with argv:", argv)` and
  `log("Initial process.argv:", process.argv)` are all in `src/main.js`. Document
  paths are frequently sensitive on their own — they carry project names, client
  names and directory structure.
- **It records raw updater error text.** `autoUpdater.on("error", …)` calls
  `log("Auto-updater error (silent):", err.message)` — the message is written
  verbatim, unfiltered.
- **It survives uninstall.** `package.json` sets `nsis.deleteAppDataOnUninstall:
  false`, so removing Markaloo leaves `<userData>\debug.log` on disk indefinitely.
  That flag is otherwise deliberate — it is what preserves the user's tabs and
  settings across an upgrade — so the fix belongs in the logging, not in the
  uninstall behaviour.

**Realistic severity: Low-to-Medium**, for a single-user desktop install. It is a
*local* privacy and disk-hygiene issue: an unbounded, uninstall-surviving file
containing paths and argv, readable by anything else running as that user. It is
**not** a data-exfiltration issue and must not be written up as one — nothing
uploads it.

#### Release logging policy (the target state for this item)

**Scope narrowed by maintainer decision, 2026-09-02.** Because the diagnostic
file is being turned off by default in packaged builds, the *hardening* of that
file — rotation, size/count retention, sanitising and redaction — no longer has
to ship inside this release-blocking item. It moves to
`diagnostic-log-hardening` below. What remains here is deliberately minimal,
tested, and expected neutral-to-slightly-faster.

This is the policy the item must land, stated so it can be asserted against
rather than re-litigated:

1. **Packaged/release builds create no `debug.log` and write no diagnostic file
   by default.** Not an empty file, not a zero-byte placeholder — no file.
2. **Development builds may log to the console.** That is already the existing
   `!app.isPackaged` behaviour and is not the problem. Console-only stays the
   development default; nothing in this item adds a development file.
3. **Diagnostics are enabled only by an explicit, documented switch.** Name:
   **`MARKALOO_DIAGNOSTIC_LOG=1`**. This follows the repository's existing
   environment-variable convention — `Markaloo_devtools` and `MARKALOO_GOLDEN_COMMIT`
   are the precedents, alongside the unprefixed `PACKAGING_STRICT`. No collision
   exists in the tree today; confirm again at implementation time, and document
   it in `docs/BUILD.md` where the other switches live. With the switch set, the
   diagnostic file may be created — in its current unhardened form, which is the
   accepted tradeoff below.
4. **Disabled must mean the stream is never opened.** The `createWriteStream`
   call currently runs at module load, before anything has decided whether
   logging is wanted. Gate the *creation*, not just the writes — otherwise the
   default install still creates the file, which is exactly what point 1
   forbids.
5. **An existing stale packaged `debug.log` stops being a growing artefact.**
   Users who already ran an affected build have one on disk. On a default
   (opt-out) packaged start, Markaloo removes it, or at minimum never appends to it
   again. Leaving a file that keeps growing after the fix ships would defeat the
   item.
6. **No upload path is added, and none exists.** This item introduces no network
   call whatsoever.

**Explicitly out of scope here** — all of it owned by `diagnostic-log-hardening`:
rotation, maximum size, retained-file count and retention policy, redaction of
paths and `argv`, and the replacement of raw updater `err.message` with safe
structured fields.

**What deferring actually costs, stated plainly.** Making the file opt-in removes
it from the default install, which is where nearly all of the exposure was: no
file means nothing to accumulate, nothing to survive uninstall, nothing for
another process running as that user to read. That genuinely reduces urgency.
It does **not** make the risk disappear. When a user *does* set
`MARKALOO_DIAGNOSTIC_LOG=1`, the file they get is still the unhardened one — it
still records document paths and the full `argv`, it still writes updater
`err.message` verbatim (which can carry response metadata such as a status line,
a URL or header-derived text, depending on what `electron-updater` surfaces), and
it is still unbounded and still survives uninstall via
`nsis.deleteAppDataOnUninstall: false`. This is an **accepted tradeoff**, not a
resolved risk.

**Therefore, until `diagnostic-log-hardening` lands, the documentation must tell
users to enable diagnostics only temporarily** — turn it on to reproduce a
problem, turn it off afterwards, and delete the file. That sentence belongs in
`docs/BUILD.md` alongside the switch, and it is part of this item's completion
criteria.

**Completion criteria.** A packaged default run **creates no new diagnostic
file** and neither opens nor appends to `debug.log` (asserted, not assumed); an
assertion proves the write stream is not opened when logging is disabled; a
*pre-existing* packaged `debug.log` is either removed or provably left untouched
and unappended on a default start — the two permitted outcomes of point 5, and
the only sense in which a file may still be present after a default run;
`MARKALOO_DIAGNOSTIC_LOG=1` does create the diagnostic file; no upload path is
added; `docs/BUILD.md` documents the switch **and** the temporary-use guidance
above. Reverts pin each of those independently. Hardening assertions are
explicitly *not* required here — they belong to `diagnostic-log-hardening`.

### `diagnostic-log-hardening` — harden the opt-in diagnostic log · PENDING · DEFERRED

**Not a wave-2 release blocker.** Deferred out of `w2-privacy` by maintainer
decision on **2026-09-02** (see *Maintainer decisions on record*), on the
reasoning that once the file is off by default, hardening it is no longer on the
release path.
It is not BLOCKED — nothing technical prevents it — it is scheduled after the
milestone. It does depend on `w2-privacy` in the practical sense that the opt-in
switch has to exist before there is a gated file to harden.

This item owns everything `w2-privacy` no longer does:

1. **Rotation and bounds.** A maximum file size and a maximum retained file
   count, both fixed constants, oldest rotated out. An opt-in log that grows
   forever is the same defect behind a flag — it is merely no longer a *default*
   defect, which is why it can wait but cannot be dropped.
2. **Retention.** How long rotated files are kept, and what removes them. Both
   halves are in scope: a chosen **retention duration** (a fixed constant, not
   "until the disk fills"), and the **cleanup behaviour** that enforces it —
   what deletes an over-age file, and when it runs.
3. **Sanitising and redaction of what is already logged.** Document paths, the
   extracted file path, `argv` and `process.argv` are all written today
   (`src/main.js`). Decide per call site whether the value is needed at all,
   redacted, or reduced — a basename or a hash rather than a full path.
4. **Safe structured fields for the updater error path.** Replace
   `log("Auto-updater error (silent):", err.message)` with a deliberate,
   enumerated shape: an error class or `code`, an HTTP `status`, and at most the
   *host* — never a full URL with a query string, never headers, never a
   response body, never cookies.
5. **Documentation, tests and reverts for the opt-in path in detail** — what the
   log contains once hardened, what it deliberately omits, and revert records
   pinning each guarantee independently. The temporary-use warning added by
   `w2-privacy` is revisited here and relaxed only if the hardening earns it.

**Completion criteria.** With `MARKALOO_DIAGNOSTIC_LOG=1`: the log rotates at a
fixed size, retains a fixed count, and an assertion proves both; **a specific
retention duration is chosen and documented in `docs/BUILD.md` as a named
constant — not left implicit — and age-based cleanup is proven by two
assertions: an over-age rotated file *is* removed, and a within-age file is
*not*** — a cleanup that deletes everything passes a naive retention test while
destroying the diagnostics the flag exists to produce; an assertion proves no raw
updater `err.message` is persisted and that only the enumerated safe fields
appear; an assertion proves path/`argv` redaction; `docs/BUILD.md` documents the
hardened format; **each of those guarantees — size, count, the retention duration
and the age-based removal behaviour included — has its own revert record**,
proven individually rather than as a batch. No change to the packaged default,
which `w2-privacy` already settled.

### `w2-hygiene` — dead code and one file-extension policy · IMPLEMENTED / SOURCE-REVIEWED; integration pending

Remove handlers and code paths that nothing reaches, and consolidate the
file-extension policy into a single source of truth. Extension handling is
currently a *security* policy (SEC-12 routes local-file links through an
extension check applied to the `realpathSync`-resolved path) as well as a
file-association and open-dialog concern; more than one list of extensions is a
divergence waiting to happen.

**Completion criteria.** One extension policy, referenced everywhere it is
needed; every removal proven unreachable before deletion, not after; suites and
`--anchors` clean.

**2026-10-14 bounded implementation.** Main now imports the existing browser/Node
core's canonical Markdown/Mermaid groups for trusted drop and native-dialog
filters, and its existing `isMarkdownFile` predicate for CLI selection.
The ordinary and uppercase extension matrices are unchanged. Native dialogs
retain **All Files** and do not apply the drop/CLI allowlist to selected files.
`.ow` remains an explicit CLI/link-only legacy exception. The narrower
resolved-target link policy and the intentionally smaller OS associations
remain distinct; sharing a broader list would change their policies.
Main's unused `isMermaidFile` and `readMarkdownFile` import bindings were
removed only after the pre-edit identifier census found each solely in that
destructuring import. Their shared implementations remain available; no
possibly reachable handler or compatibility path was deleted.

Plain-Node packaging/source controls pass 407/407, including the actual CLI
function, native-dialog options and separate drop/link policy matrices. The
first new link-source assertion used the wrong local variable name; that failed
log is retained separately, and the corrected assertion follows actual
`realpathSync.native(logicalPath)` / `readTarget` classification. These are
source-level invariance controls for a refactor, not new native runtime or
mutation-sensitivity claims. No new proof campaign or app launch was run.
Private evidence is `.context-viewport-evidence/wave2-hygiene-r1/`.
The dry anchor audit resolves; it proves no runtime behavior. Fresh independent
GPT-6.1 Sol and GPT-6 Luna source reviews found no behavioral/test blockers.
Sol had no findings; Luna identified the stale pending-audit status, now
corrected. Neither reviewer launched tests or an app. No behavioral disagreement
or new performance, package, integration or release qualification is claimed.

**One current Wave-2 reconciliation.** The milestone preamble, not an item's
prefix or an old todo, defines release scope. The finite inventory is:

| Item | Current disposition |
|---|---|
| `w2-f22` | Original shutdown/clean-refresh implementation is present; explicitly user-deferred Save-alias/shutdown/ordinary hosted-CI campaigns stay P2, not passed. |
| `w2-sec08` | Production isolation/authority implementation is provisionally committed; responsiveness remains unqualified. R886 remains an open sensitivity-harness follow-up, with accepted same-guard native behavior coverage, not an established product defect or a completed proof. |
| `w2-privacy` | Implementation/proof closed; final integrated checks are not implied. |
| `w2-hygiene` | Bounded shared-group refactor and focused source review/anchor closure complete; integration pending. |
| `w2-upstream` | Classification complete with the narrow paragraph-wrapper disposition below; optional features remain deferred/rejected as recorded. |
| `w2-f03`, `w2-kbscroll` | Genuinely unimplemented backlog, explicitly **non-blocking** in the milestone preamble. Main still has unguarded ordinary IPC callbacks; the viewer still lacks keyboard-scroller focus/key handling. They are not silently marked done or added as new release blockers. |
| Remaining release gates | Actual no-visible-slowdown acceptance; final clean-tree ordinary suite/full proof inventory, regenerated-and-viewed wave-wide surfaces, final cleanup, final source-matched package/installed verification, coordinated integration and version/lock/tag/publication. None is supplied by this source-only unit. |

After this unit closes, no other unimplemented mandatory product unit is
identified within the canonical release dependency set. That is **not**
implementation-readiness or release acceptance: the verification/performance
and delivery gates above remain open, and the full historical proof register
is not complete. Other non-blocking/post-wave roadmap items are not absorbed.
`93150df8` remains the preserved provisional base. Its R3 package and all prior
performance samples retain their original identities; this changed `main.js`
is **not** the packaged/profiled R3 source. No replacement build was made.

**2026-10-14 bounded final-verification outcome**

- Shipping implementation remains `668d17f3`; this phase changes test actors,
  not production guards, preload capabilities or renderer flags.
- The document-session replay actor now uses an isolated fixed replay
  capability and an actual Main-frame nonce witness, not page Node/raw IPC.
  Its ordinary suite passes 68/68; R760 produces its exact replay-refusal
  failures and restores Main byte-for-byte.
- The theme popup probe now observes the actual native Main IPC delivery.
  It clicks the same real table control in all six states, preserves the
  payload/content checks, and restores the production listener. Theme passes
  398/398. R346 detects the runtime mode leak plus its structural violation;
  R359 detects missing content while its declared parser controls pass.
  Renderer restoration is byte-exact. Independent Sol/Luna reviews converge
  after correcting a duplicate test-local declaration.
- Source packaging 407/407, privacy 52/52, corpus 322/322, startup 11/11 and
  native browser 32/32 pass. The latest native reload selector is **33/34**:
  before-version/owner/source forwarding and refusal pass; preparing the
  after-version owner fails to paint. This is retained setup failure, not
  proof of a new product defect or a reason to relaunch R886.
- One private portable/NSIS 0.4.0 build matches current shipping sources.
  Strict actual-asar checks pass 407/407; all shipped source/assets/libs/font
  identities match. Private/test evidence roots are absent. Archive SHA-256:
  `0b456d97df3163b277d3992605fbe52721bcb500f42dea8be2c48e725bdf48c8`.
  Retained R3 stays `d3299fe015f1f8d16446c802157212a3846fd96205b1f35e56bb19a669660c2e`.
- Current unpacked smoke passes actual open, dirty edit, normal Save,
  correlated Reload, zoomed Mermaid, toolbar/menu, six scheme selections
  and full clipboard readback. It uses production Node-off/sandbox/preload.
  All captures were viewed; normal exit is 0 with no owned survivors.
  Normal Save waits for its natural edited preview first: it does **not**
  clear the retained historical rapid Save/Exit failure or measure latency.
- Zoomed capture shows the complete decision label; the answer extends below
  that viewport. At 100% both labels are visible. Menu and six-scheme views
  are scoped evidence, not full wave-wide visual certification.
- First fixture failures, the syntax-failed theme launch and private oracle
  scheduling failure remain separate. The latter adapter now finishes its
  synchronous archive census before starting the unchanged async suite;
  no assertion, expected outcome or deadline was weakened.
- Evidence: `.context-viewport-evidence/final-verification-20261014/`.
  Full ordinary-suite/full historical-proof completion, remaining wave-wide
  scenes, installed verification and coordinated integration/delivery are
  not claimed. P2 Save/shutdown/hosted-CI exceptions and R886 sensitivity
  remain as recorded. No-visible-slowdown still blocks merge/tag/publication.

**2026-10-14 corrected Save comparison: blocked, no release acceptance**

- A distinct authorized phase froze actual `f87aa779` versus `41389fe`
  shipping `668d17f3`, the original large-only pair order, two normal Save
  modes, 42 launches maximum and a fixed 60-minute ceiling.
- Only the existing benchmark and its static fixture changed. Explicit
  browser crypto, actual natural preview/history, separate ACK/store/view/
  layout endpoints and failure preservation received independent Sol/Luna
  feedback. Existing readiness and launch deadlines stayed unchanged.
- One reference launch completed normally with three Saves per mode;
  candidate execution never began. The supervisor then hit a Windows
  sharing exception while rewriting its private progress journal.
  Zero matched pairs; the exact remaining 41 jobs stay unexecuted.
- Preserve the reference's multi-second setup/Main-loop pause without
  assigning it to isolation or the environment. No comparative overhead
  conclusion, risk waiver, retry, extra profiler or replacement campaign.
- Evidence: `.context-viewport-evidence/corrected-large-save-comparison-r1/`.
  Native exit 0, source/runtime identity rechecked, no owned survivors.
- Shipping sources and both private package identities above are unchanged.
  All prior failed/partial evidence, P2 exceptions, R886 sensitivity and
  nonblocking F03/kbscroll dispositions remain. Delivery and publication
  remain held on actual no-visible-slowdown acceptance.

### `w2-upstream` — classify the outstanding upstream commits · CLASSIFIED; dispositions complete, integration pending

Markaloo is a hard fork, not a branch: upstream commits are taken as deliberate
individual cherry-picks, never merged wholesale
(`.github/copilot-instructions.md`, `docs/CUSTOMIZATIONS.md`). Sixteen upstream
commits are outstanding and unclassified — verified at `db7b960` with
`git rev-list --count HEAD..upstream/main`, which is how the number should be
re-checked rather than trusted from this file.

Policy for this item: **bug fixes and security fixes are taken autonomously**
after evaluation. **Feature additions are a decision gate** — the fork's stated
direction is *leaner and faster*, and two upstream features have already been
evaluated and declined on exactly that ground.

It is sequenced after `upstream-toolbar-overflow` because that item is itself an
upstream-derived fix in the same surface; classifying the backlog before it lands
would mean classifying against a moving target.

**Completion criteria.** All 16 commits classified as *taken*, *declined*, or
*escalated to the maintainer*, with the reason recorded per commit; everything
taken carries tests and a revert; `docs/CUSTOMIZATIONS.md` updated for anything
that changes the fork's divergence.

**2026-10-12 classification against immutable `4be4d31` and the retained
`upstream/main` ref.** The local cohort is the following commits; absence from
ancestry is not absence of a hard-fork adaptation. No wholesale merge, upstream
version adoption or new feature acceptance follows from this inventory.
The coordinator, using delegated lean-release scope management, deferred
standalone HTML export and persistent refresh-button blinking. This is a
coordinator decision, not a new user quotation; neither feature is implemented.

| Upstream commit | Disposition and evidence |
|---|---|
| `397a7a8` | Decline upstream README/identity/feature advertising; Folia maintains its own. |
| `03b5423` | Batch-error/popout adaptations taken in `67d04bf`; obsolete Mermaid-10 lifeline workaround declined. The completed `8e075ad` geometry fix is separate. |
| `a5f2b00` | Decline upstream-only version bump. |
| `6089305` | Offline libraries/fonts adapted by vendoring; CommonMark soft-break change declined in `774cdd8`; HTML export deferred; Mermaid paragraph-wrapper shape/spacing cleanup deferred after the narrow compatibility disposition below. |
| `550017f` | Decline upstream-only version bump; remaining manifest delta is line-ending churn. |
| `ef81474` | Dialog/drag-drop/splitter/view lookup adapted in `7088418`; fork save handling retained and non-note view-mode autosave superseded by `584ae4a` policy. |
| `80646de` | Zoom-correct scrolling adapted in `dee261b`; temporary diagnostics declined; blinking deferred; right-click-menu viewport fit adapted in this continuation (proof below). |
| `d64b166` | Decline upstream-only version bump. |
| `28d1cb4` | Decline tscircuit-specific label filtering, bundle and authoring material under the existing feature rejection. |
| `7e48d9f` | Decline upstream-local ignore-directory policy; no runtime fix. |
| `b0e991b` | Number-marker correction adapted in `fd12632`; keep Folia's wider numbered gutter and unchanged bullet indent. |
| `6b9c51a` | Decline the previously rejected tscircuit feature family/dependencies/associations. |
| `b439565` | Decline line-ending-only churn; every changed historical blob matches after EOL normalization. |
| `bc70edd` | Decline the height-cap change for rejected D2 support. |
| `f100ddf` | Toolbar overflow adapted in `4be4d31`; D2 remains declined. |
| `29d6060` | Parameterized HTML parsing adapted in `c713900`; per-block HTML zoom remains declined. |

Astra's read-only classification established no additional mandatory security
fix in this cohort. **Right-click overflow is IMPLEMENTED / PROVEN, unintegrated.**
The actual minimum viewport reproduced negative positioning; caps, narrow
wrapping, logical-size positioning, menu-owned scrolling and reopening now
preserve command access. Theme is 398/398
(`.context-viewport-evidence/final-r5.log`); genuine Node-free/CommonJS loader
is 27/27 (`context-menu-nodefree-loader-r1-20261012.log`). Before/after captures
were viewed by the owner and integration stream. Fresh Sol/Luna reviews agree
on no blockers. R749-R752 are individually exact PROVEN, with affected toolbar
R741/R742 retained in `adoption-context-exact-proofs-r2-20261012.log`; R752's
proof is in the first run. Initial guessed failure sets reported COLLATERAL,
not proof; the complete measured name inventories were pinned and reproven.
Only these named theme mutations, alongside R741/R742, accept the already
observed lone post-footer shutdown diagnostic; extra, duplicate, reordered and
fatal tails still fail. No shutdown fix or new release deferral is claimed.
Final proof review disagreement: Sol found unsupported `edits` fields that
silently omitted the compound parts of R748/R749/R750; Luna missed them. Thus
the earlier R749/R750 partial-mutation verdicts do not establish their claimed
complete rollbacks. Those records now use supported `also`; a narrow fail-loud
field-discrimination self-check prevents recurrence. Complete R750 is exact
PROVEN in `adoption-context-compound-proofs-r3-20261012.log`; complete R749's
full name inventory is exact PROVEN in
`adoption-context-compound-proofs-r4-20261012.log`. Partial and COLLATERAL
histories are retained, not promoted. Final anchor audit also resolves the
compound parts (`adoption-context-final-anchors-20261012.log`).
**2026-10-14 paragraph-wrapper disposition.** The actual upstream diff changes
both Mermaid placeholder restorations from replacing the bare token to
replacing either `<p>token</p>` or the token. Markaloo already has the secure shared
nonce/function-replacer implementation, with explicit `unwrapParagraph=false`
at both Mermaid call sites and `true` at both raw-HTML iframe sites.
Upstream's Mermaid-only adaptation would change the empty-paragraph/spacing
and top-level patch input shape; it is not the zoomed-label clipping fix.
`test-render-security.js` separately records that the HTML parser already moves
`pre` out of paragraphs, and does not claim its Mermaid-parent observation
proves the flag or spacing. No required current spacing/patch failure was
established in the retained evidence. Therefore defer this compatibility/cosmetic
change rather than speculate or reopen completed Mermaid geometry work.
This is a complete classification, not implementation of the upstream change.

### `w2-kbscroll` — keyboard scrolling of the document · PENDING

Keyboard scrolling in the document pane does not work. This is a plain
correctness bug in the reading experience — for a document viewer, "the arrow
keys and Page Down do nothing" is a first-minute defect.

**Completion criteria.** The standard keys scroll the viewer; the fix does not
re-break the arrow-key file navigation that F23 established (arrow keys must not
be swallowed when there is nowhere to navigate); assertion + revert.

### `w2-release` — ship wave 2 · BLOCKED

The milestone exit: documentation, the complete suite, version bump, tag, and
release. The current version is whatever `package.json` declares — read it there;
it is not restated here, because a version literal in a planning document is the
one number guaranteed to go stale.

**Blocked on:** `w2-f22`, `w2-hygiene`, `w2-privacy`, `w2-sec08`, `w2-upstream`,
and — corrected 2026-09-03 — `fullrun`, `shots`, `final-cleanup`; and on
`w2-ci`, `w2-docs`, `w2-f23`, `w2-f25`, which are **already done**.

**Release traps, both already paid for once** (`.github/copilot-instructions.md`):

- **Tag pushes do not trigger the release workflow on this fork.** `git push
  origin vX.Y.Z` succeeds, prints a new-tag line, and starts nothing. Dispatch on
  the tag ref: `gh workflow run release.yml --ref vX.Y.Z`. Dispatching on `main`
  builds everything and publishes nothing.
- **Bump `package-lock.json` with `package.json`.** The workflow runs `npm ci`,
  which fails when they disagree.

**Completion criteria.** Full `npm test` green from a clean tree; `PACKAGING_STRICT=1
npm run test:packaging` green; docs current; version and lockfile bumped
together; tag dispatched on the tag ref; artifacts verified by looking at the
installed app, not by capturing a screenshot of it.

---

## C. Mermaid

Three items in the same surface. The first two are **correctness** items from the
F43 / N18 work; the third is a **performance** question in the same code. They
are listed separately because they fail differently and can be proven separately.

### `mermaid-cold-cache-source` — reused SVG must not become "source" · PENDING

After a cache eviction, previously rendered SVG markup can be mistaken for the
diagram's Mermaid source. The recent hardening removed fallback source
reconstruction and made these paths fail closed (commit `db7b960`); this item is
the remaining cold-cache case.

**Completion criteria.** With the cache cold, an edit either reaches the true
source or fails closed with a visible reason — never silently edits rendered SVG;
assertions on both the full and light render paths; revert.

### `mermaid-block-identity` — renderer-owned identity for edit/delete · PENDING

Introduce renderer-owned `WeakMap` identities for Mermaid blocks so an edit or a
delete acts on the block the user actually pointed at. Identity currently rests
on positional or markup-derived matching, which is exactly the assumption F43
showed a hostile or merely unlucky document can break.

**Completion criteria.** Edit and delete are proven to act on the intended block
with duplicate and near-duplicate diagrams present in one document; a decoy
cannot capture a real block on either render path; revert.

### `perf-mermaid-sweep` — remove a duplicate DOM traversal · PENDING

There is a redundant second traversal of the Mermaid DOM. **Measure its cost
before removing it** — a traversal that is free is not worth the churn, and this
repository's rule is that the measurement decides.

**Completion criteria.** The measurement is recorded in `docs/PERF-AUDIT.md`
whichever way it goes; if removed, the class census and node counts are unmoved
and the saving is stated as a measured number.

---

## D. Performance and UI correctness

### `reading-location-perf` - capture and navigation cost - PENDING / DEFERRED

- Measure actual capture, restore and navigation cost on normal and large
  documents through the existing paths.
- Check whether repeated whole-document verification can be avoided without
  weakening source, owner and currentness checks.
- User-deferred work; no measurements or new budget are claimed. Existing
  performance acceptance gates stay unchanged.

### `ctime-byte-witness` — restore content-aware disk-change detection · PENDING · DEFERRED

**Not a wave-2 release blocker.** The 2026-10-01 maintainer decision accepts
ignoring ctime-only disk-version changes for now: on Windows an unchanged
file's `ctimeMs` can move after selection, falsely refusing Save and
re-selection. Unlike identity, size or mtime, ctime is metadata, not proof
that document bytes changed.

**Accepted limitation, not an eliminated risk:** a separate writer can
replace bytes with different content of the same length and restore the
previous `mtimeMs` while retaining the same file identity. With ctime
ignored, the version tuple alone cannot detect that change, and an
unsaved local edit may overwrite it. Normal external edits that move
mtime or size, and changes of file identity, must still fail closed.
Do not describe the current policy as protecting against deliberate
restored-mtime edits.

**Future scope.** Bind a trusted raw-byte witness to the original disk
read or adoption, carry it into main's owner baseline, and use it
across watcher notification, tab re-selection and the final Save
write boundary. Preserve deletion and path-identity guards, prove
same-size changed bytes with restored mtime are refused, and measure
the read/hash cost against the predeclared performance gates. This
is scheduled **after `w2-release`**, not blocked on it.

**Completion criteria.** Genuine ctime-only, byte-identical changes
remain usable; equal-size changed bytes with restored mtime cannot
overwrite external content; denied/unknown attestations fail closed;
the targeted tests have individual break-code/restore-code proofs;
startup, selection and Save costs are measured and accepted.

### `table-breakout-perf` — the single largest remaining render cost · PENDING

`applyTableBreakout()` is the dominant phase on wide documents. Measured in
`bench/BASELINE.md`: with `marked` linear, it is **2,595–2,686 ms of the `wide`
profile's 3,439 ms render at 1 MB — about 76%** — and it is the phase sitting
closest to the harness's nonlinear bound on most runs.

Two earlier figures from the same file, neither interchangeable with the `wide`
number above. The gutted-versus-intact experiment was run on the **`tables`**
profile at 256 KB and measured **372 ms → 0 ms** with every output oracle silent
— and that 372 ms is the cost of the pass's **no-op path**, because every table
the corpus generated at the time fitted inside the reading column, so the pass
measured its containers, decided nothing needed widening, and returned. (That
column is **860 px measured**, not the 900 px the stylesheet names; the
difference is padding.) Separately, the pass was **79%** of a 1 MB render before
the layout-thrash fix — `bench/BASELINE.md` does **not** name a profile for that
one, and the `wide` profile did not yet exist when it was taken, so read it as a
table-profile figure and re-derive it rather than quoting it at `wide`.

That last detail is why this item also carries a testing obligation: **no oracle
over rendered output can cover a pass that produces no output.** The corpus now
has a `wide` profile precisely so this pass is exercised; any optimisation must
keep it exercised.

**Completion criteria.** A measured reduction in the breakout phase on the `wide`
profile at 256 KB / 512 KB / 1 MB, reported with the harness's own numbers; the
class census and `.table-breakout` counts unchanged; `bench/BASELINE.md` updated
with the method as well as the result.

### `upstream-toolbar-overflow` — menus must not escape a narrow window · REVIEWED / PROVEN; integration pending

Menus extend outside the window at narrow widths. The fix must handle overflow
**without clipping nested flyouts** — the naive `overflow: hidden` fix trades one
visible defect for a worse, less obvious one.

**Completion criteria.** At the narrowest supported window width, no menu escapes
the window and every nested flyout is fully reachable; verified by *looking* at
the screenshots, not by capturing them.

**2026-10-12 isolated implementation closeout.** Both wide menu classes have a
viewport cap without changing their frozen minimum-width declarations or
clipping nested flyouts. Compact File/View/Theme panels flow inside one bounded,
scrollable root; labels wrap at the actual OS minimum instead of adding an
implicit minimum window size. The runtime fixture measures settled native and
renderer dimensions separately: DPR 1.25 produced 701 versus 702 height, not a
missing compact-state update. No timeout increase or forced body class was used.
Measured boundary is 780 wide / 778 compact and minimum viewport 100 by 342.
Final theme run is 374/374 (`files/toolbar-compact-runtime-r5-20261012.log`).
Wide File, minimum Theme/File and returned-wide Theme screenshots were opened
and inspected by both owner and integration writer. Fresh Sol/Luna implementation
reviews and the parent proof-integration reviews have no remaining blockers.
R741 and R742 are exact PROVEN in
`toolbar-compact-exact-proofs-r2-20261012.log` and
`toolbar-compact-exact-proofs-r3-20261012.log`; reverted sources were restored.
Their only accepted post-footer line is the existing theme-suite shutdown
diagnostic, narrowly scoped to those mutants with bad-tail controls. It does not
clear the user-deferred hosted shutdown issue. Failed earlier runs remain intact.
This completes the toolbar source/proof dependency for upstream classification
in this feature branch; it is not a claim of main integration or publication.

### `perf-node-count` — fewer Prism token spans on very large code blocks · PENDING · GATE

Evaluate reducing the number of DOM nodes Prism emits for very large code
blocks. Prism was deliberately left eager and is not the startup problem — it is
**96 KB** against Mermaid's 3.2 MB, and a fresh bundle load/eval measures
**16.7 ms** (`docs/PERF-AUDIT.md`). The question here is *node count in the
rendered output*, not load cost.

**Gate — the threshold only.** The simplification threshold — the size at which a
code block stops being fully tokenised — is a maintainer decision, because it
trades syntax fidelity for speed on exactly the documents where the user is most
likely to be reading code. **The measurement and the evaluation are autonomous**;
only picking the threshold stops. There is no contradiction with the completion
criterion below: the bench *derives* the candidate value, and the maintainer
accepts the trade or declines it. See *Decision gates*.

**Completion criteria.** The threshold is derived from the bench, not chosen by
taste (the repository's rule for fitted constants); the node-count reduction and
the render-time effect are both measured; the fidelity loss above the threshold
is described in the docs and visible in a screenshot.

### `rv4-nth` — remaining theme/render review findings · PENDING

The unresolved tail of the RV4 theme/render review round. These are individually
small; they are kept as one item because they came from one review and share its
context.

**Completion criteria.** Every finding in the round is closed as fixed, declined
with a reason, or promoted to its own ID here. None left unaddressed.

### `n16-insert-anchor` — insertion position must match the source · PENDING · GATE

Insertions can land at a badly mismatched source/DOM position — the DOM location
the user pointed at and the source offset the text is written to disagree.

**Gate:** scope and design. Mapping DOM position back to source offset can be
done narrowly (fix the specific mismatching call sites) or generally (a real
position map maintained across renders). The general version is a substantially
larger change to the render pipeline. See *Decision gates*.

**Completion criteria.** Whatever scope is chosen, insertion position is asserted
against the *source* for the cases in scope, the out-of-scope cases are written
down, and a revert proves the mapping is load-bearing.

### `n2-user` — Ctrl+wheel zoom anchoring · PENDING · GATE

Decide whether `Ctrl`+wheel zoom should anchor around the **pointer** rather than
the pane centre. This is a preference question, not a defect: pointer-anchored
zoom is the common convention, and centre-anchored zoom is what the existing
zoom work — which deliberately holds the reader's place — currently gives.

**Gate:** the maintainer's call. No implementation until it is made.

---

## E. Delivery and verification

### `sign-provenance` — build provenance and signing · PENDING · partial GATE

Two separable pieces, deliberately split so the free one is not held hostage by
the paid one:

- **Free GitHub artifact attestations — autonomous.** Add build provenance
  attestations to the release workflow. No cost, no external decision; proceed.
- **Paid Azure Artifact Signing — GATE.** Actual code signing costs money and is
  the maintainer's decision. Until it is taken, builds remain unsigned.

**Do not read the build log as evidence here:** electron-builder logs `signing
with signtool.exe` whether or not a certificate exists
(`.github/copilot-instructions.md`). The builds are unsigned.

**2026-10-04 stream handoff.** The free-attestation workflow and its initial
oracles were committed on the separate provenance branch (`c571acab`); the
reviewed publication/upload-path checks and corrected verification guidance
followed as `6ab5466`. The branch-local revert IDs were R600-R610. Packaging
passed with the built-asar oracle explicitly skipped because that branch had
no current build; its publication/upload-path records each failed their
named assertion under its own revert, with required controls passing. Fresh
independent Sol/Terra/Luna reviews converged after the release asset and
updater-manifest omissions were corrected.

**Integration after F22.** The first cherry-pick conflicted with F22's
revert-harness and packaging-oracle blocks; Terra preserved both sets of
checks. The two provenance commits are now landed as `f245cb8` and
`6712089` in the integration checkout. Because F22 already owned the
branch-local record IDs, provenance uses **R663-R673** in the combined
inventory. A fail-closed duplicate-ID self-check now runs before every
harness mode, and its injected-duplicate negative control exits 2. The
combined anchor audit resolves
(`files/sec08-integrated-anchor-audit-20261005.log`) and packaging passes with
the remaining packaged-update-feed skip; neither result individually
reproves the renamed records. Fresh independent Sol/Terra/Luna
integration-seam reviews agreed
there is no new blocker in the merged ID guard, paired-edit restore or
publication assertions; none treated the renamed records as individually
proven. The first combined `--expects` run exited **2**
(`files/combined-provenance-live-name-20261005.log`): tabs returned
**477/478**, leaving that suite's names UNAUDITED, while the other
catalogues showed no orphan. A separate clean tabs run and the prior
complete F22 worktree suite both passed **478/478**; neither changes
the combined-audit verdict. The original harness did not retain the
failing assertion line, so Terra added bounded fail-closed diagnostics.
The targeted one-suite `--expects R543` with those
diagnostics also exited 2: its one tabs failure was **"a pre-install
updater error leaves the exact update commit active and its replaced
deadline stale"**, with `updateCommitHeld:false`
(`files/combined-tabs-audit-diagnostic-20261005.log`). A subsequent
direct tabs run exited **477/478** on a *different* updater assertion,
**"a missing paired updater quit expires fail-closed, retires only its
attempt, and replays the absorbed user close"**. Its recorded events
showed the replayed window-close request and then a real renderer
`unresponsive` event, which routed main through its fallback instead
of leaving the held request pending
(`files/integrated-tabs-update-commit-diagnosis-20261005.log`). These
are actual failed runs, not an approved fixture exception or evidence
that the product can discard edits. F22 product and tabs-test bytes
are unchanged by the provenance landing. The subsequent integrated
live-name audit is recorded above as healthy; a clean-tree suite
still remains pending. One
subsequent idle-machine, machine-exclusive direct tabs run on the
same combined tree passed **478/478**
(`files/combined-tabs-exclusive-diagnosis-20261005.log`). This
does not explain the distinct earlier updater-fixture failures,
replace the failed full `--expects` result, or authorize another
blind retry loop.

The integrated provenance records **R663-R673** were each executed in
one bounded targeted mutation run
(`files/combined-provenance-targeted-proofs-20261005.log`). Every
record reported **PROVEN** with its named failure and required controls,
and the run restored its touched files. A fresh independent
Sol/Terra/Luna review of the added bounded diagnostic also found no
blocker; it does not change an unusable baseline's exit or verdict.
The reviewed combined-ID guard and diagnostic were committed as
`7cc985a` on the integration branch. This does not complete the
separate full revert inventory or the published-artifact attestation
check.
This is **integrated but not complete**: verify an actual downloaded artifact
from an attestation-enabled published release when one exists. Do not cut a
release merely to manufacture that evidence; automatic pre-publication
verification is not a completion requirement. Paid signing still needs the
maintainer's decision.

**Completion criteria.** Attestations are produced by the release workflow and
verifiable against a published artifact; the packaging suite asserts the workflow
still emits them; the signing decision is recorded here either way.

### `readme-story` — rewrite the README around the fork's story · PENDING

Rewrite `README.md` around Markaloo's divergence from upstream, what was improved,
the measurements behind those claims, and where it is going. **Verify the
README's own claims before publishing them** — stated counts in this repository
have rotted every single time they were hand-maintained, which is why several of
them are now pinned by assertions in `test/test-packaging.js`.

**Two known inconsistencies to resolve while doing it**, both found by review of
this register and neither fixed here:

- `README.md` states in one place that the two network paths are the update check
  and document-authored `https:` images, and in another that *"Folia makes no
  network requests"*. Both cannot be true; the first is the accurate one.
- `docs/SECURITY-AUDIT.md`'s coverage note still says the only outbound activity
  is "the CDN/font loads in `index.html` (SEC-10) and `electron-updater`'s GitHub
  Releases check". That predates the SEC-10 fix — libraries are vendored and no
  CDN is contacted — and it omits SEC-09's deliberate `img-src https:`. The row in
  the same document's summary table (SEC-10 **FIXED**) is the current truth.
*(A third inconsistency — hardcoded harness counts of **458** records and **276**
`mustPass` entries in `.github/copilot-instructions.md`, against **487** and
**303** counted at `HEAD` on 2026-09-02 — was **resolved on 2026-09-03** by
removing the numbers from that file rather than refreshing them. The harness is
extended by almost every item in this register, so any hand-maintained count is
stale again within a wave. Counts are now stated to be dynamic and to be derived
from the harness itself — `--anchors`, `--expects`, or the counting method
already used against the file. Do not reintroduce a prose count anywhere,
including here.)*

**Completion criteria.** Every factual claim traced to a measurement or an
assertion; the two inconsistencies above resolved in their own files; any newly
stated count pinned by the packaging suite so it cannot rot silently; **and the
*Planned next* link to this register survives the rewrite** — it is one of the
two entry points that make this file discoverable (see the note at the top), so
a rewrite that drops it re-opens the gap that was closed on 2026-09-02.

### `test-infra` — harden qualification infrastructure · P0 LANDED · U1, U1-lean and U2 STOPPED · RESTARTED · nonblocking for `w2-release`

The 0.15 qualification churn came from test infrastructure, not the product
change under test. Whole-file source pins rejected unrelated diagnostic edits;
hand-staged guests lacked runtime assets and Git objects; stale renderer APIs
stopped benchmarks. Fail-fast chains hid independent failures, readiness and
teardown lacked consistent ownership and settlement witnesses, and benchmark
oracles and timing were interleaved. A proof/export overlap also let a temporary
mutant escape into an exported patch.

**Status (2026-12-08).** Restarted after 0.15.0 shipped from `main`
`1a4d9f011016ce24c75eb45fbaddd18f9fdf2219`; the stream branch was rebased onto
it. P0 LANDED: this registration and the manual I12 rule below. Nothing was
pushed; `main`, the release branch and `origin` are untouched. Every follow-on
unit stopped at its design gate, measured line budget, review cap or Sandbox
acceptance under the Stopping rule, and those stops stand.
**U1**, derived whole-file teardown pins in the revert harness (see the first
limitation below), stopped on its line budget. Its smaller successor
**U1-lean** stopped at Sandbox acceptance; see *U1-lean evidence* below.
The coordinator did not amend U1-lean's acceptance ruling and opened a
separate unit, **U2** (2026-12-08), which stopped at its design line budget;
see *U2 evidence* below. The coordinator then recorded R543 as a documented
limitation (see *Documented limitations*) instead of starting a successor or
amending the budget, and paused the stream.
The coordinator restarted it on 2026-12-08, after 0.15.0 was published. The
branch still descends from `1a4d9f01`; everything above it is this register,
so no further rebase was needed. A fresh inventory of the released tree
changed none of the stops. R543 stays a documented limitation; the restart
does not reopen it. The first unit selected is **U1-lean-Q**: requalify the
unchanged U1-lean candidate. The coordinator granted ruling D-1 on
2026-12-08, and substitutes R849 and R910 are frozen (see *U1-lean-Q
substitute freeze (2026-12-08)*). The Sandbox qualification ran, but
the final sign-off found a freeze gap and two missing receipts that cannot
be supplied after the run, so U1-lean-Q is BLOCKED and nothing landed (see
*U1-lean-Q qualification and sign-off block (2026-12-08)*). The coordinator
declined a waiver and opened the successor **U1-lean-Q2** under ruling (c).
U1-lean stays unlanded.
Neither is in [Counting](#counting), which the release integration owner
maintains; reconcile that snapshot when this branch integrates.

Units that tried to vouch for arbitrary existing state faced an open class of
failures. So did units that tried to verify by construction everything a guest
depends on: Git metadata, historical objects, the Node/Electron runtime,
builder caches and offline network. Each review round surfaced a new instance,
or the implementation outgrew its budget. Folding those checks into one unit
moved the size problem; it did not close the class.

A successor is admissible only as a new, smaller, closed-scope decision with a
measured line budget. No stopped unit is retried as-is. P6 stays deferred until
`w2-f22` is recorded closed, because it audits and edits the benchmark files F22
was changing; that entry belongs to its own owner.

**Subtasks** (steps within `test-infra`, not separate items):

| Subtask | What it covered | Outcome | Status |
|---|---|---|---|
| `P1.0`, `P1.0r`, `P1.0s` | Byte-trust and child-process capture security design | Each stopped on a new capture failure (stdout completeness, retained backing, launch envelope); child-process capture permanently descoped, preflight exit code advisory only | STOPPED |
| `P1.1a`, `P1.1a-r` | Receipt core | P1.1a: typed-array prototype/proxy spoofing after three code rounds; P1.1a-r: exemplar matrix missed changed key order, an `undefined` exit and a near-miss status | STOPPED |
| `P1.1b` | Atomic receipt publisher | Retired with the receipt core | RETIRED |
| `P1.2`, `P1.2r`, `P1.2s` | Git/index and historical-object preflight | Metadata authority stayed open: symlinked index, redirected HEAD ref, 8.3 names, stat-cache false clean | STOPPED |
| `P1.3a`, `P1.3b`, `P1.4a`, `P1.4b` | Native, builder-cache and composer preflight; qualifying regime | Folded into P2; stopped with it | RETIRED |
| `P3-a`, `P3` runner | Receipt record and fail-collecting runner | Both over measured line budgets before review; receipt/collector class closed | STOPPED |
| `P2` | Hermetic Windows Sandbox provisioning | Measured guest draft exceeded its STOP line while still incomplete | STOPPED |
| `P2b`, `P3b` | Proof-workspace isolation/export; independent mutant scan | Depend on P2; manual I12 stays in force | BLOCKED |
| `P3` dual-run, `P5`, `P5b`, `P7` | Runner qualification, native contracts, partitions, CI adoption | Depend on the P2/P3 chain | BLOCKED |
| `P4` | Fragment manifests replacing whole-file teardown pins | Extraction without lexical context gave false accepts and false rejects; a correct fix needs a JavaScript tokenizer | STOPPED |
| `P6` | Separate benchmark oracles from timing | Deferred until `w2-f22` is recorded closed; paired runner also depends on P2 | DEFERRED |
| `U1` | Derive the whole-file `main`/`suite` teardown pins inside `scripts/prove-table-fixes.js` from each record's mutated text; fragment pins and the consumer unchanged | Design cleared review; the integrated diff measured +162/−1 (163 changed lines) against a 150-line STOP | STOPPED |
| `U1-lean` | U1's 81-line production overlay plus a minimal self-check; `scripts/prove-table-fixes.js` only, +118/−1 | Host checks, I12 and three independent reviews passed; Sandbox R543 after-verdict was UNUSABLE, not healthy | STOPPED |
| `U2` | R543 measurability: find why the suite stops with a fatal once R543 un-holds the native close, and design the smallest test-fixture correction that keeps every production expectation and clean-run precondition; stacks on U1-lean for proof | Two design review rounds; the amended design's honest estimate was 119 changed lines (range 107–131) against a 110-line STOP, so the final round was not run and nothing was implemented | STOPPED |
| `U1-lean-Q` | Requalify the U1-lean candidate with zero new code. Ruling (a)'s R543 after-verdict cannot be met by any unit now that R543 is a documented limitation, so the coordinator's ruling D-1 (2026-12-08) replaces it with two derived-`main` substitute records, R849 and R910, frozen before any run. No derived-`main` record has yet reached a healthy Sandbox verdict | D-1 granted 2026-12-08; design final (three reviews clear); substitutes R849/R910 frozen before any Sandbox run. The one Sandbox run gave the expected verdicts, but final sign-off round 1 was blocking: the freeze gave failure counts, not the names Step 0 required, and two required receipts were never taken. Not landed; ruling (c) declined a waiver and opened `U1-lean-Q2` | BLOCKED |
| `U1-lean-Q2` | Requalify the same Q bytes and frozen pair under ruling (c): exact assertion names frozen before the run, a raw staged-file manifest, a pre-delete manifest and `*.mid-run-edit` scan of the negatives clone, exact I12 counts, and retained guest start/network evidence; fresh Sol/Luna/Sonnet reviews, max three rounds; exactly one new Sandbox qualification | Opened 2026-12-08. Design final: round 3 clear from all three reviewers. Before any code, an independent itemised estimate put the tooling at 1,173 added lines (low 780, high 1,716; 1,113 after gate-preserving sharing) against a 420-line STOP, so nothing was implemented, frozen or run. Coordinator ruling (B), 2026-12-08: the cap is not raised and the unit stays stopped permanently | STOPPED |
| `U3` | Patch final sentinel stall veto. On an otherwise clean `test:patch`, a non-empty stall list from the suite's last error sentinel becomes a named failure. The tables suite and an earlier patch checkpoint already reject stalls; the patch terminal checks hits only, and the register records a green tabs run that reported a stall. Test-only: `test/test-render-patch.js` and one new revert record in `scripts/prove-table-fixes.js`. No receipts, no new tooling, existing commands for qualification | Selected 2026-12-08 under ruling (B) from a fresh released-tree inventory. Astra design estimates 63 added lines (low 40, high 91) against a 120-line target and 150-line STOP. Three design review rounds. Round 3 (final) was blocking: Sol found that the owner-added whole-inventory proof makes the adopted I12 known-mutant scan (step 5) unsatisfiable, because some legacy `test:patch` records have an empty `to` or a `to` already present in clean source. Luna and Sonnet cleared with amendments, and all three judged the sentinel design sound. The latest estimate is about 109 lines (high 146–149). Nothing implemented or run; reported to the coordinator. The same step-5 defect affects any full or release proof cycle that includes those records, independent of U3 (unit `I12-S5`). Coordinator ruling 2026-12-08 (option 1): drop the whole-inventory proof; the qualification scope is exactly the new stall record plus R1329. Keep corrections C8–C12 and Sonnet's round-3 amendments A2, and A3 limited to those two records. Exactly one fresh Sol pre-code re-estimate and review comes before implementation; STOP above 150 lines, on any blocker, or on any scope change. Residual: an existing `test:patch` record whose mutation stalls the restarted final sentinel would now also fail the new no-stalls check; U3 does not prove those records. Implemented by Sol on isolated branch `lostinsea-u3-stall-veto` with new revert record R1593. Final review round 1: Luna and Sonnet cleared; Sol blocked on a double read of a getter. The correction is candidate `4864399b7ad15e4deae4609c7aa514cd55ecd472` (tree `9a562495facbe5c332eadb2c877ec817b402b215`). Round 2: all three cleared with no findings, so there was no round 3. The final size is 142 added lines, over the 120 target and under the 150 STOP. One formal Windows Sandbox qualification ran on 2026-12-08: network off, with guest offline evidence retained. Its results: (1) bundle verify and connectivity `fsck` were clean. (2) Baseline `test:patch` at the parent `4600af07` passed; `1a4d9f01..4600af07` differs only in this file. (3) Pre-run and post-proof I12 were identical: patch SHA-256 `C31B9B87…1A18`, `git apply --index` on the parent gives write-tree `9a562495`, exactly the two files with candidate blobs, and the scan was clean. (4) Candidate `--anchors` resolved all. (5) Candidate `test:patch` gave 44/44 and 370/370, with the baseline names plus exactly the three new contract checks once each. (6) R1593 PROVEN, whose sole FAIL is the rejection check. (7) R1329 PROVEN, whose sole FAIL is the visible-error check. Its 367 total is intrinsic to the mutation, which replaces `verifyNotesEditorUndo`. (8) `test:patch` on the staged I12 bytes matched the candidate name-for-name. (9) `test:packaging` gave 548 passed, 0 failed, 2 SKIPPED (no dist build). (10) Original screenshots viewed: six are byte-identical to baseline, and the note-undo capture differs only by a toast and TOC-highlight frame. No `patch-error` capture appeared except R1329's expected one, and no stall was reported. Provisioning deviation: Electron was extracted with `tar.exe` from the checksum-verified cached zip, because the extractor's native binding needs the VC++ runtime the Sandbox lacks. Host evidence is in `D:\Devs\Marakaloo\u3\evidence\formal` (manifest SHA-256 `066F9BF9…2A32`). Coordinator approved local landing on 2026-12-08. Both candidate commits were cherry-picked, in order, onto this integration branch as `0fc3a9bd` and `d46a086c`. Code blobs are identical to the candidate's, and the landed tree differs from `9a562495` only in this file. Host `--anchors` and `test:packaging` (548 passed, 0 failed, 2 SKIPPED) passed on the landed tree. `main`, release and origin are unchanged, and nothing was pushed. `I12-S5` and R543 remain open, documented limitations | LANDED (local) |
| `I12-S5` | Legacy-wide I12 step 5 defect. Some proved records cannot pass the known-mutant scan on clean bytes: R526's `to` is already present at its locus in `src/renderer.js`, R1562's `to` is empty, and R417 has both. R515's decoded `to` equals its own unescaped catalogue text in `scripts/prove-table-fixes.js`, so step 5 always finds it (found 2026-12-08 by U7 design v1). So a full or release proof cycle that includes them cannot satisfy step 5 as written | Found 2026-12-08 by U3 round-3 review. Separate unit, not started: no waiver and no broad legacy scan has been approved. Until a unit changes step 5, a cycle that proves these records must report the step-5 result for them as not satisfiable rather than passing it | OPEN |
| `U4` | Reload-dialog navigation-consent attribution. At the single navigation-consent site in `test/test-reload-dialog.js` (about lines 571–578), the old page's approval is credited as refused by navigation when `accepted === false`. Main returns that refusal whether or not it has bound the replacement page, so the check cannot tell navigation cancellation from an unbound Main. Test-only: that one site plus one revert record in `scripts/prove-table-fixes.js`. The other handshake is out of scope | Opened 2026-12-08, after U3 landed locally at `45ac33e9` with code unchanged from candidate `4864399b`; `I12-S5` and R543 remain open. Coordinator ruling: design-only estimation first, by a fresh Astra, as an itemised low/expected/high count of added lines, each scaled by U3's drift (142 actual ÷ 63 expected). STOP with a register note, and no implementation or reviews, if the calibrated expected count exceeds 120 or the calibrated high exceeds 150. Within bounds: design, then fresh Sol/Luna/Sonnet reviews, at most three rounds, on one isolated branch. No push, `main` or release. **Gate result, 2026-12-08: STOP.** Fresh Astra estimate of added lines, low/expected/high: raw 46/68/91; calibrated 104/154/206. Both limits are exceeded (expected > 120, high > 150). The largest item is telling a retained consent apart from one that navigation deleted. Main refuses a stale envelope before reading the consent map (`src/main.js` 9000–9006), and the map itself is private (`src/main.js` 658). So a test-only change has no read-only witness that navigation removed the consent. The only test-only route is a state-changing transaction, which expiry or abandonment could imitate. What Main does expose is the bound page: `__shutdown.state()` returns `rendererGeneration` and `rendererPageSession` (`src/main.js` 15520–15522). Not started, as ruled: no implementation, no reviews, no qualification, and no branch created. R1594 was never allocated. Neither handshake was changed. This is a test-coverage limitation, not a diagnosed product race. A narrower, binding-only unit would fit at calibrated 66/93/122. It would prove only that the refusal was observed after Main bound the new page, not that the consent was deleted, so it would not close U4. It has not been designed. **Coordinator ruling, 2026-12-08:** close U4 as a documented limitation (see *Navigation refusal attribution* below). Do not design the binding-only surrogate: it would not prove consent deletion, and it would give partial assurance. Design record: session `files/u4/design.md` | CLOSED (documented limitation) |
| `U5` | Empty generated notices must not turn packaging green. `test/test-packaging.js` 6460–6471 credits `the notices generator runs` when `regenerated !== null`, then guards every notices content check behind `if (regenerated)`. A generator that returns `""` or `undefined` therefore passes the run check and skips the freshness, dependency-coverage, vendored-library and licence-text checks. Those skips are never registered, so even strict packaging stays green. The planned fix is test-only, in `test/test-packaging.js`: require a primitive string, and fail a new named check, `generated notices contain text for the packaging checks`, on a zero-length result, with an explicit NOT RUN detail. One revert record is added to `scripts/prove-table-fixes.js`: it makes the real generator return `""` after a successful collection (`scripts/generate-notices.js` 830). R133 is the compatibility proof: a generator whose output is not empty but is wrong | Opened 2026-12-08, after U4 closed. Fresh Astra inventory of the current tree (`873295dc`): of the candidates checked, only this one fits the gate. `I12-S5` limited to R1562 would also fit (calibrated 50/75/102) but was deferred as lower value. All three `I12-S5` records together come to 82/127/172. The tables pre-Main dialog guard comes to 154/230/323. Coordinator approved design reviews only. R1: Sol BLOCKED (thrown-value diagnostic could itself throw or push NOT RUN off the FAIL line); Luna and Sonnet CLEAR; corrections C1–C5 gave v2. R2: Sol BLOCKED (a multiline thrown message emits continuation lines that PF counts as FAIL records, which in memory turned R131 WRONG-GUARD into PROVEN); Luna and Sonnet CLEAR (Sonnet judged the continuation lines harmless; Sol's demonstration governs); corrections D1–D3 gave v3, escaping CR/LF so the diagnostic is one FAIL line. R3 FINAL on `design.v3.md` (SHA-256 D88AA41A…578E): Sol, Luna and Sonnet all CLEAR, no blocking findings; all three agreed with Sol's R2 finding. Final estimate of added lines, low/expected/high: raw 38/38/41; calibrated (×142/63) 86/86/93, within both limits (independently confirmed by all three). Proposed revert record `R1594` exists only in the design. Nothing is implemented or qualified and no implementation branch exists. `test:packaging` is Node-only and has no screenshots; the revert proofs will run in an isolated Windows Sandbox. Session `files/u5/`: `selection.md`, `design.v3.md`, `corrections-r1.md`, `corrections-r2.md`, briefs, and receipts `review-r3-sol.md` F6879A2D…1A90, `review-r3-luna.md` 66B38D2D…B33A, `review-r3-sonnet.md` 9B87DBA3…9B38. **Coordinator authorization, 2026-12-08:** one Sol-high isolated implementation cycle touching exactly `test/test-packaging.js` and `scripts/prove-table-fixes.js` (R1594), CRLF-clean, budget target ≤120 with STOP above 150; then exactly one formal Sandbox qualification per design steps 1–6 (baseline and candidate `test:packaging`, `--anchors`, R1594 and R133 each in its own isolated clone, I12 before and after). Qualification base B = `991169ea3b0801879030af69e796f396229dae0e` (differs from `473df49b` only in this file). No further review rounds; any implementation discrepancy is a STOP. Report COMMIT-READY or the exact blocker; no landing or push. **Implementation and qualification, 2026-12-08:** Sol (high) implemented in isolated branch `lostinsea-u5-notices-guard`: candidate `4d2dc48b83459134d1bc7380a539c008070604db`, tree `8c16fc931ba067434e2a77229068eebb7a422776`, parent B. The diff against B is exactly the two authorized files (`scripts/prove-table-fixes.js` +14/-1, `test/test-packaging.js` +24/-2), CRLF-clean; 38 added lines, calibrated 86 (target ≤120). Host: anchors resolve; `test:packaging` 549 passed, 0 failed, 2 SKIPPED (B: 548/0/2). One formal Windows Sandbox run with network off (no adapter; DNS and TCP refused), offline toolchain hash-matched to U3's, each check in its own fresh clone from a verified bundle: (1) baseline B `test:packaging` exit 0, 548/0/2, new name absent, run before any candidate checkout; (2) pre-run I12: quiescent, staged B plus exported commit patch (SHA-256 `D66C9046…82EA`) whose write-tree equals the candidate tree, exact paths and blobs, scanner clean with decoded R1594/R133 needles exact, no tree or added-run hits, positive and real-locus controls live, no `*.mid-run-edit`; (3) candidate `--anchors` resolve, R1594 and R133 included; `test:packaging` exit 0, 549/0/2, name sequence equal to baseline plus the new name once, immediately after the generator check, freshness still running, skips unchanged; (4) R1594 PROVEN with exactly one failure, `generated notices contain text for the packaging checks  -> guarded packaging checks NOT RUN: build() returned a zero-length string`, no unlisted or mustPass marks, clone then quiescent and clean with `scripts/generate-notices.js` back at HEAD blob `7eaae454…`; (5) R133 PROVEN with exactly its three existing failures (notices not stale, dompurify elected text, dompurify rejected limb), the election-naming and generator checks not failed, no unlisted marks, restore verified; (6) post-run I12 identical to pre-run and clean; final `test:packaging` on the staged bytes exit 0, 549/0/2, name sequence identical to the clean candidate. No Electron, dist, asar, screenshot or performance claim: the suite is Node-only. Deviations: (a) the implementation brief was corrected after Sol's literal-grep stop (the register's R1594 prose is not an ID collision; B's highest ID was R1593); (b) design step 1 put the baseline before implementation, but implementation came first by coordinator order and the baseline ran first in the guest on a pinned B clone; (c) Electron provisioning omitted as unnecessary for packaging; (d) U3's generic `env.ps1` reused at its pinned hash; (e) guest helper scripts are environment-only, not repository tooling. Host evidence `D:\Devs\Marakaloo\u5\evidence\formal` (guest and host manifests identical, SHA-256 `7BCB71AB…F0BF`); stage manifest `7C89DC47…D508`. Not landed, not pushed; `main`, release and origin unchanged. `I12-S5` and R543 remain open, documented limitations. **Landing, 2026-12-08:** the coordinator approved local landing. The candidate was cherry-picked onto this integration branch as `c4a2193a93bd1983effb7d5d4bafe834acb670ba` (tree `b0aec792cce0da6e04c8bd1b9a75f9f9132bd85a`). Its two blobs equal the candidate's (`652fcf0c…` and `e994526a…`), its patch-id equals the candidate's, its binary patch is byte-identical to the qualified one (`D66C9046…82EA`), and the landed tree differs from `8c16fc93` only in this file. Host I12 scan of the landed tree is clean. Host `--anchors` resolve, R1594 and R133 included, and `test:packaging` gives 549 passed, 0 failed, 2 SKIPPED, with a name sequence identical to the formal candidate run. Landing evidence is in `D:\Devs\Marakaloo\u5\evidence\landing` (manifest SHA-256 `606752F8…FB8D`). Nothing was pushed; `main`, release and origin are unchanged | LANDED (local) |
| `U6` | Truncated NOTICE attribution must not pass packaging. `test/test-packaging.js` 7653–7665 writes a two-line NOTICE (`Example Corp` / `Derived from X.`) but only checks that the collector result includes `Example Corp`, so a shipping collector (`scripts/generate-notices.js` 291–298, rendered at 808–819) that returns only the first line passes. The downstream package walk (7752–7768) uses the same reader and searches only its first 120 characters, the committed notices carry no attribution block, and no FAIL or SKIP is emitted. Candidate fix, test-only: add `the NOTICE collector preserves the complete multiline attribution`, comparing against the independently authored body, with a one-line escaped diagnostic and a NOT RUN detail on invalid setup. One revert record, proposed unallocated `R1595`: the real collector truncates to its first line (`scripts/generate-notices.js` 295). Its decoded `to` is absent from the clean tracked tree. R1594 is the compatibility proof, since it owns the existing detector as a mustPass | Opened 2026-12-08 after U5 landed. Fresh Astra read-only inventory of `f4a48817`. Raw estimate, low/expected/high: 24/31/43. Calibrated (×142/63): 55/70/97, within both limits. U5 calibration point: selection raw expected 27, actual 38. Deferred contenders: unreadable NOTICE walk credited clean (64/91/127); rendered NOTICE body loss (66/93/127, a different boundary); `I12-S5` R1562 singleton (50/75/102, needs explicit reopening). Excluded: the README version table (R497 I12 conflict), plus U4, R543, the tables pre-Main guard and the visual snapshot (R216). The integration owner verified the anchor is unique, the `to` is absent and R1594 owns the detector name. No whole-file pin covers either file. Session `files/u6/selection.md` (SHA-256 `8344CDF7…FBEF`). Design cleared 2026-12-08 on base `ab33eb92`. Astra v1 (a probe rewrite, calibrated 118/118/127) was rejected for leaving no correction headroom. v2 (insertion after the detector) was blocked because the unchanged detector throws on `{text:42}`, `{}` or a BigInt/circular miss before any named verdict. v3 inserts the comparison between `const miss` and the existing detector: insertion-only in the suite, plus one PF record and the ordered inventory edit `R1594,R1593,` to `R1595,R1594,R1593,`. Raw 26/26/30, calibrated 59/59/68. Round 1, fresh Sol/Luna/Sonnet: all CLEAR with no blocking findings and identical independent estimates. Non-blocking, not adopted: PF compares assertion names, so the exact R1595 detail is enforced by qualification step 4 rather than the record; a throwing getter or Proxy stays loud through the suite exception handler, a documented limit. Session `files/u6/design.v3.md` (SHA-256 `44792117…CDF1`) and `files/u6/review-r1-*.md`. Implementation authorized 2026-12-08 by the coordinator: base B `a8adc4f4`, exactly `test/test-packaging.js` plus the PF R1595 record and inventory edit, CRLF-clean, STOP above 150 calibrated. One Sol-high isolated cycle, then one offline Windows Sandbox qualification following design steps 1–6: baseline and candidate packaging, anchors, I12 before and after, R1595, R1594 and R133 each in a separate fresh clone, and a final staged-bytes run. No landing, push, main, release or origin without later explicit approval. **Implementation and qualification, 2026-12-08:** Sol (high) implemented on isolated branch `lostinsea-u6-notice-body`: candidate `f5f93de6034960d92e5cb1f1d7925cd719f4816d`, tree `b759d23099ec3e9b5cdd89404a4e357af4cb6ee5`, parent B `a8adc4f4`. The diff is exactly the two authorized files (`test/test-packaging.js` +13/−0, `scripts/prove-table-fixes.js` +13/−1), CRLF-clean and byte-identical to the design oracle: 26 added lines, calibrated 59 (target ≤120). Blobs: suite `3524d5a7…`, PF `37cac227…`; `scripts/generate-notices.js` unchanged at `7eaae454…`. Host: anchors resolve; `test:packaging` 550 passed, 0 failed, 2 SKIPPED. One formal Windows Sandbox run with network off (adapters not present, loopback only, DNS and TCP refused), offline toolchain hash-pinned, and the 23-file stage manifest (SHA-256 `F275E801…2D2C`) matched in the guest as a set. Each check ran in its own fresh clone from a verified bundle: (1) baseline B `test:packaging` exit 0, 549/0/2, new name absent; (2) pre-run I12: quiescent; staged B plus the exported commit patch (SHA-256 `138D1D68…38DF`) gives a write-tree equal to the candidate tree, with exact paths, status and blobs; CRLF clean; scanner clean with positive and real-locus controls live; no `*.mid-run-edit`; (3) candidate `--anchors` resolve, R1595, R1594 and R133 once each; `test:packaging` exit 0, 550/0/2, name sequence equal to the baseline plus the new name once, immediately before the existing detector, skips unchanged; (4) R1595 PROVEN with exactly one failure, the new check, with detail `expected "Example Corp\nDerived from X.", got "Example Corp"`; both mustPass green, no unlisted marks; the clone was then quiescent and clean, with the generator back at its HEAD blob and SHA-256; (5) R1594 PROVEN with exactly its one existing failure (`generated notices contain text for the packaging checks`, NOT RUN detail), and R133 PROVEN with exactly its three existing failures (notices not stale, dompurify elected text, dompurify rejected limb), each in its own clone with restore verified; (6) post-run I12 identical to pre-run (same patch SHA-256) and clean; final `test:packaging` on the staged bytes exit 0, 550/0/2, name sequence identical to the clean candidate; final guest state quiescent with no `*.mid-run-edit`. The suite is Node-only: no Electron, dist, asar, screenshot or performance claim. Deviations: (a) by coordinator order, implementation preceded the baseline; the guest baseline still ran first, on a fresh B clone; (b) the host baseline ran at `7f837043`, a docs-only diff from B; (c) the guest helper scripts are environment-only and were rewritten: a host dry run found PS 5.1 inheriting PS 7's module path, so file hashing uses .NET SHA-256 instead of `Get-FileHash`; (d) U3's `env.ps1` was reused at its pinned hash; (e) "549/0" in the authorization is read as baseline 549 and candidate 550 (one new assertion); (f) before the run, host checker controls found and fixed one vacuous control in scratch tooling; (g) the first baseline setup was an operator error: `-Job` was given without a path, so no command ran (exit 1 in 0.1 s). The failed log is retained, the clone was verified untouched (clean status, HEAD at B, nothing running), and setup reran under a new log name. No test was rerun. Host evidence is in `D:\Devs\Marakaloo\u6\evidence\formal` (guest and host manifests identical, 70 files, SHA-256 `5EA10A50…8F4B`); host checkers independently re-verified all three proofs and all four name comparisons. COMMIT-READY: not landed, not pushed; `main`, release and origin unchanged. `I12-S5` and R543 remain open, documented limitations. **Landing, 2026-12-08:** the coordinator approved local landing onto this branch only. The candidate was cherry-picked as `7d5b671db9e60e821bb26c2fea40ce80f781fc6e` (tree `fa9adf8b900216ca1f86e5c0c7a87bb0f041e73c`). It changes exactly the two files, and its blobs equal the candidate's (`37cac227…` and `3524d5a7…`). Its patch-id equals the candidate's, its binary patch is byte-identical to the qualified one (`138D1D68…38DF`), and the landed tree differs from `b759d230` only in this file. Blobs are LF-normalized like the base's, and the working-tree copies have no bare LF. A first landing check wrongly demanded CRLF inside the blobs; it is kept as `landing-attempt1-wrong-criterion`, and the code was not touched. Host I12 scan of the landed tree is clean: needles decode exactly, there are no tree or patch hits, the controls are live, and each anchor is unique. Host `--anchors` resolve, R1595, R1594 and R133 included. `test:packaging` gives 550 passed, 0 failed, 2 SKIPPED, with a name sequence identical to the formal candidate run. All seven qualification deviations above stand as recorded. Landing evidence is in `D:\Devs\Marakaloo\u6\evidence\landing` (manifest SHA-256 `361D2772…083C`). Nothing was pushed; `main`, release and origin are unchanged. `I12-S5` and R543 remain open, documented limitations | LANDED (local) |
| `U7` | A NOTICE attribution must not lose its body when rendered. The notices renderer (`scripts/generate-notices.js` 808–820) writes the label, the opening fence, the body (819) and the closing fence separately, so a renderer that kept only the first body line would still emit a plausible labelled block. The synthetic render fixture in `test/test-packaging.js` (7365–7386) supplies no `noticeText`, so its assertions (7387–7413) never reach line 819. U6 covers the collector's return value only, and the committed notices carry no attribution block, so the freshness comparison cannot catch this either. Candidate fix, test-only: give the existing fixture a NOTICE file name and an authored two-line body. Then add `the notices renderer preserves the complete multiline attribution`, an exact full-body comparison of the single rendered block, with a named NOT RUN on invalid setup. The existing conjunctive-entry assertions are kept. One revert record, proposed unallocated `R1596`: the renderer emits only the first body line (`scripts/generate-notices.js` 819). Its decoded `to` is absent from the clean tracked tree. Compatibility re-proof is the minimal set the design justifies, starting with R1595, R1594 and R133. Out of scope: `src/`, CI, tooling and package changes | Opened 2026-12-08 after U6 landed. Fresh Astra read-only inventory of `fbf29df1`. Raw estimate, low/expected/high: 23/30/42. Calibrated (×142/63): 52/68/95, within both limits. U6 calibration point: selection raw expected 31, actual 26. Deferred: the unreadable NOTICE walk credited clean (64/91/127; it needs walk-completion evidence). `I12-S5` stays stopped until the coordinator reopens it. The integration owner verified: the anchor is unique, the `to` is absent, `R1596` is unallocated, both mustPass names exist verbatim, and the fixture has no `noticeText`. No whole-file pin covers either file. Session `files/u7/selection.md` (SHA-256 `937CB63A…A4AB`). Coordinator 2026-12-08: approved for Astra design and fresh Sol, Luna and Sonnet reviews only, at most three rounds. Implementation and Sandbox qualification wait for a separate coordinator go. Nothing is pushed; `main`, release and origin are unchanged. Design v1 (fresh Astra, 2026-12-08) was STOP: its compatibility criterion, every generator-mutating record, included R515, whose decoded `to` already occurs in clean catalogue text, so I12 step 5 could not be satisfied. An in-memory probe showed R515 leaves the NOTICE block byte-identical and the U7 predicate passing in both runs. Design v2 (fresh Astra, targeted correction) uses the authorized R1595/R1594/R133 set, excludes R515 with that evidence and files it under `I12-S5`; calibrated estimate 93/93/102. Session `files/u7/design.md` (SHA-256 `15CEB15A…942C`) and `design.v2.md` (`AF71DDC3…83EE`). Coordinator strategy revision, 2026-12-08: redesign and feature work wait for milestone `RM`, so U7 is parked at design v2 with no reviews started. Coordinator 2026-12-09, after REH-1: the user confirms U7 and further redesign work were not authorized after the rehearsal. U7 is therefore not started. It has no branch, no worktree, no review round, no code and no landing, and no further design, review or implementation is to be done. Design v2 and its selection evidence stay preserved in session `files/u7`. The U5 and U6 local lands and their evidence are unchanged. Nothing is pushed; `main`, release and origin are unchanged | NOT STARTED; PAUSED (not authorized after REH-1; design v2 preserved, no reviews) |
| `RM` | Release-reliability minimum. Closed scope taken from the proven churn causes: (1) I12 export isolation as one tracked checker with a differential step 5 (M1); (2) a tracked Windows Sandbox staging recipe and checklist for locked dependencies, vendor libraries, fonts, Git history, Electron and builder caches (M2a, M2b); (3) diagnostic-edit-safe teardown pins: drop the whole-file `suite`/`main` keys, keep the fragment pins and add an explicit `--update` (M3); (4) a fail-collecting runner over the existing `npm test` steps with a per-step JSON receipt, its exit code authoritative (M4). `npm test`, CI, thresholds and `src/` unchanged; receipts are diagnostic only | Coordinator 2026-12-08: no feature parallelism until RM lands and passes a release rehearsal from a fresh guest in which one feature change is qualified with no ad hoc repair. Proposed serial order M0, M1, M2a, M3, M4, M2b, rehearsal; each unit at most one AI-day; estimate 31.5 active AI-hours (low 20.5, high 45). Plan: session `files/minimum/plan.md` (SHA-256 `CB8E887D…6E5A`). Approved by the user 2026-12-08: the order above; M3's fragment-boundary scope; U7 stays parked; the rehearsal feature is the user's next real feature; each unit auto-lands locally only after exactly green gates with zero deviations; at most one AI-day per unit, concurrent Sol/Luna/Sonnet reviews capped at two rounds, targeted checks first, cached guest reuse, self-tests outside `npm test` and CI. M1 design cleared 2026-12-08 after two review rounds: Astra v3 (session `files/m1/design.v3.md`, SHA-256 `20322B5B…455A`) plus owner addendum D1-D5 (`files/m1/design.v3-owner-addendum.md`, SHA-256 `F87EB444…D324`). Review narrowed M1 to the step-5 checker only: staging steps 3-4 move to M2a, and step 5 became a known-mutant gate read from the candidate's objects, not a differential no-leak proof. Its residuals are named in the design. Sol's round-2 blocker (a clean target that already holds a wrap edit's replacement) was closed by Sol's own minimal correction: a recipe precondition, not a new rule. Estimate 349 expected / 446 high added lines, 6.9 active AI-hours; STOP above 475 lines or 8 hours. M1 candidate `42b587c9` (464 lines, branch `lostinsea-m1-i12-check`) took round-1 code review: Luna CLEAR, Sonnet CLEAR-WITH-AMENDMENTS, Sol BLOCKED. B1: a non-UTF-8 tree path and a distinct U+FFFD path decode to one key, so one can overwrite the reverted target and give a false CLEAN. B2: a linked-worktree stage passes the root check, and `write-tree` then writes into an object store outside the stage. The smallest honest correction measured 508 lines (B1 +17, B2 +24, A4 +3), so M1 hit its 475-line STOP. The coordinator granted one explicit cap exception: M1 may reach 510 lines, only for the verified B1, B2, A3 and A4 corrections. It allows no Sonnet extras, no scope growth and no other cleanup, and is followed by one final fresh Sol/Luna/Sonnet round and exactly one Sandbox qualification. Any remaining blocker, more than 510 lines or a scope change stops M1 and switches to M2a. The corrected candidate `f3c262d6` (508 lines, branch `lostinsea-m1-i12-check`) took that final round on 2026-12-09: Sonnet CLEAR, verifying B1, B2, A3 and A4 with mutants; Sol BLOCKED twice and Luna BLOCKED once. Sol: only the object-store root is resolved, so a junction on one fan-out directory such as `.git/objects/ab` still lets `write-tree` write outside the stage; and a recipe target with an NTFS stream suffix (`::$DATA`) names the same file as a tracked path but is classified `NOT_TRACKED`, a false CLEAN. Luna: the store-containment check lower-cases both paths, so in a case-sensitive Windows directory a sibling `Stage` store counts as inside `stage`. The owner confirmed all three by reading the code. Sonnet rated the fan-out junction a residual outside the threat model; that disagreement is left to the coordinator. Under the cap exception any remaining blocker stops M1, so M1 STOPPED unlanded. The formal Sandbox qualification was not run. The candidate, its branch and the re-frozen Sandbox kit (host dry run 37/37) are preserved. `I12-S5` stays OPEN under its current rule. Reopening M1 needs a new coordinator ruling on its threat model or its cap. Work switches to M2a. The coordinator accepted the M1 stop on 2026-12-09 and put four routes in scope for the M2a hermetic stage: NTFS streams, junctions on any path component, case-sensitive directories, and object-store containment checked before any Git write. A fresh Astra design (session `files/m2a/design.md`, SHA-256 `5211076D…53DC`) estimated the full M2a at 539 expected / 786 high added lines and 8.15 / 12.10 active AI-hours, against a bound of about 300 expected / 400 high; even its uncalibrated estimate (390 / 455) is over. M2a therefore STOPPED before design review. The design proposes a split, not fewer checks: M2a-S, the contained I12 stage builder for steps 3-4 with all four controls (265 / 390 lines, 4.95 / 7.40 hours), then a separately estimated M2a-P for host staging, guest provisioning, the checklist and the two-guest acceptance. M2a stays incomplete until both pass. A coordinator ruling is pending on that split, and on whether a fresh standalone repository filled by `git bundle unbundle` and a detached checkout counts as the "fresh clone at B" of I12 step 4. The coordinator ruled on 2026-12-09. First, the split is approved: only M2a-S starts now, with all four containment controls kept, no cap raise and no check deleted; M2a is complete only when the later M2a-P also passes. Second, a hand-built standalone repository counts as the fresh clone at B only if the stage is created empty before the containment walk, `.git` is created and walked with no reparse point, stream or alias, the bundle's SHA-256 is verified before `git bundle unbundle`, the detached checkout is of exactly B, and no checkout work happens before containment passes. That recipe must be documented, with negative controls for a premature `.git` and for a Git write before the walk passes. M2a-S design starts against 265 expected / 390 high lines, with three fresh concurrent Sol/Luna/Sonnet reviews (two-round cap) before any code and exactly one Sandbox qualification. Astra's M2a-S design (session `files/m2a-s/design.md`, SHA-256 `14C6B246…EE4B`) estimated 261 expected / 387 high added lines; the owner verified its frozen subject (B `4ef4d439` to C `c8a60236`, 18 no-renames changes, bundle SHA-256 `3A39BD66…8B8D` containing C). Round-1 design review on 2026-12-09 was unanimous BLOCKED on the estimate: Sol 465 / 700, Luna 295 / 439, Sonnet 632 / 889 (about 440 / 620 after a 30% terse-code discount). Sol and Sonnet found that the cuts which keep every check (drop `export`, collapse the claim fixtures, one path-parser table: about 120-180 lines) cannot close the gap. M2a-S therefore STOPPED before code under its design stop rule; no second round was spent re-estimating the same scope. The protocol itself held: host probes with MinGit 2.56.1 confirmed `git bundle unbundle` is the first Git write and that B to C reproduces tree `5f334aa8`. Findings to carry into any successor design: pin `core.fileMode=false`, because B tracks `scripts/post-upstream-merge.sh` as 100755 and the checkout is otherwise dirty; reject only a component exactly equal to `.git`, because `.gitattributes`, `.github/` and `.gitignore` are tracked; decode UTF-8 keeping a leading BOM; back the ordering witness with a ban on any second exec route and a filesystem-state witness; define the allowed `.git` shape after each writer; preflight elevation for the case-sensitivity fixture; and `stream-unobservable` has no real construction yet. Reviews: session `files/m2a-s/review-r1-{sol,luna,sonnet}.md`. The coordinator ruled on 2026-12-09 (option A): automated I12 containment is a documented limitation. There is no further M2a-S split and no cap raise. I12 steps 3-4 stay manual, in an owned disposable Sandbox guest, following the strict checklist added to the I12 interim procedure below. M1 evidence and every M2a-S finding stay preserved, and `I12-S5` stays OPEN. M2a-P starts now: host prerequisite staging, guest environment and prep; lock-keyed npm cache, Electron zip, vendor libraries and fonts, and Git history; the checklist receipt and smoke; and the offline toolchain inputs (Node, npm, MinGit). The electron-builder cache, `build-all` and strict packaging stay in M2b. Its bound is the RM's original M2a allocation, 300 expected / 400 high added lines, with a bottom-up per-function line table; STOP above that before review, or at runtime above 8 active hours or 500 added lines. It gets three concurrent design reviews (two-round cap) and exactly one guest qualification; the rehearsal's fresh guest supplies the second reproduction. After M2a-P: M3, M4, M2b. M2a-P stopped before review on its own estimate (2026-12-09). The bottom-up design costs the full scope at 864 expected / 1,317 high calibrated lines and 9.73 / 15.25 active hours. A lean variant still costs 740 / 1,125 lines and 8.62 / 13.54 hours. It keeps every checklist row, but adds negative controls only where a false PASS would get past the exit-code and smoke gate. The largest single item is the guest checklist script, at 175 / 271. A host-only transfer slice would cost 260 / 394, but it is not M2a-P acceptance. The calibration's U3 drift multiplier puts any guest checklist with real negative controls over the 400 high bound, so the gap is systemic rather than one oversized function. Nothing was implemented or run. The coordinator ruled C+D on 2026-12-09, with no bound raise. M2a-P continues as unit C: the host-transfer slice, sized at 260 expected / 394 high, plus a strict manual guest checklist in `docs/BUILD.md`. The checklist covers the exact `npm ci --offline`, the three smoke commands, the npm cache, vendor, fonts and history checks, offline networking, and no ad hoc edits. The guest checklist has no automated negative controls, which is recorded as a documented limitation; no self-proving guest framework is built. C gets its design, estimate and three concurrent reviews first. M3 and M4 then start as independent units, under the same speed rules, once the C documentation and integration plan clear. C stopped before review on its own estimate (2026-12-09): 572 expected / 878 high calibrated lines, 6.80 / 10.97 active hours. The five host scripts alone cost 243 / 368. The drafted manual guest checklist measures 218 physical lines, which calibrates to 318 / 492 in `docs/BUILD.md`. No check could be dropped or moved within the ruling. Nothing was implemented or run. Ruling, option 1 (2026-12-09): the full C landing is stopped, and C narrows to C1, which lands only the five host-staging scripts plus a five-line `docs/BUILD.md` pointer, within 300 / 400. The fully drafted manual checklist is kept unchanged as the authoritative manual runbook and is used verbatim for C1's single guest qualification and for the rehearsal. It is the session artifact `files/m2a-p/design-c.md`, lines 19-238, SHA-256 `05E0F1634DC649BFC8998846E0A8201E53F5F3EA414D1FCCE481D89556C2E5A4`, and the owner retains a byte-identical copy outside the session. Promoting it into `docs/BUILD.md` may be reconsidered later as a docs-only change, priced without the code multiplier. Because staging is now manual, the owner reads the rehearsal's "zero manual commands" as "the transcript equals the runbook exactly, with zero commands outside it". M3 and M4 designs start now in parallel; neither implements until its estimate and reviews clear. Executor ruling (2026-12-09): the agent runs the stock Windows Sandbox through Computer Use only, background-first, so the user does not execute it by hand. Typed console commands, clipboard text, a clipboard FILE copy of the stage directory (with its exact source and paste destination logged), one dedicated C1-owned host PS5.1 console and the C1 evidence Explorer window are allowed. Shared-folder or MCP transport, host filesystem injection, PowerShell in-host file bridges and unrelated host UI are forbidden. If focus or input is interrupted, the run stops and the receipt is kept. No credentials or secrets may be staged. C1 STOPPED at binding review (2026-12-09). The host kit plus pointer fits, at 126 / 256 / 387 calibrated lines and 5.55 / 8.74 projected active hours; the high figure exceeds 8. The pinned runbook's line 175, however, cannot run verbatim. It pipes `package-lock.json` into `ConvertFrom-Json` under the required Windows PowerShell 5.1, which rejects npm's empty root package key `""`. The owner reproduced this on WinPS 5.1.26100.10068 (`Argument,Microsoft.PowerShell.Commands.ConvertFromJsonCommand`; lock SHA-256 `7A6230A7...ED2B` unchanged). Lines 176-184 depend on it. The runbook's other JSON reads (lines 65, 160, 176, 177) are unaffected, and a one-line `JavaScriptSerializer` read returns Electron `43.4.1` on the same shell. A second question is still open: the guest evidence (`C:\w\ev`) must come back to the host by a reverse clipboard FILE copy. No C1 implementation, guest or qualification has happened; design SHA-256 `34C2C26E2BB37027F6F379BA06DD2391C674DA03CCE6C1B2933B0ED4F0F0701B`. Ruling, option 1 (2026-12-09): runbook v1 is corrected at line 175 only and re-pinned as v2, with v1 kept unchanged. v2 is the session artifact `files/m2a-p/design-c-v2.md`, SHA-256 `22E8D7446AF1330D04F92276478E92A8416B2643A63D9F34D9EC00193D96536D`, held with v1 and the one-line diff in an owner copy outside the session. The new line 175 reads the lock through `System.Web.Script.Serialization.JavaScriptSerializer` (`MaxJsonLength` set to `[int]::MaxValue`, matching what `ConvertFrom-Json` allows) and keeps `$lock`, `$v`, `$ep` and `$dist`. On WinPS 5.1.26100.10068 it returned the string `43.4.1`. Only the failure path differs: a missing lock key now throws, where v1 would set `$v` to null and stop later on the visible mismatch; both fail closed. The 8.74-hour high estimate is accepted for C1, but only within unchanged scope. The reverse clipboard FILE copy of the guest's `C:\w\ev` into a new owned host evidence directory is permitted, with its source, destination, byte count, hash and commands logged; no shared folders or other host bridge. The C1 design reopens against v2, then its reviews and its single qualification follow. M3 design STOPPED (estimate), 2026-12-09. Full scope is 42 / 79 / 121 calibrated added lines and 4.70 / 7.10 active hours, against 45 / 60 lines. The smallest lossless layout, sharing the comparison and footer paths, is 38 / 70 / 108 at 4.50 / 6.85 hours. Two reduced variants fit, but neither is full M3. Reduced A, at 16 / 34 / 53, drops the new persistent revert record that proves an in-fragment edit fails exactly its pin, and replaces it with a manual probe. R102 and R766 only keep the bindings file in step and do not prove that sensitivity. Reduced B, at 7 / 15 / 23, also drops `--update`. Design SHA-256 `B796374D2EEE3FC7F8DAD73D8F01252B0797FBB0A713D6B9E03049610CCD00CF`. M4 design STOPPED (estimate), 2026-12-09. Full scope is 165 / 355 / 549 calibrated lines and 6.70 / 10.97 active hours, against 220 / 290 lines and 8 hours. Most of the cost lies in safely telling a finished npm tree from one that left a descendant running after a timeout. The lossless option is two serial packages: A, ordinary collection, 87 / 185 / 285, and B, bounded termination plus the one joint qualification, 78 / 171 / 265, with 13.30 combined high hours. Two reduced options fit. R1, ordinary exits only, is 88 / 188 / 289 at 3.80 / 6.40 hours; a hung step stalls the run as `npm test` does today. R2, where a timeout always aborts, keeps a minimal receipt and is 81 / 182 / 281 at 4.30 / 7.15 hours. Design SHA-256 `AE6A3DF6DFC49C18903D4C6710CE98B93767D193C11187A50474D1E3B709F34B`. Neither unit has been implemented or reviewed. Rulings, 2026-12-09. M3 takes the lossless layout: its bound is now explicitly 70 / 108 expected / high calibrated lines, and it keeps the persistent revert proving that an in-fragment edit fails exactly its pin. M4 takes R1, ordinary exits only, at 188 / 289 lines and 3.8 / 6.4 hours. R1 writes a durable receipt after every step, with footer, output tails and metadata. It runs through every step that exits normally, failed or not, and has no timeout kill. If a step hangs, the operator discards the guest; the receipt still names the last running step exactly. The core receipt is neither split nor removed. For both units, an expected or high figure that crosses its bound during the estimate or the code stops the unit, with no cap waiver. Both now go through the three concurrent reviews, then the single Sandbox qualification. C1 design review round 1, 2026-12-09: Sol blocked, Luna clear, Sonnet clear with amendments. Every blocker concerned how the pinned runbook is driven, not a C1 script defect. Rulings, the same day. Each labelled long or polling block, and each displayed line joining several statements, is one pasted submission followed by one status line; a throw ends the block. Explorer is launched window-bound and given the address directly. Computer Use may take its brief foreground lease only on the owned Sandbox window and the owned C1 Explorer windows; any interruption or escalation stops the run and preserves its evidence, and the transport is never switched. One disposable probe guest, network off and holding no repository bytes, must report GO before the single qualification guest; it is never a qualification claim. If the probe projects the guest past 36 of its 45 minutes, a new runbook revision changes only that deadline, and the previous revision is kept with its exact delta and hash. Two documented limitations are accepted. First, the reverse copy does not guard the byte-completeness of the guest transcript or extra copied directories. Second, the font check guards exactly five regular files, not directories that carry the same names. An owner audit after the run compares the full evidence roster with a roster frozen before boot, and requires the copy record to match it in count and to be nonempty. C1 design revision 3 follows, then the final review round. M4 stopped at design review round 1, the same day. All three reviewers estimated its expected size above the 188-line bound, and two also put the high above 289. One reviewer built the design twice and measured the self-test at nearly twice its planned size. Under the standing ruling there is no cap waiver. Nothing was implemented, and the correctness findings are kept with the review receipts for any successor. Among them, a spawn error followed by close, or an empty package script, could make an unrun step look complete; and on Windows a receipt cannot be renamed over while another handle holds it open. The test command keeps its existing fail-fast chain, and the pinned runbook transcript remains the durable step record in qualification. How M4 is disposed of awaits a coordinator ruling. M3 design review round 1, the same day: Luna blocked, and Sol and Sonnet cleared with amendments. All three agree on the fix. A malformed or missing pin must be rejected as a setup failure before any comparison, in both modes, so that it cannot imitate the caller mutation and prove its revert vacuously. The invalid update and manifest inputs must also be shown to be refused without a byte changing. All three estimates stay within 70 / 108. M3 design revision 2 follows, then the final review round. Rulings, the same day. M4 is closed and not delivered. The minimum asked for per-suite receipts only where that is already simple. Every estimate exceeded the bound, and the remaining correctness issues, the process lifecycle and the Windows rename, need a larger unit than this one. The test command keeps its fail-fast chain, and the pinned runbook transcript remains the record of each step in qualification. The M3 fix is approved as stated. In both modes, before any comparison, the manifest must hold exactly the six keys, each a lowercase 64-hex digest. The invalid inputs are refused in a matrix kept outside the tracked suites, and nothing is written. M3 stays within 70 / 108 and goes to a fresh final review round. No new cap is set, and the receipt is not split. M3 then stopped before its final round. Revision 2 applied every approved correction without dropping a check, a witness or an exact proof. Re-estimated with the calibration formula, it came to 84 expected and 128 high against 70 / 108. The reviewers had counted raw lines, which the formula has to scale up, so their apparent fit did not carry over. Nothing was implemented, reviewed, run or landed, and the design is kept. The C1 count rule for the post-run audit is now explicit. The copy index must list exactly the indexed evidence files, and there must be at least one. The copied folder must hold those files plus the two envelope files and nothing else. A perfect run therefore shows two more entries than the index. Ruling, the same day. M3 is closed and not delivered, with no cap waiver and no reduced variant. The teardown pins stay whole-file, so a diagnostic edit to a pinned file still needs an explicit re-pin in the same commit; this is a documented limitation. The revision 2 design and its evidence are kept for any successor. The C1 count rule above is accepted, and the C1 final review continues. C1 final review round, the same day. Sol, Luna and Sonnet all cleared with amendments; no finding met a blocking rule, so there is no third round. The owner applied eight amendments in design revision 3.1, none of which adds a tracked line. The estimate stays 126 / 256 / 387 and the runbook is byte-unchanged. First, the one dummy capability guest now runs before any implementation spend, and it must also prove two sequential typed answers to pending prompts, a long typed line of shell punctuation and full-sized pasted blocks. Second, before the formal guest boots, the projected run plus the measured time for the remaining normal steps after the last long step must fit inside the selected deadline; otherwise it stops. The deadline is checked before every normal step, not only at the last long one; one reviewer read it otherwise, and the owner rejected that reading against the runbook text. Third, the approval record must show that the host build, the Sandbox client, the automation facility and the Sandbox settings are the same as when the dummy guest ran; any change stops and escalates. Each command on the failure branch is its own step with its own status. The owner checked the revision independently: every changed span matches its delta, the new probe text parses in Windows PowerShell 5.1, and a dry run on the host with stubbed prompts showed each control passing and each wrong input refused. That dry run is not a capability result. Next is the dummy guest; a no-go stops C1 before any code. Dummy guest, the same day: NO-GO, so C1 is STOPPED. The coordinator approved a new owned probe root; its parent did not yet exist, so the owner created it empty and checked that nothing on its path redirects. A read-only check showed no running Sandbox. The user approved the one discard of the probe guest before anything was launched. The design makes typing into a dedicated host console, in the background, a condition of going ahead. The automation facility refused to open that console: its built-in safety policy blocks actions on that application. The contract forbids retrying, escalating or switching route, and trying a different console host to get round a safety refusal would be a bypass, so none was tried. Nothing else happened: the probe root was never created, no guest booted, the clipboard was not used, no window was brought to the front and no files were moved, so there was nothing to discard and the discard approval was not used. Whether the facility would accept the Sandbox or Explorer windows was deliberately not probed: typing commands into a guest shell through the Sandbox window would do what the policy just blocked. No C1 code, host trials, deadline worksheet or formal guest; C1 is not delivered and nothing is landed or qualified. The receipt, the read-only check and the extracted probe text are kept outside the repository. Any other way to run C1 needs a new coordinator or user decision. Coordinator ruling, the same day: option A. C1 is CLOSED and not delivered: no retry, no escalation, no other console host and no change to the transport rules. The dummy-guest evidence and the C1 design stay preserved outside the repository. M2a therefore stays incomplete: M2a-S closed with a documented limitation, and M2a-P's host staging was not delivered, so no tracked staging script exists for M2b to extend. Next is M2b's design and estimate; it must not depend on the console action the automation refused. M2b design, the same day. Astra's first design fitted: 191 expected and 295 high calibrated lines, 4.75 and 7.75 active hours. In the first review round Sol blocked on two false-pass paths in reused U6 kit scripts, and the owner confirmed both: `start.ps1` reported a broken network probe as offline, and `setup.cmd` let `npm run vendor` hide a negative `npm ci` status. Luna cleared the design. Sonnet cleared it with amendments: strict result-row anchors, one environment rule that also denies the npm config aliases, exact lowercase checksum bytes, naming the rejected checksums alternative, and a descope order. Design v2 applied all eight owner corrections without dropping a control. With the corrected offline gate and exact-zero job gating, it forecasts 298 expected and 462 high calibrated lines, and 5.55 expected and 8.85 high active hours. Expected lines fit 300, but high lines exceed 400 and high hours exceed 8, and this also holds against Sol's independent view. M2b therefore STOPS at design: no implementation, warm or guest. The final review round was not spent on a design already over the bound, and no cap waiver is assumed. The design, corrections and review receipts are preserved outside the repository, and the coordinator decides what happens next. Coordinator ruling, the same day: option A. M2b is CLOSED and not delivered, with no cap raise and no rescope to a narrower offline proof. The design, corrections and review receipts stay preserved outside the repository. Staging and rehearsal limitation: neither M2a-P nor M2b delivered tracked staging, so no checked-in recipe stages the guest dependencies, the Electron and builder caches or an offline `build-all`. The acceptance rehearsal, which this plan made the gate for feature parallelism, therefore cannot run as defined. Guests stay hand-staged per unit (see *Hand-staged Sandbox guests*). `I12-S5` and R543 remain open | APPROVED; M1 STOPPED; M2a-S CLOSED (documented limitation); M2a-P C1 CLOSED (not delivered: dummy guest NO-GO); M2b CLOSED (not delivered: v2 NOT FIT); M3 CLOSED (not delivered); M4 CLOSED (not delivered); rehearsal BLOCKED (no tracked staging) |
| `U8` | An unreadable or empty NOTICE walk must not be credited clean. `test/test-packaging.js` 7752–7776 walks the real `node_modules` to find dependencies that ship a NOTICE file. Its `readdirSync` sits in `try { … } catch { continue; }` (7759–7764), so an enumeration failure at any directory, the root included, is skipped silently. The walk is also skipped when the notices file or `node_modules` is missing (7754). The check `no dependency ships a NOTICE file that the notices omit` (7778–7782) then passes on an empty result, with no evidence that the walk enumerated anything, and emits no FAIL or SKIP. That check is a mustPass of R1595, which must stay PROVEN. Candidate fix, test-only: walk completeness becomes part of the verdict, so an enumeration failure or an empty walk is a named failure with a `NOT RUN` detail, proven deterministically rather than by an environmental unreadable directory. One revert record, proposed unallocated `R1597` (`R1596` stays reserved for parked U7). Its decoded `to` must be absent from the clean tracked tree. Out of scope: `src/`, CI, tooling, package changes and receipts | Selected 2026-12-09 under the coordinator ruling that closed M2b: a genuinely small standalone unit from the released-tree inventory, only within the fixed bounds and without receipt-heavy tooling. The U7 inventory of `fbf29df1` is still current: nothing outside this register changed since. Excluded: U7 (parked), `I12-S5` (open, not reopened) and the tables pre-Main guard (154/230/323). Raw estimate, low/expected/high: 28/40/56. Calibrated (×142/63): 64/91/127, within 120/150. RM calibration: E 59, H 91. The integration owner verified the cited lines, that the check name is R1595's mustPass, that `R1597` is unallocated, and that no whole-file pin covers the suite. Session `files/u8/selection.md` (SHA-256 `80C10976…3FD3`). Next: a fresh Astra design with an itemised estimate. STOP if calibrated expected exceeds 120, high exceeds 150 or high active hours exceed 8. Then fresh Sol, Luna and Sonnet reviews, at most two rounds, and a coordinator ruling before any code. Design v1 (fresh Astra, 2026-12-09) is NOT FIT and STOPPED at design, with no reviews started. Itemised raw additions, low/expected/high: 69/75/82. Calibrated (×142/63): 156/170/185, over 120/150. RM calibration: E 110, H 170. Active hours 2.95/5.15/7.85. The selection estimate did not itemise the missing-prerequisite owner, the empty-walk discrimination, the bounded never-throwing diagnostics or the owned fixture that injects one failed listing through the same walk. A path-only variant (raw 65/71/78, calibrated 147/161/176) is also NOT FIT. Deleting the setup witnesses is not a cheaper equivalent. Session `files/u8/design.md` (SHA-256 `4DB8EC10…BF75`). No other inventory candidate is eligible (U7 parked, `I12-S5` not reopened, tables pre-Main guard over bound), so the redesign is paused per the 2026-12-09 ruling. The defect stays open: a missing or unreadable `node_modules` walk is still credited clean. Coordinator 2026-12-09 confirmed: the redesign stays PAUSED, the U8 bound is not raised and its requirements are not weakened. The current inventory has no fitting small unit, so work waits for a new explicit feature or redesign scope. The U5 and U6 local lands (`c4a2193`, `7d5b671`) and the U8 stop evidence are preserved. Nothing is pushed; `main`, release and origin are unchanged | STOPPED (design v1 NOT FIT); redesign PAUSED |
| `REH-1` | Integrated redesign rehearsal for 0.16.0. Per the coordinator's 2026-12-09 scope, this first integrated stack is only the redesign rehearsal: no version bump and no other feature. Local branch `lostinsea-rehearsal-0.16.0` starts at v0.15.0 `1a4d9f01` and is built in three steps. First, a fast-forward to `bb24481` (U3, U5, U6 and their register; U3 is needed because U5 and U6 depend on its R1593 record). Then a `cherry-pick -x` of the column-numbering feature `0dc38d9` as `caf3649`, and of its NBSP follow-up `d7aa6a12` as `60de345`. The tip is `60de345f…` and the tree `46ae4a4d…`; there were zero conflicts. The rehearsal ran hosted CI's gates and the feature's revert proofs against this stack in a Sandbox, and measured ad hoc repairs, setup time, receipts and failure localization | Host sanity checks (not qualifying) passed: `--anchors` resolve; `test:packaging` gives 551 passed, 0 failed, 2 SKIPPED; `test:corpus` 343/343; EOL clean; `package.json`, `package-lock.json` and `.nvmrc` unchanged. The Sandbox run was an offline Windows Sandbox, hand-staged outside the repository. A fail-collecting driver ran `ci.yml`'s own extracted `run:` bodies (`ci.yml` SHA-256 `7f77e0d0…2480`) in three fresh full-history clones. Attempt 1 was BLOCKED. A clean Sandbox has no `VCRUNTIME140.dll`, so Electron's `install.js` failed (setup exit 22) and every later step was recorded NOT RUN. The cause was found in the same guest. Attempt 2, with `vcruntime140.dll` staged, exited 0 at every step: (1) feature reverts R1593, R1594, R1595, TABLE-COLUMN-NUMBERING, PADDING and RAW-ADOPTION-WHITESPACE all proven; (2) native collection in 352.6 s, with table-cell, editor-scroll and mermaid exit codes all 0; (3) Edit mode position; (4) selected proofs, R1025 and R659 proven; (5) feature acceptance plus `npm test` in 1734.2 s, every suite footer at 0 failed; (6) `--anchors`; (7) the revert audit (`--expects`) in 2860.9 s, every expect and mustPass live, with the R135 asar oracles SKIPPED as in CI. Receipts are complete (every STARTED has its EXIT; BEGIN and END are present). Tracked trees were unchanged after each phase, and no process was left at any step boundary. Measured: 0 product, test or source edits, 0 conflict resolutions and 0 reruns to green. There was 1 provisioning repair (VCRUNTIME) and 1 guest-script ordering fix made before the run, over 2 guest attempts. Boot to driver start took about 1.4 min, each clone 7.5–8.5 s and each install 15.9–17.1 s. In Sandbox time, the test job's steps took 37.7 of their 45 min and `--expects` 47.7 of its 60 min, so features that grow `npm test` have little headroom. Not run: hosted CI (it needs a push, which is not authorised), `PACKAGING_STRICT=1` and full F22 (a separate blocker). The viewed screenshots show the numbered draft row (ranks 1, 2, 3) and the NBSP draft (rank 1). Verdict: feature work is safe to stack next on this branch. The stage is hand-built, so RM's tracked-staging rehearsal stays BLOCKED as recorded. Evidence is in `D:\Devs\Marakaloo\rehearsal-0.16.0\evidence` (attempt-2 summary SHA-256 `78694ED2…1BC9`). Nothing was pushed; `main`, release, origin and the version are unchanged | PASS (Sandbox, hand-staged); hosted CI NOT RUN |

**Documented limitations (in force until a landed unit replaces them).**

- **Whole-file teardown pins.** `test/teardown-question-current-bindings.json`
  keeps whole-file SHA-256 keys `suite` for `test/test-tab-refresh.js` and `main`
  for `src/main.js`. `test/test-teardown-question-source.js` checks them before
  its fragment checks. Any edit to either file, even a comment or diagnostic
  log line, fails `pinned suite` or `pinned main` until the keys are refreshed.
  Records such as R102 in `scripts/prove-table-fixes.js` substitute literal
  `main` digests (current and mutated Main) in `also` entries. An edit to
  `src/main.js` must refresh those literals in the same commit, then run
  `node scripts/prove-table-fixes.js --anchors`.
  The same pins also leave revert records unprovable. `test:tabs` runs
  `test:actor-contracts` first, and its last step is this consumer, so a record
  that mutates either file without such a literal fails `pinned main` or
  `pinned suite` before Electron starts. It
  is reported UNUSABLE and stops the batch; a no-argument run stops at R543.
  Found on 2026-12-07 with an `--anchors`-only probe. CI cannot see it: it runs
  only explicit records whose literals are current, `--anchors`, and the
  unmutated `--expects` audit. Until a derived-pin unit lands with Sandbox
  evidence, `fullrun` cannot complete as defined. Records that also change a
  pinned fragment stay UNUSABLE after such a unit, by design. Deriving the pin
  is not sufficient on its own: U1-lean showed R543 then reaches Electron and
  stops on a later fixture fatal, so `fullrun` also needs that record/fixture
  interaction resolved (see the next limitation).
- **R543 is not provable by revert (coordinator, 2026-12-08).** R543 deletes
  Main's `event.preventDefault()` for a window Close. On base the whole-file
  pin stops it before Electron starts. With derived pins (U1-lean) its
  shutdown assertions fail as intended, but the run then ends in a suite
  fatal, so the verdict is UNUSABLE rather than PROVEN. The clean `test:tabs`
  run still asserts the behaviour; only the revert proof is missing. U2's
  fixture correction exceeded its line budget, so this was recorded as a
  limitation instead. Do not cite R543 as PROVEN, and do not weaken the F22
  seed or the close assertions to make it pass. Reopen it only on new
  evidence, as a separately planned unit. A no-argument `fullrun` still
  stops at R543.
- **Navigation refusal attribution (coordinator, 2026-12-08).** With
  read-only observation, a navigation refusal cannot distinguish a retained
  consent from an unbound replacement page. In `test/test-reload-dialog.js`,
  "navigation cancels an open question and refuses its old page approval"
  credits `accepted === false` for the old page's approval after a reload.
  Main refuses a stale envelope before it reads its private consent map
  (`src/main.js` 658, 9000–9006). So the refusal is the same whether
  navigation deleted the consent, Main still holds it, or Main has not yet
  bound the replacement page. The clean suite still asserts the refusal; it
  does not prove the reason. U4 estimated a test-only fix as over budget, and
  a binding-only surrogate was rejected because it would give partial
  assurance. Do not cite that check as proof of consent deletion. Reopen only
  if a supported read-only Main surface for pending replacement consents
  exists, or the scope is explicitly changed.
- **Hand-staged Sandbox guests.** There is no checked-in provisioning path.
  A guest needs an `electron_config_cache` holding the locked Electron zip
  (see [BUILD.md](BUILD.md), *Building behind a restrictive network*, section 2,
  *The Electron binary*), because portable-Node `npm ci` otherwise produces no
  Electron binary; `npm run vendor`, because `libs/vendor/` and `fonts/` are
  gitignored outputs; and full Git history including
  `4bbde83aa92a1c1a360925b183308b477254667b` (`test/test-theme.js`
  `BASELINE_COMMIT`) and `790c1bc9267f4b794700a8eede506bb48e8be189`
  (`bench/clean-refresh/run.js` `BASELINE_REVISION`). Record Sandbox start and
  ready times by hand. Guest-ready time has no baseline yet.
  A clean Sandbox image also lacks `VCRUNTIME140.dll`. Electron 43's
  `install.js` extracts the zip through a native module that imports it, so an
  offline guest must stage it into `System32` before `install.js` runs, or
  setup fails (REH-1 attempt 1).
  Builder caches are hand-staged too (RM M2b closed undelivered, 2026-12-09).
  An offline guest `npm run build-all` needs electron-builder's 7-Zip and NSIS
  archives in its cache, and also a checksum source for the cached Electron zip,
  because the builder's downloader re-fetches `SHASUMS256.txt` even on a cache
  hit. No tracked recipe provides either, so `PACKAGING_STRICT=1` in a guest
  needs a hand-staged build. The reused U6 kit scripts, kept outside the
  repository, have two false-pass paths: `start.ps1` reports a network probe
  that throws as offline, and `setup.cmd` lets a negative `npm ci` status fall
  through to `npm run vendor`. Run `npm ci` and `npm run vendor` as separate
  steps, each required to exit exactly 0, and do not cite `start.ps1` alone as
  offline evidence.
- **No machine receipt; fail-collecting by batch.** Collect independent failures
  by running suites in separate per-suite batches. `npm test` and the tabs
  suite stop at their first failure. Record per-batch exit codes and footers
  by hand.
- **`bench:f22` launches the Electron binary directly.**
  `bench/run-f22-shutdown.js` constructs the path
  `node_modules/electron/dist/electron.exe` and spawns it, so
  `ELECTRON_OVERRIDE_DIST_PATH` does not affect it. Treat `npm run bench:f22`
  as a native Electron run: Sandbox only, never on the host. Any future host
  guard must refuse it explicitly rather than rely on the override variable.

**Invariants** (each needs a self-test and revert record). O5 is adopted:
P1.2/P1.3a/P1.3b return frozen, primitive-only records and do not depend on
P1.0 or the receipt core.

- **I1** Keep `npm test`, every existing `test:*` script, `bench`, `bench:f22`, `PACKAGING_STRICT=1 npm run test:packaging`, the `prove-table-fixes` CLI (including `--anchors`/`--expects`), `ci.yml` and `release.yml` unchanged in command and semantics until decision-gated adoption. `npm test` remains the release gate.
- **I2** Never upgrade a status: PASS requires exit 0, a consistent footer if emitted, and clean post-leaf isolation. FAIL, TIMED-OUT, UNAVAILABLE (exit 2), BLOCKED, NOT-RUN or SETUP-FAILED all fail the aggregate.
- **I3** Every planned leaf gets one terminal status; a runner crash leaves `complete:false` with the pending leaves listed.
- **I4** Preflight and bootstrap are read-only against the tree and fail closed, naming missing prerequisites without skipping or repairing them.
- **I5** Native leaves run only in `sandbox-guest` or `ci`; only those regimes can qualify, with no host override.
- **I6** Verify all staged artifacts against checked-in pins or lockfile integrity; guest offline, no credentials staged, and copy-out allowlisted.
- **I7** Pin only the intended source fragment, except established integrity/provenance freezes (Prism, Electron executable, corpus manifest, clean-refresh worker).
- **I8** Manifest updates require `--update --reason`, show fragment-local diffs and refuse CI; the check is Git-free.
- **I9** Teardown orders save results and ACKs → restore settled → `__shutdown.reset` → destroy windows → sweep → footer last → exit; name timeouts before the footer and report writer settlement as witnessed or not witnessed, never inferred.
- **I10** Attribute functional and performance verdicts separately; keep thresholds, gate statistics, sample counts and warm-up exclusion unchanged, and retain raw warm-ups marked `phase:"warmup"`.
- **I11** Infrastructure units never modify `src/**`, threshold constants or `bench/BASELINE.md` numbers; enforce per-phase diff allowlists.
- **I12** No proof mutant reaches an exported or qualifying tree: isolate proofs, require quiescence, export from commit objects and verify fresh staging, and independently scan for known mutants.

**Decision gates (coordinator relay, 2026-12-05).** The user delegated internal
design decisions to this stream. D1/D3/D4/D5/D7 have recorded dispositions:

- **D1:** for this stream, Astra designs; Sol (high) writes code and docs; Terra writes self-tests and fixtures; fresh Sol, Luna and Sonnet review, with a three-round cap.
- **D3:** decide any intra-script `&&` reclassification case by case in P3 and record why.
- **D4:** decide whether to partition tabs only after the P5b pilot meets assertion parity, runtime and injected-failure isolation criteria.
- **D5:** record real latent defects as separate product items and pause the affected suite migration; do not suppress the finding.
- **D7:** the user approved (i), proof isolation/export and independent scan with no harness change; (ii) harness-enforced workspace leasing and (iii) native mutant emission are deferred.
- **D2** is decided at P7 on dual-run evidence; **D6** is stop-and-report on a bench distribution shift, not authority to re-baseline.

**I12 interim procedure — ADOPTED, in force now for every proof cycle,
including releases.** Manual until P2b/P3b land. It adds to `fullrun`'s
clean-tree and no-review-diff preconditions and to
[Machine-level exclusivity](#machine-level-exclusivity): keep the exclusive
machine lock and never edit the proof tree during the run. The integration
worktree still owns the gate; only proof execution moves to a throwaway tree.

This is the only mutation-isolation mechanism while the stream is paused.

1. **Throwaway workspace only.** Run mutating proofs (full or explicit-ID `prove-table-fixes.js`, and any `mutate.js`) only in a throwaway detached worktree or clone at the exact candidate SHA, or in the Sandbox guest clone at that SHA. Never mutate an authoring or staging tree.
2. **Quiescence before export.** Use `Get-CimInstance Win32_Process` to confirm no harness, mutation-tool, npm, Node or Electron process whose executable or command line is under the proof workspace is alive, and no descendants of the proof root remain, even if the parent exited. If in doubt, wait; never export on timeout.
3. **Commit-object export.** Use only `git diff --binary --full-index <base> <candidate>`; never export from a worktree or index.
4. **Fresh staging and tree-OID check.** In a fresh clone at the exact base, apply that patch with `git apply --index`. The staged OID from `git write-tree` must equal `git rev-parse <candidate>^{tree}`, and the staged changed-file set relative to base must match the intended set exactly.
5. **Independent known-mutant scan.** Before qualification, separately from export, search the staged tree and the patch's added (`+`) lines for every proved record's `to` text from that cycle (LF-normalise text files), and check for any `*.mid-run-edit` file. Any hit blocks qualification; report the record ID or the rescue file.

**Steps 3-4 stay manual (coordinator ruling 2026-12-09).** Automated containment
(M2a-S) stopped over its bound, so nothing checks that the stage is free of
junctions on any path component, NTFS named streams, case-only siblings in
case-sensitive directories, or redirected Git stores. That is a documented
limitation; the mitigation is that steps 3-4 run only in an owned, disposable,
network-off Sandbox guest that is discarded afterwards. Strict checklist, each
item observed and logged, any miss stops qualification:

- the bundle's SHA-256 matches the host-frozen digest before it is used;
- the stage is a newly created empty directory, never a reused one;
- no `GIT_*` variable is set in the environment that runs Git;
- the stage's local config pins `core.fileMode=false` and `core.autocrlf=true`
  (frozen B tracks `scripts/post-upstream-merge.sh` as 100755, so without
  `fileMode=false` the checkout reads as dirty);
- `HEAD` is detached at exactly B, and `git diff --quiet` exits 0 before apply;
- the patch's SHA-256 matches the frozen value and is applied with
  `git apply --index`;
- `git write-tree` equals `<candidate>^{tree}`, and
  `git diff --cached --raw --no-renames --no-abbrev <base>` equals, byte for
  byte, the host-frozen `git diff --raw --no-renames --no-abbrev <base> <candidate>`;
- after apply, `git diff --quiet` still exits 0.

**U1-lean evidence (2026-12-07).** Candidate `69ace8cb77ce02f57bf63a497d8ea0d17c281165`
on the isolated branch `lostinsea-u1-lean-overlay`, parent `1501deeb`. It
changes `scripts/prove-table-fixes.js` only (+118/−1). It was not landed.
Raw logs are in `D:\Devs\Marakaloo\u1-lean-sandbox\evidence\`.

- **Coordinator rulings.** (a) A Sandbox-only exception for revert records:
  R543 must move from UNUSABLE on `pinned main` (base) to a healthy verdict
  (candidate); the R588 relative-path case runs; R102 and R655 run as
  controls; the self-check injects an exact fault while its controls survive;
  no fake or vacuous catalogue record. (b) I12 for U1: each proved record's
  authored `to` has zero hits in added lines, and its per-file staged count
  equals base; each U1-derived digest has zero hits anywhere; the raw-byte and
  mid-run-edit checks stay.
- **Review.** Round 1 found the EOL-flip self-check fixture vacuous; it was
  corrected. Round 2: fresh Sol, Luna and Sonnet reported no blocking findings.
- **I12: clean.** The staged tree OID equals the candidate tree, and the only
  changed file is the allowlisted one. Five authored `to` values have zero
  added-line hits and staged counts equal to base. The three derived digests
  have zero hits; there are no `*.mid-run-edit` files. A positive control flagged
  exactly its four planted mutants.
- **Sandbox (network off, guest clone at the candidate).** Every step left no
  file modified, no mid-run edit and a clean status. `--anchors` passed. R588
  is PROVEN via its derived suite digest, R102 via its declared literal, and
  R655 is PROVEN too. `test:packaging` reported 548 passed, 0 failed and 2
  SKIPPED (no dist build). The negatives were exact: the injected fault failed
  only `both-paths`, with no OK line; a stale R102 literal was SETUP-FAILED
  while R655 resolved; the control exited 0.
- **R543: not healthy.** On base it is UNUSABLE on `pinned main` before
  Electron starts. On the candidate the consumer accepted the derived Main
  digest, and R543's shutdown assertions failed as the record intends. Each
  run then ended in a harness fatal, so the verdict is still UNUSABLE. The two
  runs ended at different sites:
  - the ordinary-shutdown `AggregateError` in `test/test-tab-refresh.js`;
  - "F22 replacement page did not answer its own Close to seed the frozen
    fixture", which that suite throws when the native close is not prevented
    — exactly the guard R543 removes.

  The second run only recovered the transcript; the guest runner had dropped
  the first one. It was not an acceptance retry.
- **Disposition.** Ruling (a) is unmet, so U1-lean is STOPPED. The fatal
  predates U1; the whole-file pin hid it. Under D5 it is a separate item, not
  something to suppress. A successor needs a coordinator decision. One option
  is to qualify (a) with another derived-Main record. The other is a separate
  unit that makes R543 measurable without weakening the fixture's
  preconditions.

**U2 evidence (2026-12-08).** Design only: no repository code changed and
nothing ran natively. The design and the reviews are kept in the integration
owner's session files.

- **Root cause.** R543 removes Main's `event.preventDefault()` for a window
  Close, so the suite's synthetic `win.emit("close", guardEvent())` ends with
  `defaultPrevented:false`. A static reading of Electron 43.4.1 shows that its
  own `close` listener then arms a 5 s `unresponsive` watchdog. Whether that
  causes the ordinary-shutdown `AggregateError` is unknown, because the nested
  errors were lost. The F22 seed's `!cursorClose.prevented ||` short-circuit
  makes its throw fatal.
- **Design.** A window-scoped tail `close` listener marks fixture-held events,
  so Electron's watchdog sees them as prevented, while `.prevented` stays
  Main's own answer. The F22 seed fails closed, using synchronous request
  enrolment, a commit-only `send` hold, a `win.close` tripwire, exact
  retirement and one named check that R543 fails. One new revert record
  covers the containment.
- **Review.** Round 1: Sol blocked; Luna and Sonnet cleared with amendments.
  Round 2: Sol blocked on the seed's enrolment, because the snapshot was stale
  across an await and Main reissues a navigation-successor Close under a new
  ID; Sonnet independently flagged the same enrolment fragility. Luna cleared.
- **Stop.** The amended design's honest estimate was 119 changed lines (range
  107–131) against a target of 85 and a STOP of 110. Under the Stopping
  rule, U2 stopped before its final review round. No safety check was trimmed
  and the cap was not widened.
- **Effect.** R543 stays unmeasurable on the derived-pin path, U1-lean stays
  STOPPED, and `fullrun` stays blocked, so the first limitation above still
  applies. On 2026-12-08 the coordinator recorded R543 as a documented
  limitation (see *Documented limitations*). No successor was started and
  the budget was not amended. The design, the reviews and the U1-lean
  evidence are kept for any future reopening.

**U1-lean-Q substitute freeze (2026-12-08).** Committed before any Sandbox
invocation, setup and preflight included, as D-1 requires. This is a register
record, not a proof input: B and Q stay exactly as the design defines them.

- **Ruling D-1, GRANTED 2026-12-08 (verbatim).** "Amend ruling (a) for
  U1-lean-Q: replace the impossible R543 after-verdict with exactly two
  derived-Main substitute records selected and committed to the register
  before any Sandbox run. Each must be MAIN-owned, have no authored bindings
  also, reach the consumer, avoid close/quit/unresponsive/F22 seed paths, and
  preferably use different suite routes. Required proof: on exact base each is
  UNUSABLE/pinned-main; on exact candidate each is PROVEN healthy. No swapping
  after run. Keep R102/R588/R655 controls, fault injection, ruling (b), all I12
  checks unchanged. Complete Astra design, 3 reviews max3, cherry-pick/verify
  exact U1 bytes, host checks, one Sandbox qualification. Code budget remains
  zero added beyond candidate; any difference STOP. No push/main/release."
- **Design.** Astra's requalification design, SHA-256
  `e5515770e1f105a744e39608517a892dbc0b88565d56a196ccfb9640ba29d466`;
  design review round 2 clear from Sol, Luna and Sonnet.
- **Refs.** B = `549eb5bbf38506e8870387b19a65a519183590fb`;
  O = `69ace8cb77ce02f57bf63a497d8ea0d17c281165` (U1-lean, unchanged);
  Q = O cherry-picked once onto B. `scripts/prove-table-fixes.js` must stay
  byte-identical to O's (raw SHA-256
  `04d5e385e93ada087b1dd546e3c061612dc11f679910cbc3388796536aa2b88c`);
  any difference is STOP.
- **Frozen pair, in order: R849, then R910.** Both are `file: MAIN`, carry
  no authored bindings `also`, reach the teardown consumer, mutate outside
  the close/quit/`unresponsive`/F22-seed paths, and use different suite
  routes (`test:sec08-owned-read-core-evidence` and
  `test:sec08-browser-isolation-evidence`, both through `npm run test:tabs`).
- **R718 rule.** R718 is the only replacement, static-only and for R849
  only. Using it needs a new reviewed and approved freeze commit giving the
  reason, the revised pair and the expectations. There is no second
  alternate: if R910 is statically ineligible, STOP. Nothing is substituted
  after the first Sandbox invocation.
- **Digests** (SHA-256 of LF-normalised `src/main.js`):
  - base, the bindings `main` value:
    `a67033d55b705d3be967f34c0de748a03b54ba98fc3473bf2bb22a218df4e8cf`;
  - R849 mutated:
    `730ffaa2553aae421d6802d8111a2f2bf8a37a196573bc1035fa440354ab9e97`;
  - R910 mutated:
    `fa56cd7d48a8b4688be697662925a411fa9711fb85765d5b93fec973f48dc764`;
  - R718 mutated, **INACTIVE**:
    `e3cf07473469c274d551917433582dbf02426be39f9e9a90cdf86d574c87a2fe`.
- **Expected verdicts.** On B, each record exits 1 and is UNUSABLE at
  `pinned main`, with the same-run digest pair (its mutated digest above and
  the base digest). On Q, each exits 0 and is PROVEN: R849 fails exactly its
  2 `expect` assertions and R910 exactly its 4, every `mustPass` passes, and
  nothing else fails.
- **Attribution.** The harness prints only a short UNUSABLE tail, so both of
  these are required and neither replaces the other: the same-run digest
  pair, and a Node-only corroboration that runs the unchanged
  `test/test-teardown-question-source.js` against B's materialised Main
  projection (digest verified, disposable space) and retains
  `AssertionError [ERR_ASSERTION]: pinned main` with the identical pair. A
  missing, truncated or mismatched digest means STOP.
- **Main-reader inventory.** The earlier Main readers in
  `test:actor-contracts` (the default-save, security-actor, portable-update,
  installed-update, ordinary-shutdown-source and main-question-consumer
  contracts) extract no slice overlapping either mutation site, and neither
  authored `from` occurs in any test file. Any earlier-step failure on B
  other than `pinned main` means STOP.
- **R849 note.** The mutation itself avoids close and quit, but the
  unmodified leaf controls in its suite exercise tab close and an owned
  quit/freeze. R849 needs NTFS file-symlink capability.
- **R910 note.** Up to 8 s of absent-call waits; the 90 s watchdog is
  unchanged, and its expiry means STOP.
- **EPERM and substitution.** If the guest symlink preflight fails with
  EPERM, STOP. EPERM is never a reason to switch to R718, and nothing is
  substituted after any run.
- **Unchanged.** The R102, R588 and R655 controls, fault injection, ruling
  (b) and every I12 check. R543 stays UNUSABLE and a documented limitation;
  U1, U1-lean and U2 stay STOPPED.

**U1-lean-Q qualification and sign-off block (2026-12-08).** The one
Sandbox qualification ran after the freeze above, in a fresh guest started
with network `off` (id `1a5e8808-428c-4082-96c0-9649e5923e45`). Q
`bbac71390df70134eaeeffc720ae1d22c323e239` is **not landed**. Evidence is in
`D:\Devs\Marakaloo\u1-lean-q\evidence\`; the Sandbox files are listed in
`sandbox-evidence.sha256.txt` (SHA-256
`18614aec357c7f3d4dcc29d912d11ed081e9d2ff0ca5901cd511ef16d01365af`).

- **Observed results.** These are recorded, not qualified, because of the
  gaps below.
  - B R849 and B R910 each exited 1, UNUSABLE at `pinned main` with the
    frozen digest pair, and the unchanged verifier corroborated both.
  - Q R849 and Q R910 each exited 0, PROVEN, failing exactly their named
    `expect` assertions with no collateral.
  - The R102, R588 and R655 controls were PROVEN.
  - The negatives and packaging matched their expected signatures.
- **Adjudicated deviation.** From Q R910 on, the runner printed
  `QUIESCENCE FAILED`. The only cause was the untracked
  `.context-viewport-evidence/` directory that tracked test code writes, and
  the line is kept verbatim. Three fresh reviewers adjudicated it before the
  next leaf (`sandbox\step9-R910-adjudication.txt`, SHA-256
  `e21f0ead775e89601097933a6742977ab83543e64844338d8f9f224a6c64bf82`).
- **Final sign-off, round 1: BLOCKING from Sol (5), Luna (3) and Sonnet
  (1).** Verbatim reviews are in `signoff-r1\`, hashed in
  `signoff-r1.sha256.txt`. Three gaps cannot be supplied after the run:
  1. The freeze gave the expected failure counts (2 and 4), not the exact
     names that design Step 0 required. The names are fixed by the pinned
     `scripts/prove-table-fixes.js` bytes and match what was observed.
     Sonnet judged this non-blocking; Sol judged that a pre-run gate cannot
     be completed afterwards.
  2. Step 3 (I12) recorded the patch hash, staged tree OID, changed set and
     H blob of the fresh staging clone. It did not record the raw file
     manifest the design required, and the clone was then removed.
  3. For the negatives leaf, Step 9 recorded the sacrificial clone's empty
     `git status` and the raw restoration of H. No raw tracked manifest of
     that clone was taken before it was deleted, and the `*.mid-run-edit`
     search ran only after deletion. `*.mid-run-edit` is not ignored, so
     the empty status would have shown one.

  The remaining findings were register wording, plus a missing receipt for
  the offline guest. That receipt was later extracted from the
  contemporaneous session event log (`supp-sandbox-start-events.jsonl`,
  SHA-256 `46ec0baf96bf67df2ca204a47ba1d8b0e8136165cc50470e4e963304cc14fa0d`).
- **State.** U1-lean-Q is BLOCKED and unlanded. Q stays on its isolated
  branch and the evidence is retained. Nothing here qualifies U1-lean or any
  DERIVABLE record. R543 stays UNUSABLE, ruling (b) is unamended, and U1,
  U1-lean and U2 stay STOPPED.
- **Ruling (c), 2026-12-08 (verbatim).** "Ruling: choose (c), not (b).
  U1-lean-Q remains BLOCKED and unlanded; do not waive S1-S3. Create a new
  requalification unit that preserves the validated derived-Main logic but
  adds before-run exact assertion-name freeze, raw staged-file manifest,
  negative-clone pre-delete manifest + *.mid-run-edit scan, exact I12 counts,
  and retained guest start/network evidence. Then run fresh Sol/Luna/Sonnet
  max3 and exactly one new Sandbox qualification. Keep P0/docs-only local
  state, no push/main/release. If any receipt-form gate is missing, stop; no
  retroactive cure or success-shaped fallback."
- **Successor: `U1-lean-Q2`, STOPPED before code.** It requalifies the same
  Q bytes with the same frozen pair, R849 then R910. Its receipts are designed
  before its freeze, and its freeze precedes its one Sandbox run. No
  U1-lean-Q run or receipt counts towards it.
  - The design cleared its third and final review round with all three
    reviewers. One reviewer warned that the tooling would probably overrun
    its line budget.
  - The prospective implementer, read-only, then estimated the tooling item
    by item, counted as the budget requires: new files in full, replacements
    as additions, test code included.
  - The estimate exceeds the STOP line even in its low case. Its dominant
    costs are the exact checker modes and their replay, OS containment and
    isolation, the self-tests, and the Git wrapper with the resumable start
    collector.
  - No safety gate, receipt or self-test may be trimmed to fit. So no code
    was written, nothing was frozen and the Sandbox run was not used.
  - **Coordinator ruling (B), 2026-12-08:** the cap is not raised and the
    unit stays stopped permanently. U1-lean-Q and U1-lean-Q2 are both
    closed. Q, the U1-lean candidate, stays unlanded, and R543 stays a
    documented limitation. Their designs, reviews and evidence are kept.
  - The next redesign unit must deliver value on its own within a 120-line
    target and a 150-line STOP, and must not need receipt-class machinery.
    It gets a fresh Astra design, reported before any implementation.

**Recorded 0.15 baselines.** Source: `D:\Devs\Marakaloo\ci-collector-evidence\`
`ROUND-SUMMARY.json` files (E1 `18563e9…`, E7 `7de9d4a…`, E9 `9435e90…`);
the extraction did not read large logs or collector source.

- **Guest-ready time: UNKNOWN** — no Sandbox start/ready timestamps; P2 must record them and cannot claim a relative improvement.
- **Manual interventions: at least 5 recorded** — vendor twice, theme rerun after attaching exact HEAD, a hand-injected corpus VM shim and a corrective staging run; Electron copies and Git object fetches were not logged per round.
- **Reruns:** E7 had 7 Sandbox rounds, 8 host-offline batches and 1 CI run. In E1, 5 of 9 one-shot rounds stopped before the focused slice, exposing one blocker each.
- **Localization:** about 4 of 9 E1 failure records manually named the suite and first failing assertion; kills/timeouts had no last checkpoint.
- **Receipt completeness:** 6 E1 gates were inconclusive after the guest wedged; E7 had `bench` exit null and `shared-supplemental=NOT-RUN`.
- **Fail-fast:** per-suite batches continued; `npm test` and tabs setup stopped on first failure.
- **Flakiness evidence:** at least 3 discrepancies — hosted versus Sandbox table-cells menu, F22 reaching 12 versus 20 samples, and E9 `bench` exit 3 then 0.
- **Runner overhead: UNKNOWN** — no wall times were recorded.
- **Mutant capture:** at least 1 incident reported by the coordinator; none archived in the evidence store.

**Integration.** Units use isolated branches based on `1a4d9f01` (0.15.0).
The integration
owner lands them serially only into local `lostinsea-test-reliability-plan`,
reruns affected checks and updates this register as single writer. Nothing goes
to `main`, `feat/editor-preview-ux`, `origin` or any release branch without a
coordinator integration window. No Electron/UI on the host; a "quiet host"
request pauses node-only jobs until released. F22 retains priority on the guest.
Unit landing requires design and independent review, a green targeted test,
exact negative controls and isolated proofs, packaging, the diff allowlist and
a CRLF audit. Node-only host checks are development evidence, not qualification.
The host may run only `--anchors` and explicitly verified node-only record IDs;
`--expects`, the full revert harness, `npm test`, native suites and any Electron
launch run only in the Sandbox.

**Stopping rule.** Compare each phase with its baseline. Stop, record the
outcome and do not expand the phase if:

- the metric does not measurably improve, or the revert misses its exact expected failures;
- it needs a product/threshold change, or adds more update churn than it removes;
- a new blocker class appears in round two or three, or blockers remain after the third round.

A stopped phase reverts cleanly or stays additive and unused; never leave a
half-migrated suite. The stream plan holds the detailed unit specs, allowlists
and gates; this entry is the repository's authoritative register for the work.
A stopped unit is never retried as-is; a successor needs a new, smaller,
closed-scope decision with a measured line budget.

### `fullrun` — the complete revert harness from a clean tree · PENDING · blocks `w2-release`

Account for every record in `scripts/prove-table-fixes.js` from a clean
tree: run every non-deferred record end to end, and report the two
explicitly approved deferred individual proofs (R545 and R568) as
**DEFERRED/UNPROVEN**, not PROVEN or behaviorally withdrawn `skip`.
Explicit targeted runs of those records must remain available for
future proof work. No other record may be silently deferred.
This takes hours, which is why it is a scheduled item rather than a routine step.
It is nonetheless a **release blocker**: the milestone gate requires the complete
harness inventory with all non-deferred proofs executed, not a green
result obtained by hiding failed or unattempted records.
**Resolved targeted proof, not the complete run:** R319's
individual mutation previously reached the expected theme
failures but was reported UNUSABLE because the harness rejected
a post-footer shutdown diagnostic also seen in a normal theme
run. The targeted harness-only correction below proves R319
individually; the complete clean-tree inventory still needs
to run and R319 has no DEFERRED exception.
The integration owner isolated a bounded harness-only investigation
at `test/r319-exact-theme-tail-20261005` from `9731e95`.
Read-only source tracing found the same exact shutdown line is
accepted after clean theme and after designated R454/R660
mutations, but R319 lacks a mutation-specific allowance;
independent Opus/Luna design checks are now assessing whether
an exact R319-only allowance retains fail-closed semantics.
No mutation verdict or fix is claimed at this handoff.
Opus and Luna independently agreed an exact R319-ID-only
mutation tail can reuse the existing parser without widening
the clean-run or other mutation policies; added/fatal/reordered
tails and adjacent R320 must still be rejected. Luna found a
second gate: R319 currently declares one `expect` and one
`mustPass` without requiring exact failures or observed
controls, yet the real mutation yields **two** theme failures.
Terra now owns a bounded harness-only correction in that
isolated worktree: identify both actual failure names and
their causal relation first, then enforce exact expected
failures and live controls if justified, add fail-closed
self-checks and prove the real R319 revert with source
restoration. If the second failure is unrelated or the
evidence cannot be recovered, stop and report UNUSABLE
instead of manufacturing a passing proof. The next SEC-08
context-menu loader awaits this serial harness outcome.
Terra found both real mutation failures: the mode-only
Mermaid configuration assertion and the configuration actually
passed to `mermaid.initialize`. The isolated harness-only
candidate now requires those two exact failures and two
observed passing controls, permits only R319's exact single
shutdown line, and self-checks unrelated/fatal/reordered tails
and adjacent R320. Clean theme passed **363/363**, all **625**
anchors resolved, and the individual R319 revert reported
**PROVEN**. This is targeted
evidence, **not** the complete `fullrun` gate or an approved
proof exception. The candidate diff is approximately 278
lines in one harness file; three fresh independent Sol/Terra/Luna
reviews are evaluating both fail-closed correctness and whether
that size is warranted before any commit or integration.
The first fresh round agreed the real R319 mutation and two
named assertions now reach a usable footer; Sol and Luna
found no significant behavioral blocker, though both noted
the synthetic `411/413` footer does not match the real
`361/363`. Terra separately identified two coupling risks:
the new exact-tail precedence tightens R454/R660's former
generic two-line teardown acceptance, and the new
exact-failure-count helper is self-checked without a proof
that bypassing its invocation in the live verdict goes red.
These are not consensus findings; the integration owner
accepted a bounded correction to preserve the older
records' semantics, align the fixture with observed totals,
and make the count branch sensitive to break/restore.
If that demands substantially more harness machinery,
stop and report rather than expand the unit. A material
correction must repeat both fresh independent Sol/Luna reviews.
The bounded correction preserved legacy R454/R660 acceptance,
aligned the synthetic 361/363 footer and routed the live
mutation verdict through a shared classifier. Clean theme
**363/363**, all **625** anchors and individual R319
**PROVEN** still pass, with source restored. Sol found no
blocker in the follow-up, but Luna identified that the
duplicate-failure synthetic test bypasses footer accounting:
it appends a parsed failure instead of recording a third
`FAIL` and a matching 360/363 footer. The integration
owner allowed one final small correction to make this
negative control use the real suite-health path, with a
strict stop if it expands beyond the bounded harness unit.
No review convergence or integration is claimed yet.
The final negative control now inserts a third duplicate
failure with a consistent **360/363** footer and routes it
through `suiteRunHealth` before the live count classifier.
R319 alone receives strict exact-tail matching; the older
R454/R660 generic two-line teardown behavior is preserved.
The fresh post-correction Sol/Terra/Luna round found **no
significant issue**. A retained individual run reports
R319 **PROVEN** with exactly two named failed assertions,
both required controls passing and all **625** anchors resolving;
the clean theme **363/363** control log shows the same
shutdown line. Evidence is in
`files/r319-final-proof-20261005.log`,
`files/r319-final-anchors-20261005.log` and
`files/r319-clean-theme-20261005.log`; the retained
post-landing source-restoration hash attestation is in
`files/r319-integrated-source-hashes-20261005.log`.
This is an individual proof, not a full clean-tree revert inventory.
The reviewed, isolated one-file test stream was committed as
`97e66cc` on `test/r319-exact-theme-tail-20261005`;
it fast-forwarded serially into integration at `97e66cc`.
The final one-file patch was **351 insertions/15 deletions**,
larger than the initial 278-line candidate because the
fail-closed synthetic controls and record-scoped legacy
behavior were made explicit. Sol found no clear smaller
safe alternative; Terra and Luna found no final blocker.
Post-landing machine-exclusive targeted proofs R319,
R454 and R660 each reported **PROVEN**: R319 with exactly
two named failures and observed passing controls; R454
with its one named failure under its no-unlisted policy;
R660 with two named expected failures and controls but
**no exact-failure enforcement** (neither a no-unlisted gate
nor an expected-failure count)
(`files/r319-integrated-three-proof-20261005.log`).
The mutated Mermaid config hash matched before and after
(`files/r319-integrated-source-hashes-20261005.log`);
the integration tree remained dirty only in this register.
All **625** combined anchors resolved
(`files/r319-integrated-anchors-20261005.log`, byte-identical
to the pre-landing audit), which is setup evidence only.
R454/R660 were included because the
shared exact-tail parser was touched; they do not substitute
for the still-open complete `fullrun` gate.

**Preconditions that make the result meaningful:** a clean working tree, no
Electron process running, and **no review diff generated while it runs** — the
harness mutates repository files, so a diff taken mid-run contains reverted code
and reads exactly like a real finding.

**Completion criteria.** Every non-deferred record PROVEN or explicitly
explained under its existing policy; exactly R545/R568 reported as
DEFERRED/UNPROVEN with their reasons; no unapproved deferral and no
`SETUP-FAILED`. Anchors and live assertion-name audits still cover
the deferred records. A rotted anchor never reports a pass.

### `shots` — regenerate and *look at* every theme screenshot · PENDING · blocks `w2-release`

Regenerate the theme screenshots across all six schemes and inspect them.

**Capturing a PNG is not verification.** The repository rule is explicit:
*verify by viewing, not by capturing*. An unlooked-at screenshot is another
vacuous green.

**This is regenerate-and-view, not capture-only, and it is a release blocker.**
The scope is every visual surface the wave touched — the six theme schemes, and
any other rendered surface a landed item changed. Each regenerated image is
opened and looked at by the reviewer before the item is closed; an image that was
produced but not viewed does not count toward it.

**Completion criteria.** Every scheme and every wave-touched visual surface
regenerated **and visually confirmed by a human or reviewing agent that actually
opened the image**; the golden re-captured only if a deliberate change requires
it.

**2026-10-05 partial visual pass.** The six regenerated
`screenshots/themes/` scheme images and three theme-menu images were
opened and inspected: prose, tables, code, blockquotes, menu panels
and selection ticks were visible. The same integrated run's recently
generated search, Mermaid, popup zoom, list/TOC, table, dialog,
security-inline-style and F22 tab images were opened and inspected.
`dialog-short-window.png` visibly contains the Insert Table dialog
within the short viewport; its earlier handoff description as a bare
Beta tab was not reproduced when the file was reopened. The blue
`selfcheck-frame-freshness.png` is a capture sentinel, not a product
surface. This is **not** a completion claim: the wave-wide surface
inventory, any later changed surfaces, and the final clean-tree
regenerate-and-view pass remain open.

### `final-cleanup` — clean the tree before release · PENDING · blocks `w2-release`

Remove probe scripts and scratch output, normalise files (CRLF — the working tree
is CRLF and hand-written files are the usual offender), and run the complete
test and revert chain, then push.

**Staging discipline:** stage named files. Never `git add -A` or `git add .` —
the root directory carries untracked scratch output, and a bulk add can abort on
`core.safecrlf` while the `commit` after it still succeeds, producing a commit
that looks ordinary and contains a fraction of the change.

**Completion criteria.** `git status` shows nothing unintended; `--anchors`
resolves; the full chain is green; pushed.

### `user-verify` — verification against the real workflow · BLOCKED on `final-cleanup`

Final verification by the maintainer against the real multi-file Copilot
workflow — the actual use case Markaloo exists to serve. This is last on purpose:
it is only meaningful against a clean, released-shaped tree.

**Completion criteria.** The maintainer confirms the workflow behaves correctly,
or files what does not.

---

## Dependencies and order

Explicit dependencies:

| Item | Waits on | Why |
|---|---|---|
| `w2-f03` | `w2-sec08` | Sender validation defends a frame, not an attacker who already owns a Node-privileged renderer. Ordering it first would be defence that measures nothing. |
| `w2-upstream` | `upstream-toolbar-overflow` | That fix is in the same upstream-derived surface; classifying the backlog first means classifying against a moving target. |
| `w2-release` | `w2-f22`, `w2-hygiene`, `w2-privacy`, `w2-sec08`, `w2-upstream`, **`fullrun`, `shots`, `final-cleanup`** (+ `w2-ci`, `w2-docs`, `w2-f23`, `w2-f25`, all **done**) | The milestone ships once, not per fix. The last three are verification prerequisites, not courtesies: the milestone gates require the **complete** revert harness, **viewed** screenshots and a clean tree, so a release without them is a release that skipped its own gates. |
| `user-verify` | `final-cleanup` | Verifying a dirty tree verifies nothing that will ship. It runs after `final-cleanup` and may be returned either side of the release cut, as the maintainer's own verification. |
| `diagnostic-log-hardening` | `w2-privacy` (practical, not blocking) | The opt-in switch has to exist before there is a gated file to harden. It is DEFERRED rather than BLOCKED: it is scheduled after wave 2 by the 2026-09-02 decision, not prevented by anything. |
| `ctime-byte-witness` | `w2-f22` (practical, not blocking) | The ctime-only policy and its measured false-conflict baseline must exist first. The stronger witness is scheduled after wave 2 by the 2026-10-01 decision, not required for release. |

Everything else is independent and may be taken in any order.

**`diagnostic-log-hardening` and `ctime-byte-witness` are deliberately absent
from `w2-release`'s row.** Neither is a wave-2 release blocker. If that changes,
the item is added to
`w2-release`'s "Waits on" cell above and nowhere else.

**`fullrun`, `shots` and `final-cleanup` are blockers, corrected 2026-09-03.**
They were previously listed here as *strongly recommended, not blocking*, with
the note that releasing without them was "a maintainer call, not a protocol
violation". That was **wrong and is withdrawn**: it contradicted the milestone
gates in *Completion criteria* and *Parallel delivery*, which require the full
13-suite run **and the complete revert harness** at a milestone boundary, and
require visual changes to be verified by screenshots that are actually viewed. A
document cannot mandate a gate in one section and make it optional in another.
**No release may bypass the full suite, the complete revert harness, the tree
cleanup, or the required viewed screenshots.**

**Suggested order**, given the above:

1. **`w2-f22`** — landed on the integration branch, not released; finish
   its remaining clean-tree and release verification without reopening
   the maintainer-deferred R545/R568 individual proofs as release blockers.
2. **`w2-sec08`** — the long pole, and an **exclusive** stream: while it holds
   `src/`, no other source work runs (see *Parallel delivery without reducing
   quality*). Only docs-scoped work proceeds alongside it.
3. **`w2-f03`** — immediately after SEC-08, while the bridge is fresh.
4. **`w2-privacy`, `w2-hygiene`, `w2-kbscroll`** — small, independent, no gates.
5. **`upstream-toolbar-overflow` → `w2-upstream`** — in that order.
6. **Mermaid trio** (`mermaid-cold-cache-source`, `mermaid-block-identity`,
   `perf-mermaid-sweep`) — one surface, best done together.
7. **`table-breakout-perf`** — the largest remaining perf win; independent of
   everything above.
8. **Gated items** (`n2-user`, `n16-insert-anchor`, `perf-node-count`,
   Azure signing) — as decisions arrive.
9. **`readme-story`, `rv4-nth`** — any time. The free-attestation half of
   `sign-provenance` is integrated; published-artifact verification remains.
10. **`shots` → `fullrun` → `final-cleanup` → `w2-release` → `user-verify`** —
    the closing sequence. All three of `shots`, `fullrun` and `final-cleanup` are
    **blockers** of `w2-release`; `fullrun` and `final-cleanup` both want a quiet
    tree, and `fullrun` must not overlap any edit in its worktree. `user-verify`
    is the maintainer's own pass and follows `final-cleanup`; it is the one item
    in this sequence that is not a release blocker.
11. **`diagnostic-log-hardening`** — **after** `w2-release`. Deferred out of
    wave 2 on 2026-09-02; it ships in a later stage, not this milestone.
12. **`ctime-byte-witness`** — **after** `w2-release`. The accepted ctime-only
    policy ships with wave 2; the stronger content witness does not.

---

## Decision gates

Work that **stops** until the maintainer decides. Everything not listed here
proceeds autonomously.

| Gate | Item | The decision |
|---|---|---|
| Zoom anchoring | `n2-user` | Should `Ctrl`+wheel zoom anchor on the pointer instead of the pane centre? Preference, not defect. |
| Insertion-anchor scope | `n16-insert-anchor` | Narrow fix at the mismatching call sites, or a general source↔DOM position map? The general version is a render-pipeline change. |
| Prism simplification threshold | `perf-node-count` | At what document/block size does Prism stop fully tokenising? Trades syntax fidelity for speed. **Only the threshold is gated** — the measurement and evaluation proceed autonomously. |
| Paid code signing | `sign-provenance` | Purchase Azure Artifact Signing? **Only the paid half is gated** — free GitHub attestations proceed without asking. |
| Upstream feature additions | `w2-upstream` | Any upstream commit classified as a *feature* needs a call, because the fork's direction is deliberately leaner. Bug and security fixes are taken autonomously. |

### Explicitly autonomous

No decision needed; these proceed without asking: `w2-f22` and all six of its
subtasks, `w2-sec08`, `w2-f03`, `w2-privacy`, `w2-hygiene`, `w2-kbscroll`,
`w2-release`, `mermaid-cold-cache-source`, `mermaid-block-identity`,
`perf-mermaid-sweep`, `table-breakout-perf`, `upstream-toolbar-overflow`,
`rv4-nth`, `readme-story`, `fullrun`, `shots`, `final-cleanup`,
`diagnostic-log-hardening` and `ctime-byte-witness` (both deferred, but
ungated — no decision is outstanding on either), the free-attestation half
of `sign-provenance`, the measurement and
evaluation half of `perf-node-count`, and the *classification* work in
`w2-upstream` (only the feature calls are gated).

The three partially gated items — `sign-provenance`, `perf-node-count`,
`w2-upstream` — are each split above so that the ungated half is never held up
waiting for the gated one.

`user-verify` is not gated — it is maintainer work by definition.

### Maintainer decisions on record

Decisions already taken. Recorded here so a later reader sees the reasoning and
the cost, and so a decision is not silently re-opened by someone who only reads
the item entry.

| Date | Decision | Consequence |
|---|---|---|
| **2026-09-02** | **Make this register discoverable from the repository's documented entry points.** The tracker it mirrors does not survive a session, so a register nothing links to is one lost session away from being invisible. | `.github/copilot-instructions.md` lists `docs/PLANNED-WORK.md` among the load-bearing documents and adds a startup rule: read it before selecting or starting work; treat its IDs, status, dependencies, decision gates, performance gates and parallel-worktree process as authoritative; update it at every status transition and after every merge; only the integration owner writes it. `README.md`'s *Planned next* links here as the live roadmap instead of restating a subset of it. Both pointers are now load-bearing: renaming or moving this file must update them in the same commit, and `readme-story` carries a criterion that the link survives the README rewrite. |
| **2026-09-02** | **`w2-f22`'s close-path measurement is unconditional.** The gate applies to any change touching IPC or DOM traversal, and this item adds a shutdown IPC round trip and an all-tab dirty scan; it is benchmarked, not argued. | A first measurement was taken the same day: `bench/bench-f22-shutdown.js`, Electron 43.4.1 / Node 24.18.1, two runs; worst p95 **3.09 ms** at 25 tabs, once per shutdown. There is no "before" figure because the approval path did not previously exist. **Superseded in part on 2026-09-03:** that run is initial characterization, not a passed gate — one fixture, no before-path, and no budget declared in advance. `w2-f22` is **ACTIVE** and the final gate is pending. |
| **2026-09-02** | **Narrow `w2-privacy` to "off by default", and defer diagnostic-log hardening.** Because the diagnostic file will not be created in packaged/release builds by default, rotation, size/count retention and detailed sanitising need not ship inside the release-blocking item. | `w2-privacy` stays a wave-2 release blocker with minimal, tested scope. Rotation, retention, path/`argv` redaction, safe structured updater-error fields, and the detailed opt-in documentation/tests/reverts move to the new `diagnostic-log-hardening` item, PENDING · DEFERRED and explicitly **not** a wave-2 blocker. **Accepted tradeoff, not an eliminated risk:** a user who sets `FOLIA_DIAGNOSTIC_LOG=1` still gets the unhardened file, which records paths and `argv` and writes updater `err.message` verbatim — and that message can carry response metadata. Documentation must tell users to enable diagnostics only temporarily until hardening lands. |
| **2026-09-03** | **Corrections from the first three-reviewer gate, applied to the process documents.** The gate ran fresh, independent reviews by GPT-5.6 Sol, GPT-5.6 Terra and GPT-5.6 Luna over this register and `.github/copilot-instructions.md`. Five findings were accepted. | **Sol (HIGH):** `fullrun` was declared non-blocking while the milestone gates demanded the complete revert harness — a self-contradiction. `fullrun` is now a `w2-release` prerequisite. **Luna (HIGH), same area, independently:** `shots` and `final-cleanup` conflicted with the milestone and visual-verification rules for the same reason; both are now prerequisites too, and `shots` must be **regenerated and viewed**, not captured. **Luna (HIGH):** `w2-f22` could not be called a performance-gate pass — one fixture, no before-path, no budget declared in advance; downgraded to initial characterization with the final gate pending, and GPT-5.6 Terra owes a predeclared UX budget and a wider fixture matrix before the final run. **Terra (MEDIUM):** the instructions still said *"commit directly to `main`"*, contradicting the isolated-worktree and serialized-integration process; replaced. **Luna (MEDIUM):** the instructions hardcoded harness counts that had already rotted; the numbers were removed rather than refreshed, and counts are now derived from the harness. **Where they differed:** each HIGH came from a different reviewer, and only the `fullrun`/`shots`/`final-cleanup` contradiction was found by two independently — evidence that the three-reviewer gate is doing work a two-reviewer one did not. No reviewer contradicted another; nothing was rejected. **These corrections are documentation only** and have not themselves been through a review round — the follow-up three-reviewer pass has not run. |
| **2026-09-04** | **Two review findings about the portable updater's temp-file surface are rejected as out of scope, not as wrong.** Both are real properties of the design; neither is introduced by this work, and both would need a different mechanism rather than a bigger check. | **Rejected — "the acknowledgement token is readable by another same-user process".** True: it is embedded in `update.bat` inside a `mkdtemp` directory, and `mode: 0o600` does nothing to Windows ACLs, so any process running as the same user can read it and forge an `ack`. The token is what the review round asked for and it does what it can — it makes a *stale* or *blind* marker useless and raises a forgery from "guess the directory name" to "read the directory". It cannot defend against a same-user process, and neither can anything else here: that process can already replace `update.bat` before it runs, replace the downloaded installer, or kill the app. A genuine fix is an OS-protected channel (a named pipe with an ACL, or a helper process), which is a design change, not a hardening tweak. **Residual risk, accepted and recorded:** a same-user local process can make Folia quit without an installer having started. It cannot make it quit with unsaved work, because the commit re-asks whenever the document has moved. **Rejected — "`%` in an interpolated path is expanded by `cmd.exe`".** Also true, also pre-existing: `downloadedUpdatePath` and the batch directory have been interpolated into this script since SEC-20. Nothing in this round widened it, and the `if not exist "<installer>" goto failed` line added here makes the failure mode *observable and fail-closed* where it used to be a silent no-install. A real fix means not building a batch file at all. |
| **2026-09-04** | **Two implementation decisions taken while fixing the `w2-f22` review findings.** No sealed finding was rejected — all ten were valid — but both of these changed something a reader could reasonably expect to have been left alone, so they are recorded rather than absorbed. | **The portable spawn handler no longer cancels merely because another question is open.** The old guard was `if (pendingShutdown \|\| !isSameShutdownDocumentSession(...))`. The commit now raises its own force-fresh approval, and `requestShutdown` already **queues** a force-fresh intent behind an open question and re-raises it on settle — which is what the installed updater's public commit does, and what *"an updater commit arriving behind another question remains a required fresh question"* already asserts. Cancelling would make the portable path the only one that silently drops a stronger intent. The document-session half of the guard is kept, and the acknowledgement boundary re-checks both. **Cost, not an eliminated risk:** a portable child can now sit parked while an unrelated close question is on screen. It is bounded — the queued intent either runs or is declined, and a decline stands the child down through the new `onDeclined` channel. **R560's id is repurposed, not reused.** Its mutation (`return attempt.committed` → `return false`) is provably inert: `attempt.committed` is true only when the commit fired synchronously, and that path has already revoked the authorization and raised a fresh request, so both return values leave identical state. The record keeps its id and its subject — authorization across the installed updater's deferred-commit gap — and gains a mutation that can actually fail, plus a new assertion written for it. Deleting it and allocating a fresh id instead would have left a silent gap where a record used to be. |
| **2026-09-05** | **`w2-f22`'s performance gate is CLOSED, and the 2026-09-02 and 2026-09-03 rows above are superseded on that point only.** Neither is rewritten: their reasoning is why the closed gate can be trusted, and the numbers they recorded were never in dispute. | The 2026-09-02 row recorded a first measurement and the 2026-09-03 row correctly refused to call it a pass — one fixture, no before-path, no budget declared in advance. **Two of those three are now closed** (a 50 KB / 500 KB / 2 MB × 1 / 10 / 25 tab matrix plus all-dirty LF and CRLF worst cases at 2 MB × 25 tabs; a **16.7 ms** raw-p95 budget fixed *before* the runs it judged). **The third cannot be closed and is not claimed to be:** the approval path did not previously exist, so there is no before-number, which is exactly why a predeclared budget carries the verdict. Three runs, each executed exactly once: run 1 **failed honestly** at **22.4936 ms (LF)** and **98.1947 ms (CRLF)** and drove the maintained-dirty-state architecture; runs 2 and 3 passed every observation with 0 failures. **Run 1 is retained as a result, not a discarded outlier** — recording only the passing runs would hide the reason they pass. Full method and runs are in `bench/BASELINE.md`; the defect and fix are `docs/PERF-AUDIT.md` PERF-10. **Run 2's raw samples were not persisted** (the durable-output path did not yet exist); run 3's attestation artifact is machine-local and deliberately uncommitted. **No item status changes because of this decision:** `w2-f22` stays **ACTIVE**, is **not landed and not merged**, and still owes the final three-reviewer round over the executed state and serialised integration. |
| **2026-10-01** | **Ignore ctime-only disk-version changes in wave 2; defer content-aware verification.** The complete F22 fixture reproducibly saw Windows ctime drift after selection with unchanged dev/ino/size/mtime and disk bytes. A Save-only raw-byte-witness prototype itself triggered a later tab-selection refusal; a correct witness would span the original read, owner, watcher, selection and Save. The maintainer chose the smaller policy and explicitly said the stronger protocol is not a priority now. | `w2-f22` must still prove unchanged-file Saves work, while changes of identity, size and mtime continue to fail closed. **Accepted security/data-loss limitation:** a same-size external edit with restored mtime and unchanged file identity will no longer be distinguished by the version tuple alone and could be overwritten. Document this explicitly; do not claim otherwise. Track an end-to-end raw-byte witness as new `ctime-byte-witness`, PENDING · DEFERRED after `w2-release`, with no new release dependency. The abandoned prototype was byte-restored before this decision; no passing suite or fresh performance verdict is implied. |
| **2026-10-04** | **Defer the R545 and R568 individual proofs; switch to independent wave-2 work.** The bounded target-only designs failed to isolate these mutants without suppressing real assertions or accepting an unusable transcript. The maintainer explicitly chose not to block the eventual release on those two proofs, while saying **no release yet**. | Preserve both mutants and their target failures, label each **DEFERRED/UNPROVEN** in the full revert inventory, and keep targeted runs available; neither is PROVEN or a behaviorally withdrawn `skip`. Require an explicit, fail-closed exception for exactly these two IDs; all other harness records and all other release gates remain mandatory. Do not infer this decision authorizes F22 integration or release. |

---

## Model roles and the delivery handoff

- Use the latest available version of each model.
- Sol uses **high reasoning effort** for all coding and documentation.

### The roles

| Role | Model | What the role owns |
|---|---|---|
| **Coding and documentation** | **Latest GPT Sol**, high reasoning | Product code, tests, automation, benchmarks, screenshots, revert records, proof orchestration and documentation. |
| **Independent review** | **Latest GPT Sol and GPT Luna** | Two read-only reviews, each in a fresh context. Report agreements and disagreements. |
| **Research and design** | **Latest GPT Astra** | Architecture, risks, design and supporting evidence. No coding or documentation edits. |

- The implementer cannot count as the independent Sol reviewer.
- Each review starts from a fresh context and the diff, not the implementation conversation.
- Sol at high reasoning effort owns every correction, including tests and documentation.
- Repeat both independent reviews after any material correction.
- Stop when a round produces no new blocking findings.

### The handoff sequence

Deterministic, and in this order for every behavioural unit:

1. **Astra — research and design.** Architecture, risks and the evidence the
   change will be judged against. Read-only; no coding or documentation edits.
2. **Sol at high reasoning effort — the product change.** Only the files the
   stream owns.
3. **Sol at high reasoning effort — tests, automation, documentation and evidence.**
   The targeted suite, revert records, benchmark and screenshot automation,
   documentation and recorded results.
4. **Independent review — Sol and Luna**, two fresh contexts. These may
   run at once, because review is read-only.
5. **Corrections by Sol at high reasoning effort**, including tests, automation
   and documentation.
6. **Repeat step 4** after any material correction, until a round produces no new
   blocking findings.
7. **Serialised integration** — one stream merges at a time, per *Integration is
   serialised*.

**Where an item carries its own pre-implementation design review** — `w2-f22`'s
`design-review` subtask is the only current example — that review sits **between
steps 1 and 2**, runs with the same two independent reviewers, and
**supplements rather than replaces** the review at step 4. Reviewing a state
machine before it is built and reviewing the code that implements it are two
different questions.

### How this composes with the isolated-worktree model

The role split changes **who** performs a step. It relaxes nothing in *Parallel
delivery without reducing quality*.

- **One behavioural unit has exactly one editing owner at a time.** Product,
  test, automation and documentation edits use Sol at high reasoning effort.
  Separate Sol agents must not edit the same file or unit concurrently.
- **Research and test *design* may run in parallel with an edit** — but only
  while they stay read-only and touch nothing the editing owner holds. Reading
  and designing compose safely; writing does not.
- **Test *automation* must not run a mutation harness while an edit is in flight
  in the worktree that harness will mutate.** `scripts/prove-table-fixes.js`
  rewrites the working tree of the worktree it runs in, so Sol runs it when
  nobody is editing that worktree — never alongside an edit there, and never two
  harnesses at once anywhere on the machine.
- **Screenshots, performance measurement and the full harness remain
  machine-exclusive** across all worktrees, exactly as *Machine-level
  exclusivity* states. Read-only review does not relax this rule.
- **The per-unit gates stand unchanged except for the explicit R545/R568
  individual-proof deferral recorded above**: the targeted suite,
  individually proven revert records for other fixes, screenshots actually
  *viewed*, the performance acceptance gates, a clean diff, and the
  milestone-boundary full suite and complete revert inventory.

### Evidence ownership

| Evidence | Owner | What that owner is accountable for |
|---|---|---|
| Commands, results and sample counts | **Sol** | Recording the exact command, the machine and runtime versions, the sample count and the p50/p95 — and building automation that reproduces them. A result nobody else can re-run is not evidence. |
| Product behaviour and performance correctness | **Sol** | That the change does what this register says it does, and that the recorded numbers clear the *Performance acceptance gates* rather than merely existing. |
| Non-vacuity of the evidence, and the claims made about it | **Independent Sol and Luna reviewers** | That each test can fail, that each revert is proven individually with `expect` *and* `mustPass`, that screenshots were viewed rather than captured, and that every claim in the diff and the commit message is supported. Assume a new green result is vacuous until shown otherwise. |
| This register | **The integration owner** | Updating `docs/PLANNED-WORK.md` at **every** transition — role handoff, review round, material correction, status change and merge — under the single-writer protocol in *Process controls*. |

---

## Completion criteria

Per-item criteria are stated with each entry. These apply to **every** item:

1. **A fix without a revert is not finished.** Each fix gets a record in
   `scripts/prove-table-fixes.js` that undoes it, with `expect` (assertions that
   must fail) and `mustPass` (assertions that must keep passing, so a revert that
   fails everything cannot be mistaken for a detection).
2. **Every scenario proves its own setup** before asserting the interesting
   thing, and negative cases are exact — *which* assertions failed, not how many.
3. **`node scripts/prove-table-fixes.js --anchors` after any rename, move or
   reformat.** Anchor rot is the one failure this project cannot detect by
   testing; it reports `SETUP-FAILED` rather than a false pass, but only when it
   is actually run.
4. **Independent Sol/Luna review** — the latest versions, each in a fresh
   context, agreements and disagreements both surfaced. Two to three rounds is
   the usual shape, not a cap: Sol at high reasoning effort owns corrections and
   the full round repeats after any material correction. Stop when a round
   produces no new blocking findings. See *Model roles and the delivery
   handoff*.
5. **Measurements are recorded** in `docs/PERF-AUDIT.md` or `bench/BASELINE.md`
   with the method, not just the result — including measurements that came out
   negative.
6. **The relevant audit document is updated**: `docs/SECURITY-AUDIT.md` for any
   SEC finding, `docs/CUSTOMIZATIONS.md` for anything that changes the fork's
   divergence from upstream.
7. **No lint suppressions, no new tooling** to make something pass.
8. **The performance acceptance gates below are met** for any change touching
   startup, rendering, file I/O, tab switching, IPC, or DOM traversal —
   including security changes, which get no exemption.

### Wave-2 exit criteria

`w2-release` requires **all** of the following. None of them is optional, and
none is a maintainer's discretionary call:

1. **Full `npm test` green from a clean tree** — all 13 suites, not a subset.
2. **`PACKAGING_STRICT=1 npm run test:packaging` green.** Without the flag, a run
   that built nothing reports "0 failed" having verified nothing.
3. **`fullrun` complete** — the *complete* revert inventory from a clean
   tree, every non-deferred record PROVEN or explained under its
   existing policy, exactly R545/R568 explicitly DEFERRED/UNPROVEN
   under the maintainer's recorded exception, no `SETUP-FAILED`.
4. **`shots` complete** — every screenshot for the wave's visual surfaces
   **regenerated and viewed**. Capturing is not verifying.
5. **`final-cleanup` complete** — clean tree, `--anchors` resolving, chain green,
   pushed.

`user-verify` is **not** a release blocker: it is the maintainer's own
verification against the real workflow, runs after `final-cleanup`, and may be
returned either side of the release cut.

**Corrected 2026-09-03.** This section previously listed items 3–5 as *"strongly
recommended, not blocking"* and said releasing without them was "a maintainer
call, not a protocol violation". That contradicted the milestone gates stated
above and in *Parallel delivery*, and is withdrawn.

**Reaffirmed 2026-10-01.** Keep these release gates. Time-box low-return
investigations and report their exact blockers rather than building elaborate
fixture machinery or quietly treating an unproved gate as complete.

---

## Performance acceptance gates

**Mandatory for every product and security change in this register.** These sit
alongside the completion criteria above, not instead of them.

### The rule

**No security change is accepted on reasoning alone when it touches startup,
rendering, file I/O, tab switching, IPC, or DOM traversal.** "It is only a
validation check", "it is just a preload", "this cannot be hot" are all
predictions, and this repository's standing rule is *measure; do not reason from
the code* — a rule that exists because measurement has repeatedly contradicted
the obvious reading (bytes were a **12.9×**-wrong proxy for render cost; `lines`,
the obvious replacement, scored **26.9×**, worse than what it replaced). Security
work gets no exemption from that. A change in the six areas above ships with
numbers or it does not ship.

### What every such change must produce

1. **Before and after, on representative fixtures.** Not a synthetic microbench.
   Use the corpus and the audit fixtures that already exist — `plain50k`,
   `plain500k`, `plain2m`, `code10`, `code200`, `mermaid5`, `mermaid20`, and the
   `tables` / `wide` bench profiles — so the numbers are comparable to everything
   already recorded.
2. **Repeated samples, reported honestly.** Where a measurement is noisy or
   user-perceived, report **p50 and p95** (or median-of-N with the spread) rather
   than a single run. The bench already refuses `--reps=2` on the grounds that *a
   median needs at least 3 samples*; hold hand-run measurements to the same
   standard.
3. **A stated regression budget, fixed before the measurement is taken.** Decide
   what counts as acceptable *first*, then measure. Deciding afterwards is how a
   regression becomes "within noise".
4. **The result recorded in the tracker and in the permanent document** —
   `docs/PERF-AUDIT.md` or `bench/BASELINE.md`, with the method, the machine and
   the runtime version, not just the number. **Negative and neutral results are
   recorded too**; "we measured and it did not move" is a finding.
5. **Like-for-like comparison.** Same machine, same Electron version, same
   profile state, no other suite or harness running. A before/after taken across
   two machines or two Electron versions is not a comparison.

### Regressions are blockers

**A measured performance regression blocks the change** unless the maintainer
explicitly accepts it, and the acceptance is recorded here with the number and
the reason. A regression that is noticed and then absorbed silently is the
failure mode this gate exists to prevent.

### SEC-08 (`w2-sec08`) — the explicit benchmark set

SEC-08 is the change most likely to move these numbers, because it converts
**18** synchronous `fs`/`path`/`os` calls into asynchronous IPC round-trips,
several of which sit inside the render pipeline. It does not ship without the
following, measured before and after on the **same machine and the same Electron
version**:

| Measurement | Why it is in the set |
|---|---|
| **Cold startup** and **first paint** | The preload, the bridge and the module loader all execute before anything is drawn. |
| **Open + reload at 50 KB / 500 KB / 2 MB** | The three scales the existing fixtures already cover, so the numbers join the existing series. Reload is included because `reload-file` is the fork's core loop. |
| **Tab switching at 10 and 25 open tabs** | `switchToTab()` is where the render cost actually lands — tabs render lazily, so a guard on the read path saves nothing and a regression here is felt immediately. |
| **Save and open round-trips** | These are exactly the `fs` calls that become async. |
| **IPC latency and bytes per call** | The bridge replaces 70 direct call sites; both the added latency and any serialisation growth need a number. |
| **Renderer long tasks** | The user-visible symptom of a pipeline whose ordering changed. Count and duration. |

The audit already names where a regression would hide: several of the converted
call sites *"sit inside the render pipeline whose ordering invariants are exactly
what PERF-04/05/06 and the mermaid race work were about"*. That is the sentence
this benchmark set exists to answer.

### Style-heavy fixtures: benchmark CSS normalisation

The sanitizer no longer hand-tokenises CSS. It **delegates to Chromium**: a style
attribute is assigned to a detached element's `style.cssText` and read back, and
a `<style>` element's text goes through `new CSSStyleSheet()` + `replaceSync()`
(`docs/SECURITY-AUDIT.md`). That is correct — it is what closed the escaped-`url`
and SVG-`<style>` bypasses — but it is **per-attribute and per-element CSSOM work
on every sanitize**, and its cost has never been measured.

Any change touching the sanitizer, the style allowlist, or the theme system must
therefore be benchmarked on a **style-heavy fixture** — many inline `style`
attributes and multiple `<style>` blocks — which the current corpus does not
contain. Building that fixture is part of the first such change.

### What is already measured, and what is not

Do not let the two be confused. The distinction matters because an existing
number is a baseline to defend, while an absent one is work to do.

| Claim | Status |
|---|---|
| `DOMPurify.sanitize` costs **4.9 ms** on the `mermaid20` fixture (225 KB, 20 diagrams) for a **changed render** after a one-line text edit | **Measured** — `docs/PERF-AUDIT.md`, PERF-04, alongside `renderMarkdownFull()` **93.9 ms**, `marked.parse` **7.8 ms**, `patchViewerDOM` **8.0 ms**, `mermaid.run` **0 calls**. |
| The cost of CSSOM-based CSS normalisation on style-heavy documents | **Not measured.** No style-heavy fixture exists. |
| The cost of an `ipcMain` handler, with or without sender validation | **Partially measured, and now recorded.** `bench/bench-f22-shutdown.js` records a bare IPC round trip at **p50 0.165–0.177 ms / p95 0.21–0.30 ms** (Electron 43.4.1, two runs) — a useful floor, but it is *round-trip* cost on one channel with a trivial payload, not per-handler cost and not the cost of adding sender validation. **Those two remain unmeasured.** What has since been measured and written down is the whole F22 close path, including its IPC round trip, across 50 KB / 500 KB / 2 MB × 1 / 10 / 25 tabs: `bench/BASELINE.md`, *The F22 shutdown-approval gate*, and `docs/PERF-AUDIT.md` PERF-10. |
| The cost of the `debug.log` write stream | **Not measured.** |
| Any steady-state cost of `contextIsolation` on the main window | **Not measured.** The popups run isolated with no recorded consequence, but an absence of a record is not a measurement, and a popup workload would not predict the main window's. |

Quoting the 4.9 ms figure for anything other than that fixture, that render path
and that edit is a misattribution.

## Parallel delivery without reducing quality

Parallelism here is a **file-ownership** problem, not a scheduling problem. The
constraint that decides everything: `scripts/prove-table-fixes.js` **mutates the
working tree of the worktree it runs in**, so any edit made while it runs is
made against reverted source. The repository already records the consequence —
*never generate a review diff while the revert harness is running; it will
contain reverted code you did not write, and it reads exactly like a real
finding.* Two streams sharing one working tree cannot both be trusted.

### Topology

- **One git worktree per independent stream**, each on its own branch.
- **The main worktree is integration-only.** No stream develops in it. It is
  where branches land, one at a time, and where milestone-boundary runs happen.
- **Each worktree is fully isolated at runtime:** its own Electron `userData`
  path, its own dev profile, its own temp directory prefix, and its own ports if
  anything binds one. The repository already treats shared profile state as a
  defect class — it produced a suite that hung with zero assertions until
  `test/test-userdata-isolation.js` made isolation structural, and that was the
  *fourth* instance of suites measuring inherited session state. Sharing a
  profile across worktrees would reintroduce it at a new level.

### The hard rule

> **No two concurrent streams may modify the same product, test, or harness
> file.** Not "coordinate carefully" — not at all. If two candidate streams both
> need `src/renderer.js`, they are not parallel; they are sequential.

Broad-surface work **serialises**: `w2-sec08` and `w2-f03` (they rewrite the
renderer's entire boundary), any renderer architecture change, and `w2-release`.
While one of those holds the renderer, nothing else touches it.

### File-ownership matrix

Ownership is exclusive for the duration of a stream. `scripts/prove-table-fixes.js`
is the contended file in almost every row — every stream adds records to it —
which is why the sequencing below matters more than it first appears.

| Stream | Owns exclusively | Must not touch |
|---|---|---|
| **A — F22 shutdown** | `src/main.js`, `src/custom-tabs.js`, `test/test-tab-refresh.js`, `test/test-render-security.js`, `scripts/prove-table-fixes.js`, `bench/bench-f22-shutdown.js` | `src/renderer.js` beyond what the protocol strictly needs |
| **B — docs / provenance / upstream research** | `README.md`, `.github/workflows/*`, and the narrative documents no other stream is recording into | `src/`, and `test/` except the two pinning assertions named below |
| **C — SEC-08 then F03** | `src/renderer.js`, `src/main.js`, `src/index.html`, a new preload, every Electron suite's renderer access, `scripts/prove-table-fixes.js` | nothing else may run concurrently against `src/` |
| **D — Mermaid** | the Mermaid regions of `src/renderer.js`, `test/test-mermaid-render.js`, `test/test-render-patch.js` | `src/main.js`; cannot overlap C at all |
| **E — UI keyboard / menu** | `src/custom-styles.css`, `src/styles.css`, the menu/keyboard regions of `src/renderer.js` | anything C or D holds |
| **F — Performance** | `bench/*`, the specific pass under optimisation | any file another stream holds |

Note what the matrix makes obvious: **C and D and E all want `src/renderer.js`**.
Only one of them can be live. Be conservative wherever `src/renderer.js`,
`src/main.js` or `scripts/prove-table-fixes.js` overlap — the cost of guessing
wrong is a silently corrupted diff, which is expensive to detect and worse to
review.

**The record documents are append-scoped, not owned.** Every stream writes its
own findings into `docs/SECURITY-AUDIT.md`, `docs/PERF-AUDIT.md`,
`bench/BASELINE.md` and `docs/CUSTOMIZATIONS.md` — completion criteria 5 and 6
and the performance gates require it, and SEC-08 cannot be closed otherwise.
Those four files are therefore excluded from Stream B's exclusivity, and
`bench/BASELINE.md` is excluded from Stream F's: F owns the harness *code* under
`bench/`, not the recorded results. Streams append to disjoint sections and never
rewrite another stream's entry.

**`docs/PLANNED-WORK.md` has exactly one writer** — the integration owner, per
*Process controls*. Streams report status transitions to that owner rather than
editing this file themselves.

### Suggested streams and order, from the current queue

**Now, in parallel:**

- **Stream A — `w2-f22`, the critical shutdown work.** Its product and test
  changes have landed on the integration branch; release verification remains.
  It owned `src/main.js`, `src/custom-tabs.js`, `test/test-tab-refresh.js`,
  `test/test-render-security.js`, `scripts/prove-table-fixes.js` and
  `bench/bench-f22-shutdown.js`. Its two deferred individual proofs do not
  waive the other release gates.
- **Stream B — documentation, provenance and upstream research.** Touches no
  product source: `readme-story` and the free-attestation half of
  `sign-provenance`. Its one `test/` exception is `test/test-packaging.js`, and
  only to add the two pinning assertions those items require — the count
  `readme-story` states, and the assertion that the workflow still emits free
  attestations — and only while no other stream holds that file. Every other
  `test/` file is out of bounds. B may also do *preparatory* reading of the 16
  outstanding upstream commits: building the list and its context, not recording
  verdicts. The classification itself is `w2-upstream`, which stays BLOCKED on
  `upstream-toolbar-overflow` precisely so it is not done against a moving
  target; feature additions found during that reading still go through their
  decision gate. Its provenance changes have also landed on the integration
  branch. The disjoint-file rule still applies to any remaining work.

**After A lands (now the integration branch's state):**

- **Stream C — `w2-sec08`, then `w2-f03`, as one exclusive broad security
  stream.** These are not parallelisable with each other or with anything else
  that touches `src/`. Path validation lands inside SEC-08; sender/frame
  validation follows in F03. Expect this to be long — it is the five-step
  sequence the audit fixed, and it carries the full benchmark set above.
- **Stream D — Mermaid**, in its own renderer worktree, **only while it does not
  conflict with C**. Serial within the stream:
  `mermaid-cold-cache-source` → `mermaid-block-identity` → `perf-mermaid-sweep`.
  Each depends on the identity model the previous one establishes. If C is live
  in `src/renderer.js`, D waits — do not attempt region-level sharing of that
  file.
- **Stream E — UI keyboard and menu work:** `w2-kbscroll` and
  `upstream-toolbar-overflow`. Mostly CSS and event handling, largely disjoint
  from C's boundary work, but it still touches `src/renderer.js` — so it yields
  to C.
- **Stream F — performance:** `table-breakout-perf` first, as the largest
  measured remaining cost. `perf-node-count`'s **measurement and evaluation are
  autonomous and may start here** — the bench has to derive a candidate
  threshold before the maintainer can decide anything; only *adopting* a
  threshold and acting on it waits on the gate. `n16-insert-anchor` is gated on
  scope and design and does not start until the maintainer decides — starting it
  before that is speculative work that may be discarded.

`w2-hygiene`, `w2-privacy` and `rv4-nth` are small and can be slotted into
whichever stream owns the files they touch, rather than being given streams of
their own. `w2-privacy` in particular is now a narrow `src/main.js` change, so it
belongs to whichever stream holds that file. `w2-release`, `fullrun`, `shots`,
`final-cleanup` and `user-verify` are the closing sequence and run in the
integration worktree with nothing else in flight.
`diagnostic-log-hardening` sits **after** that sequence entirely: it is deferred
out of wave 2, and it takes `src/main.js` when no other stream holds it.

### Quality gates are per stream, not per milestone

Parallelism must not dilute any of this. **Every stream runs the full loop for
every unit of work it takes on:**

1. **Baseline** — measurements and a green targeted suite *before* touching
   anything, so the after-number has something to compare against. This is
   Sol's execution at high reasoning effort against unmodified source, alongside
   Astra's research and read-only test *design*. No product edit and no new
   test or harness record exists yet at this point.
2. **Scoped implementation by Sol at high reasoning effort** — only the files
   the stream owns.
3. **Targeted suite, written by Sol at high reasoning effort** — the narrowest
   suite that covers the changed behaviour.
4. **Isolated revert proofs, recorded by Sol at high reasoning effort** — each
   fix gets a record with `expect` and `mustPass`; each is proven individually,
   not as a batch.
5. **Independent review in two fresh contexts** — the latest Sol and Luna,
   neither the agent that produced the work under review.
6. **Reviewer feedback returned to Sol at high reasoning effort** — including
   tests, automation and documentation — for validation and correction, with
   agreements and disagreements both surfaced. Re-run both
   reviews after any material correction. Stop when a round produces no new
   blocking findings.
7. **Performance comparison** against the stream's own baseline, per the gates
   above.
8. **Screenshots regenerated and actually viewed** for any visual change.
   Capturing a PNG is not verification.
9. **A clean diff** — reviewed, nothing unrelated, nothing swept in.
10. **One commit**, message stating the problem rather than the patch.

### Integration is serialised

- **One stream merges at a time.** Cherry-pick or merge into the integration
  worktree, never two at once.
- **After each merge, re-run the impacted cross-suites** — not just the stream's
  own targeted suite. A stream that was green in isolation can break a suite it
  never ran.
- **The full 13-suite `npm test` and the complete revert harness run at milestone
  boundaries only.** The full chain is ~11 minutes and the full harness takes
  hours; running them after every merge would stop the pipeline without adding
  information that the impacted cross-suites do not already give.
- **Run `--anchors` after every merge.** It is ~1 second and it is the only thing
  that detects anchor rot, which is the one failure this project cannot detect by
  testing. Merges reformat and move code; that is exactly the damage class.

### Machine-level exclusivity

Worktree isolation is not sufficient for everything. These take an **exclusive
machine lock, across all worktrees**:

- **The revert harness.** It mutates its worktree's files. Never run it
  concurrently with edits *in that worktree*, and never run two harnesses at
  once — they are CPU-saturating and the timings become meaningless.
- **Screenshot and focus-sensitive Electron suites.** They depend on window
  focus and compositor state, which are machine-global. A second Electron window
  appearing mid-capture produces a wrong screenshot, not a failure.
- **Any performance measurement.** A benchmark sharing a machine with a test run
  is not a measurement.

Kill stray Electron processes before every run — a leftover instance holds files
and produces confusing failures.

## Process controls

**Historical incident these controls exist to prevent a repeat of:** a single
opaque agent run once went five hours without a reportable status. The failure
was not the duration; it was that nothing was observable while it happened and
nothing was recoverable when it stopped.

1. **Split work into bounded behavioural units.** A unit is one behaviour that
   can be described, implemented, tested and reverted on its own. `w2-f22`'s six
   subtasks are the model. If a unit cannot be stated in a sentence, it is not
   bounded yet.
2. **Emit a checkpoint after every phase** — design, implementation, test,
   revert, review. Each checkpoint states what was done, what was verified, what
   is uncommitted, and what is next. A phase that produces no checkpoint is
   indistinguishable from a phase that produced nothing.
3. **Stop and report the exact blocker; do not explore open-endedly.** When
   something is genuinely undecidable — a gate, a contradiction in the evidence,
   a missing measurement — report it precisely and stop. Hours of speculative
   exploration are how a run becomes opaque.
4. **One editing owner per unit; every reviewer is read-only.** Sol at high
   reasoning effort edits product code, tests, automation and documentation.
   Independent Sol and Luna reviewers only read and report. Two agents editing
   the same unit produce
   interleaved changes that neither can account for, and that is as true of two
   role owners as it is of two reviewers.
5. **Parallelise research, review and test design early** — those are read-only
   and compose safely, which is why the two independent reviews run at once.
   **Never parallelise editing within a unit**, and never run a mutation harness
   while an edit is in flight in the worktree that harness will mutate.
6. **The integration owner updates this register** after every merge, every role
   handoff, every review round, every material correction and every status
   transition. One writer for this file avoids the merge conflicts that a shared
   tracking document otherwise guarantees — and a tracker that conflicts is a
   tracker people stop updating.

## Expected performance impact of the security work


Stated **only where the repository has evidence.** No estimate appears here that
is not traceable to a measurement or an enumeration already in the tree. These
are *expectations to be tested by the gates above*, not results — none of them
substitutes for a before/after measurement.

| Item | Classification | Evidence |
|---|---|---|
| `w2-sec08` | **Credible, noticeable interaction risk. Requires the full benchmark set above; magnitude unmeasured.** This is the one item here where a user-perceptible regression is genuinely plausible. | `docs/SECURITY-AUDIT.md` (SEC-08 deferred section) enumerates **18** synchronous `fs`/`path`/`os` call sites that become asynchronous IPC round-trips, and states that several *"sit inside the render pipeline whose ordering invariants are exactly what PERF-04/05/06 and the mermaid race work were about. This is where regressions would hide."* |
| `w2-sec08`, steady-state cost of the flags themselves | **Not classified.** | The four popups already run `nodeIntegration: false, contextIsolation: true` behind preloads, and no performance consequence is recorded for them — but an *absence* of a record is not a measurement, and a popup workload would not predict the main window's anyway. No number is offered. |
| `w2-f03` sender/frame checks, and the existing navigation guards | **Expected negligible** — a constant-time comparison on an already-asynchronous message boundary. Still measured, because it is on the IPC path, which the gate names. | No IPC handler timing exists in `docs/PERF-AUDIT.md` or `bench/BASELINE.md`. The expectation is stated as an expectation, not a result. |
| `w2-privacy` logging fix | **Expected neutral to slightly faster** in packaged builds, because the default path stops opening a stream and stops writing to disk. With the scope narrowed on 2026-09-02 this is the whole of the item — no rotation accounting is added here. | `src/main.js` writes to an append-only `debug.log` stream on every `log()` call in packaged builds. No logging measurement exists anywhere in the repository. |
| `diagnostic-log-hardening` | **Expected confined to the opt-in path.** Rotation adds per-write size accounting and periodic rename/truncate; redaction adds per-call string work. Both are unmeasured, and neither runs in a default packaged build, where no file is opened at all. | The default-off behaviour is established by `w2-privacy`; this item only changes what happens once `MARKALOO_DIAGNOSTIC_LOG=1` is set. |
| `sign-provenance` (free attestations) | **No runtime cost — CI-only.** Attestations are produced by the release workflow and change nothing the user executes. | The work is confined to `.github/workflows/release.yml`. |
| `w2-f22` | **Close-time only. Measured against a predeclared budget; gate CLOSED.** The work runs on shutdown paths — window close, `Ctrl+Q`, quit, update install — and does not touch the render or open path. It adds a shutdown IPC round trip and an all-tab dirty scan, which the gates name explicitly, so it is benchmarked rather than argued. The gate found a real defect and refused it: the first run reached **22.4936 ms (LF)** and **98.1947 ms (CRLF)** at 25 tabs × 2 MB with every tab edited, against a **16.7 ms** budget fixed beforehand. With the dirty answer maintained at the edit instead of recomputed at the close, the same observations are **1.002 ms** and **1.2792 ms**, and every observation clears the budget across two subsequent runs with 0 failures. | `bench/BASELINE.md`, *The F22 shutdown-approval gate* — method and all three runs; `docs/PERF-AUDIT.md` PERF-10 — the defect and the fix. Matrix 50 KB / 500 KB / 2 MB × 1 / 10 / 25 tabs; bounded to ≤25 tabs and ≤2 MB per tab. The earlier one-fixture characterization (worst p95 3.09 ms, worst sample 3.78 ms) is kept as history in group A and is superseded. |
| CSS normalisation (any sanitizer/theme change) | **Secondary, unmeasured risk.** Per-attribute and per-element CSSOM work on every sanitize; no style-heavy fixture exists to measure it with. | `docs/SECURITY-AUDIT.md` — `style.cssText` round-trip and `new CSSStyleSheet()` + `replaceSync()`. See *Style-heavy fixtures: benchmark CSS normalisation* above. |
| `w2-hygiene` | **Not classified.** | Dead-code removal has no measured effect recorded here. Payload reductions elsewhere in the fork were measured individually; this item has not been. |

The one number this repository *does* have for the security direction is the CSP
work: every directive in the main-window CSP was chosen by a runtime probe that
reported what stopped working (`docs/SECURITY-AUDIT.md`, SEC-09) — a method to
copy for SEC-08, not a performance figure.

---

## Completed recently

Short and pruned deliberately; the permanent record for each of these is in the
audit documents and the commit history.

| Item | Commit | What landed |
|---|---|---|
| F43 follow-up | **`db7b960`** — *Harden Mermaid edit sessions and F43 regression coverage* | Removed fallback source reconstruction; Mermaid edits now **fail closed** on ambiguous or stale state; navigation and placeholder probes made exact and hermetic. Touched `src/renderer.js`, `test/test-mermaid-render.js`, `test/test-render-patch.js`, `test/test-render-security.js`, `scripts/prove-table-fixes.js` (+1,857 / −136). The two open Mermaid **correctness** items in group C (`mermaid-cold-cache-source`, `mermaid-block-identity`) are the remainder of this surface; `perf-mermaid-sweep` is a separate performance question in the same code. |
| F43 / N18 | `1132fc7` | Hardened block-placeholder assembly (per-render nonce tokens, so a decoy placeholder in a code span cannot capture the real diagram) and restored the Mermaid source attribute. |
| `w2-ci`, `w2-docs`, `w2-f23`, `w2-f25` | various, through `a80c813` | The wave-2 checkpoint: security, hygiene, CI and payload work. All four are `w2-release` prerequisites and are **done**. |
| Release 0.4.0 | `eae1429` | The release the register's remaining work builds on top of. Check `package.json` for the version actually on `main`. |

### Markaloo rebrand and responsive layout - released 0.8.0 / COMPLETE (2026-10-16)

- [Markaloo 0.8.0](https://github.com/lostinsea/markaloo/releases/tag/v0.8.0)
  is public. The annotated tag points to exact source
  [`e2fa6e4d1167009c819f2333cb712afa0b8ba602`](https://github.com/lostinsea/markaloo/commit/e2fa6e4d1167009c819f2333cb712afa0b8ba602).
  [Release run 38961336130](https://github.com/lostinsea/markaloo/actions/runs/38961336130)
  passed Windows, Linux, macOS, attestation and publication jobs. The tag push
  started the only run; no duplicate dispatch or old tag was changed.
- The user-supplied feather is the app icon. The app, repository, menus and new
  download filenames say Markaloo. The old app ID, `%APPDATA%\Folia` profile,
  updater cache and Windows install folder stay for existing users. The old
  release feed serves the new `latest.yml` with version 0.8.0 and the Markaloo
  installer. The corrected installer checks for both current and old processes;
  no live installed upgrade was attempted.
- Wide-TOC tables, narrow split panes, long inline links/code and native
  Mermaid labels use the reviewed responsive layout. Very narrow panes keep a
  reachable horizontal-scroll fallback. Authored diagram styles and dark
  border/connector settings remain. Responsive: 28/28; tables: 215/215;
  profile: 60/60; corpus: 335/335; TOC: 30/30; reading: 296/296; theme:
  398/398; strict packaged archive: 416 passed, 0 failed. The layout,
  rebrand and installer regressions have individually proven reverts.
- First combined Sol review found that the installer fallback could miss a
  running old `Folia.exe`; Luna found no significant issue. The installer was
  fixed and rebuilt, and R952 proved the fallback guard with its unrelated
  checks still passing. Fresh independent Sol, Terra and Luna reviews found no
  significant issues.
- All nine downloaded assets match GitHub sizes and SHA256 digests. The three
  update feeds match version, filenames, sizes and SHA512 of their four target
  files. Both Windows executables, the Linux AppImage and deb, and the macOS
  dmg verify the release workflow, tag and exact source commit.
- The downloaded portable Windows app was opened with a disposable isolated
  profile: its window, feather icon, welcome screen and version 0.8.0 were
  viewed. The downloaded installer also reports Markaloo 0.8.0, but was not
  run. No PC installation or live old-to-new upgrade was performed.
  Windows/macOS are unsigned; the existing macOS auto-update signature limit
  remains. Linux/macOS user interfaces were not tested live. The known legacy
  tab IPC and Mermaid instrumentation suite failures remain separate.
- The parent session independently checked the public release, source tag,
  successful jobs and old-feed 0.8.0 response. Downloaded asset, attestation
  and portable-UI evidence is in this session's `files/release-080/` and
  computer-use observation.

### `mermaid-dark-boundaries` - released 0.7.1 / COMPLETE (2026-10-16)

- [Folia 0.7.1](https://github.com/lostinsea/folia/releases/tag/v0.7.1) is public.
  Exact tagged source:
  [`bd0a6a9429ec6e38bed37547cd622c1fa1596de6`](https://github.com/lostinsea/folia/commit/bd0a6a9429ec6e38bed37547cd622c1fa1596de6).
  [Release run 38924867380](https://github.com/lostinsea/folia/actions/runs/38924867380)
  passed builds, attestations and publication. Tag push started the only run.
- Dark ordinary borders and normal arrowed/non-arrowed connections use 1.5px;
  lifelines stay 2px. Faint neutral borders use muted `#74818f`.
  The user explicitly chose "Use this subtler version" and later requested these
  widths. Authored/stronger strokes, semantic colors, dashes, light mode, text,
  fills and markers retain their behavior. Detailed coverage and exceptions:
  `docs/CUSTOMIZATIONS.md`.
- The user installed `0.7.1-local.1` after handling Windows administrator prompts.
  Installed EXE/ASAR hashes match the approved private package; shipped source
  hashes match. The user reports their diagrams look good and said "proceed".
  Stable promotion changes metadata, not that accepted product code.
- Astra investigated; independent Sol/high and Luna/high reviews agree on no
  significant issues. Focused native controls pass 246/246. Width/ownership
  proofs R935/R936/R938/R942/R943 are individually exact PROVEN.
- Stable local and downloaded Windows archives pass strict checks 414/414.
  Both actual packages pass 11/11 isolated runtime checks: dark/light rerender,
  normal/high zoom, preview, special participants and popout SVG. Captures were
  viewed. All shipped source/resources, version/lock and updater target match.
  The downloaded installer and portable contain identical application payloads;
  downloaded EXE/ASAR also match the checked local stable package.
- Every downloaded asset matches GitHub's size and SHA256. All three feeds match
  version, target names, sizes and SHA512. All five runnable binaries verify
  exact source, signer, workflow, tag and run attempt. The exact commit is pinned;
  a tag ref alone is not immutable. Feeds/blockmaps are not provenance-attested.
- Styling adds render work, not scroll work. Earlier 2px/3px measurements are in
  `docs/PERF-AUDIT.md`; final 1.5px/2px widths and configured-source costs are not
  freshly benchmarked. No general performance or full ordinary-CI-green claim.
  Tagged-source ordinary CI still stops at 33/34 on legacy renderer IPC `invoke`.
  Existing instrumentation failures and P2 follow-ups remain separate.
- Packaged CDP does not expose PDF printing; unchanged native-source PDF controls
  remain valid, not a new packaged-PDF result. Initial tool failures are retained.
  Windows/macOS remain unsigned; macOS auto-update retains its signature limit.
  Linux/macOS builds and provenance do not prove live UI testing on this PC.
  Stable 0.7.1 was not installed; the user's local test build is left untouched.
- Evidence: `private-widths-*` and `release-071-*` receipts in session `b0dbcd9e`;
  downloaded UI captures are in `tmp/release-071-published-smoke-r1/`.

### `reading-improvements` - released 0.7.0 / COMPLETE (2026-10-15)

- [Folia 0.7.0](https://github.com/lostinsea/folia/releases/tag/v0.7.0) is public.
  Exact tagged source:
  [`f2fb46dd2d6366fb7279b39a4ad3df8cb5d5d7ec`](https://github.com/lostinsea/folia/commit/f2fb46dd2d6366fb7279b39a4ad3df8cb5d5d7ec).
  Reviewed feature: `d134e71c80ac7f077a67090b7be4afe5a304555c`.
- [Release run 38848188455](https://github.com/lostinsea/folia/actions/runs/38848188455)
  passed all platform builds, attestations and publication. The tag push started
  it; no duplicate dispatch or tag replacement was used.
- Shipped: remembered closed/TOC/Notes drawer, original sticky table headers,
  persistent visible-owner File Updated notice and 2px dark Mermaid connectors.
  The notice clears on explicit Dismiss, accepted Reload, committed departure
  or affected-document close. Authored diagram styles and light mode remain.
- Astra investigated; independent Sol6.1/high and Luna6/high reviewed design,
  implementation and release preparation. Final reviews have no blocker.
  Luna's nested-header finding is fixed and regression-covered.
- Focused source suite: 50/50. TOC: 30/30; tables: 215/215; theme: 398/398;
  isolation/empty-Prism controls: 40/40. Release-candidate reading/TOC reruns
  pass. R932-R935 are individually exact PROVEN with passing controls.
- Strict built-archive checks pass 414/0 locally and in the Windows release job.
  The downloaded portable has the same executable and archive as the checked
  local package. All shipped source/library/font/asset bytes, extra resources,
  version, production isolation flags and updater repository match.
- Actual local and downloaded Windows payloads each pass 29/29: real process
  drawer restarts, native wheel, table boundaries, normal/split 100/200 zoom,
  current TOC, dark/light authored Mermaid styles and real watcher notice
  lifetime/actions/owner changes. Captures were viewed. Diagnostics stay off.
- Every asset was downloaded and matched by size and SHA256. All three feeds
  match target versions, filenames, sizes and SHA512. All five runnable assets'
  provenance verifies exact source, signer, workflow, tag and run attempt.
  Feeds and blockmaps are digest-checked, not provenance-attested.
- Matched scrolling showed no observed cadence regression on the tested
  Windows/Electron runtime: median frame-p95 +0.2ms normal / +0.1ms split;
  added table callback p95 0.10ms. Settled scrolling has no geometry reads or
  viewer scans. These are local measurements, not a universal FPS guarantee.
- The old Mermaid harness still fails before its first assertion on unchanged
  main and candidate. Ordinary CI's tab harness stops at 33/34 with an undefined
  legacy renderer IPC `invoke`; no full ordinary-CI-green claim is made.
  Existing P2 follow-ups remain deferred; production isolation is not weakened.
- Windows/macOS remain unsigned; macOS automatic updates retain their signature
  limitation. Linux/macOS artifacts were built and verified, not live-UI tested
  on this Windows PC. No app was installed or updated.
- Evidence: `release-070-*` logs/JSON/downloads in session `b0dbcd9e` artifacts;
  viewed captures in `tmp/release-070-local-r1` and
  `tmp/release-070-published-ui-r1`. Initial verifier-initialization failures
  are retained; both passed serial retries. Previous worktrees, the running
  installed app and private evidence stayed untouched. No force push,
  protection bypass or global credential change was used.

### `left-toc-tracking` — released 0.6.0 · COMPLETE

- Owner and sole register writer: the isolated `folia-left-toc-tracking` stream. Feature: `85c1183f3a2ea325046bb5740ad0f34bc6f09f1a`. Normal main integration and tag `v0.6.0`: [`0030b720961c8925d985e48e6e211d5d8da1f348`](https://github.com/lostinsea/folia/commit/0030b720961c8925d985e48e6e211d5d8da1f348).
- [Folia 0.6.0 is published](https://github.com/lostinsea/folia/releases/tag/v0.6.0). The [release workflow](https://github.com/lostinsea/folia/actions/runs/38777442670) passed all builds, provenance and publication. The tag push started it; no duplicate dispatch was made. Reviewed release notes are present.
- Shipped: left TOC, H1-H6 current-section tracking and the user-approved one-at-a-time TOC/All Notes drawer. Investigation, separate PoC, independent Sol/Luna design/change reviews, exact revert proofs and viewed UI are complete. Feature evidence remains TOC 30/30, themes 398/398, tables 215/215 and focused isolation/empty-Prism controls 40/40.
- Strict built-archive packaging passed 414/414 locally and in the actual Windows release job. The local unpacked app and downloaded portable each passed 23/23 production-path checks, including 48 H1-H6 samples across normal/split view at 100/200%, skipped levels, long H6 sections, clicks, drawers, tabs/reload and narrow layout. Node-off, context isolation, sandboxing, the fixed-method bridge and every packaged product-source hash were verified. Each app's three captures were viewed.
- Every published asset was downloaded; sizes and GitHub SHA-256 digests match. All three update feeds match their published target names, versions, sizes and SHA-512 digests. All five binaries' provenance verifies against the exact source commit, tag, signer workflow and hosted release run. Feeds/blockmaps are digest-checked, not provenance-attested. A tag name is not inherently immutable; verification pins the commit.
- Evidence remains in this feature session: `release-060-strict-packaging.log`, `release-060-local-r5/`, `release-060-published-r2/` and `release-060-downloads/`. Failed harness attempts and transient verifier-initialization failures are retained; the two verifier failures passed serial retries. No dependency or product-source changes were needed after the reviewed feature, and documentation-only updates did not rebuild the app.
- Scrolling scope remains measured, not universal: frame p95 was about 31.3ms before/after on the tested runtime, with added CPU/style work. The final 1,001-heading split initial callback reached 26.3ms; the earlier 27.1ms observation remains. These are callback timings, not total opening time. High-refresh displays and unobserved CSS animation remain unverified. See `docs/PERF-AUDIT.md`, "Left TOC tracking", for the full method and limits.
- Windows/macOS builds remain unsigned; macOS automatic updates retain the signature-validation limitation. Linux/macOS binaries were built, downloaded and provenance-verified, not launched on this Windows PC. Existing P2 deferrals and known render-patch baseline failures remain unchanged; no full ordinary-CI-green claim is made.
- Nothing was installed or updated on this PC. Primary checkouts, the running installed app and previous release evidence were not changed. No force push, protection bypass or global credential change was used.

---

## Open work tracked elsewhere

Work that is documented as open in the tree but has **no tracker ID**, and is
therefore not one of the 24 items above. It is listed so the register's boundary
is explicit rather than implicit. Give any of these an ID and promote it to a
group above if it is picked up.

| Work | Where it is recorded | Status there |
|---|---|---|
| The partial-reuse removal path — many removals *with* some reuse — is unmeasured and likely still quadratic; the 5 MB leg remains super-linear, and the render-cost guard covers it rather than a fix. | `docs/PERF-AUDIT.md`, "Still open". It was also the first bullet of `README.md`'s old *Planned next* list, which now links here instead — so this document is the only place it is still visible outside the audit. | Open, unmeasured. |

## Where the permanent detail lives

This register is intentionally thin on background. When an entry above is not
enough:

| Document | What it holds |
|---|---|
| `docs/SECURITY-AUDIT.md` | Every SEC finding, its evidence, its fix, and its deliberate deferrals. |
| `docs/PERF-AUDIT.md` | The PERF findings, the measurement methodology, and the fixtures. |
| `bench/BASELINE.md` | Every benchmark measurement with the method used to get it. |
| `docs/CUSTOMIZATIONS.md` | What the fork changed and why, so an upstream merge cannot silently undo it. |
| `.github/copilot-instructions.md` | How work is done here: the mandatory model-role assignment in summary, test discipline, the traps, the conventions. |
| `docs/BUILD.md`, `docs/RELEASE.md` | Build, signing and release procedure. |
