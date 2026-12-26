# Customizations

This document tracks custom modifications made to the forked repository that differ from upstream.

## Approach

We use an **overlay customization system** to make it easy to maintain customizations across upstream merges:

- **custom-styles.css** - Style overrides loaded after base styles.css
- **custom-tabs.js** - Tab management functionality loaded after renderer.js
- **custom-performance.js** - Performance optimizations loaded after renderer.js

This approach means after an upstream merge, you only need to ensure these files are:
1. Still present in the repository
2. Still referenced in index.html

> **Scope of the overlay convention (updated).** The overlay is still the
> preferred home for *behavioural* customizations, and the files above are still
> the first place to look. But this fork no longer tracks upstream by wholesale
> merge — upstream changes are now taken as targeted cherry-picks, evaluated
> individually. Keeping `main.js` / `renderer.js` byte-clean against upstream is
> therefore no longer a binding constraint, and the security and performance
> work (see `SECURITY-AUDIT.md` and `PERF-AUDIT.md`) edits those files directly.
> Such edits are kept tightly scoped and commented with their finding ID so they
> can be offered upstream later. Do not read point 2 under "Benefits" below as
> forbidding that.

## Custom Features

### Heading folds and anchors

Folds and TOC aliases follow verified heading source intervals, not labels or
reused DOM nodes. Exact edits move the surviving interval even when another
heading has the same label. ATX marker edits keep a leading BOM outside that
interval, so another edit before the next paint can still rebase it.
Deleting from one quoted ATX marker to the next identical marker keeps the
second heading's fold and alias when the retained quote prefix exactly matches
the removed prefix. The surviving marker and body, not the first quote prefix,
own the identity.

Each pending Save retains its own fold checkpoint. If a newer draft paints
first, an untouched heading can share its fold with each checkpoint whose
whole source interval survives; only an accepted Save receipt installs the
baseline, and the saved parser must still confirm the heading on Discard or
reopen. Deleted and recreated headings do not share by equal bytes alone.
Adjacent authored HTML roots can certify a heading's fold without becoming
editable or proving a reading stop. The fold proof matches the rendered heading
and exact source tag edges at the lexer-consumed occurrence, even if emoji
expansion makes it match a hidden reference title. A pure EOF sibling append
preserves repeated authored headings at their verified intervals when the
number of occurrences stays unchanged. Section context searches only up to the
next heading or the context cap, even when many authored headings share one
physical line.
Typing splices share unchanged provenance
nodes with Save and Undo checkpoints rather than copying the accumulated
state. Closed documents retain saved folds and aliases in a bounded
window-local cache.

### Selecting heading text

- A new mouse text-selection gesture that overlaps a heading does not toggle
  its section, including when it selects the same range again.
- Plain clicks still toggle all six heading levels. Heading links, keyboard
  activation and selections elsewhere keep their existing behavior.
- Browser `selectstart` distinguishes a new selection from a click that clears
  an old selection. The click still checks the live heading range. It does not
  delay clicks to predict a later double-click.
- `test:heading-selection` checks the actual delegated listener without the app.
  The separately selected `--heading-mouse-native` fixture checks real browser
  mouse input in one disposable window, not the full app or physical devices.

### Explicit code languages in rendered tables

- A complete cell can hold a multiline backtick fence:

`````markdown
| Label | Snippet |
| --- | --- |
| Example | ```rust
let answer = 42;
println!("{answer}");
``` |
`````

- Use standalone, top-level Markdown tables at document start or after a blank
  line. A raw-code row needs both outer
  pipes; the closing fence starts at column zero and resumes the row with a pipe.
  Header cells and multiple cells in one row are supported.
- Use at least three backticks. A closer needs at least the opening width.
  Use a longer outer fence when the body contains a closing-looking line.
- In every header and body cell, spaces, tabs and blank LF/CRLF lines may
  surround one fence. These bytes stay in Source; rendered code and Copy use
  only the code body. Other text or a second fenced block is not padding.
- A complete header with a matching delimiter wins an ambiguous text/code
  reading. A failed header probe leaves ordinary Markdown unchanged.
  An ordinary code block cannot supply table cells.
- Whole-cell paste into an ordinary table cell accepts this exterior padding.
  Promotion to the literal editor keeps the supplied line endings unchanged.
- A complete row's final pipe ends that row. A separate code block below it
  does not become another cell.
- Name the language explicitly. All locally bundled Prism grammars and aliases
  are available. Unknown and unlabelled fences stay plain code; no language is
  guessed or downloaded.
- Pipes, quotes, backslashes, HTML, emoji names and Markdown inside the fence
  stay literal. They do not need HTML entities or table escaping.
  Copy copies the body, without the fence or language label.
- Raw cells use literal textareas in the Table edit popup. Paste a complete
  whole-cell fence into an ordinary cell to switch it to the literal surface.
  Invalid or unfinished drafts keep the popup open without changing the source.
  Ordinary inline backtick spans are not treated as raw cells.
- Update changes the document, not disk. Save stays explicit. No-op edits keep
  the original source, including its BOM and line endings.
- Opening recognized Markdown preserves its original BOM, line endings and text.
- Local Undo/Redo keeps exact line endings when its saved version is unambiguous.
  An uncertain history result keeps the draft but blocks Update and structural
  changes. Cancel and reopen the table rather than guessing its source.
- A missing closer shows the affected remainder literally with a warning.
  A raw table with an uncertain Markdown block boundary shows its unchanged
  source through EOF with a separate warning and no table-edit authority.
- Authored inline HTML code can also declare a language:
  `<code class="language-rust">let answer = 42;</code>`. `lang-*` works too.
  This HTML form still needs Markdown/HTML escaping; raw fenced cells do not.
  Conflicting HTML language labels stay plain.
- Highlighting keeps source and copied text unchanged. Search counts one logical
  match across token colors and clears without deleting tokens. Inline code wraps;
  raw preformatted code keeps its whitespace and source-bound Reader mapping.

### Filtered table popup wrapping

- The footer's **Word wrap** checkbox starts off and applies to current and
  later pages, including responsive collapsed values.
- Wrapping leaves filters, sorting, page size, source values and exports alone.
  Header resizing recalculates wrapped row heights.
- The bounded Windows fixture and exact toggle revert passed, including narrow
  footer and collapsed long-token checks in both themes.

### Search visibility and focus

- Visible search reserves its actual height above Reader and Split.
  Sticky table headers, heading jumps and search navigation use the remaining
  viewport below it. Closing search restores the full reading area.
- Search uses thinner vertical padding without shrinking its input or buttons.
  Wrapped controls and window resizing update the reading boundary through layout.
- A closed search panel is inert and releases its own focused input.
  Closing it still cancels pending search and clears matches.
- Focus outside the search panel stays where it is.

### Windows Folia settings import

- Normal profiles use Markaloo/Markaloo-dev. An explicit relocation stays selected.
- A disconnected stdout or stderr pipe does not interrupt Main's file-open
  handoff. Only console `EPIPE` errors are ignored;
  development console output and opt-in file logging keep their existing gates.
- Only packaged Windows startup imports the default Folia profile, before Main
  opens storage. Development, macOS and Linux do not import production Folia data.
- The copy includes window/update settings, document-session files and LevelDB
  data, including numeric WAL files. It excludes locks, diagnostic logs and caches.
- Windows holds the existing LevelDB LOCK exclusively while copying. A temporary
  sibling is published only after the copied files match the source snapshot.
- Existing Markaloo state is never overwritten or merged. Busy, malformed or
  incomplete imports stop with a warning and keep Folia available.
- Unsaved editor text is not persisted and is not recovered by this copy.
- Setup attempts registered Folia removal only before writing new payload,
  shortcuts or associations. Stock `/S` selects silent removal; `--updated` keeps
  app data, with `/KEEP_APP_DATA` as in the pinned template. Removal may precede
  successful import. `/S` does not prevent the old uninstaller from closing apps.
- Elevated setup skips per-user removal. Install folders cannot overlap the
  current user's default Folia/Markaloo profiles, including development profiles.
  Arbitrary profile relocations and other users' profiles are not discoverable
  by this setup hook.
- A cleanup attempt that fails warns and leaves first-start import enabled.
  No post-quit waiter or installed-app uninstall path remains.
- Installer helpers/native transaction providers are not required by normal
  startup. The installer uses electron-builder's normal flow. Its custom
  running-app check never closes apps, but ordinary assisted all-users elevation
  skips that check in both instances. Elevation alone does not show a migration
  warning or promise that settings will be copied.
- `test-legacy-install.js` exercises disposable copy output and closed startup/
  process mocks. Its PowerShell source checks are not a real Windows lock,
  registry, uninstaller or installed-upgrade qualification.

### Windows update setup visibility

- The installed updater launches interactive NSIS with `--updated` and optional
  `--force-run`. It does not add `/S` or hide the setup window.
- A retry-safe launch failure releases the exact ready document that approved
  the launch. Electron can still report its frame as detached after renderer
  crash recovery; the release checks the live window, generation, and page
  session rather than that flag. An ambiguous launch stays frozen, and ordinary
  dialog ownership is unchanged.
- The ordinary Close/Quit commit deadline also uses the exact ready document
  captured at commit. If the renderer misses the deadline, Main releases that
  document and asks again. A lost or replaced page cannot receive this thaw,
  and a failed notification does not bypass the fallback question.
- For interactive `--updated` without explicit scope or destination options,
  setup lets stock NSIS skip the scope chooser only when exactly one registration
  matches the effective target and that folder contains the app and uninstaller.
  Otherwise the stock flow stays in charge. For a qualified all-users update
  that skips the chooser, canceling the standard UAC prompt cancels that attempt
  without installing, falling back or reopening the chooser. The registration
  supplies the scope; it does not identify which copy of the app launched setup.
- The MUI GUI callback sends the standard window restore synchronously for
  older clients that launch setup hidden. No queued restore remains to undo
  the stock page's later hide before all-users elevation. Silent setup skips
  the restore, and the uninstaller does not include the callback.
- Detachment, process-start acknowledgement, document approval and duplicate
  prevention stay unchanged. A started process is not a completed installation.
- Source/VM checks cannot qualify wizard visibility, UAC handoff or
  cancellation, or upgrade completion.

### Reading history foundation

- `src/reading-history.js` holds up to ten transient reading locations, including
  the current location. It is separate from document Undo and file history.
- Values are immutable. Staged jumps update the timeline only after their owner
  confirms real travel; canceled or stale work cannot replace a newer location.
- The shell loads the module before the renderer and tabs. The renderer's
  per-actual-tab consumer records TOC, fragment and genuine Search jumps using
  current instant-request completion and execution permits. Ordinary scrolling,
  mode/tab switches and Notes-panel jumps do not append history.
- A top-level literal HTML paragraph such as `<p>Runbook overview</p>` can be a
  reading-history stop. The source mapper checks the parser's exact source
  offset against the sanitized paragraph. If a Markdown reference title hides
  an identical paragraph, heading, or fenced code block, the reading map uses
  the exact source the parser consumed for the visible block. It does not join
  source spans across hidden text or change edit or search bindings. A later
  copy of a heading cannot stand in for a heading split by a hidden definition.
  The visible HTML paragraph and plain headings can still be reading stops
  when their exact source is known, even if the edit or search mapper missed them.
- After manual scrolling away from a saved destination, Back first restores that
  destination. This return leaves the entire timeline and Forward branch unchanged.
  The next Back visits the older entry. The oldest saved destination can also
  recover, but an empty tab cannot invent one. A text-free viewport does not block
  a saved checkpoint return. Ordinary traversal still needs a current location;
  a no-motion checkpoint return cannot traverse if that fresh capture fails.
- Input without movement does not consume an extra Back. Failed, interrupted or
  stale checkpoint restoration does not fall through to an older entry.
  Deliberate new jumps and Forward still capture the actual scrolled departure;
  only a successful new jump truncates Forward.
- Input cancellation precedes its owned intent/permit admission. A small scroller
  witness confirms movement before enabling checkpoint return; restoration is not
  movement evidence. Source/layout changes discard unproved witnesses, while a
  confirmed return keeps its semantic destination and obtains fresh restore authority.
- Changing the split-view scroll driver cancels its old queued follower update.
  A real scroll or explicit preview navigation schedules a fresh update; a
  no-motion editor click cannot retarget the previous driver's queued work.
- Earlier Mermaid flowcharts do not block Back/Forward or Edit position when
  the renderer owns the SVG and its live clip proves it is above the viewport.
  Visible, touching, or unverified diagrams still cannot supply a reading
  position. Diagram layout and rendering are unchanged.
- Clearing an owned Mermaid breakout for Split refreshes the reading binding
  even when there are no tables, so Edit can restore the saved text position.
- A resize that changes the viewer's breakout budget refreshes the reading
  binding even if the diagram's own layout styles are unchanged. The first
  TOC jump can then record where Back should return.
- Typing coalesces one owned destination and captures its origin before debounce.
  Before the first preview, Back cancels that pending query and recovers its
  origin rather than consuming an older entry. Availability is published after exact request
  admission, even without older history; a no-travel return does not fabricate a
  location, change the committed revision or discard Forward.
  An uncommitted preview retains a recoverable Back without inventing a reached
  entry. Manual interruption and tab changes end coalescing without losing that
  tab's origin or last reached destination. Passive highlight repair cannot jump.
- Named Back and Forward toolbar buttons precede Reload. They share the guarded
  current-tab action with main-document shortcuts: Windows Alt+Left/Right,
  Linux Ctrl+Alt+- / Ctrl+Shift+-, and macOS Control+- / Control+Shift+-.
  Command-minus remains zoom. Recognized blocked/exhausted history chords cannot
  fall through to minus-zoom; plain Left/Right retain file-history behavior.
- The first Edit click can keep an unchanged passage below Mermaid diagrams,
  or keep Preview inside the same drawing as the pane narrows. Raw goes to the
  matching source line or that drawing's fence opener, including when two
  diagrams have identical code. For a point inside a drawing, Edit uses the
  Split pane's effective CSS zoom, not a rounded height estimate. Raw moves
  only when Preview verifies that the same point is visible. With unchanged
  source, Exit uses the current Split Preview point inside the drawing, not
  the old Reader position. Neither mode change adds a Back/Forward stop.
- Updating an existing table in the visual cell editor can use the same
  non-blocking Preview path as typing, with unchanged Mermaid drawings left
  mounted. Update renders the exact adopted source; Markdown parsing and
  sanitization still run over the whole document. Insert and Raw edits that
  change a Mermaid fence keep their existing render paths.
- With unchanged source, Edit and Exit can also keep the same visible table
  cell when a tall table fills the viewport. The table wrapper must own only
  horizontal scrolling; vertical placement follows the document, not the
  row's old pixel offset inside the rewrapped table. Raw Source opens at the
  matching cell's source on Edit. When the general reading location lands on
  the pinned header, Edit and Exit instead use the visible body of that same
  table. If the header wraps taller, the cell moves just below it.
  Split defers browser scroll anchoring after this paired placement until
  the next pane intent so a stale browser anchor cannot move Preview alone.
  The guard lives on the pane wrapper, outside the Preview subtree that
  reading history verifies before recording a departure.
  Split refreshes the column handles before measuring table overflow so
  their old Reader width cannot trigger a delayed rewrap and move the cell.
  `npm run test:editor-scroll` checks at two window widths that wheel-scrolling
  deep into a pinned table, then clicking Edit and Exit, keeps the same source
  cell, and that the first Split TOC jump records a Back stop.
- In the main document on Windows, trusted mouse buttons 3/4 request Back/Forward
  on press, not release. Both phases cancel the browser default there, including
  when app navigation is blocked or exhausted. Editable targets or focused
  editors do not navigate.
- Windows reading history does not consume separate native Back/Forward commands.
  Native-only devices and special keyboard buttons may therefore lose this route;
  toolbar buttons and main-document Alt+Left/Right remain available. Linux/macOS
  keep the existing native-command receiver and do not install the DOM mouse adapter.
  Main/preload bridge contracts stay unchanged. Physical-device behavior after
  this source correction remains unqualified.
- Windows mouse reading-history commands do not cover sandboxed `@@@html` panels.
  Use the Back/Forward toolbar buttons there. Alt+Left/Right delivery is not
  promised while focus is inside a panel.
- Location capture/restoration uses the dynamically read production adapter,
  not an outer-only fallback. Its Source-backed text values retain the complete
  supported nested chain and both horizontal axes. Back/Forward restore with one
  permit through inner and outer requests; no traversal can renew authority
  between them. Optional capture refusal never disables an otherwise permitted
  document jump.
- `npm run test:reading-history` runs the Node model suite and is included in
  the standard feature gate. Packaging checks cover the source allowlist and
  loading order. `test:reading-consumers` exercises actual renderer/core/toolbar
  bodies with controlled location/native-request ports, plus composed actual
  Source/producer/location-adapter TOC-to-toolbar traversal, including a nested
  both-axis origin. `test:reading-controls` covers the platform routes and
  bridge. Both are in the feature gate. These Node results are not real-app,
  native device or built-archive qualification.

### Reader visual qualification

- **Default for every release:** controlled visual inspection in a disposable,
  owned window. It is not a fallback after another image-matcher investigation.
- Logical, Source, DOM, geometry and nonempty-capture checks do not prove the
  intended text, loading state and TOC were actually displayed.
- Automatic frame/content correlation is not established. This is a test
  limitation, not a diagnosed product defect.
- Do not repeat colored-marker/region, fixed-RAF/sleep or generic image-matcher
  approaches each release. Reopen automation only with concrete new capability
  or evidence addressing that correlation AND explicit user approval.
- Never turn another failed capture-fix attempt into a newly discovered manual
  fallback. Keep original images, discrepancies and false acceptance results.

**Opt-in hold mode; bounded Windows verification**

- `test/test-reading-history-native.js` defaults to its ordinary logical run,
  automatic captures and owned teardown. It does not stop for inspection.
- The exact opt-in switch is `--reader-inspection-holds`. The test-only controls
  live in `test/reading-history-inspection.js`, inside the existing owned window.
  No new native dialog, external application, stdin channel or window is used.
- The mode holds initial Alpha, actual TOC Beta, document Back Alpha and final
  Forward Gamma. Continue removes the controls and takes one original image
  before advancing. Cancel, timeout or owner interruption fails into owned
  teardown; no automatic continuation or capture retry is allowed.
- Each hold has a Main-owned 30-second limit, including panel installation.
  Four holds allow at most 120 seconds of deliberate waiting. Interrupted
  cleanup has a separate one-second bound. The existing startup watchdog stays
  at 180 seconds and observer watchdog at 240 seconds. If these bounds cannot
  support an inspection, stop for a scope decision; do not extend them silently.
- Source-point, document, focus and history checks detect control interference;
  they do not prove displayed pixels. The mode keeps the ordinary logical checks,
  fixture, dialog guards and first-Search-debounce sequence unchanged. The first
  three holds in the ordinary journey end before its manual/Search journeys.
  Its final Gamma hold starts only after the critical first-Search-debounce
  sequence has completed.
- Inspection records retain action identities, Source positions, operator
  actions, errors and image paths/hashes. Initial Alpha adds `00-alpha-initial`;
  Beta and Back Alpha retain `01-beta-recorded` and `02-alpha-back`; final Gamma
  retains `05-forward-gamma-preserved` without adding another image.
  The extra image adds no logical PASS. Continue is not visual acceptance:
  receipt `visualAcceptance` stays null and image `viewed` stays false.
- Controls leaving the DOM does not prove they left the captured frame. Inspect
  the original images too; keep stale, obscured or mismatched images as failures,
  without relabeling or recapture.
- Node-only controls: `node test/test-reading-history-inspection.js`. These do
  not launch Electron or establish native focus, display or capture correctness.
- `--windows-history-keys` selects a separate Windows-only journey instead of
  the ordinary run. It uses trusted Alt+Left/Right at empty and exhausted history,
  at real Alpha/Beta/Gamma locations, and while the empty Search input has focus.
  Combine it with `--reader-inspection-holds` for the same four controlled
  endpoints. Keyboard images use the separate `keys00` through `keys03` names.
- Keyboard source-only controls remain in
  `node test/test-reading-navigation-controls.js`.
- **Bounded keyboard Windows verification:** 31 logical checks, ten
  Electron-delivered Alt+Left/Right attempts (four traversals and six guarded or
  exhausted attempts), four controlled endpoints and all four original images
  viewed. This does not qualify physical keyboard devices, OS-global routing,
  in-flight Search, other focus/modal guards, the wider matrix, other platforms,
  performance or release.
- `--reading-history-noop` selects a separate same-position TOC journey. After
  Alpha/Beta/Gamma and Back to Beta, repeat the real Beta TOC request. Its actual
  completion must report `no-observed-travel`; moved or unrecordable setup fails,
  without corrective positioning. One Back must reach Alpha, then Forward must
  reach Beta and the original Gamma without a duplicate stop or branch loss.
  This selector cannot be combined with `--windows-history-keys`.
- Combine the no-op selector with `--reader-inspection-holds` for initial Alpha,
  Beta after the no-op, Back Alpha and Forward Gamma. Original images use
  `noop00` through `noop03`; initial Alpha adds no logical PASS.
- **Bounded no-op Windows verification:** Root329/330 ordered 28, one genuine
  Beta TOC completion with `no-observed-travel`, and exact unchanged Source,
  viewport, document/Undo/Redo, Search, focus, zoom and availability. Back/Forward
  retain the original Alpha/Beta/Gamma branch without a duplicate stop or loss.
  Four controlled endpoints and all four original images were actually viewed.
  One independent safety snapshot passed; Root confirmed operational closure.
  Final independent test-slice reviews are a separate gate. Other failed jumps,
  timelines/lifetime, Search variants, modes, physical input, platforms,
  performance and release remain outside this bounded result.
- **Source-only/native-pending:** `--reader-branch-replacement` selects
  Alpha -> TOC Beta -> Back Alpha -> TOC Gamma -> Back Alpha -> Forward Gamma.
  Beta must exist Forward before the successful, observed-travel Gamma request.
  The final Back/Forward must expose exactly Alpha/Gamma, without obsolete Beta
  or a duplicate stop. Exact document/selection/Undo/Redo, Search, focus and zoom
  checks remain separate from the intended Source-position changes.
- This selector cannot be combined with `--windows-history-keys` or
  `--reading-history-noop`. With `--reader-inspection-holds`, it uses the same
  four checkpoint identities and bounds; image names are `branch00` through
  `branch03`. Pure source controls do not establish native or visual acceptance.
  Actual native verification and fresh final Sol/Luna reviews are later gates.
- **Bounded Windows verification:** 34 logical checks, four controlled endpoints
  and all six original images verified. This is not full Reader, wider matrix,
  other-platform, performance or release qualification.
- Every new owned invocation needs an observer bound to the exact switch and
  current entry/helper/source identities, fresh readiness, an exclusive slot
  and a separate exact grant. Old launch packets are not execution authority.
  No extra environment variable is needed. This document grants no execution.

**Bounded controlled-inspection procedure**

1. Use the authorized disposable window and isolated profile/evidence paths.
   At the initial hold, inspect actual Alpha text, loading state and TOC selection.
   Record observations separately, then Continue. Do not scroll or navigate.
2. The harness clicks the actual TOC Beta item. At its hold, inspect Beta text,
   loading state and TOC selection; record observations, then Continue.
3. The harness clicks the actual document Back button. At its hold, inspect Alpha
   text, loading state and TOC selection; record observations, then Continue.
   These are real DOM handlers, not qualified physical button delivery.
4. After the unchanged Search-cancellation journey, the harness clicks the
   actual document Forward button to Gamma. Inspect Gamma text, loading state
   and TOC selection; record observations, then Continue. Keep any content/TOC
   discrepancy; do not infer that a hold fixed an earlier capture.
5. Record platform, app/source/test identities, actions, logical results, original
   image paths/hashes, observed text/loading/TOC and a separate visual outcome.
   Actually view the retained original images. Keep any discrepancy; do not
   relabel, discard or recapture until green.

- If any displayed checkpoint is wrong or unobserved, visual acceptance stays
  blocked regardless of logical passes. Do not infer an older attempt's cause
  from a later successful inspection.
- This covers only the inspected Reader journey on the recorded platform. It
  does not replace the wider history, performance or platform matrix, or prove
  general native-motion arrival.

### Displayed Source and Edit/Split position

- The renderer admits the exact displayed Source independently of pending cache
  or editor text. Cache installations carry content labels and fresh witnesses.
  Disk-adoption rollback checks the entire operation, tab/state lifetime,
  installation witness and mutation revision before restoring any metadata or
  bytes; successful state retains only the opaque operation, not a document
  rollback snapshot.
- Fresh and retained bodies keep producer-owned associations through final
  heading, collapse, code/PRE/copy, Notes and table decoration. A generation-
  checked final publication binds those exact associations. Unknown mutations
  cannot publish or resurrect old authority.
- Edit/Split changes wait for actual presentation completion and recheck consent,
  dirty input, Save, tab, selection and mode before changing layout. Restoration
  resolves Source-backed text with its complete nested chain, supports rewrap
  and known table-breakout translation, and preserves editor selection/source,
  dirty/Undo state and horizontal offsets. There is no nearest-heading or
  top-of-document substitute.
- When exact Source provenance is unavailable, Edit/Exit can align the same
  live character once before any repaint. This fallback does not record
  history or authorize document changes, and it cannot recover removed text.
  A partial Source publication can refuse the reading layout (for example,
  when it does not own a raw HTML heading's decoration). Edit/Exit can still
  use the private layout check without changing that refusal for Back/Forward.
- `test\test-edit-mode-position.js` uses native scrolling, the real Edit/Exit
  event handlers, and the saved-position restoration code. It does not cover
  full app startup, the Main process, or the customer's document.
- Discard retires an existing-file Save permission denial only when Main
  reports that its non-creating open failed, and approval restores that edit
  session's exact clean checkpoint. Uncertain failures (including possible
  partial writes), conflicts, and deletion evidence remain protected.
- Discard restores captured nested horizontal offsets only after its private
  Source handoff validates the replacement owners. Layout-only mode changes and
  clean pending previews keep their current horizontal positions; Reader and
  Split outer horizontal positions stay independent.
- Failed visible-atom capture exposes a bounded geometry-stage diagnostic through
  the existing scroll diagnostics. It contains no document text or DOM references,
  performs no extra layout reads, and does not change capture acceptance.
- Failed restoration records which existing guard refused: before a write,
  after native completion, or at the final check. The last record is not a
  restore ledger or proof of the underlying cause; no predicate is rerun.
- A current mode operation can prepare private displayed-to-target Source
  correspondence for one bounded net insertion/removal before the entire
  retained atom context, including inside a supported code/table owner. Unique
  final text and the complete current owner structure are authoritative; this
  does not claim historical block survival through indistinguishable recreation.
  Changed-Source mode restoration without an accepted correspondence refuses
  before request admission or position writes, with no ordinary-resolver retry.
  The public/history location schema and restore contract remain unchanged.
- **Still open:** context-changing edits (including insertion immediately before
  the atom), replacements and separated changes remain required edit-restoration
  cases, not accepted normal-feature exclusions. Actual Reader/Split/Search/tab/
  reload/mode qualification, viewed captures, performance and sensitive revert
  execution also remain open.
- `test:reading-landmarks`, `test:reading-producers` and `test:reading-mode`
  register the Source service and actual producer/mode source suites in the
  feature gate. Their controlled DOM/Range/native-request ports are not browser
  layout or native integration evidence.
- The native mode fixture places code between two measured adjacent lines,
  clear of its real rounded corner. Unsupported geometry or a failed single
  placement stops that case; it does not skip an atom or retry capture.
- Table headers are valid reading atoms. The body-only native history case
  positions between measured header labels before its fresh departure capture;
  it keeps exact body/source checks and refuses an unsupported single placement.

### Reading viewport ownership foundation

- `src/reading-viewport.js` separates genuine navigation intent from permission
  to write the current source, render and layout's viewport.
- Rebuilds can retire viewport work without borrowing a newer user intent.
  Cancellation needs its issued receipt and stops writing when another owner wins.
- The renderer now binds logical ownership to actual tab objects with WeakMap
  lifetime metadata. Validated switch intent, accepted handoff, file admission
  and committed retirement fence old writes synchronously. Canceled close does
  not retire a tab; same-tab source/render/layout invalidation retains genuine
  intent while retiring old viewport permission.
- Capture-phase reading/editor/root/background input includes nested and
  horizontal gestures even without outer travel. Unrelated controls, dialogs
  and Notes-list scrolling are excluded. Follower scroll and programmatic
  preview claims do not create genuine intent.
- Tab/reload restoration (including resize retries), file-open completion,
  zoom correction, full-render reset, Undo/Redo, view edits/Notes and Discard
  check permits at their delayed viewport writes. Source, stacks, dirty state,
  autosave and cleanup do not depend on those permits. Search captures an
  originating ticket before debounce; stale callbacks cannot consume a newer
  query. Passive repair updates highlights/counters without minting a ticket or
  navigating. Enter rebuilds pending highlights, then issues only its final
  Next/Previous jump under the captured genuine request.
- Zoom admission also rejects synchronous source/layout reentry during its
  invalidation notification. Such reentry can preserve genuine intent, but
  cannot renew an old burst anchor with the intervening viewport's permission.
- The shared TOC/fragment/Search/Notes document-target helper now requests
  explicit `instant`, preserving native target, block, nearest-inline and snap
  selection. It observes synchronous request-local root/element offset writes
  and then the **exact native Promise**, requiring `interrupted === false`.
  The optional completion record also needs current ownership, unchanged
  layout/target/ancestor chain and an exact target fragment inside every observable
  overflow/paint clip and the layout/visual viewport. Ambiguous geometry,
  unsupported clips or unavailable completion refuse only the record: the
  underlying instant jump still runs. No scrollend/quiet-frame substitute is used.
- This is **request-local offset completion, not arrival/global drain**.
  Native motion tracking is not exposed and
  its unbound cancellation callback throws if reached. A public Window or
  scrollingElement current-offset write addresses layout, not the aggregate
  root/visual viewport, and rounding/snap need not preserve displacement.
  Nothing here claims to stop existing user animation or prove arrival. The
  history consumer separately requires current completed travel and bounded
  captured locations before committing. A target fragment is not a text/caret landmark. Oversized
  targets without a fully exposed fragment remain unrecordable, not disabled.
  Deferred independent layout/snap/compositor work and paint
  are outside this request's Promise. No host certificate, global scroll style
  or general native-cancellation workaround is adopted.
- `npm run test:reading-viewport` includes actual-source Node VM controls.
  Native integration, sensitive revert execution, built archives, performance
  and assembled real-app history/mode behavior need separate evidence.

### Document history controls

- Compact Undo and Redo buttons sit beside Save in the Raw Markdown toolbar.
  Their names and tooltips include the existing Ctrl+Z and Ctrl+Y shortcuts.
- Buttons use document history, not browser or cell-editor history, and do not save.
  Stack changes, editor mode, active-owner changes and shutdown freeze/thaw
  refresh availability without changing document state.
- The toolbar wraps inside a narrow editor pane so Save and Exit remain reachable.
- Exit's discard question covers the text already in the editor, even if its
  preview is still pending. New edits made after the question still invalidate it.
  If mixed line endings cannot be reconstructed, Discard can still restore the
  exact baseline without treating the unsaved text as safe to write. A checkpoint
  taken after a failed Reader autosave restores its retained tab bytes, not a
  new alignment of the discarded edit. The failure and unsaved note remain.
- Candidate grouping is `| Undo Redo | Save || Exit`. Separators are decorative;
  each group stays together when the pane wraps.
- Typing records its pre-change source immediately. The 800ms idle window groups
  typing; expiry does not add the already-current text to history.
- New typing clears Redo immediately. Composition stays in one group, and
  document Undo/Redo waits until its final input settles.
- Tab snapshots retain existing stacks and exact source, not a pending post-state.
  Ownership changes and exact transactions retire the old typing timer.
- Undo and Redo invalidate source correspondence and geometry without changing
  the current scroll-driving pane. Ordinary editor input still chooses the
  editor; newer direct scrolling remains authoritative while history renders.

### Shared source-owned inline editing and Edit Text

`src/inline-formatting.js` owns the inline source atoms, parser-confirmed
bold/italic/CODE conversion, semantic-owner accounting, native replacement,
composition, caret continuation, paste and local Undo/Redo handling. Both the
table grid and Edit Text attach this engine; changes to its conversion and
history machinery apply to both consumers. `table-cell-editor.js` retains
table indexing and source transactions, not a second formatting engine.

Edit Text is a source editor with selective inline formatting, not a full
WYSIWYG editor or a separate preview. Headings, lists, links, HTML, pipes,
blocks and newlines remain visible raw Markdown. Recognition is checked in
the full candidate document, including external CODE, fences and HTML.
Its raw-source policy does not inherit table entity/pipe escaping or CODE
paste newline folding. A blank line that invalidates a CODE span restores its
literal delimiters and raw source within the same native insertion.

In edit mode the popup captures the actual rendered Range through
`editorScroll.captureTextRange()`. Its frozen `{start,end,source}` contains
normalized UTF-16 boundaries and the full normalized source snapshot.
The exact original byte string is retained separately for the splice.
A partial body selection such as `ol` in `**bold**` owns only `ol`; hidden
external markers remain outside the transaction. Certified complete edge
owners can balance their hidden delimiters. Uncertified partial crossings,
authored-HTML gaps and stale DOM/source identities refuse rather than guess.
Deferred Prism renders seal capture authority only after their existing final
transforms; lightweight renders seal at their normal commit.

Save is one document Undo transaction and marks the document dirty, without
writing the file. Cancel and stale tab/source/mode/reload/Save contexts cannot
apply the captured transaction. Formatting shortcuts remain unavailable.
Native-history ownership records are immutable and retained for the popup
lifetime so Undo-restored DOM can recover its exact source spelling.
Native replacements retain the actual DOM-side insertion endpoint: a caret
before an existing bold/italic/CODE owner does not drift inside that owner on
the next character. Caret-only metadata belongs to individual native
whole-surface replacements, not HTML strings: repeated identical DOM can have
different selections. Weak native-node keys and weak before-node references
retain only structural ranges, not markup snapshots or detached history trees.
Undo/Redo corrects the engine's select-all snapshot only when the actual
reattached before/after nodes certify that native operation. Ordinary native
edits keep Chromium's selection; no HTML-key ambiguity fallback, custom history
stack, position counter or source authority is introduced. Source still comes
from the immutable owned DOM records.
Both popup scopes contain document shortcuts even when Tab puts focus on their
footer buttons, and cancel native history routed to the underlying source or
from a noneditable footer. Editing-host native history remains available.
Full-document raw recognition masks sorted reference-definition intervals in
one pass, preserving UTF-16 width and newlines without rescanning all definitions
for every source unit. This is a bounded algorithm correction, not a claim that
the full parser or popup has undergone performance qualification.
Formal mutation/revert proofs for this unit are explicitly user-deferred;
the ordinary targeted runtime suites are separate evidence.

The ordinary patch actor retains its older paragraph/table-menu visibility
assertion as an outstanding red: the current menu offers the generic table
action on prose, whereas that assertion expects it hidden. This unit does not
change that visibility rule or weaken the assertion. The original unchanged-
product run stopped earlier at obsolete raw IPC access, so this later mismatch
is not claimed to have a separately executed unchanged-product baseline.
Fixture admissions and delivery/navigation fault controls now use the approved
bridge and current nonmodal consent/message seams, not renderer Node privileges.
Visual qualification also records a white native scrollbar corner in the narrow
dark table grid. This cosmetic issue is deferred; the grid, scrollbars and
Update/Cancel controls remain usable.

### Visual table-cell editing

```mermaid
flowchart LR
    N["Insert table"] --> P{"Can a table go here?<br/>Bottom padding only when scrolled to the end"}
    P -- Yes --> C["Choose initial dimensions"]
    P -- No --> W["Show where to move the cursor"]
    C --> D["Shared visual cell grid"]
    A["Right-click a table in either pane"] --> B["Edit table"]
    S["Select rows in either pane"] --> R["Edit selected rows"]
    B --> V["Verify current source and owner"]
    R --> V
    V --> D
    D --> E["Insert or Update once; retain Undo"]
    E --> F["Normal preview render"]
```

- In Raw Markdown, a small right-click movement still uses the clicked line if
  the press and release stay on that line. A click inside a closed backtick
  fence moves past it if it ends the block, including a quote or list. A blank
  line between fences stays put.
- The separate **Move** toolbar group moves the selected body row up/down or
  the selected column left/right. The header stays first; selected-row editing
  keeps movement inside its selected rows and cannot move whole columns.
- Structure, Move and (in Visual) cell formatting share one toolbar row.
  The grid dialog has a 752px minimum where the viewport allows it. On
  narrower windows the toolbar scrolls sideways independently of the dialog;
  Insert setup stays compact.
- Clicking unused space inside a cell selects and focuses that cell.
  Text clicks and drag selection keep their normal behavior.
- Bulleted and numbered lists in the cell grid reserve space for their native
  markers inside the cell. Wrapped lines align with the item text, not the
  marker. This does not change the accepted cell source or how it is saved.
- The Visual list buttons show the current list type. Click it again to remove
  the marker, or click the other list type to switch. A caret targets one item;
  a range targets the adjacent items it actually touches in the same list.
  The remaining ordered items keep their original numbers. Body conversions
  preserve the original line endings, including within a rejoined list;
  only the selected markers and the separators needed to split or join runs
  change. The same rules
  apply in a rendered table cell and in Edit Table; popup changes reach the
  document only through Update. In the document body, toggling off an empty
  middle item enters Gap without changing source. Table and Mermaid can replace
  that empty marker directly, without dummy text. Cancel restores the same gap
  and caret; insertion is one Undo step, leaving the remaining items and their
  numbering intact. Tight nested and task items can expose individual
  source-verified text runs without making their list structure editable.
  Links, checkbox state and markers stay outside the caret host. A list
  with ambiguous or multiline items remains source-only.
- In an isolated flat body list, the local typing path splits the list around
  a plain paragraph without redrawing the document. A split accepted by the
  full source check (for example, when typing `?`) also keeps the exact marker
  receipt if the split preserves both list seams. Deleting the last character
  restores the marker and gap caret when the list halves still match. Table
  and Mermaid insertion elsewhere, Undo, and Redo preserve that receipt.
  No placeholder text is saved.
- In the Visual body, Enter at a paragraph boundary opens a temporary writing
  gap. Pressing Enter again writes two blank lines in one Undo step; following
  presses add one line each. Use Up and Down to move between the authored
  lines while the gap is active. The same behavior applies after Enter exits
  an empty trailing list item. Blank lines are saved as Markdown line endings,
  not placeholder text or markup.
- In the Visual grid, **Code** can wrap part or all of one editable cell's
  text as inline code, including text inside a surrounding bold or italic mark.
  It does not cross cell boundaries or convert
  structural selections or literal fenced cells.
- Movement keeps cell source, column alignment and editor state together.
  Draft changes reach the document only through Update, as one Undo step.
- Editing opens at least 800px wide when the viewport allows it. Both vertical
  edges resize width; the lower-right corner still resizes width and height.
  Popup size stays within the viewport.

- Shared creation, column changes and deliberate cell selection are
  implemented, reviewed and locally installed as the current 0.12.0 candidate.
  Current B973/BD1B pointer SAME15 passes all fifteen cases. Shared/Core reach both
  column iterations, controlled confirmation, deletion/native history and exact
  source/document Undo/Redo/Cancel tails. Broader qualification remains incomplete.
  Detail passes its original actual shrink/grow and source/history/authority tail.
  See [candidate status](PROJECT-CHANGE-LIST.md#status-of-the-0120-candidate).
  The installed 0.12.0 history, row-removal and sizing baseline is separate.
- Independent Sol/Luna code and test reviews are clear. Existing source/VM
  checks cover deletion, captured confirmation authority and sizing rollback;
  they do not prove native dialog presentation or displayed tooltips.
  Detail's revised sender has current functional coverage, not a historical-cause claim.
- The two injected setup payloads now use the existing page-function scope.
  Actual-payload repeated-context source/VM checks and independent Sol/Luna
  actual-code and binding/guard reviews pass. The earlier consumed 2EC/4B02
  keyboard-route rerun retains Shared/Core confirmation timeouts and unreached
  deletion/history/equal-count tails. Every owned closure passed; all 68 PNG
  exports were hashed, with 33 unique images from that earlier cohort viewed.
  Absent activation versus authority refusal remains
  unknown. Failed C5C/675178 and older receipts stay unchanged; that admission is
  consumed and no product correction is justified by those receipts.
- The user now requires native pointer activation of the new structure-button
  tests, not button Enter/Space activation. Grid keyboard editing and standard
  button accessibility stay unchanged. The narrow test revision passes source/
  VM checks and independent Sol/Luna actual-code reviews, with no blocking
  disagreement. One coherent SAME15 is bound; both actual admission reviews
  clear, with no blocking disagreement. The pointer SAME15 passes all fifteen
  cases, 4888/0 assertions. Shared 143/0 and distinct Core 648/0 reach controlled
  confirmation, deletion/native history and exact source/document Undo/Redo,
  Cancel, minimum-column and selected-row checks. No interrupted tail remains.
  Detail 600/0 retains its original grip and authority/history requirements.
  All owned closure gates pass; 107 exports are hashed and all 37 unique current
  PNGs are viewed. Independent factual Sol/Luna reviews are clear; no blocking disagreement.
  Real confirmation presentation
  and displayed tooltips stay outside; narrow/2x readability is still limited.
  No confirmation, deletion/history or captured-authority requirement is waived.
- The user authorized one normal local installation after saving/closing the app.
  All 32 product source bytes match the reviewed build and installed payload.
  Strict packaging passes 481/0 with no skips. Profiles/settings/notes, shortcuts,
  associations and machine identity are preserved. The unsigned app was left
  closed for user testing; no commit or public release.
- User manual checks on this machine pass confirmation, icons/tooltips,
  tab/recent/note menus and minimum-size toolbar/footer rows.
  These are not automated or platform-wide passes. No minimum-layout fix is needed.
- Release 0.12.0 preparation is authorized; publication is pending.
  Original supported four-area closure resumes afterward, separately from the release.
- One popup serves Insert, whole-table Update and selected-row Update.
  The shared immutable mode enum validates launch, permissions and transactions.
  Insertion captures an actual editor caret, not an invented existing-table target.
- Creation offers 3 columns and 2 data rows initially, with an editable header.
  Zero data rows is valid. Editing counts are read-only and follow draft changes.
- Initial data widths use bounded displayed-content estimates. A single existing
  header-label Range plus computed padding/borders sets the fixed label reference;
  browser surplus does not take width from data columns.
- In edit mode, both pane menus offer Edit table and Edit selected rows.
- Edit table uses the right-click location, not a selection. Edit selected rows
  requires selected text, not an empty row/table or an image-only range.
  Markdown pipe syntax alone is not cell text. A partial cell selection edits
  that row.
- Markdown row selections may include prose before or after one table. Only
  changed cells and explicitly inserted/removed data rows are replaced;
  surrounding text and unselected rows stay unchanged.
- Row and column changes require a current highlighted cell selected by mouse
  or keyboard. Autofocus alone grants no mutation target.
  No selection reports "Select a cell first." without changing the draft or source.
- Column insertion and deletion are allowed only for creation and whole-table Update.
  Stable column identities preserve original cell nodes, provenance and native
  history. Pure physical-slot patches update the header, delimiter and every row;
  unchanged alignment and outside source remain exact.
  Edit table can insert a column and apply a complete fenced cell in one Update.
  Unsupported original-column projections refuse without adopting intermediate source.
- Clearing a literal editor promoted by whole-cell paste restores the empty draft
  only if the ordinary cell was originally exactly empty. This also applies to
  newly added rows and columns. Existing padding is preserved, and other pending
  table changes can still be applied without replacing that editor.
- Delete column confirms the selected column's number and plain header text,
  with a numbered fallback for a header without text. Keep at least one column.
  Recheck the original captured source, selection and draft after confirmation.
  Cancel, a changed column or a changed owner removes nothing.
- Number column confirms the selected column's current position and plain header
  text, then replaces its editable body values with plain numbers starting at 1
  in displayed order, including added rows. The header is unchanged. The action
  is unavailable without data rows or in selected-row editing. Update or Insert
  applies the numbered draft; Cancel discards it.
  If Update replaces the last fenced cell, unchanged neighbors keep their exact
  source, including non-breaking spaces that the native table parser trims.
- Track removed original column numbers separately from the remaining order.
  Keep retained cell spans, spacing and alignment; repair missing outer pipes
  without rebuilding the table or changing source outside it.
- An empty data scope can recover through its header. A context header outside
  selected rows stays read-only and anchors only the captured selected-source gap.
- Seven compact structure icons have tooltips, accessible names, native keyboard
  activation and a thin theme-colour border. Insert/Update and Cancel keep text.
  Selected-row editing disables all column actions.
- Remove row
  confirms every data-row removal, including empty and added rows.
  The header is identified by its row role, not its displayed position.
  Attempting to remove it shows an informational message.
- Removal stays in the popup draft until Update. Surviving cell nodes, engines
  and native history stay intact. Empty selected scopes can insert a row again.
  A pending confirmation blocks row changes and Update, and rechecks source,
  ownership, draft and composition before removing anything.
- Right-click and Cancel preserve the original selection, including its direction.
- The popup shows rendered cells, never a Markdown textarea or source toggle.
  Closing backticks format code immediately. Typing `**bold**` or `*italic*`
  also formats immediately and keeps that formatting after Update and reopening.
  Caret placement, composition and Undo stay inside the cell editor.
- New emphasis requires source-eligible asterisk runs confirmed by the shipping
  parser in their real cell context. Escaped/entity stars and stars inside code
  stay literal. Complete retained code, HTML and source atoms keep their owners.
  Delimiter removal cannot consume an image or comment: captured semantic owners
  must appear one-for-one in the independently built replacement body.
  One validated native replacement preserves enclosing formatting and cell Undo;
  continuation stays outside the new frame but inside its retained ancestor.
- Unchanged source fragments keep authored spans, notes, escapes, entities and
  emoji shortcodes. Editor-owned markers never enter Markdown; authored spans
  are not stripped. New code uses Markdown code spans where they round-trip.
  Inline code in editable table cells shares the main view's theme colors and
  pill styling without changing the cell background or focus outline.
- Capture and native-history markers use names absent from the cell's authored
  source. Live code shares that context. Authored attributes with the old marker
  names remain intact; they are not treated as editor metadata.
- Paste wholly inside Markdown-owned inline code replaces each line break with
  one space immediately, before one native insertion. Blank lines keep their
  extra spaces. For example, `LEFT` and `RIGHT` on separate lines become
  `LEFT RIGHT` in the popup and Markdown, with one cell Undo step.
  Ordinary-cell multiline paste and authored/current-source HTML CODE keep
  their line breaks. Selections crossing code boundaries do not use this policy.
- Inside changed text, keep unchanged source spelling without splitting an
  escape, emoji or Unicode character. Escape boundary punctuation only when
  joining the text would otherwise change its meaning.
- A newly typed multi-backtick span waits for its own closing delimiter.
  An old unmatched delimiter does not block a later valid code span.
  Both opener checks use retained source spelling, not displayed backslashes.
  A literal backslash from an entity or escaped pair does not escape a new
  code opener; a genuinely escaped or encoded backtick stays literal.
  Build delimiter runs from source-eligible ticks, so a literal tick cannot
  hide an adjacent opener. Retained literal body ticks use an aligned parser
  view only for recognition; original DOM text still supplies code and source.
  CODE source output requires captured ownership and an explicit Markdown or
  approved-exception result. Unsupported structures cannot fall through to
  generic HTML. Sourceless DOM comparison does not grant source authority.
  Check CODE ownership before any source fast path: a captured Markdown code
  span, captured HTML CODE, or code generated in that popup. Another captured
  tag or valid whole-cell provenance cannot supply missing CODE ownership.
  New CODE keeps generated ownership within its popup. After Update, an
  approved HTML exception is existing source HTML; reopening preserves that
  exact source like identical authored HTML, without hidden source markers.
- Joining edited text does not unexpectedly turn it into a link or emoji.
  Check whole-cell source ownership, including entity deletions, cell edges and
  joins inside and beside existing formatting. Keep nested literal ranges and
  individual escaped label brackets; protected source atoms are not split.
  Bracket escapes have their own private identity, even beside the same glyph.
- Edited Markdown emphasis and links stay Markdown. Ambiguous adjacent reference
  links become self-contained links, not generated HTML. Unrelated source and
  authored tags keep their original spelling and attributes.
- Full-text replacement inside captured formatting keeps its source ownership
  in one native cell edit. Markdown stays Markdown; authored HTML keeps its tags.
  Native Select All, nested formatting and repeated replacements retain cell Undo.
- A label edit may leave a plain bracket unmatched. Encode only that orphaned
  bracket; keep balanced brackets and captured escapes unchanged.
- Spaces at Markdown bold, emphasis and strike edges use exact numeric entities
  where delimiters require them. Preserve NBSP as `&#160;`, not ordinary space.
  If an edited neighbor makes single-level underscore delimiters invalid, use
  asterisks for that formatting only. Keep valid original underscore spelling.
  If punctuation still prevents a delimiter from opening or closing, encode only the affected
  neighboring literal character. Use the parser's Unicode rules and retain whole
  code points, including supplementary letters. Follow touching owned ancestor
  and child delimiters; shared marker runs and mixed families stay distinct.
  Protected atoms, authored tags and code keep their boundaries.
- Fully wrapped same-capture nests keep delimiter families and lengths.
  A new typed frame may use the other Markdown marker family to preserve its
  nesting order. Repair an invalid authored underscore join by encoding only
  the adjacent ordinary literal character, not by rewriting its nested families.
- Adjacent unstyled bold, emphasis or strike content may become one continuous
  span when the separating text is deleted. Code, links and attributed elements
  keep their individual boundaries. Check new joins after normalization too.
- An edit joining different Markdown formatting owners may need opposite
  asterisk/underscore families. Plan the touching sibling group after merging;
  retained nests constrain the plan without changing their spelling or order.
  Strike markers stay fixed. Try only two fixed orientations, each with mapped
  literal repair and full-cell validation, not a combination search.
- Live code keeps retained source atoms before parsing. For example, wrapping
  `literal &#58;star:` keeps the literal `:star:` display, not an emoji.
  Normal code stays backtick Markdown. Only literal emoji-name and
  backslash-before-pipe limits may use a content-preserving `<code>` tag.
  Leaving the cell or moving its caret abandons an unfinished typed delimiter.
- Loading, live formatting and Update use the same emoji, Markdown and sanitization
  pipeline. New literal text stays literal rather than becoming a link or emoji.
- Visual action refusals name the action and give one next step. Table and
  Mermaid distinguish missing insertion carets from non-editable or stale
  targets. Formatting distinguishes cross-cell selections, fenced code cells,
  protected prose, incompatible inline structure, and source projections that
  are temporarily blocked or cannot be edited safely.
  A pending visible Mermaid theme redraw can ask the user to wait even when
  no offscreen diagrams are queued. If a missing cache key isn't covered by
  the visible batch or its queued follow-up, or the table projection is unsafe,
  the message directs the user to Advanced instead.
  These messages do not enable new commands or change what a popup can apply.
- Tab moves between cells. Enter and Shift+Enter move down and up a column.
  Ctrl+Enter updates; Escape cancels. Cell Undo is separate from document Undo.
  Native cell Undo/Redo cannot consume the Markdown editor's history.
- Bold, italic and underline shortcuts are blocked inside editable popup cells,
  with a clear message before any browser formatting. This is an intentional
  popup-only limit, not an app-wide shortcut change. Typed bold/italic and
  backtick code, existing rich content, paste and Undo/Redo remain available.
  There is no underline syntax, formatting toolbar or live underscore conversion;
  existing Markdown underscores keep their standard bold/italic meaning.
- Scope and keyboard help sit beside the footer buttons in smaller readable
  text. Drag the popup's bottom-right corner to resize it; the grid uses the
  available space while the header and actions stay reachable.
- Update is one document Undo step. It does not save to disk. Cancel is a no-op.
  Later Markdown typing has its own Undo boundary.
- Source, tab, mode, reload and Save changes invalidate an open transaction.
  Duplicate tables use verified source identity, never matching cell text.
- Regular, rectangular Markdown tables support optional outer pipes, alignment,
  empty cells, escaped pipes, Unicode and end-of-file tables.
- Raw HTML tables, nested tables and ragged rows are refused instead of guessed.
  Unsupported cell structures show an error without changing the document.
- Insert and Update share the visual grid but use separate exact-source operations.
  Both adopt one complete candidate as one document Undo step, without Save.
  Mermaid keeps its separate code/preview behavior. Draft preview and Apply
  validation render in temporary hosts that are removed even on rejection.
  Reader and Visual ID lookups skip all active, owned scratch subtrees,
  including lowercase SVG descendants, and still find durable IDs behind
  them. Each stage unregisters only itself: Apply can create its stage
  while Preview is still drawing. A scratch stage precedes document content
  so Mermaid's global wrapper cleanup selects its own node even if a
  reload inserts a heading with the same explicit ID during the draw.
  Published SVG IDs and styles stay inside the preview's shadow root.
  Closing the dialog invalidates a pending preview. Syntax feedback stays
  in the dialog; Reader still shows errors in place for invalid diagrams
  already in a document.
- In Visual, explicitly dismissing a Mermaid draft returns focus to its
  live opener, or to the current viewer if Save retired the opener.
  Dismissal never adopts the draft or steals focus from another owner
  or window. Apply keeps its existing viewer-focus behavior.
- Mermaid Insert from the split editor (including Visual's Advanced mode)
  stays bound to the document that opened it. Switching documents or
  reloading that document before or during validation refuses the insert
  and asks the user to reopen it.
- `npm run vendor` patches Mermaid 11.17.0's bundled `layoutArchitecture`
  and `cose-bilkent` (the default mindmap layout) to give Cytoscape the
  exact hidden helper node each render creates, rather than looking up
  `#cy` in the document. Layout options and helper teardown are unchanged.
  Vendoring fails if either upstream code shape changes, and packaging
  verifies the exact generated bytes against installed Mermaid.

### Offline fenced-code languages

- One local Prism bundle keeps the existing grammars and adds official Prism
  1.30.0 components for Rust, Go, PHP, Ruby, Swift, Kotlin, Dart, R, PowerShell,
  YAML, TOML and Markdown fences, plus PHP's markup-templating dependency.
- `npm run vendor` reproduces the component suffix without rebuilding the
  legacy prefix. Missing sources, version drift and damaged boundaries fail.
- No grammar autodetection, runtime downloads, editor coloring or theme changes.
  Dockerfile is not included.

### Combined feature regression gate

- `npm run test:features` runs updates, grouped toolbar, document editors,
  content-aware scrolling and panel lifecycle before the legacy tab suite.
- `npm test` and Windows CI run that same ordered gate. A broken later suite
  cannot silently skip these feature regressions.
- About also runs with two dirty document editors, retained selection/history,
  shared TOC and zoom through the real isolated production preload.

### Grouped toolbar actions

- Reload and Open editor act on the current document and stay in one group.
- Both are natively disabled without an admitted document, including Welcome
  and last-tab close. TOC stays available. Empty admitted files remain actionable.
- Noninteractive separators divide Reload/Open editor, TOC and the menu.
  The app-wide TOC toggle's pressed state
  follows the same drawer state as the menu, close button, Escape and All Notes.
- TOC visibility applies to every open tab. Toggling it keeps document editors,
  drafts, selection and undo history unchanged.
- The toolbar keeps focus on its TOC button. The menu still focuses the opened
  drawer. Both use `readingSidePanel`, including Welcome and startup choices.
- Action groups wrap within narrow windows; separators stay with TOC and menu.
- `npm run test:toc-toolbar` covers real tab switches, retained drafts, keyboard
  input, process restarts and split/zoom drawer reflow through the production
  preload. Missing cases, failures and timeouts fail the run.
- The command runs in `npm test` and before the legacy test chain in Windows CI.
  Panel lifecycle and theme suites also check the new button's state and colors.

### Document-owned editors

- The toolbar's Open editor button and the menu action only open the current
  document. Repeating either action keeps its draft, selection and undo history.
- An already-open editor command does no render, reset, scroll or focus work.
  Native button focus stays normal. Save and Exit remain separate actions.
- Each tab keeps its own open or closed editor, source selection, scroll offsets,
  history and discard checkpoint. Multiple documents can have editors open.
- Switching tabs restores that document's editor. It never places another
  document's unsaved source in the panel.
- Exit is a separate action in the editor header. Save, discard and cancel keep
  their existing protections. An unresolved Save keeps the editor open.
- A completed Save advances only its owning document's discard checkpoint.
  Newer typing remains unsaved, including when Save completes in the background.
- Disk replacement retires old undo content but keeps that document's open
  intent. Closing its tab retires the session; reopening starts in reading mode.
- Editor sessions stay in memory. They do not change saved reading preferences
  or restore drafts after restart. Welcome has no editable document.
- If shutdown cannot save the open-tab layout, Markaloo stays open and explains
  why. There is no close-without-layout override. Save or copy any drafts, fix
  storage or write access, then try closing again. A layout failure never
  authorizes an update.
- Each shutdown vote has its own dispatch token, even when Save settlement
  causes Main to ask the same page about the same close again. Late responses
  cannot cancel the replacement deadline, and only the deferring dispatch can
  request a Save retry. Neither a timeout nor a failed send authorizes close.
- If Install queues behind an ordinary Close waiting for an editor producer,
  a lost producer retry cannot leave Install latched indefinitely. The
  deadline releases only the queued Install; Close retains its original
  vote and retry rules. Expiry neither touches the draft or Save receipts nor
  opens another question.
- Keep `autocomplete="off"` on the Markdown editor textarea. It opts only
  that control out of Chromium's PageState form save/restore. Chromium's
  delayed form-state sync serialises a dirty textarea's full value into
  PageState as UTF-16, so a 2 MiB draft becomes a ~4 MiB renderer-to-browser
  message on each sync.
- Markaloo loads the UI once, denies navigation and keeps drafts and sessions
  in its own stores. It never relies on Chromium form restore.
- The editor's `page-state` proof route checks that a fresh Chromium sync
  includes an ordinary textarea but not the draft, while Markaloo's editor
  state stays intact. R1591 removes the opt-out to prove that distinction.
- `npm run test:document-editor` covers real production admission, independent
  drafts, Save, discard, deferred callbacks and stale Exit completions.
- No-document controls are checked after cancellation/refusal/last close and
  against a stale path with no owner. Direct commands cannot bypass disabled UI.
- Failed admission restores captured owner availability, not a nonempty path.
  It never enables actions or reasserts a watcher for an ownerless stale path.

### Content-aware editor scrolling

- Edit mode links the source and preview in both directions.
- Positions follow parsed source occurrences, not matching words, headings alone,
  equal `scrollTop` values or a whole-document percentage.
- Paragraphs, physical prose lines, list items, table rows and code lines provide
  landmarks. Mermaid, images and sandboxed HTML use stable block correspondence.
- A hidden, inert mirror measures the textarea's actual wrapping.
- Small edits keep unchanged whole prefix/suffix spans attached. Matching uses
  exact source slices and distinguishes authored text from the EOF sentinel.
  Binding partitions and UTF-16 boundaries stay unchanged; marker offsets and
  Range positions are rebuilt for the current source and layout.
- Displayed HTML stays unchanged. A separate, inert metadata copy supplies
  source spans only after its complete sanitized structure and text verify.
  Reused nodes receive the new source occurrence's spans.
- Parser-sensitive authored HTML gets one coarse metadata retry. Ambiguous,
  reordered or cross-token annotations are rejected, never matched to later
  repeated words. Opaque multi-root HTML keeps only verified neighboring bounds.
- One source row can describe a tall image; one preview row can span hidden
  source syntax. Each direction keeps that row's leading precise boundary.
  It does not scroll past visible content to manufacture a pixel-for-pixel match.
- Wheel, scrollbar and keyboard input choose the driving pane. Follower scroll
  events cannot take ownership. TOC, search and zoom explicitly use the preview.
- A nested wheel claims the outer pane only after actual same-direction travel.
  Rounded DOM ranges do not predict its native endpoint. Containment, newer
  input, document/mode changes and a short expiry retire pending nested intent.
  Controller-written follower movement cannot claim that intent.
- Explicit TOC, document search, internal-link and note navigation cancel the
  saved tab restore before smooth scrolling. Later layout changes cannot replay
  that old reading position. Ordinary tab restoration still follows layout.
- The editor-scroll `transitions` route checks real tab returns, native TOC and
  search-button clicks, completed current-source destinations and actual pane
  resizing. It waits for native scrolling and source geometry, not a fixed delay.
- Scroll-only actions do not change text, focus, selection, undo or dirty state.
  Horizontal scrolling and nested scrollports remain independent.
- New input suspends mapping until the matching preview commits. Layout changes,
  media sizing, zoom, pane sizing and collapse state refresh cached coordinates.
- Input requests a preview after 400 ms without further input. The independent
  undo-history timer stays at 800 ms. Neither is periodic refresh during typing.
- The editor-scroll `mirror` route protects attached span reuse, exact source
  partitions, shifted offsets, Unicode boundaries and fresh resized geometry.
  R1115 restores full replacement while preserving the correctness controls.
  Existing Mermaid/table/general insertion commands share this setting; their
  separately written callbacks are not new ownership guarantees.
- Settled scroll frames binary-search cached coordinates and write only the
  follower's vertical position. They do not parse, scan or re-render the document.
- Physical-line rebuilds walk the paragraph once and measure short text ranges,
  not every remaining line after each break.
- Empty Markdown list items terminate source searches. Bounded actual-Marked
  controls and real reading/edit/full/light-preview cases protect that path.
- Metadata verifies each unchanged tree once. Only tables build physical-row
  descriptors; unused non-table row scans are excluded by work-count controls.
- `npm run test:editor-scroll` uses the production preload and disposable files
  and profile. Performance method and limits are in `docs/PERF-AUDIT.md`.
- Both editor suites run in `npm test`, including the existing Windows CI job.
  Missing required scroll scenarios, assertion failures and timeouts fail the run.

### About and application updates

- Menu: File > About Markaloo, immediately above History, with separators
  above and below About. All Notes and Export keep their earlier order.
- The themed card shows the rainbow feather, product name and Main's running
  version. Status and actions stay below Check for updates.
- Opening or reopening About reads local state, not the network.
- Main owns one state for About and the bottom-right startup notice.
  Explicit checks and downloads coalesce.
- `window-state.json` keeps availability exactly as
  `updateAvailability: { schema: 1, version }` or null.
  Main validates it and uses semantic version ordering. Running the same or
  a newer version removes the notice, including after a manual installation.
- Startup loads only the semantic version validator and comparison functions,
  not the unused range API. The same validation still runs before state is used.
- A later failed or no-update check does not erase a known newer version.
  Failure and unconfirmed remembered availability have separate messages.
- Cached availability never means an installer is ready. Explicit Download
  resolves provider metadata, completes validation, then enables installation.
- Download never installs on ordinary quit. Restart & install uses Main's
  existing document, deletion and shutdown checks. Cancel keeps unsaved work.
- Portable launch failures show a retry action only when safe. An uncertain
  handoff asks for a restart and blocks another installer launch.
- Unsigned macOS uses the fixed official release-download page, not automatic
  download or installation. Platform signature warnings remain unchanged.
- `npm run test:updates` uses controlled providers and disposable profiles.
  No real update, installer, browser, personal document or profile is used.

#### Daily checks and reminder permission

- One Main scheduler chooses a future random slot for the current local day.
  It keeps a bounded sibling `updateSchedule` record: schema, opaque identity,
  local day, named timezone, absolute deadline and pending/claimed state.
  It uses the existing atomic settings patch, not a second settings file.
- Claim the slot before dispatching or joining the normal shared check.
  An offline result spends the attempt. Startup keeps its five-second elapsed
  delay and one-shot rule. The minimum uses a monotonic clock, so a forward
  wall-clock correction cannot skip it. Manual checks retain explicit feedback.
  Overlapping manual/automatic requests share one completion presentation.
- Focus, renderer reload and same-day restart do not reroll a slot. A normal
  DST transition preserves its absolute deadline, even on a 23/25-hour day.
  Clock rollback or a named timezone change can replace a pending deadline,
  but not a same-day claimed slot. A one-minute minimum future window avoids
  a last-second loop near midnight; the next boundary is calendar midnight.
- A live multi-day resume makes one current-day catch-up, not a missed-day
  replay. A fresh process recovers today's slot or chooses a future one.
  Checks park without an ordinary reader or while download/finalization/install
  approval is busy. A download's metadata preflight is also busy; only an
  ordinary shared check can be joined. Popup windows never create another scheduler.
- Automatic popup permission is a separate sibling
  `updateReminder: { schema: 1, lastReservedLocalDay }`. Main validates real
  Gregorian dates and persists today's local components before granting display.
  Its high-water day never decreases: A → B → A → B cannot remind again;
  C can, including for the same version. Another version cannot bypass the cap.
  A mistakenly reserved future day suppresses only automatic notices.
- A failed reminder write refuses automatic display, not checks or manual
  feedback. Invalid reminder metadata also fails closed with a diagnostic.
  Failed schedule writes stop scheduled dispatch for that process; startup
  and manual checks remain available. Restart can retry repaired storage.
  A crash after reservation but before paint may lose that day's notice.
- Presentation identity, target and dismissal belong to Main. Later/close
  cannot reopen on progress, errors or renderer reload. A later-day grant can
  create a new presentation. The isolated preload reports only application/
  Main-dialog visibility and accepts only an opaque dismissal identity.
  Automatic notices wait behind dialogs and hidden/minimized windows, without
  focusing the reader. About retains status and actions even without a toast.
  A newer offer updates the existing presentation's target without changing
  its identity or dismissal. A live notice remains visible; a dismissed notice
  stays dismissed. Explicit Download/Install actions grant fresh manual feedback.
- Actual shutdown cancels the timer and resume listener; canceled quit does
  not stop them. Native file dialogs retain their original promises and results.
  Existing download/install approval, artifact checks, portable/macOS policy,
  fixed release URL and disabled auto-download/install-on-quit are unchanged.
- `npm run test:update-schedule` is pure Node, with real update-state/provider
  integration and actual Main/preload/toast boundary bodies. The focused
  `npm run test:updates-daily` fixture uses real Main and production preload
  with an injected clock/timer/provider, never a test-only production IPC.
  It is also selected by the normal update controller. Windows local gates
  pass: state 43/43, scheduler 123/123, real controller 177/177, individual
  sensitive proofs. Selected captures were viewed. Both independent functional
  fixture/evidence rechecks are clear; daily functionality is qualified on
  Windows. The earlier About timing acceptance remains withdrawn; the new
  cumulative defined shared-surface gates pass with clear independent
  evidence reviews. Built-asar and
  native macOS/Linux qualification are not claimed. Expandable
  release notes and navigation/mode work are not implemented by this unit.

#### On-demand release notes

- The update notice starts with **See what is new** collapsed.
  First expansion requests only its offered version; no release aggregation.
- Existing Atom update discovery is unchanged and already bundles note content.
  The separate exact-tag REST request does not run before expansion.
- Main chooses the canonical repository/tag from its own current presentation.
  Renderer ID/version arguments are comparison guards, not URL authority.
- One popup shares pending, loaded, empty or failed state. Collapse retains it;
  only **Try again** replaces a settled request. New target/presentation,
  dismissal, committed navigation, renderer loss and final shutdown retire it.
  Temporary About/minimization hiding does not replace ownership.
- Notes never own check, download or install state. Existing explicit Download
  creates a new presentation, so that action resets notes once; subsequent
  progress snapshots preserve the disclosure.
- Basic Markdown uses fresh marked and DOMPurify instances, without document
  hooks. Links are inert labels; images are alt text; authored HTML is escaped.
  No active media, navigation, styles, forms or authored IDs/classes are kept.
- Fixed limits: 256 KiB streamed response, 65,536 Markdown code units,
  262,144 generated HTML code units, 2,048 descendant nodes, 10 s total fetch
  and streaming time. These are policy bounds, not measured speed claims.
- The viewport-bounded notice wraps actions and scrolls long notes separately.
  Hidden notices are inert; only small status messages are live announcements.
- `test:update-release-notes` is pure Node. The normal update controller also
  selects `--notes` through production Main/preload and the real offline parser.
  Windows native controller and notes captures pass. The new post-correction
  cumulative released-product/candidate comparison passes all zero-provider
  controls and unchanged notice/About surface budgets; both independent final
  evidence reviews are clear. Every new capture was viewed. Image-resource readiness is not
  qualified; retained failed datasets do not establish a product regression.
  Proof receipts and current review status are tracked in `PLANNED-WORK.md`.

### Reading zoom

- One app-wide percentage is saved in `readingZoom`, not in document history.
- Buttons, Ctrl/Cmd keyboard shortcuts and Ctrl/Cmd+wheel save the same choice.
- Ctrl/Cmd+wheel inside an inline Mermaid diagram uses that same reader handler,
  before diagram descendants handle the event. Dialogs still block zoom first.
- Wide diagrams still fit the viewport. Their visible width can stay capped
  while the reader percentage changes; this is not separate diagram zoom.
- Documents, reader windows and app restarts keep it in normal and split mode.
- Startup restores it before documents render, without rewriting the setting.
- Other same-profile readers follow preference changes without writing them back.
- The range stays 50% to 400%, in 10-point steps. Reset saves 100%.
- TOC and pinned table headers convert coordinates using the actual scroll
  owner. The 1/20 scale grid is accepted only within the rounded local
  height's half-pixel bound, including the boundary. This keeps a Split pane
  measuring 763 viewport px and 382 rounded local px at 2×, without rounding
  unrelated off-grid scales or changing the Reader wrapper's 1× conversion.
- Missing or invalid values use 100%. Storage failures warn without disabling zoom.
- Diagram-local zoom and export behavior stay unchanged.
- Focused hidden Chromium wheel checks confirm the same reader step exactly
  once over prose and Mermaid, with default prevention and the SVG fit cap.
- `npm run test:zoom` covers disposable-profile restarts, controls, modes,
  geometry, invalid values, storage failures and cross-window updates.

### Popup view controls

- Mermaid, image and table viewers have two compact actions at the top left,
  with quiet help to their right. There is no control card or repeated heading.
- Mermaid: Reset View and Save as PDF.
- Images: Reset View and Save image, with PNG and JPG in its format menu.
- Tables: Clear Filters and Export, with CSV and JSON in its format menu.
- Format menus use native disclosures and keep the existing export handlers.
  Actions retain text labels, keyboard access and visible focus indicators.
- Window titles, theme colors and independent popup pan/zoom stay unchanged.
- PDF export hides the controls and restores their previous display afterward,
  including cancellation and failure.
- Focused hidden checks cover all three layouts, pointer-opened format menus,
  Mermaid/image zoom and Reset, PNG/JPG canceled-handler routes, and table
  filtering/Clear Filters. Captures were opened and viewed.
- Actual printToPDF plus simulated Save cancellation restores the toolbar.
- A separate focused check completed real CSV/JSON downloads and checked their
  header/field mapping and both owned fixture rows.
- Trusted keyboard checks cover opening, traversal, format activation, closing
  with summary focus and exclusion of closed choices from Tab order.
- Real native Save/Cancel UX and broad theme/print coverage remain unqualified.

### Reading drawers, table headers and update notices

- The left drawer remembers `closed`, `toc` or `notes` in `readingSidePanel`.
- Missing, invalid or unreadable preferences default to TOC without saving a
  choice. A saved Closed or All Notes choice is not replaced.
- The unsaved default waits for the first admitted document, leaving Welcome
  closed. A user choice made on Welcome wins over that pending default.
- Only user toggles, close buttons and Escape save that choice.
- Startup restores it without moving focus. TOC and All Notes remain exclusive.
  The Notes menu bindings are initialized before restore, because populating the
  drawer dismisses any open menu even when there are no notes.
- `notesVisible` still controls inline annotations, not the All Notes drawer.
- Long tables keep their original header visible until that table ends.
- Horizontal scrolling, column sizing, links and selection use the same table.
- A nested table uses its own header; its enclosing header resumes afterward.
- The renderer caches table boundaries after layout changes. Settled scrolling
  searches that cache and moves one header; it does not scan or measure tables.
- Header movement uses a paused animation, not style writes that would repeatedly
  invalidate the TOC. Print uses the header's natural position.
- File Updated has no expiry. Dismiss, accepted Reload or leaving/closing its
  document clears it. Cancelling a dirty Reload keeps both notice and edits.
- Normal dark Mermaid connectors and sequence messages use 1.5px lines. Light mode,
  authored widths, thick/invisible edges, dashes, labels and markers stay intact.
- `npm run test:reading` covers real process restarts, actual watched-file updates,
  table scroll boundaries and dark/light Mermaid rendering.

### Dark Mermaid borders and lifelines

- Ordinary 1px borders become 1.5px. Default 2px borders and lifelines stay 2px.
  Existing stronger border strokes keep their width.
- Normal arrows and non-arrowed connections use 1.5px. This includes shared
  flowchart/class/state/ER/requirement/block edges, sequence messages and C4,
  architecture, journey, timeline, tree, event-model, Ishikawa, Wardley and
  railroad links. Git branch guides use 1.5px; bold commit connections keep
  their intended width. Mindmap depth widths and data-sized links stay intact.
- Faint neutral borders use muted `#74818f`. Semantic and status colors stay intact.
- Coverage includes shape outlines, compartments and containers in flowcharts,
  block, class, ER, state, requirement and kanban diagrams.
- Sequence coverage includes mirrored participants, actor variants, lifelines,
  notes, activations and loop labels/borders.
- Other border types include C4, Gantt tasks, journey sections/tasks, Git labels,
  pie outlines, architecture groups, packets, treemaps, tree highlights,
  event-model boxes, Ishikawa labels, Wardley nodes and Cynefin regions/items.
  Railroad and EBNF share the same border handling.
- C4 container colors stay authored: Mermaid stores default and authored colors
  in the same SVG attributes, so those borders widen without being recolored.
- Authored theme, border, stroke, color and handdrawn settings keep ownership.
  Ordinary layout, curve and font-size settings do not disable the correction.
- Native size-limit warnings stay visible if optional styling metadata fails.
  A warning is logged, and valid neighboring diagrams still render.
- The pinned Mermaid legacy state renderer is unavailable. State-v2 and the
  unified class renderer have native-render coverage; this does not repair old renderers.
- Inline/class styles, stronger strokes and invisible strokes stay intact.
  Fill-only timeline/mindmap shapes and chart data gain no invented borders.
- Border and connector styling runs once on newly rendered dark SVGs. Light mode and cache hits do
  no extra work. The same SVG styling follows preview, popout and export.
- Marker-free source uses the actual native render type and has no authored
  configuration. Frontmatter/directives or a missing type use the public parser.
  These checks follow pinned Mermaid 11.17 syntax; body styles still keep ownership.
- Styling adds render work, not scrolling work. The earlier 2px/3px treatment's
  bounded matched fixture showed no render/cadence regression; those measurements
  are not a fresh benchmark of the current widths. Configured-source costs were
  not separately measured. Method and numbers are in `docs/PERF-AUDIT.md`.

### File-extension policies

`src/file-helpers-core.js` owns the Markdown/Mermaid extension groups used by
both processes. Main reuses them for dialog filters, trusted drop and CLI
selection; those consumers must not maintain independent copies of the groups.
This does not make every admission surface interchangeable: native Open keeps
All Files and arbitrary selected documents, trusted drop excludes `.ow`, CLI
retains `.ow`, and resolved local links retain their narrower legacy in-app
allowlist after realpath/executable checks. OS associations intentionally list
only the selected registered formats in `package.json`.

Upstream `6089305`'s Mermaid paragraph-wrapper cleanup remains deferred.
Markaloo preserves the full/light render paths' existing paragraph/patch shape;
raw-HTML iframe placeholders already unwrap paragraphs separately. No current
required spacing failure was established, and this is not part of the completed
Mermaid label-sizing/zoom fix. HTML export and persistent refresh blinking
remain deferred; the existing D2/tscircuit/CommonMark/per-block HTML zoom
rejections are unchanged.

### 1. Compact Header (custom-styles.css)
- Reduced header padding from `12px 20px` to `6px 16px`
- Logo reduced from 32px to 24px height
- Button padding reduced from 8px 16px to 3px 8px
- Tighter spacing (gap reduced from 12px to 8px)
- Makes the header more compact while remaining usable

### 2. Enhanced Scrollbar (custom-styles.css)
- Wider scrollbar (16px instead of 12px)
- Always visible with transparent track
- Easier to grab and use for scrolling large documents
- Custom dark mode styling

### 3. Tab System (custom-tabs.js + custom-styles.css)
- Multiple files can be opened in tabs
- Each tab shows filename and can be closed individually
- Active tab is clearly distinguished with accent color border
- Unsaved changes indicator (dot) on tabs
- Tabs persist across app restarts (saved to localStorage)
- Switching tabs preserves scroll position
- Shows file info bar when only 1 file open, tabs when 2+ files

#### 3a. Tab state synchronisation (fixes "refreshing one tab reverts another")

Each tab caches its own `content`, and `switchToTab()` repaints from that cache.
Upstream's reload/save paths only update renderer.js's module-level
`originalMarkdown`, so a refreshed or saved document never reached the tab cache
and the next tab switch silently repainted the pre-refresh copy.

`custom-tabs.js` now keeps the cache authoritative:

- **`file-reload-result` is intercepted** (renderer's own handler is captured and
  delegated to) so the fresh content is written into the tab, the scroll
  position is preserved across the repaint, and the repaint is skipped entirely
  if the user switched tabs while the disk read was in flight.
- **`save-markdown-result` is mirrored** into the tab identified by `data.path`
  (not the currently active tab - the write is async and the user may have
  switched away).
- **Switching to a tab re-reads the file** when its `mtime` changed, so a
  background tab is never shown stale. Tabs with unsaved edits are skipped.

- **Dirty state is structural**: the tab's cached `content` versus its
  `originalContent`, compared with line endings normalised. Reading renderer's
  `#unsavedIndicator` was tried first and is *not* safe - the element keeps its
  inline style after exiting edit mode, so dirty state bled between tabs.
  `renderer.js` exports `window.setUnsavedState()` so the per-tab value is
  restored into renderer's global on every switch.
- **Text that has been through the editor is never compared raw against text
  from disk.** A `<textarea>` normalises CRLF/CR to LF on assignment (HTML
  spec: the API value is the newline-normalised raw value). Since `switchToTab`
  writes `tab.content` into the editor and `snapshotActiveTab` reads it back
  out, an unmodified Windows-line-ending file otherwise came back 2 bytes per
  line shorter and read as edited with zero keystrokes - showing a phantom
  unsaved dot, pausing its file watcher, prompting on close, and converting the
  file to LF on the next save. `sameDocument()` normalises both sides, and the
  snapshot keeps the cached copy when the only difference is that
  normalisation.
- **Scroll position survives a refresh** via a heading anchor ("Nth heading with
  this text, plus a pixel delta") rather than a raw pixel offset, because a
  refresh usually changed the content above the viewport too. A `ResizeObserver`
  re-applies it while diagrams/images settle, cancelled on user input.
- **`getScroller()`** picks `.content-wrapper` in normal view and `#viewer` in
  split/edit view, matching the CSS.

**Disk-version policy (F22, 2026-10-01).** Main, renderer and the tab overlay
compare device, inode, size and `mtimeMs` when checking a file version;
they carry but do not compare `ctimeMs`. Windows can advance ctime after a
file is selected without changing its bytes, causing false Save conflicts
and rejected tab switches. This is an explicit maintainer trade-off, not a
claim that every same-size external change is detected: a different writer
can change bytes without changing the file's identity or size, then restore
its old mtime. In that case the version tuple alone cannot distinguish the
external edit, and a later Save may overwrite it. Deletion, path identity
and ordinary size/mtime mismatch protections remain separate. The stronger
raw-byte witness design is tracked after wave 2 as `ctime-byte-witness` in
`docs/PLANNED-WORK.md`; do not silently restore a strict ctime comparison
without resolving the original false conflicts and measuring the result.

**Clean-tab refresh read boundary (SEC-08, 2026-10-07, unintegrated).** The
changed-disk content read now crosses an owner-bound main-process IPC rather
than reading content in the renderer. Main retains a case-preserving physical
target, pins the read to an opened descriptor and checks both pathname
identities before replying. The lowercased Windows owner key is not an I/O
pathname. Ordinary inode replacement and in-place changes can retry within
the existing stable-read bound, but only while the owner/target remain
authorized. An unchanged clean tab still returns synchronously without a new
snapshot IPC. The renderer rechecks live edits, mutation revision, ownership
and switch currentness before its separate disk-adoption attestation, so a
held read cannot bless a superseded tab's new cache.

This is a preparatory boundary, not completed Node isolation: renderer owner
registration and restored paths remain provisional. Preserve the fail-closed
case-only-rename limitation rather than folding physical pathnames; explicit
reload recovery is source-traced but not runtime-proven. The real-main
replacement regression distinguishes the old descriptor from the replacement
inode and requires replacement-only bytes plus descriptor cleanup. On Windows
the controlled move-aside/install fixture exercises that boundary without
claiming OS-level atomicity. R714-R718 individually protect this slice;
broader Wave 2 and release gates remain separate.

**Document control bridge (2026-10-13, unintegrated).** Registration,
selection/watcher control, quarantine, deletion-state queries and retirement
use fixed validated production preload methods, not renderer raw IPC. Keep the
clean select-before-resume and dirty pause-before-select order and the
synchronous query/retirement boundaries. Ordinary selection may have no disk
baseline; an unavailable disk query may have no physical key. A retirement
refusal with unknown state carries `null`, not a false clean result, and
mutable delivery tokens remain evidence rather than close authority.
The actual deleted-file close still warns before retiring its owner.
R753-R755 and affected shared guards are exact PROVEN; this remains a
preparatory port migration, not completed renderer path authority/isolation.

**Production preload consumers (2026-10-12, unintegrated).** Main windows
always load `main-preload.js`; marked unpackaged test preloads augment rather
than replace it. Clean-tab snapshots and one-use multi-select extras use fixed,
validated methods. Dialog extras carry an opaque main-issued grant, never an
arbitrary read path; main retains sender/session/batch authorization and its
post-read recheck. Response copying validates the existing version tuple
without changing its comparison policy. The unchanged tab path remains
synchronous and makes no snapshot IPC. These are consumer migrations, not a
claim that main-window Node access, provisional registration or restore
authority are already removed.

**Browser crypto and byte counting (2026-10-12, unintegrated).** Session IDs
and tab disk attestation use native browser crypto and exact UTF-8 encoding.
Diagnostic byte counts share a pure browser/CommonJS helper instead of Node
Buffer. Surrogate parity and complete Unicode adoption are protected without
introducing IPC or work on the default diagnostic-disabled path. Main
authorization/adoption semantics are unchanged; remaining isolation and final
responsiveness gates are separate.

**Disk-adoption capability ports (2026-10-12, unintegrated).** Preparation,
commit, completion and abandonment use four fixed validated preload methods,
with the original async/sync ordering and main checks unchanged. Distinct
nullable/current/proposed owners, historical-deletion resolution, disk version,
nonce/digest and completion's unresolved-evidence signal survive the boundary.
The bridge adds no read or IPC; remaining authority/consumer transitions and
final responsiveness acceptance stay open.

**Protected reload confirmation (0.8.1).**

- The `Reload document?` dialog uses the app's light/dark theme, typography
  and buttons. It names the document without treating its name as HTML.
- The reason distinguishes an unavailable file returning, a location opening
  a different file, and a separate earlier copy that remains protected.
  It does not imply that a clean document has unsaved edits.
- Cancel is focused first. Escape, close and backdrop clicks cancel.
  Keyboard focus stays in the dialog and returns to a visible app control.
- Main retains the exact approved-read transaction. The fixed asynchronous
  reply carries only its nonce, page identity and the user's choice.
  Main repeats the original owner, evidence, sibling, path and version checks.
  A reply cannot extend the original approval deadline.
- Changed documents, selection, reload requests, page navigation and owner
  closure invalidate the question. Cancellation preserves deletion evidence.
- Ordinary reloads keep their existing commit transport. Genuine unsaved-edit
  confirmation remains separate. Historical retirement has its own themed
  question and defaults to keeping the earlier protection.
- `npm run test:reload-dialog` exercises the production preload with disposable
  profiles/files. The revert harness owns the exact sensitivity records.

**App-owned message and confirmation dialogs (0.8.1).**

- Shared themed cards cover browser messages and document decisions.
- Main uses its own isolated themed host for large-document, external-file,
  shutdown and terminal safety questions.
- Async answers repeat the relevant state and authority checks; cancellation
  never grants permission. Native pickers and narrowly bounded failed-host
  emergency messages stay native.
- Child popouts use the selected app palette and bundled font.
- [Dialog inventory and exclusions](DIALOGS.md) lists every migrated family,
  retained themed editor, lifecycle rule and regression command.

**Right-click menu fit (2026-10-12, unintegrated).** Menus fit their untransformed
layout size with normal viewport margins, scroll vertically when needed and
wrap at extremely narrow widths. Only scrolling inside a menu avoids the
existing document-scroll dismissal; ordinary document scrolling still closes
it, and reopening starts at the first command. The existing flat command set,
actual handlers and unrelated nested toolbar menus are preserved.

**Narrow-window menus (2026-10-12, unintegrated).** The upstream viewport-cap
fix is adapted without its nested-flyout clipping. Wide menus preserve their
original minimum widths and cap content expansion; compact menus put nested
File/View/Theme panels in normal flow under a bounded scrolling root.
The supported lower bound is the OS-achievable window, not the compact-header
threshold. Labels and controls wrap at that bound; returning wide restores
left-opening flyouts. Document zoom does not resize the toolbar. Preserve the
wide frozen declarations as well as compact reachability when picking later
upstream menu changes; R741/R742 protect the two layouts.

Curated themes paint the editor toolbar's decorative separators with
secondary text ink rather than border ink. The two default themes keep their
released border color; the glyphs, spacing and accessibility markup are unchanged.

**"File Updated" prompt behaviour.** The bottom-left toast
(`#fileUpdateToast`) is only appropriate for the tab the user is actually
looking at, because that is the only one we deliberately do *not* reload
automatically - yanking the document out from under a reader would be worse
than asking:

- A background tab is reloaded silently on switch and confirmed with the
  passive "File reloaded successfully" notification instead of an actionable
  prompt.
- Switching tabs dismisses any pending prompt. It is bound to renderer's
  `currentFilePath`, so after a switch its Reload button would act on a
  different document than the one it was raised for.
- The prompt's Reload button is rebound to a guarded handler. Upstream wires it
  as `onclick="reloadCurrentFile()"`, which - unlike the toolbar refresh button
  - reloads with no unsaved-changes confirmation. Assigning `.onclick` replaces
  the inline attribute rather than adding a second listener, so renderer's own
  call sites are untouched and the user is never asked to confirm twice.
- After any foreground reload the overlay calls `window.setUnsavedState(false)`.
  Renderer only clears its own flag when reloading *in edit mode*, so a
  view-mode reload otherwise left a phantom dirty state that suppressed all
  later update prompts.

**The foreground reload completion is scoped to the tab and render that started
it.** Mermaid/D2 diagrams and deferred highlighting can take time.

- `renderMarkdown()` returns initial completion after the content commit and
  idle callback scheduling. This does not mean paint, input or reading readiness.
- The supplied viewport context exposes that same render's final completion.
  Reading readiness still requires successful source publication.
- Open, reload, mode changes and edit continuations capture and await both
  promises before applying their existing ownership and no-loss checks.
- A retired tab or selection settles its own completion without deferred
  decoration or error replacement, even when no newer render has started.

Anything the overlay does
after that `await` therefore runs against whatever document is active *then*,
not the one that was reloaded. Two real failures came out of this:

- Typing during the render, then having the completion call
  `setUnsavedState(false)`, marks the new edits saved; the next refresh
  discards them with no warning. The completion now compares the live document
  against a baseline and, if they differ, writes the live text back and keeps
  the tab dirty instead of clearing the flag. The baseline is *sampled through
  the same expression as the live read*, immediately after `delegateReload()`
  returns - not taken from `data.content`. Renderer runs synchronously up to
  its render wait, so by then it has already assigned
  `markdownEditor.value = data.content`, and a `<textarea>` normalises CRLF to
  LF on assignment. Comparing against the raw `data.content` reported every
  Windows-line-ending file as edited on every reload with no user input at all,
  permanently dirtying the tab (which pauses its watcher and prompts on close)
  and rewriting the file to LF on the next save.
- Switching to a dirty tab during the render made the completion clear *that*
  tab's flag and scroll it to the old tab's anchor - and, once the check above
  existed, write the new tab's text into the old tab's cache. A
  `renderGeneration` counter plus the originating tab id are captured before
  `delegateReload()`; if either has moved on, the completion is discarded
  outright. (`switchToTab` was already generation-guarded; the reload path was
  not.)

**Overlay disk reads go through `file-helpers.js`.** Three overlay paths read
files directly rather than over IPC - auto-refresh on tab switch, session
restore, and multi-file open. `main.js` does not hand the renderer raw file
bytes: `readMarkdownFile()` strips the BOM *and* wraps `.mmd`/`.mermaid`/`.ow`
content in a fenced code block. A plain `fs.readFileSync` in the overlay
therefore produced different text than the same file opened normally, silently
dropping the fence so the diagram source rendered as plain text. The overlay now
`require()`s the same helper instead of re-implementing the rules, so the two
paths cannot drift when upstream changes them.

Two small upstream edits were unavoidable:

- `main.js` gained an `ipcMain.on("set-active-file")` handler. `custom-tabs.js`
  had always sent this on every tab switch but **nothing handled it**, so the
  file watcher stayed pinned to whichever file was opened first. It honours a
  `watchingPaused` flag so a tab switch cannot re-arm a watcher the renderer
  deliberately paused during an edit.
- **Closing the last tab disarms the watcher** (`stop-file-watching`) and clears
  `currentFilePath`. Otherwise the watcher stayed armed on the file just closed
  and an external change raised a "reload?" prompt over the welcome screen, for
  a document with no tab.
- `renderer.js` exports `window.i18n`, `window.setUnsavedState` and
  `window.dismissFileUpdateNotification`. The last one is already an implicit
  global today, but the overlay must not rely on that: renderer's
  `fileUpdateNotificationShown` flag is module-private, so a DOM-only dismissal
  would leave it stuck `true` and silently swallow the next external-change
  notification until the real dismissal resets it.

Regression coverage: `npm run test:tabs` (see below).

### 4. Fixed EPIPE Error (main.js)
- Replaced `console.log/error` with safe `log()` function in file operations
- Prevents crashes when app is launched by double-clicking .md files (no terminal attached)
- Fixes "write EPIPE" errors in stopFileWatching and other functions

### 5. PDF Export Optimizations (custom-styles.css)
- Hides header, tabs, and file info bar in PDF exports
- Forces light mode colors for PDF (white background, dark text)
- Ensures PDFs are printer-friendly regardless of app theme
- Removes editor view from exports if in split mode

### 6. Performance Optimizations (custom-performance.js + main.js + package.json)

**Problem**: ~10% CPU usage when app is visible but unfocused.

**Root cause**: Two compounding issues:
1. Electron 27 overrides a private macOS API (`_cornerMask`) forcing macOS WindowServer to recalculate window shadows every display frame
2. Upstream has an unthrottled global `mousemove` listener firing on every pixel of movement

**Solutions**:
- **Electron upgraded to ^43.2.0** — the `_cornerMask` bug is fixed from ^37 onward (merged in [electron/electron#48376](https://github.com/electron/electron/pull/48376)); ^41.7.1 or later is additionally required to clear the security advisories affecting every earlier line
- **`backgroundThrottling: true`** in `main.js` BrowserWindow options — lets Electron reduce activity when window is in background
- **`custom-performance.js`** — throttles mousemove to 80ms intervals outside editing, drops those events when the window is unfocused, and dismisses floating panels (recent files, toasts) on blur. Every move in the viewer/Raw editor or with the primary button held must reach native selection and drag listeners; dropping one can leave the selection collapsed.
- **Electron upgrade is protected** via `scripts/post-upstream-merge.sh` which re-pins to `^43.2.0` after any upstream merge

**Important**: If an upstream merge resets `package.json` electron to `^27`, run `./scripts/post-upstream-merge.sh` to restore `^43.2.0`. Electron 43+ requires Node >= 22.12, which is pinned in `.nvmrc` and enforced by `engine-strict`, so the Electron pin and the Node pin must be raised together.

### 7. Mermaid label measurement and compact wrapping (renderer.js + mermaid-config.js)

Mermaid's HTML-label measurements use viewport coordinates, but its SVG layout
uses document coordinates. Markaloo's reader zoom previously mixed those units:
adding diagrams and manually reloading at 150% could produce clipped labels
that stayed clipped after returning to 100%, while reopening the same document
fresh rendered correctly.

All three drawing paths now measure in a hidden, inert staging container
outside the zoomed reader. Each staged diagram retains its logical width and
typography, including the width-dependent Gantt layout. The live diagram stays
in place until the new SVG is ready; cancelling zoom on the live reader instead
was rejected because it moved the reading position during theme changes.
Adoption checks the caller's generation and the original node's source and
identity. Moving actual child nodes preserves Mermaid's native bindings; stale
output is neither adopted nor cached, and the staging container is always
removed, including after a rejected batch.

- Flowchart labels can grow to 260px before automatic wrapping. Short labels
  stay small; the same budget applies to rectangles and decisions.
- A roomy rectangle with a long sentence uses fewer lines. A decision may grow
  wider than before. Explicit breaks and author configuration still win.
- Mermaid sizes shapes and routes arrows together. No SVG nodes are stretched
  after rendering.
- In a narrow TOC or split view, tables first wrap short columns and reduce
  compact-cell padding. When six columns cannot fit into a split pane, the
  table remains horizontally scrollable rather than breaking every header
  into individual letters. Dragging or resetting the split bar updates the
  table after the pane width changes.
- Long links and inline code can wrap inside table cells without changing
  preformatted blocks.

The targeted suite covers the real add/reload/zoom-reset journey, theme and
insertion paths, full-label geometry, compact decisions, bindings, stale
adoption, scrolling in normal/split view and width-dependent layouts. Its
roomy 100% and constrained/zoomed captures must be opened when checking visual
changes; merely writing PNGs is not visual verification.

### Welcome screen

The no-document Welcome title uses the bundled Markaloo icon as a decorative
3 cm underlay. The icon fades behind the title without dimming the text or
intercepting clicks. It also appears when the last tab is closed.
Closing the final tab restores the same Welcome controls and toolbar layout.
**User Guide** opens the bundled [guide](USER-GUIDE.md) offline; it does not
open the repository README.

### Live editor preview and split

The split opens with 40% for Raw Markdown and the remaining space for Preview
after the divider. Dragging still remembers a 15–85% editor width; double-click
resets it to 40%. Existing saved widths are kept.

Debounced typing can update Preview without a loading overlay when the current
document's Mermaid fences are unchanged. Markdown is still fully parsed and
sanitized: the gain is in DOM reconciliation, not partial parsing. The preview
reuses the existing drawn diagrams only when the actual patch matches their
live fence-owned nodes in order. Changed fences or images, raw iframe content,
and uncertain diagram ownership keep the full render path. Existing iframes,
inline image target changes, image syntax that cannot be checked cheaply, and
invalidated diagram caches bypass the light parse. The detached check still
verifies what will actually be patched. Other render callers are unchanged.

Passive status notifications remain visible without intercepting clicks, so a
table placement warning does not block a retry in the narrower editor.

### Rendered table widths and wide Mermaid diagrams

- Hover over a rendered table to see column separators. Drag a separator to
  resize that column; the other columns keep their widths.
- Separator strokes are 1px. The active double marker has a 2px gap; the
  pointer target remains 8px wide, with keyboard focus and dragging unchanged.
- Accessible separators report their share of table width on a 0-100 scale and
  announce the actual pixel width. Reader columns keep the 48px minimum;
  there is no new maximum.
- Keyboard: focus the table, Tab to a separator, then use Left/Right. Hold Shift
  for larger steps. Home or double-click restores automatic widths.
- Escape, pointer cancellation, window blur, zoom and mode changes cancel an
  unfinished drag. Completed widths last until the document renders again.
- Widths are view-only. They do not change Markdown, Save, Undo or visual cell
  editing. Print and PDF keep automatic table layout and hide the controls.
- The separate cell-editing grid now uses the same resize mechanics. Its widths
  are independent of reader widths and reset on each opening. Data columns keep
  the reader's 48px minimum; the row-label column has no grip and keeps its width.
- Local-candidate refinement: when the grid gains or loses width, data columns
  fit proportionally, including previously dragged columns. The row label stays
  fixed. Columns stop at 48px; smaller budgets scroll horizontally.
  Reference proportions survive minimum-width clamping and return on widening.
- The local candidate uses available window width rather than the ordinary
  1100px dialog cap. Native dialog resizing still works; a stable grid scrollbar
  gutter prevents column wrapping from feeding back into the fitting budget.
  These refinements are included in the local 0.12.0 installation. Independent
  Sol/Luna reviews are clear after fixing untouched/reset fitting and stale
  natural proportions after cell edits.
- The refinement's focused source checks pass 97/97; its separate hidden check
  passes 23/23. Trusted input covers actual 48px columns, fixed row labels,
  proportional table growth beyond the former cap, manual dialog resizing,
  minimum overflow, selection, native Undo/Redo, Escape, Cancel and reopening.
  Captures were viewed; owned processes and temporary data were cleaned up.
- The cell editor keeps its preferred share of window
  width after a native dialog resize. Height follows content until deliberately
  resized, then keeps its preferred share of window height. Temporary viewport
  clamps do not replace preferences; each opening starts fresh.
  The existing table fitter uses the resulting grid width. Source checks pass
  109/109. Native completion uses a cancellable post-event task, not a paint
  frame; captured prior window dimensions define each chosen ratio.
  Astra and independent Sol/Luna cleared the correction. The separate hidden
  check passes 22/22, including proportions, clamps/regrowth, content/manual
  height, selection/native Undo/Redo/Cancel and reopening. Both captures were
  viewed and owned processes/temp data removed. The built and installed NSIS
  payloads match the reviewed source inventory. The normal local installation
  preserved the profile, shortcuts and associations; the app was left closed.
- Qualified opening refinement: estimate a comfortable initial width from the
  displayed header and rows before starting the shared fitter. Stop at bounded
  row/cell/source-length budgets and use a column-count fallback.
  The opening comfort cap is not a permanent resize limit; later manual and
  window-relative preferences, clamp recovery and content-aware height remain.
  No extra table clone or per-cell geometry scan is used. Parsing and rendering
  still scale with the displayed scope. Included in the local 0.12.0 installation.
- Installed row controls insert above/below and confirm removal of existing,
  added and empty data rows. The true header cannot be removed.
  In the new source candidate, insertion requires a clearly highlighted
  mouse- or keyboard-selected cell; autofocus alone is not a target.
  Existing cells keep their DOM and native Undo;
  new cells use the same safe inline editor. Update combines complete targeted
  originals and new rows without replacing outside rows or delimiter spelling.
  No new keyboard shortcuts are added. Earlier row-insertion checks passed
  179/179 source and 24/24 hidden, with clear Sol/Luna reviews.
  These do not qualify later removal, column or deliberate-selection changes.
  Captures were viewed and
  owned data/processes removed. The local installation matches reviewed sources
  and preserves profile/settings. Platform IME and the full regression suite
  are not qualified by these checks.
- Readability correction: exhausted inspection uses conservative
  data-column demands, not a smaller compact fallback. One initial shared-fitter
  allocation uses those demands and the actual grid budget. Existing first-row
  geometry is reused; there is no extra table scan or typing-time estimate.
  Manual 48px widths and later proportions remain separate. Source checks pass
  189/189 and focused hidden checks pass 22/22, including readable actual wide
  and narrow openings, manual sizing, original cell history and row transactions.
  Both captures were viewed and owned resources removed. Independent Sol/Luna
  reviews are clear. Normal local installation is complete at version 0.12.0;
  installed sources match the qualified build. Profile, associations, shortcuts
  and installation identity/path compare unchanged; app left closed.
- Grid thumbnails fit the available cell width, within their existing 160px
  width and 100px height limits. Narrowing a column does not cover its neighbor.
  Automatic height keeps images proportional even with authored dimensions.
- Pointer resizing in the grid does not focus a grip or replace cell markup.
  Cell keys keep their normal owner; resize keys apply only to a focused grip.
  Composition blocks sizing until the inline editor's queued work finishes.
- Escape during a grid drag cancels sizing, not the dialog. Scrolling cancels
  the drag; close, reopen and stale ownership dispose controls and width rules.
  The existing bounded dialog and its horizontal scroller remain in place.
- Focused hidden Chromium input checks cover real grid dragging, unchanged cell
  DOM/text and a collapsed caret, native cell Undo/Redo, Escape/keyboard ownership,
  minimum widths, scrolling, Update/document Undo, reopen and Cancel.
  Reader and editor-preview resizing also pass; the captures were viewed.
- A further real pointer case preserves a noncollapsed range across plain/bold/
  plain nodes without focus or selection repair. Typing changes only that range;
  native Undo restores its rich markup, Redo and Cancel preserve source authority.
- A focused image check covers trusted narrowing/widening, ordinary and explicitly
  sized images, proportional fit, thumbnail limits and unchanged DOM/source/Cancel.
  Negative controls reproduce overlap and stretching. The overlap-control and
  corrected-grid captures were viewed.
- Source checks cover composition guards and stale cleanup. Platform IME,
  every stale/Save path and native save-dialog behavior remain unqualified.
  The grid/wheel/popup follow-ups and current sizing refinements are in the
  verified local 0.12.0 Windows installation.
  Installed payload hashes match the reviewed source. Identity, profile and
  installation settings are preserved; this is not a public release.
- Resizing supports rectangular tables. Nested tables, spanning cells and HTML
  column groups keep their automatic layout.
- Wide Mermaid diagrams use the same space beside the reading column as tables.
  TOC and split-view boundaries still apply. SVGs proportionally fit the available
  width after breakout; Mermaid blocks do not create horizontal scrollbars.
  No content is hidden or clipped to enforce the fit.
- The Mermaid envelope can expand or contract with the live budget. Nested
  content reserves space on both sides of its actual center. Print preserves
  Mermaid's intrinsic maximum, so small responsive diagrams are not enlarged.
- Sequence auto-wrapping is deferred by user choice and remains off by default.
  In Mermaid 11.17, enabling it can overflow participant aliases with explicit
  breaks and long individual lines. Existing breaks and author-selected wrapping
  are unchanged. This feature does not fork or patch Mermaid.
- Sequence messages and notes use the shared diagram font size. Sequences keep
  their intrinsic size when room permits and fit proportionally when needed.
  Without wrapping or scrolling, an oversized diagram must shrink to stay fully
  visible; zoom cannot grow it beyond the available reading area.
- A bounded app check observed hover handles, pointer dragging, Home reset,
  Escape cancellation and cell-editor open/cancel. Resizing kept Markdown,
  dirty state and cell markup unchanged. Both captured screenshots were viewed.
- The checked Mermaid container stayed inside its breakout/viewport budget.
  Sequence messages and notes rendered at 14px without shrinking; explicit
  actor, message and note breaks were visible. These observations use
  `wrap:false`; they do not prove the deferred automatic-wrapping behavior.
- Full runtime regression coverage remains pending. Print/theme/split-view
  behavior was reviewed by source, not qualified by this bounded app check.
- A separate background check exercised the reported third section at 150%.
  Its native SVG fits the widened container and the actual content viewport;
  Mermaid block scroll widths equal their client widths. The first captures
  were stale and remain failed visual evidence. A bounded capture-only retry
  produced complete-diagram and edge images, independently viewed by Sol and
  Root. All participants and right-side arrows fit with no horizontal bar.
  Both owned renderers/profiles were cleaned up.
- `node --check src\renderer.js` and `node --check src\mermaid-config.js` pass.
  Existing `npm run test:table-cells-source` passes 64/64 assertions with the
  shipping parser. The source suite does not verify dragging or diagram geometry.
- Authorized setup used `npm ci --ignore-scripts --no-audit --no-fund`, then the
  existing `npm run vendor`. Dependency versions, manifests and tracked vendor
  files are unchanged. A later bounded grant restored the matching official
  Electron 43.4.1 runtime through its existing installer. No older runtime store,
  Mermaid patch, global tooling or public release was used.
- The corrected candidate uses real app version `0.12.0`, without a local
  package-version override. Independent product reviews are clear; the local
  installer is built with publishing disabled and matching source payload.
  After fresh saved/closed confirmation, local installation completed at
  `C:\Program Files\lostinsea\Folia\Markaloo.exe`. Installed EXE/package/registry
  versions are 0.12.0 and feature payload bytes match the source. Machine scope,
  shortcut targets, default associations and selected legacy Folia profile
  state are unchanged. The app was left closed; use the existing shortcut.

Existing coverage reviewed for these changes; no test files or assertions changed:

| Area | Existing coverage | Implementation constraint |
|---|---|---|
| Table editing and document safety | `test-table-cell-editor.js`: provenance, exact source spans, one Undo, no implicit Save; `test-editor-scroll.js`: source mapping | Handles and width rules stay outside the sealed table markup. |
| Automatic table layout | `test-table-display.js`: batched measurements, exception restoration, incremental rendering, zoom and print | Unresized tables keep the automatic measurement path and its existing proof anchors. |
| Wide content and split view | `test-responsive-layout.js`: TOC widths, zoom, final-column access and splitter changes | Mermaid shares the table budget and fits its split pane. |
| Mermaid types and labels | `test-mermaid-render.js`: type-specific fill floors, font floor, label fit, cache, reload, stale adoption and error paths | Sequence actor width stays unchanged; automatic wrapping remains off; natural-size output is a sequence-only default. |
| Theme and export | `test-reading.js`: native headers and diagram styles; `test-theme.js`: print-hidden overlays and export settling | Controls join the existing print-hidden overlay rule; table print neutralization stays intact. |
| Source-shape safety | `test-packaging.js`: render-error sinks; `prove-table-fixes.js`: automatic-layout anchors | No error-sink rewrite, oracle change or proof execution. |

- The reading-column width assertion in `test-mermaid-render.js` stays unchanged.
  Its current short fixture is not a demonstrated failure. The separate bounded
  check observed wide breakout; the existing full Mermaid suite was not run.
- A dependency upgrade alone is not a verified wrapping fix. Source inspection
  of Mermaid 11.17.2 and 12.2.0 still finds fixed-width wrapped actors and the
  explicit-break wrapper bypass. A single-actor note has a separate width path.
- The user chose to defer automatic wrapping rather than maintain a Mermaid
  patch across dependency updates. An actor-only width change would not cover
  all sequence labels. No parser or SVG workaround was added.

### 8. Left table of contents and current section (renderer.js + styles.css)

- The TOC opens on the left. Opening it closes All Notes; opening All Notes closes the TOC.
- The drawer reserves document space, capped at 40% of the window width. Its transform animates; the document margin does not.
- Opening or closing the drawer preserves the reading position through the existing zoom-anchor helper. Native scroll anchoring is paused for that correction.
- The current section is the last visible heading at the 20px reading line. Before the first heading, the first heading is current; at the bottom of an overflowing document, the last heading is current.
- Tracking includes every supported heading level, H1-H6, including skipped levels and long nested sections. Each row keeps its heading's indentation and direct click target.
- Native buttons support keyboard navigation. The named navigation region, expanded state, `aria-current="location"` and hidden-panel `inert` state expose the same state to assistive tools.
- Scrolling updates only the old and new active rows. It never focuses a row or scrolls the document; it reveals the active row inside the TOC when needed.
- Passive, frame-coalesced listeners follow the real scroll owner in normal and split view. Binary search uses cached heading positions; settled scrolling does not measure every heading or rebuild the list.
- Content changes, collapse/expand, images, Mermaid adoption, font loading, zoom and resizing invalidate the cache. Closed drawers disconnect their observers and cancel pending tracking work.
- TOC clicks retain ancestor expansion and document navigation. Switching tabs, reloading, or rendering a document without headings replaces stale outline state.
- Print hides the drawer and removes its reserved space.
- Continuous authored CSS animations that move headings without a DOM or observed size change are not tracked continuously. There is no permanent frame loop or per-heading observer.
- Focused coverage: `npm run test:toc`. Measured scrolling costs and environment limits are recorded in `PERF-AUDIT.md`.

## How to Maintain After Upstream Merge

**After every upstream merge, run the post-merge script:**

```bash
./scripts/post-upstream-merge.sh
```

This script automatically:
- Re-pins Electron to `^43.2.0` (overwriting any upstream downgrade)
- Checks all custom file references in `index.html`
- Checks all custom files in `package.json` build list
- Verifies `backgroundThrottling: true` in `main.js`
- Runs `npm install` with the correct Electron version

### Manual Checklist (if not using the script)

### 1. Check Files Exist
```bash
ls custom-styles.css custom-tabs.js custom-performance.js scripts/post-upstream-merge.sh
```

### 2. Verify index.html References
Ensure index.html contains:
```html
<head>
  ...
  <link rel="stylesheet" href="styles.css">
  <link rel="stylesheet" href="custom-styles.css">  <!-- This line -->
</head>
<body>
  ...
  <script src="renderer.js"></script>
  <script src="custom-tabs.js"></script>  <!-- This line -->
  <script src="custom-performance.js"></script>  <!-- This line -->
</body>
```

### 3. Test Functionality
```bash
npm run test:tabs   # automated tab regression suite
npm start           # manual smoke test
```

`npm run test:tabs` runs `test-tab-refresh.js`, which boots the real `main.js`
in Electron and drives the renderer through the multi-tab scenarios that the
overlay is responsible for (refresh does not revert other tabs, background tabs
auto-reload from disk, unsaved edits are never clobbered, refresh keeps the
reader at the same heading, the "File Updated" prompt appears only for the tab
being actively viewed). It needs no test framework - only the Electron
that already ships as a devDependency. **Run it after every upstream merge**:
it is the fastest way to detect that upstream changed its reload, save or
watcher contract.

Two things to know when editing the harness:

- A native `confirm()` / `alert()` blocks `executeJavaScript` **forever**, so a
  bug turns into a silent hang. There is a 180s watchdog that fails loudly and
  prints partial results. If it fires, look for a modal dialog.
- `closeTab()` re-derives dirtiness from live renderer state via
  `snapshotActiveTab()`, so teardown must leave `window.originalMarkdown` in
  agreement with the active tab or it will raise a real confirm dialog.

When adding a regression check, prove it is meaningful: revert the fix it
covers, confirm the check fails, then restore. Every assertion in the suite has
been validated this way.

Verify manually:
- [ ] Scrollbar is visible and wide
- [ ] Header is compact
- [ ] Opening multiple files creates tabs
- [ ] Tabs can be switched and closed
- [ ] Tabs persist after restart
- [ ] Refreshing one tab does not revert another
- [ ] The "File Updated" prompt appears for the tab you are looking at, but a
      background tab reloads silently with a passive notification
- [ ] CPU usage is low when app is idle (~0-1% instead of ~10%)
- [ ] PDF exports don't include header/tabs and use light colors

### 4. If Something Breaks

Check browser console (F12) for errors. Common issues:

**Tabs not working:**
- Check if `tabsContainer` element exists in index.html
- Verify custom-tabs.js loads after renderer.js
- Check console for `[CustomTabs]` log messages

**Styles not applying:**
- Verify custom-styles.css loads after styles.css
- Use `!important` if upstream styles override (already done)
- Check for CSS syntax errors

**File opening in wrong way:**
- The custom-tabs.js intercepts `file-opened` IPC events
- If renderer.js changes its file handling, may need adjustment

## Modifying Customizations

### To Change Header Size
Edit `custom-styles.css`, find:
```css
.header {
  padding: 6px 16px !important;
}
```

### To Change Scrollbar Width
Edit `custom-styles.css`, find:
```css
::-webkit-scrollbar {
  width: 16px !important;
}
```

### To Modify Tab Behavior
Edit `custom-tabs.js` - all tab logic is in this file.
Key functions:
- `createTab()` - Creates a new tab
- `switchToTab()` - Switches active tab
- `closeTab()` - Closes a tab
- `renderTabs()` - Updates tab UI

## Version History

- **2026-02-07**: Initial customization overlay system created
  - Extracted tab functionality from original fork
  - Created modular overlay approach for easier maintenance
  - Preserved scrollbar and header customizations

## Benefits of This Approach

1. **Easy to Maintain**: After upstream merge, just verify 2 files + 2 lines in index.html
2. **Non-Invasive**: Doesn't modify upstream files directly
3. **Clear Separation**: Custom code is isolated and documented
4. **Easy to Disable**: Remove 2 lines from index.html to disable
5. **Easy to Extend**: Add more custom-*.js or custom-*.css files as needed

## Future Customizations

When adding new customizations:

1. Create new `custom-<feature>.css` or `custom-<feature>.js` file
2. Add reference to index.html
3. Document here in CUSTOMIZATIONS.md
4. Use descriptive console.log prefixes like `[CustomFeature]`
5. Wrap JS in IIFE to avoid global scope pollution
## Revert catalogue bindings

The table-cell proof routes select one group directly; they are not the
partitioned UI run used by `npm test`. The focused owned-metadata route creates
its evidence directory before launching Electron, including when CI starts
from a clean checkout.

R172–R174 still probe distinct absences: no shipped language-switcher wiring,
no Ukrainian overlay on disk or in the package, and no empty Tools menu.
Their assertions were retired but these product facts did not change.
R220/R221 keep the README check separate from the dispatch check: an unhandled
Ctrl key dispatched at the document in reading mode says nothing about a
focused editor control.

R1174 still denies column authority in selected-row mode. Since whole-table
column reordering is supported, its structural control now refuses duplicate
original identities without mutating source. R469 still protects relocated
development profiles; its independent packaged control keeps Markaloo's
current default rather than forbidding the supported legacy-brand migration.
R947 follows the same current profile identity: it still proves creation
before Electron selects the path and preserves the upgrade data check. Its
unchanged-default control is a profile decision check, not an Electron
single-instance lock check.
R1174 requires the selected-mode column permission and both deletion
refusals to fail together when the scope check is removed. R469 requires
all profile relocation cases affected by the removed guard to fail while
the current default remains unchanged.

R1140 follows the live compact-footer check, which now measures the grid
below its row controls. `TABLE-INSERT-LATE-WARNING` keeps its two early
placement refusals. Its independent passing control opens a valid draft by
click, then invalidates that placement before Update so draft preservation
is checked whether or not the mutation lets an invalid location reach setup.

The portable updater reverts use the actual generated batch as their
portable-branch control: it checks for the downloaded file and only
acknowledges after the launch command. R609 retains the `dirtyFiles:null`
requirement at the real response boundary. R621 follows the native held
commit and its single Main prompt; R649 follows the installed receiver
and rechecks the committed document after refused mutations.

R549 and R596 run the standalone shutdown response contract because a replay
failure stops the native Tabs suite at startup. The contract still runs through
the production listener and checks newest-answer replay and older-request
silence separately. Its distinct terminal footer accounts for every assertion;
the same contract still fails startup when the native Tabs suite calls it.

R607 uses the Windows launcher fixture's ambiguous child close, not a forged
retention packet. It observes Main's next Close request through the installed
bridge after the production listener answers. Main must accept that answer
and issue the matching commit; the fixture holds only that follow-on delivery
so it cannot re-freeze the page or retry before the observation. Setup and
cleanup separately check the exact frozen page and its later thaw.

R897 still requires an unused admission to be retired by a fresh native
open. That independent control uses the finite-time mismatch leg, which
always refuses; recovery in the ticket-reread leg only runs if creation fails.

R1555 covers a Save result arriving after the editor has accepted newer
mixed-newline input that cannot be folded into the exact cache. Save failure
protection is recorded before the fold. A known alignment refusal keeps both
the live editor text and the cache intact, while an unexpected error still
propagates. Discard can clear a definitive pre-write denial only by restoring
the retained clean checkpoint; it cannot clear possible partial writes.

## Visual Markdown proof of concept

The unpackaged-only `MARKALOO_WYSIWYG_POC=1` opt-in selects a rendered editing
presentation of the same Markaloo document editor. It does not create its own
draft or Save pipeline. ProseMirror publishes a validated splice only after
the active tab adopts the exact result; Advanced, table and diagram updates
share the tab's document history and explicit Save. Unsupported content is
locked rather than serialized. See the [POC README](../poc/wysiwyg/README.md)
for the run procedure and the scope deliberately outside this experiment.

Unmodified arrows cross verified Visual writing blocks, including the individual
source-backed text spans of tight nested or task lists, in document order.
Tables, diagrams and unmapped list content are skipped. Vertical movement keeps
the preferred column through a short row or an indented list span without
changing which Markdown run owns the caret. When entering a horizontally scrolled
code fence, it anchors that column after revealing the first destination row,
so the fence's previous scroll position cannot shift the next move.

Changed image and fenced-code fields stay outside the Markdown draft until
Apply succeeds. While the field editor still owns its document, apply or cancel
the field changes before saving again, switching modes or tabs, or closing.
An earlier Save can finish against committed Markdown without consuming the
open fields. Untouched, reverted and read-only forms do not block these actions.
A full Visual repaint that cannot retire its form leaves the mounted preview
untouched, even on a render error. The next Apply can use that exact projection
only while its document owner and Markdown source still match.
Cancel or Escape in Insert Image returns to the original insertion gap, even
if resolving the form restarts a repaint successfully. Consuming Cancel
releases the dismissed form's callbacks before that repaint can retire the
projection. The pending caret carries the gap separately. A failed full render
retires the discarded Visual controls, any pending Insert Image gap transfer
and browser-only IME input without changing the Markdown draft. Replacing the
preview with the error also releases the editor-scroll mapping and TOC targets
immediately, without waiting for another render or an observer callback.
A document render stages raw HTML privately until its Viewer patch is admitted.
A refused or stale render never restores an old iframe registry over a newer
one. An admitted error releases the exact registry it unmounts; detached
frames can no longer resize the Viewer.
Pending code-copy feedback uses the current mapping without keeping a
superseded one alive. If the replacement view is empty, it opens a new gap only
when focus is unclaimed at bind time.

### Exact Save and conflict recovery

Save reserves the selected, admitted document before hashing its exact source.
Main binds that reservation to one body and reports whether the write was
verified, never started, or may have changed the file without verification.
Creating a file counts as a disk change even if validation subsequently
fails before any document text is written.
Verification reads the exact bytes through the descriptor it also checks
against the originally written file and the current path.
Acknowledgement and release are separate: a lost response is retried without
writing again, and a later editor value is not replaced by the saved snapshot.
Close still checks the current draft after the Save finishes. Reload and tab
reselection recheck for unfinished input before applying a disk snapshot.
A failed close send does not disable Save in a live page. Another close gesture
can ask again if the notification that an editor producer settled was lost.
A deferred update expires if it cannot get a new vote. It never authorizes
installation, and a Close held behind it is checked as a fresh request.

Reload is disabled while editing. If Save finds that the file changed on
disk, **Use disk version** loads the exact disk text without writing and
**Overwrite disk with editor version** saves the draft only if the disk still
matches the reviewed version. Cancel keeps both versions. If the file changes
again before the write, Save refuses; activate Save again to review the new
version. The review can also copy either version or merge non-overlapping
changes into the editor without writing the file.
After **Use disk version**, Undo can restore a draft that differs only in its
original line endings. Typing and erasing text does not clear that exact
difference: Exit Edit asks before discarding it. The textarea's ordinary
newline normalization does not itself make an unchanged document dirty.
Close and Save wait for the current Visual composition or contextual editor
to settle; this does not change how Visual dismisses retired dialogs.

Normal close leaves the window open if the live editor cannot confirm that
it is safe to close or the open-tab session cannot be saved. An unanswered
editor check expires after 30 seconds; this does not time out an acknowledged
Save in progress or a confirmation the reader is already answering. If the
editor responds, save or copy drafts before troubleshooting. For a
session-storage error, check available space and write access before retrying
close.
