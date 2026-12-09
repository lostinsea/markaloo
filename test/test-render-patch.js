// Regression harness for the incremental render pipeline: patchViewerDOM(),
// heading identity, and the collapsible-section wrappers built on top of them.
// Run with: npm run test:patch
//
// Everything here guards one root defect and its two consequences.
//
// The defect: makeHeadersCollapsible() rewrites the viewer from a flat list of
// top-level blocks into [h1, div.collapsible-section, h2, ...], while the freshly
// parsed HTML that patchViewerDOM() diffs against is always flat. From the first
// heading onwards the positional comparison lined a wrapper up against an
// ordinary block, _getBlockHash() returned null for the wrapper, and the whole
// section was replaced. On a 60-heading / 60-code-block document that meant
// 1 of 1263 nodes survived a one-word edit - the incremental-patch optimisation
// was, in practice, doing nothing at all on any document with a heading in it.
//
// Consequence 1: heading ids were positional (`header-${index}`), and the
// collapsed-state map is keyed by them, so inserting a heading migrated every
// section's collapsed state onto its neighbour. Ids are now content-derived
// slugs, which also makes in-document anchor links work for the first time
// (marked has had no `headerIds` option in core since v8/v9; the one this app
// used to pass was silently ignored, and was deleted in the 18 upgrade).
//
// Consequence 2: nothing downstream could ever reuse a node, which hid the fact
// that the full render path called Prism.highlightAll() - a whole-document
// re-tokenise that ignores the .prism-highlighted marker.
//
// Note on what is asserted: node-survival counts, not milliseconds. A timing
// threshold would be flaky on shared hardware and would not say what broke;
// "the paragraph I edited is the only block that was replaced" is exact.

if (process.argv.includes("--heading-selection") || process.argv.includes("--heading-mouse-native")) {
  runHeadingSelection().catch(error => {
    console.error("HEADING SETUP/EXECUTION FAILED", error.stack);
    process.exitCode = 1;
    if (process.argv.includes("--heading-mouse-native")) require("electron").app.quit();
  });
  return;
}

async function runHeadingSelection() {
  const fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
  const native = process.argv.includes("--heading-mouse-native");
  const outputArg = process.argv.find(arg => arg.startsWith("--heading-output="));
  assert.ok(process.argv.slice(2).every(arg => arg === (native ? "--heading-mouse-native" : "--heading-selection") ||
    (native && arg === outputArg)), "Heading modes cannot run the ordinary app suite");
  const source = fs.readFileSync(path.join(__dirname, "..", "src", "renderer.js"), "utf8");
  const start = source.indexOf("let headingMouseGesture = null;", source.indexOf("function makeHeadersCollapsible("));
  const end = source.indexOf("// Auto-expand collapsed sections when navigating via TOC", start);
  assert.ok(start >= 0 && end > start, "The actual heading listener must exist");
  const listener = source.slice(start, end);
  const results = [];
  const check = (name, ok, detail) => {
    results.push({ name, ok: !!ok, ...(!ok ? { detail } : {}) });
    console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : "  -> " + JSON.stringify(detail)}`);
  };
  if (!native) {
    const vm = require("node:vm");
    const fixture = (level = 2) => {
      let collapsed = false, calls = 0, selection = null;
      const handlers = {}, windowHandlers = {};
      const section = {};
      const header = { id: "heading", tagName: "H" + level, nextElementSibling: section,
        classList: { contains: () => collapsed }, ownerDocument: { getSelection: () => selection },
        closest: selector => selector.includes("h" + level) ? header : null };
      const nested = { tagName: "EM", closest: selector => selector === "a" ? null : header };
      const link = { tagName: "SPAN", closest: selector => selector === "a" ? {} : header };
      const viewer = { contains: node => node === header,
        addEventListener(type, handler) { assert.equal(handlers[type], undefined); handlers[type] = handler; } };
      vm.runInNewContext(listener, { viewer, window: { getSelection: () => selection,
        addEventListener(type, handler) { windowHandlers[type] = handler; } },
        readingCollapsibleSections: new WeakMap([[header, { section }]]),
        setHeadersCollapsed(headers, value) { assert.equal(headers[0], header); collapsed = value; calls++; } });
      return { header, nested, link, section, viewer,
        select(ranges) { selection = ranges === null ? null : { rangeCount: ranges.length,
          isCollapsed: ranges.every(range => range.collapsed), getRangeAt: index => ranges[index] }; },
        range(intersects, collapsed = false) { return { collapsed, intersectsNode: node => intersects && node === header }; },
        down(target = header) { handlers.mousedown({ target, button: 0 }); },
        start() { handlers.selectstart(); },
        cancel(type) { (handlers[type] || windowHandlers[type])(); },
        click(target = header, detail = 1, pointerType) { handlers.click({ target, detail, pointerType }); },
        state: () => ({ collapsed, calls }) };
    };
    for (let level = 1; level <= 6; level++) {
      const f = fixture(level);
      f.click();
      check(`heading H${level} plain mouse click collapses`, f.state().collapsed && f.state().calls === 1);
      f.click();
      check(`heading H${level} second plain click expands`, !f.state().collapsed && f.state().calls === 2);
      f.down(f.nested); f.start(); f.select([f.range(true)]);
      f.click(f.nested);
      check(`heading H${level} selected text does not toggle`, !f.state().collapsed && f.state().calls === 2);
      const caret = fixture(level);
      caret.select([caret.range(true, true)]);
      caret.click(caret.nested);
      check(`heading H${level} collapsed caret still toggles`, caret.state().collapsed && caret.state().calls === 1);
    }
    for (const [name, ranges] of [
      ["reverse selection", f => [f.range(true)]],
      ["heading enclosed by outside endpoints", f => [f.range(true)]],
      ["later intersecting range", f => [f.range(false), f.range(true)]],
    ]) {
      const f = fixture(); f.down(); f.start(); f.select(ranges(f)); f.click();
      check("heading preserves " + name, f.state().calls === 0, f.state());
    }
    for (const [name, ranges] of [
      ["no selection", () => null], ["no ranges", () => []],
      ["unrelated selection", f => [f.range(false)]],
    ]) {
      const f = fixture(); f.down(); f.start(); f.select(ranges(f)); f.click();
      check("heading toggles with " + name, f.state().calls === 1, f.state());
    }
    for (const pointerType of ["", undefined, "touch", "pen"]) {
      const f = fixture(); f.down(); f.start(); f.select([f.range(true)]);
      f.click(f.header, 1, pointerType);
      check("heading selection honors pointer type " + (pointerType === "" ? "(empty)" : String(pointerType)),
        f.state().calls === (pointerType === "touch" || pointerType === "pen" ? 1 : 0), f.state());
    }
    const keyboard = fixture(); keyboard.select([keyboard.range(true)]); keyboard.click(keyboard.header, 0);
    check("heading keyboard or programmatic activation keeps its behavior", keyboard.state().calls === 1);
    const linked = fixture(); linked.click(linked.link);
    check("heading nested link does not toggle", linked.state().calls === 0);
    const stale = fixture(); stale.header.nextElementSibling = {};
    stale.click();
    check("heading refuses a replaced section", stale.state().calls === 0);
    const outside = fixture(); outside.viewer.contains = () => false; outside.click();
    check("heading refuses an outside heading", outside.state().calls === 0);
    const repeated = fixture(), sameRange = repeated.range(true);
    repeated.select([sameRange]); repeated.down(); repeated.start(); repeated.select([sameRange]); repeated.click();
    check("heading preserves a fresh identical selection gesture", repeated.state().calls === 0);
    const selectedClick = fixture(); selectedClick.select([selectedClick.range(true)]);
    selectedClick.down(); selectedClick.click();
    check("heading plain click with an old selection still toggles", selectedClick.state().calls === 1);
    for (const type of ["dragstart", "pointercancel", "blur"]) {
      const canceled = fixture(); canceled.down(); canceled.start(); canceled.select([canceled.range(true)]);
      canceled.cancel(type); canceled.click();
      check("heading clears abandoned gesture on " + type, canceled.state().calls === 1);
    }
    const nextClick = fixture(); nextClick.down(); nextClick.start(); nextClick.select([nextClick.range(true)]);
    nextClick.click();
    const callsBeforeNextClick = nextClick.state().calls;
    nextClick.click();
    check("heading selection receipt is consumed by one click", nextClick.state().calls === callsBeforeNextClick + 1);
  } else {
    assert.ok(outputArg, "Native heading checks require an explicit fresh owned output directory");
    const output = path.resolve(outputArg.slice("--heading-output=".length));
    assert.ok(!fs.existsSync(output), "Native heading output must be fresh");
    fs.mkdirSync(output, { recursive: true });
    const { app, BrowserWindow } = require("electron");
    assert.equal(process.env.ELECTRON_RUN_AS_NODE, undefined);
    assert.equal(process.env.NODE_OPTIONS, undefined);
    for (const name of ["userData", "sessionData", "crashDumps"]) {
      const directory = path.join(output, name);
      fs.mkdirSync(directory);
      app.setPath(name, directory);
    }
    app.setAppLogsPath(path.join(output, "logs"));
    const css = fs.readFileSync(path.join(__dirname, "..", "src", "styles.css"), "utf8");
    const cssStart = css.indexOf(".markdown-body h1,\n".replace(/\n/g, css.includes("\r\n") ? "\r\n" : "\n"), css.indexOf("COLLAPSIBLE HEADERS"));
    const cssEnd = css.indexOf("/* Inline code outside", cssStart);
    assert.ok(cssStart >= 0 && cssEnd > cssStart, "Actual heading CSS rules must exist");
    await app.whenReady();
    const win = new BrowserWindow({ width: 900, height: 600, show: true,
      webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true } });
    const readyToShow = new Promise(resolve => win.once("ready-to-show", resolve));
    const ownedPids = [{ role: "main", pid: process.pid }];
    const requests = [];
    win.webContents.session.webRequest.onBeforeRequest((details, callback) => {
      if (!details.url.startsWith("data:text/html,")) requests.push(details.url);
      callback({ cancel: !details.url.startsWith("data:text/html,") });
    });
    win.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", event => event.preventDefault());
    const exec = code => win.webContents.executeJavaScript(code);
    let executionError;
    try {
      await win.loadURL("data:text/html," + encodeURIComponent("<!doctype html><meta charset=utf-8><style>" +
        "body{font:18px sans-serif;padding:32px}.markdown-body h1,.markdown-body h2,.markdown-body h3," +
        ".markdown-body h4,.markdown-body h5,.markdown-body h6{font-size:24px;line-height:40px;margin:12px 0}" +
        css.slice(cssStart, cssEnd) + "</style><div id=viewer class=markdown-body></div>"));
      await readyToShow;
      ownedPids.push(...app.getAppMetrics().filter(metric => metric.pid !== process.pid)
        .map(metric => ({ role: metric.type, pid: metric.pid })));
      await exec(`{
        const viewer = document.getElementById("viewer");
        let readingCollapsibleSections = new WeakMap(), toggles = 0, events = [], trace = [];
        function selectionState() {
          const selection = document.getSelection();
          return { selected: selection.toString(), anchorOffset: selection.anchorOffset, focusOffset: selection.focusOffset,
            ranges: Array.from({length: selection.rangeCount}, (_, index) => {
              const range = selection.getRangeAt(index);
              return { start: range.startOffset, end: range.endOffset,
                startNode: range.startContainer.parentElement?.id, endNode: range.endContainer.parentElement?.id };
            }) };
        }
        for (const type of ["mousedown", "selectstart", "mouseup", "dragstart", "dragend"]) {
          viewer.addEventListener(type, () => trace.push({type, ...selectionState()}), true);
        }
        document.addEventListener("selectionchange", () => trace.push({type:"selectionchange", ...selectionState()}));
        function setHeadersCollapsed(headers, collapsed) {
          for (const header of headers) {
            header.classList.toggle("collapsed", collapsed);
            readingCollapsibleSections.get(header).section.classList.toggle("collapsed", collapsed);
          }
          toggles++;
        }
        viewer.addEventListener("click", event => {
          const selection = document.getSelection(), header = document.getElementById("heading");
          events.push({ detail: event.detail, pointerType: event.pointerType, target: event.target.tagName,
            selected: selection.toString(), intersects: selection.rangeCount > 0 &&
              !selection.getRangeAt(0).collapsed && selection.getRangeAt(0).intersectsNode(header) });
        }, true);
        ${listener}
        window.headingFixture = {
          reset(level) {
            getSelection().removeAllRanges(); toggles = 0; events = []; trace = [];
            viewer.innerHTML = "<h" + level + " id=heading><span id=words>Heading selection words</span> <a href='#target'><em>link</em></a></h" +
              level + "><div class=collapsible-section id=section>Section body remains visible.</div><p id=other>Unrelated selectable text.</p>";
            const header = document.getElementById("heading"), section = document.getElementById("section");
            readingCollapsibleSections = new WeakMap([[header, { section }]]);
            const node = document.getElementById("words").firstChild, range = document.createRange();
            range.setStart(node, 0); range.setEnd(node, 18);
            const rect = range.getBoundingClientRect(), heading = header.getBoundingClientRect();
            return { start: { x: Math.ceil(rect.left + 1), y: Math.round(rect.top + rect.height / 2) },
              end: { x: Math.floor(rect.right - 1), y: Math.round(rect.top + rect.height / 2) },
              fold: { x: Math.ceil(heading.left + 2), y: Math.round(rect.top + rect.height / 2) } };
          },
          select(id = "words") {
            const range = document.createRange(); range.selectNodeContents(document.getElementById(id));
            getSelection().removeAllRanges(); getSelection().addRange(range);
          },
          snapshot() {
            const header = document.getElementById("heading"), section = document.getElementById("section");
            return { collapsed: header.classList.contains("collapsed"), bodyCollapsed: section.classList.contains("collapsed"),
              toggles, ...selectionState(), events: events.slice(), trace: trace.slice() };
          }
        };
        void 0;
      }`);
      const snapshot = () => exec("headingFixture.snapshot()");
      const reset = async level => {
        const points = await exec(`headingFixture.reset(${level})`);
        const state = await snapshot();
        assert.ok(!state.collapsed && !state.bodyCollapsed && !state.selected && state.toggles === 0 && !state.events.length,
          "A safe fresh heading fixture must precede every independent case");
        return points;
      };
      const mouse = async (from, to = from, allowTextDrag = false) => {
        const prior = await snapshot(), before = prior.events.length;
        win.webContents.sendInputEvent({ type: "mouseDown", ...from, button: "left", clickCount: 1 });
        for (let step = 1; step <= 5; step++) {
          win.webContents.sendInputEvent({ type: "mouseMove",
            x: Math.round(from.x + (to.x - from.x) * step / 5),
            y: Math.round(from.y + (to.y - from.y) * step / 5), modifiers: ["leftButtonDown"] });
        }
        win.webContents.sendInputEvent({ type: "mouseUp", ...to, button: "left", clickCount: 1 });
        const deadline = Date.now() + 5000;
        let state;
        do {
          state = await snapshot();
          if (state.events.length > before) return state;
          if (allowTextDrag && state.trace.slice(prior.trace.length).some(event => event.type === "dragstart")) return state;
          await new Promise(resolve => setImmediate(resolve));
        } while (Date.now() < deadline);
        throw new Error("Mouse input did not produce the required observed click: " + JSON.stringify(state));
      };
      for (let level = 1; level <= 6; level++) {
        let points = await reset(level);
        const dragged = await mouse(points.start, points.end);
        assert.ok(dragged.selected && dragged.events.at(-1).intersects && dragged.events.at(-1).detail === 1,
          "The actual mouse drag must create a noncollapsed heading selection before the listener");
        check(`native H${level} mouse selection leaves section expanded`,
          !dragged.collapsed && !dragged.bodyCollapsed && dragged.toggles === 0, dragged);
        if (level === 1 || level === 6) fs.writeFileSync(path.join(output, `h${level}-selected.png`),
          (await win.webContents.capturePage()).toPNG());
        points = await reset(level);
        const clicked = await mouse(points.start);
        check(`native H${level} plain mouse click collapses`,
          clicked.collapsed && clicked.bodyCollapsed && clicked.toggles === 1 && !clicked.selected, clicked);
        const expanded = await mouse(points.start);
        check(`native H${level} next plain mouse click expands`,
          !expanded.collapsed && !expanded.bodyCollapsed && expanded.toggles === 2, expanded);
      }
      let points = await reset(2);
      await exec("headingFixture.select()");
      const fold = await mouse(points.fold);
      check("native fold click clears selection and toggles", fold.collapsed && fold.toggles === 1 && !fold.selected, fold);
      await reset(2);
      const linkPoint = await exec(`(() => { const rect = viewer.querySelector("a em").getBoundingClientRect();
        return { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2) }; })()`);
      const linked = await mouse(linkPoint);
      check("native nested heading link does not toggle", !linked.collapsed && linked.toggles === 0, linked);
      await reset(2);
      const keyboard = await exec('headingFixture.select(); document.getElementById("heading").click(); headingFixture.snapshot()');
      check("DOM zero-detail activation keeps selection and toggles",
        keyboard.selected && keyboard.collapsed && keyboard.toggles === 1 && keyboard.events.at(-1).detail === 0, keyboard);
      await reset(2);
      const unrelated = await exec('headingFixture.select("other"); document.getElementById("heading").dispatchEvent(' +
        'new MouseEvent("click", {bubbles:true,detail:1})); headingFixture.snapshot()');
      check("DOM mouse-click contract ignores unrelated selection",
        unrelated.selected && unrelated.collapsed && unrelated.toggles === 1 && !unrelated.events.at(-1).intersects, unrelated);
      points = await reset(2);
      await exec("headingFixture.select()");
      const selectedClick = await mouse(points.start);
      check("native plain click on selected heading text still toggles",
        selectedClick.collapsed && selectedClick.toggles === 1, selectedClick);
      points = await reset(2);
      const firstDrag = await mouse(points.fold, points.end);
      const repeatedDrag = await mouse(points.fold, points.end, true);
      assert.ok(firstDrag.selected && repeatedDrag.selected === firstDrag.selected &&
        JSON.stringify(repeatedDrag.ranges) === JSON.stringify(firstDrag.ranges),
        "The native HTML text drag must preserve the exact selected heading range");
      assert.ok(repeatedDrag.trace.slice(firstDrag.trace.length).some(event => event.type === "dragstart"),
        "The repeated mouse gesture must actually enter native HTML text dragging");
      check("native HTML text drag preserves selection without folding or a second click",
        !repeatedDrag.collapsed && !repeatedDrag.bodyCollapsed && repeatedDrag.toggles === 0 &&
        firstDrag.events.length === 1 && repeatedDrag.events.length === firstDrag.events.length, repeatedDrag);
      check("heading fixture made no external requests", requests.length === 0, requests);
    } catch (error) {
      executionError = error;
      console.error("NOT RUN remaining native heading checks after setup/execution failure; completed results retained.");
      throw error;
    } finally {
      if (!win.isDestroyed()) await new Promise(resolve => {
        win.once("closed", resolve);
        win.close();
      });
      check("heading fixture closes its owned window", BrowserWindow.getAllWindows().length === 0);
      const failed = results.filter(result => !result.ok).length;
      fs.writeFileSync(path.join(output, "results.json"), JSON.stringify({
        status: executionError ? "SETUP/EXECUTION FAILED" : "complete",
        error: executionError?.stack, results, failed, ownedPids, windowsAtTeardown: BrowserWindow.getAllWindows().length,
        limits: "Isolated browser listener/mouse input, not full app, physical device, double-click, Save or Undo proof. " +
          "Fresh identical-range selectstart and the click after drag cancellation are pure contracts, not native qualifications. " +
          "Captured frames do not establish contemporaneous selection/state correlation.",
      }, null, 2));
      process.exitCode = failed ? 1 : 0;
      app.quit();
    }
  }
  const failed = results.filter(result => !result.ok).length;
  console.log(`=== Heading selection: ${results.length - failed}/${results.length} passed ===`);
  process.exitCode = failed ? 1 : 0;
}

const { app, BrowserWindow, ipcMain } = require("electron");
const fs = require("fs");
const path = require("path");

// Isolate this suite's userData profile before main.js exists and before the
// app is ready. See test-userdata-isolation.js.
require("./test-userdata-isolation");

require("../src/main.js");

const dir = require("./test-visual-utils").tempDir("mdv-patch-");

// Heading-rich and code-rich: headings are what triggers the wrapper
// mismatch, and code blocks are the most expensive thing a needless replace
// throws away (Prism spans plus the copy button).
function buildDoc(introText) {
  let doc = `# Document\n\n${introText}\n\n`;
  for (let i = 1; i <= 40; i++) {
    doc += `## Section ${i}\n\nBody text for section ${i}.\n\n`;
    doc += "```js\nconst x" + i + " = " + i + ";\n```\n\n";
  }
  return doc;
}
const DOC = buildDoc("Intro paragraph.");
const DOC_EDITED = buildDoc("Intro paragraph, edited.");

// Three named sections, so collapsed state can be tracked per section by name
// rather than by position - which is the whole point of the fix.
const DOC_ABC = "# Alpha\n\nalpha body\n\n# Beta\n\nbeta body\n\n# Gamma\n\ngamma body\n";
const DOC_ZABC = "# Zero\n\nzero body\n\n" + DOC_ABC;

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok, detail: ok ? "" : String(detail) });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  -> " + detail}`);
}

function stallDetail(text) {
  return text.replaceAll("\r", "\\r").replaceAll("\n", "\\n").replaceAll("  ->", "  \\u002d>");
}

function stallErrorDetail(error) {
  try { return String(error?.stack ?? error); } catch { return "<unprintable error>"; }
}

function stallVerdict(name, report, expected) {
  try {
    return inspectStallVerdict(name, report, expected);
  } catch (error) {
    return [name, false, stallDetail(`report inspection failed: ${stallErrorDetail(error)}`)];
  }
}

function inspectStallVerdict(name, observed, expected) {
  const fail = (detail) => [name, false, stallDetail(detail)];
  const format = (value) => {
    try {
      const json = JSON.stringify(value);
      if (json !== undefined) return json;
    } catch {}
    try { return String(value); } catch (error) {
      return `<formatting failed: ${stallErrorDetail(error)}>`;
    }
  };
  if (observed === null || typeof observed !== "object") return fail(`invalid report: ${format(observed)}`);
  const { hits, stalls } = observed;
  if (!Array.isArray(hits) || !Array.isArray(stalls)) {
    const show = (key, value) => key in observed ? format(value) : "<missing>";
    return fail(`invalid report: hits=${show("hits", hits)}; stalls=${show("stalls", stalls)}`);
  }
  // The anchor reads only this snapshot, so one validated read decides the verdict.
  const report = { stalls };
  const noStalls = Array.isArray(report.stalls) && report.stalls.length === 0;
  return noStalls === expected ? [name, true, ""] : fail(`stalls=${format(stalls)}`);
}

function writeReport(summary) {
  const lines = results.map((r) => `${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.ok ? "" : "  -> " + r.detail}`);
  lines.push(summary);
  try {
    fs.writeFileSync(path.join(__dirname, "test-render-patch-results.txt"), lines.join("\n") + "\n");
  } catch (e) {
    console.log("could not write test-render-patch-results.txt: " + e.message);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(exec, label, expression, timeoutMs = 30000) {
  const started = Date.now();
  let last;
  while (Date.now() - started < timeoutMs) {
    last = await exec(expression);
    if (last) return last;
    await sleep(100);
  }
  throw new Error(`timed out after ${timeoutMs}ms waiting for ${label} (last: ${JSON.stringify(last)})`);
}

function holdSaveOpens(filePath, fail = false) {
  const realOpen = fs.promises.open;
  const waiting = [];
  let observed = 0;
  fs.promises.open = function (requestedPath, flags, ...args) {
    if (requestedPath !== filePath || flags !== "r+") {
      return realOpen.apply(this, arguments);
    }
    observed++;
    return new Promise((resolve, reject) => {
      waiting.push(() => {
        if (fail) {
          reject(Object.assign(new Error("EISDIR: injected save open failure"), { code: "EISDIR" }));
        } else {
          realOpen.call(this, requestedPath, flags, ...args).then(resolve, reject);
        }
      });
    });
  };
  return {
    observed: () => observed,
    releaseNext: () => {
      if (!waiting.length) throw new Error(`No save open is waiting for ${filePath}`);
      waiting.shift()();
    },
    restore: () => {
      fs.promises.open = realOpen;
      while (waiting.length) waiting.shift()();
    },
  };
}

// A render is only finished once required highlighting has run and the loading
// overlay is down. Polling for that is what makes the
// preservation counts below meaningful rather than racing the pipeline.
const RENDER_SETTLED = `
  (() => {
    const pending = viewer.querySelectorAll('pre code:not(.prism-highlighted)').length;
    const overlayUp = loadingScreen.classList.contains('active');
    return pending === 0 && !overlayUp;
  })()
`;

async function render(exec, markdown, mode) {
  await exec(`renderMarkdown(${JSON.stringify(markdown)}, ${JSON.stringify(mode)})`);
  await waitFor(exec, `render(${mode}) to settle`, RENDER_SETTLED);
}

// Tag every element currently under the viewer. Survivors of the next render
// are exactly the nodes patchViewerDOM reused. An expando property is used
// rather than an attribute so that tagging cannot itself change any element's
// serialised HTML and therefore its block hash.
const TAG_ALL = `
  (() => {
    let n = 0;
    viewer.querySelectorAll('*').forEach(el => { el.__probeTag = ++n; });
    return n;
  })()
`;

// After a render, makeHeadersCollapsible() has already folded the viewer into
// [h1, div.collapsible-section, ...], so viewer.children is NOT the list of
// top-level blocks - a 10-paragraph document reads as 2 children. Descend
// through the app's own wrappers to recover the flat block list the diff
// actually operates on. (A probe that skipped this reported total:2 and made
// every preservation assertion look broken.)
const TOP_BLOCKS = `
  (() => {
    const out = [];
    for (const el of viewer.children) {
      if (el.classList && el.classList.contains('collapsible-section') && el.dataset.mvCollapsible) {
        out.push(...el.children);
      } else {
        out.push(el);
      }
    }
    return out;
  })()
`;

async function verifyNotesEditorUndo(win, exec, undoPath, storeBeforeUndo) {
  const { captureScreenshot } = require("./test-visual-utils");
  await exec("changeCurrentDocumentEditor(true)");
  await waitFor(exec, "the notes Undo editor render", RENDER_SETTLED);
  const editUndoSetup = await exec(`({
    mode:isEditMode,split:contentWrapper.classList.contains('split-view'),
    path:currentFilePath,owner:currentDocumentActionOwner()===window.CustomTabs.getActiveTab(),
    source:window.CustomTabs.snapshotExactEditorContent(),editor:markdownEditor.value,
    note:!!viewer.querySelector('[data-note-title="KEEPME"]'),
    dirty:hasUnsavedChanges,history:historySnapshot()
  })`);
  check("notes Undo companion enters the admitted editor with current saved source",
    editUndoSetup.mode && editUndoSetup.split && editUndoSetup.owner && !editUndoSetup.dirty &&
    editUndoSetup.path === undoPath && editUndoSetup.source === storeBeforeUndo &&
    editUndoSetup.editor === storeBeforeUndo && editUndoSetup.note, JSON.stringify(editUndoSetup));
  win.focus();
  await exec("markdownEditor.focus();markdownEditor.setSelectionRange(markdownEditor.value.length,markdownEditor.value.length);null");
  await win.webContents.insertText("\nTYPED\n");
  const editUndoTyped = await exec(`({
    editor:markdownEditor.value,source:window.CustomTabs.snapshotExactEditorContent(),
    dirty:hasUnsavedChanges,history:historySnapshot()
  })`);
  check("notes Undo companion records actual source input as one undo step",
    editUndoTyped.editor === storeBeforeUndo + "\nTYPED\n" &&
    editUndoTyped.source === editUndoTyped.editor && editUndoTyped.dirty &&
    editUndoTyped.history.undo.length === editUndoSetup.history.undo.length + 1 &&
    editUndoTyped.history.redo.length === 0 &&
    fs.readFileSync(undoPath, "utf8") === storeBeforeUndo, JSON.stringify(editUndoTyped));
  win.webContents.sendInputEvent({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
  win.webContents.sendInputEvent({ type: "keyUp", keyCode: "Z", modifiers: ["control"] });
  await waitFor(exec, "notes Undo source and preview settlement",
    `markdownEditor.value===${JSON.stringify(storeBeforeUndo)}&&!undoRedoRendering&&(${RENDER_SETTLED})`);
  const editUndo = await exec(`({
    editor:markdownEditor.value,source:window.CustomTabs.snapshotExactEditorContent(),
    path:currentFilePath,owner:currentDocumentActionOwner()===window.CustomTabs.getActiveTab(),
    dirty:hasUnsavedChanges,note:!!viewer.querySelector('[data-note-title="KEEPME"]'),
    typed:viewer.textContent.includes('TYPED'),history:historySnapshot()
  })`);
  check("Ctrl+Z still undoes in edit mode",
    editUndo.editor === storeBeforeUndo && editUndo.source === storeBeforeUndo &&
    editUndo.path === undoPath && editUndo.owner && !editUndo.dirty && editUndo.note &&
    !editUndo.typed && editUndo.history.undo.length === editUndoSetup.history.undo.length &&
    editUndo.history.redo.length === 1 &&
    fs.readFileSync(undoPath, "utf8") === storeBeforeUndo, JSON.stringify(editUndo));
  await captureScreenshot(win, "patch-note-undo-split");
  await exec("changeCurrentDocumentEditor(false)");
  check("notes Undo companion leaves through the supported clean editor lifecycle",
    await exec(`!isEditMode&&!contentWrapper.classList.contains('split-view')&&
      currentFilePath===${JSON.stringify(undoPath)}&&originalMarkdown===${JSON.stringify(storeBeforeUndo)}&&
      !hasUnsavedChanges`) && fs.readFileSync(undoPath, "utf8") === storeBeforeUndo);
}

async function run(win) {
  const { admitTestDocument, startErrorSentinel, proveSentinelAlive, captureScreenshot, trapExternalOpens, readExternalOpens, clearExternalOpens, waitForExternalTrap } = require("./test-visual-utils");
  let sentinel = startErrorSentinel(win, { label: "patch" });
  // Before ANY click: this suite dispatches real anchor clicks, and an http
  // anchor would otherwise launch the user's browser. See trapExternalOpens().
  await trapExternalOpens(win);
  const exec = (c) => win.webContents.executeJavaScript(c, true);

  await exec(`localStorage.clear(); null`);

  // ---------------------------------------------------------------------
  // 1. Heading ids are content-derived, not positional.
  //    Reverting to `header-${index}` fails every assertion in this section.
  // ---------------------------------------------------------------------
  await render(exec, DOC_ABC, "full");
  const ids = await exec(`JSON.stringify([...viewer.querySelectorAll('h1')].map(h => h.id))`);
  const idList = JSON.parse(ids);
  check("heading ids are slugs derived from the heading text", JSON.stringify(idList) === JSON.stringify(["alpha", "beta", "gamma"]), ids);
  check("no heading keeps a positional header-N id", !idList.some((i) => /^header-\d+$/.test(i)), ids);

  // An in-document anchor link is the user-visible half of the same fix: marked
  // 9 emits no id at all, so [x](#beta) resolved to nothing before this.
  const anchorOk = await exec(`!!document.getElementById('beta') && document.getElementById('beta').tagName === 'H1'`);
  check("an in-document anchor target resolves by slug", anchorOk === true, anchorOk);

  // ---------------------------------------------------------------------
  // 2. Collapsed state survives a heading being inserted above it.
  //    This is the defect a reader actually hits: an agent rewrites the file,
  //    a heading appears near the top, and every collapsed section shifts.
  //    With positional ids the observed result was
  //    (alpha,beta,gamma) = (true,false,true) -> (false,true,false).
  // ---------------------------------------------------------------------
  await exec(`
    (() => {
      // Guarded so that a regression in section 1 reports as a failed
      // assertion here rather than throwing and skipping every later section.
      ['alpha','gamma'].forEach(id => { const h = document.getElementById(id); if (h) h.click(); });
      return true;
    })()
  `);
  const before = await exec(`JSON.stringify({alpha: !!collapsedHeaders.get(_collapseKey('alpha')), beta: !!collapsedHeaders.get(_collapseKey('beta')), gamma: !!collapsedHeaders.get(_collapseKey('gamma'))})`);
  check("clicking a heading collapses exactly that section", before === JSON.stringify({ alpha: true, beta: false, gamma: true }), before);

  await render(exec, DOC_ZABC, "full");
  const after = await exec(`JSON.stringify({zero: !!collapsedHeaders.get(_collapseKey('zero')), alpha: !!collapsedHeaders.get(_collapseKey('alpha')), beta: !!collapsedHeaders.get(_collapseKey('beta')), gamma: !!collapsedHeaders.get(_collapseKey('gamma'))})`);
  check("collapsed state stays with its own section when a heading is inserted above", after === JSON.stringify({ zero: false, alpha: true, beta: false, gamma: true }), after);

  // The map is bookkeeping; what the reader sees is the class on the wrapper.
  const domState = await exec(`
    JSON.stringify(['zero','alpha','beta','gamma'].map(id => {
      const w = viewer.querySelector('.collapsible-section[data-for-header="' + id + '"]');
      return id + '=' + (w ? (w.classList.contains('collapsed') ? '1' : '0') : 'missing');
    }))
  `);
  check("the rendered wrappers show the same collapsed state as the map", domState === JSON.stringify(["zero=0", "alpha=1", "beta=0", "gamma=1"]), domState);

  // ---------------------------------------------------------------------
  // 2b. Collapse All / Expand All write into the SAME key space.
  //     custom-collapse.js keyed the shared collapsedHeaders Map by the raw
  //     header id while renderer.js only ever reads it through _collapseKey()
  //     (which prefixes the current file path). The writes therefore landed in
  //     a key space nothing reads, so Collapse All silently unwound on the next
  //     re-render - and would have leaked across documents had anything read
  //     them. Driven through the real menu item, not the internal function.
  //     H2 headings: Collapse All deliberately skips H1 (the document title).
  // ---------------------------------------------------------------------
  const DOC_H2 = "# Title\n\n## Alpha\n\na\n\n## Beta\n\nb\n\n## Gamma\n\nc\n";
  await render(exec, DOC_H2, "full");
  const collapsedAll = await exec(`
    (() => {
      const btn = document.getElementById('collapseAllBtn');
      if (!btn) return 'missing-button';
      btn.click();
      return JSON.stringify({
        map: ['alpha','beta','gamma'].map(id => !!collapsedHeaders.get(_collapseKey(id))),
        raw: ['alpha','beta','gamma'].map(id => collapsedHeaders.has(id)),
      });
    })()
  `);
  check(
    "Collapse All records state under the same key the renderer reads",
    collapsedAll === JSON.stringify({ map: [true, true, true], raw: [false, false, false] }),
    collapsedAll,
  );

  // The bug is only visible after a re-render: the DOM classes are set either
  // way, so asserting on them alone would pass with the defect present.
  await render(exec, DOC_H2, "full");
  const survived = await exec(`
    JSON.stringify(['alpha','beta','gamma'].map(id => {
      const w = viewer.querySelector('.collapsible-section[data-for-header="' + id + '"]');
      return w ? (w.classList.contains('collapsed') ? 1 : 0) : 'missing';
    }))
  `);
  check(
    "Collapse All survives a re-render instead of silently unwinding",
    survived === JSON.stringify([1, 1, 1]),
    survived,
  );

  await exec(`
    (() => {
      const btn = document.getElementById('expandAllBtn');
      if (btn) btn.click();
      return true;
    })()
  `);
  await render(exec, DOC_H2, "full");
  const expanded = await exec(`
    JSON.stringify(['alpha','beta','gamma'].map(id => {
      const w = viewer.querySelector('.collapsible-section[data-for-header="' + id + '"]');
      return w ? (w.classList.contains('collapsed') ? 1 : 0) : 'missing';
    }))
  `);
  check(
    "Expand All likewise survives a re-render",
    expanded === JSON.stringify([0, 0, 0]),
    expanded,
  );

  // ---------------------------------------------------------------------
  // 3. Slug collisions and non-Latin headings.
  //    \w is ASCII-only; using it here would slug a Cyrillic heading to the
  //    empty string, send it to the fallback, and re-create the shifting bug
  //    for non-Latin documents.
  // ---------------------------------------------------------------------
  await render(exec, "# Notes\n\na\n\n# Notes\n\nb\n\n# Привет мир\n\nc\n\n# Другой раздел\n\nd\n", "full");
  const ids2 = await exec(`JSON.stringify([...viewer.querySelectorAll('h1')].map(h => h.id))`);
  const idList2 = JSON.parse(ids2);
  check("repeated heading text produces distinct ids", idList2[0] === "notes" && idList2[1] === "notes-1", ids2);
  check("a non-Latin heading keeps a meaningful slug", idList2[2] === "привет-мир" && idList2[3] === "другой-раздел", ids2);
  check("every heading has a unique id", new Set(idList2).size === idList2.length, ids2);

  // ---------------------------------------------------------------------
  // 3b. Table-of-contents navigation scrolls whichever element actually
  //     scrolls. .content-wrapper owns the scrollbar in normal view but is
  //     `overflow: hidden` in split view, where #viewer scrolls its own half -
  //     so a hard-coded contentWrapper.scrollTo() is a silent no-op while the
  //     editor is open and clicking a TOC entry appears to do nothing. There
  //     was no TOC coverage at all before this.
  // ---------------------------------------------------------------------
  const TOC_DOC =
    "# Top\n\n" +
    Array.from({ length: 12 }, (_, i) => `## Section ${i}\n\n` + "filler paragraph.\n\n".repeat(12)).join("");
  await render(exec, TOC_DOC, "full");

  // The scroll target is only reachable if the document actually overflows;
  // otherwise both legs would trivially read 0 and prove nothing.
  const scrollTo = async (splitView, zoom) => {
    await exec(`
      (() => {
        const cw = document.querySelector('.content-wrapper');
        cw.classList.toggle('split-view', ${splitView ? "true" : "false"});
        zoomLevel = ${zoom};
        updateZoom();
        cw.scrollTop = 0;
        document.getElementById('viewer').scrollTop = 0;
        return true;
      })()
    `);
    await sleep(180);
    const before = await exec(`
      (() => {
        const s = getViewerScroller();
        return JSON.stringify({
          scroller: s.id || s.className,
          overflows: s.scrollHeight > s.clientHeight + 1,
        });
      })()
    `);
    await exec(`
      (() => {
        const item = [...document.querySelectorAll('.index-item')]
          .find((i) => i.dataset.headerId === 'section-9');
        if (!item) return 'missing';
        item.click();
        return true;
      })()
    `);
    // scrollTo uses behavior:'smooth', so the position is not final on return.
    // A fixed sleep is a coin toss on a slow machine, but a naive
    // "two consecutive equal samples" poll is worse: the animation may not have
    // STARTED yet, so the first two samples are both the pre-scroll position
    // and the poll exits having measured nothing. Require several consecutive
    // stable samples and a minimum elapsed time, so neither the start of the
    // animation nor a flat stretch of its easing tail can be mistaken for the
    // end of it.
    const STABLE_SAMPLES = 4;
    const MIN_ELAPSED_MS = 300;
    const started = Date.now();
    let last = null;
    let stable = 0;
    for (let i = 0; i < 60; i++) {
      await sleep(50);
      const now = await exec(`Math.round(getViewerScroller().scrollTop)`);
      stable = now === last ? stable + 1 : 0;
      last = now;
      if (stable >= STABLE_SAMPLES && Date.now() - started >= MIN_ELAPSED_MS) break;
    }
    const after = await exec(`
      (() => {
        const s = getViewerScroller();
        const h = document.getElementById('section-9');
        const hr = h.getBoundingClientRect();
        const sr = s.getBoundingClientRect();
        return JSON.stringify({
          top: Math.round(s.scrollTop),
          headingOffset: Math.round(hr.top - sr.top),
        });
      })()
    `);
    return { before: JSON.parse(before), after: JSON.parse(after) };
  };

  // Zoom is the axis this used to be blind to. `zoom` is applied to #viewer
  // (renderer.js:1157), and the two scroll targets sit on opposite sides of it:
  // in normal view the scroller is .content-wrapper, OUTSIDE the zoomed
  // subtree, so scrollTop and getBoundingClientRect() are in the same units; in
  // split view the scroller IS #viewer, so scrollTop is in the subtree's own
  // pixels while getBoundingClientRect() stays in viewport pixels. Mixing those
  // in one expression is the exact coordinate-space error the table work hit
  // twice, and upstream fixed the same class of bug in its own TOC handler
  // (80646de). Covering only 100% zoom cannot see it, because the two spaces
  // coincide at 1.0.
  for (const splitView of [false, true]) {
    for (const zoom of [100, 200]) {
      const label = `${splitView ? "split view" : "normal view"} at ${zoom}%`;
      const { before, after } = await scrollTo(splitView, zoom);
      check(
        `the document really overflows in ${label}, so the scroll assertion can fail`,
        before.overflows === true,
        JSON.stringify(before),
      );
      check(
        `clicking a table-of-contents entry scrolls the page in ${label}`,
        after.top > 100,
        `scroller=${before.scroller} scrollTop=${after.top}`,
      );
      // What the reader cares about is the heading arriving near the top, not
      // that some number moved. The tolerance is expressed in VIEWPORT pixels
      // and scales with zoom, because the handler's own 20px top padding is
      // laid out inside the zoomed subtree and so is 40 viewport px at 200%.
      const tolerance = 40 + 20 * (zoom / 100);
      check(
        `the chosen heading ends up near the top of the view in ${label}`,
        Math.abs(after.headingOffset) < tolerance,
        `headingOffset=${after.headingOffset} tolerance=${tolerance} scroller=${before.scroller}`,
      );
      await captureScreenshot(
        win,
        `toc-nav-${splitView ? "split" : "normal"}-${zoom}`,
      );
    }
  }
  await exec(
    `zoomLevel = 100; updateZoom(); document.querySelector('.content-wrapper').classList.remove('split-view'); true`,
  );

  // ---------------------------------------------------------------------
  // 3c. Clicking an entry in the All Notes panel brings the note into view.
  //     This path had NO coverage at all - only the SEC-13 escaping test
  //     touched the panel, and it asserts the click does not throw, not that
  //     it goes anywhere. It shares scrollElementIntoView() with the TOC but
  //     asks for `center` rather than `start`, and it used to subtract
  //     `scrollerRect.height / 2` by hand on top of the same mixed-space sum,
  //     so it carried the zoom defect twice over.
  // ---------------------------------------------------------------------
  function createNotesScrollObservation(s, el) {
    const events = { scroll: 0, scrollend: 0, trustedScrollend: 0,
      lastScrollAtMs: null, lastScrollendAtMs: null, lastTrustedScrollendAtMs: null };
    const listen = (event) => {
      if (event.target !== s) return;
      events[event.type]++;
      if (event.type === "scroll") events.lastScrollAtMs = performance.now();
      else {
        events.lastScrollendAtMs = performance.now();
        if (event.isTrusted) {
          events.trustedScrollend++;
          events.lastTrustedScrollendAtMs = performance.now();
        }
      }
    };
    const dispose = () => {
      s.removeEventListener("scroll", listen);
      s.removeEventListener("scrollend", listen);
    };
    try {
      s.addEventListener("scroll", listen);
      s.addEventListener("scrollend", listen);
    } catch (error) {
      dispose();
      throw error;
    }
    const box = (r) => ({ top: r.top, left: r.left, right: r.right,
      bottom: r.bottom, width: r.width, height: r.height });
    return {
      box,
      dispose,
      events,
      poll: () => ({ atMs: performance.now(), scrollTop: s.scrollTop, ...events }),
      snapshot(sr = s.getBoundingClientRect(), er = el.getBoundingClientRect()) {
        const viewer = document.getElementById("viewer");
        // Null optional geometry means unavailable, not a measured zero.
        const vv = window.visualViewport;
        const clippingAncestors = [];
        for (let p = s.parentElement; p; p = p.parentElement) {
          const style = getComputedStyle(p);
          if (/(auto|scroll|hidden|clip)/.test(style.overflowX + " " + style.overflowY)) {
            clippingAncestors.push({ element: p.id || p.tagName, rect: box(p.getBoundingClientRect()),
              overflowX: style.overflowX, overflowY: style.overflowY,
              clientWidth: p.clientWidth, clientHeight: p.clientHeight,
              computedZoom: style.zoom,
              currentCSSZoom: typeof p.currentCSSZoom === "number" ? p.currentCSSZoom : null });
          }
        }
        return {
          atMs: performance.now(), timeOriginMs: performance.timeOrigin,
          connected: s.isConnected && el.isConnected, visibility: document.visibilityState,
          rectUnits: "viewport CSS pixels", noteRect: box(er), scrollerRect: box(sr),
          scroller: { element: s.id || s.className, scrollTop: s.scrollTop, scrollLeft: s.scrollLeft,
            scrollHeight: s.scrollHeight, scrollWidth: s.scrollWidth,
            clientTop: s.clientTop, clientLeft: s.clientLeft,
            clientWidth: s.clientWidth, clientHeight: s.clientHeight,
            offsetWidth: s.offsetWidth, offsetHeight: s.offsetHeight,
            rangeY: s.scrollHeight - s.clientHeight, units: "element-local CSS pixels" },
          viewport: { innerWidth: window.innerWidth, innerHeight: window.innerHeight,
            clientWidth: document.documentElement.clientWidth, clientHeight: document.documentElement.clientHeight,
            visual: vv ? { width: vv.width, height: vv.height, offsetTop: vv.offsetTop,
              offsetLeft: vv.offsetLeft, pageTop: vv.pageTop, pageLeft: vv.pageLeft, scale: vv.scale } : null },
          zoom: { viewerComputed: getComputedStyle(viewer).zoom, scrollerComputed: getComputedStyle(s).zoom,
            viewerCurrentCSSZoom: typeof viewer.currentCSSZoom === "number" ? viewer.currentCSSZoom : null,
            scrollerCurrentCSSZoom: typeof s.currentCSSZoom === "number" ? s.currentCSSZoom : null,
            devicePixelRatio: window.devicePixelRatio },
          clippingAncestors, events: { ...events },
        };
      },
    };
  }

  async function recordNotesScrollTail(exec, diagnostic) {
    const started = performance.now();
    let last = null;
    let stable = 0;
    diagnostic.stopReason = "poll-limit";
    // Reuse the TOC's finite poll/minimum-age pattern, but do not call it settlement:
    // even a trusted scrollend cannot rule out a later reading-anchor restoration.
    // These limits do not interrupt a stuck IPC call; the suite still needs its external cap.
    for (let i = 0; i < 60; i++) {
      if (performance.now() - started >= 3000) {
        diagnostic.stopReason = "elapsed-limit";
        break;
      }
      await sleep(50);
      const sample = JSON.parse(await exec(`JSON.stringify(window.__patchNotesScroll.poll())`));
      diagnostic.samples.push(sample);
      stable = last && sample.scrollTop === last.scrollTop && sample.scroll === last.scroll ? stable + 1 : 0;
      last = sample;
      if (stable >= 4 && performance.now() - started >= 300) {
        diagnostic.stopReason = "stable-samples";
        break;
      }
    }
    diagnostic.observedHostMs = performance.now() - started;
    diagnostic.later = JSON.parse(await exec(`JSON.stringify(window.__patchNotesScroll.snapshot())`));
    diagnostic.changedAfterLastPoll = !last || diagnostic.later.scroller.scrollTop !== last.scrollTop
      || diagnostic.later.events.scroll !== last.scroll;
    if (diagnostic.stopReason === "stable-samples" && diagnostic.changedAfterLastPoll) {
      diagnostic.stopReason = "changed-after-stable-samples";
    }
    diagnostic.completionEvidenceWindowStartAtMs = diagnostic.afterOracle.atMs;
    // This dates an observed event; it does not attribute that scroll to the Notes click.
    diagnostic.completionEvidence = diagnostic.later.events.trustedScrollend > diagnostic.afterOracle.events.trustedScrollend
      && diagnostic.later.events.lastTrustedScrollendAtMs >= diagnostic.afterOracle.atMs
      ? "trusted-scrollend-observed-after-post-oracle-snapshot" : "unknown";
  }

  const NOTE_DOC =
    "# Notes\n\n" +
    "filler paragraph.\n\n".repeat(60) +
    '<span class="noted-text" data-note-id="1" data-note-title="t" data-note-content="c">the noted phrase</span>\n\n' +
    "filler paragraph.\n\n".repeat(60);
  await render(exec, NOTE_DOC, "full");

  for (const splitView of [false, true]) {
    for (const zoom of [100, 200]) {
      const label = `${splitView ? "split view" : "normal view"} at ${zoom}%`;
      const diagnostic = zoom === 200 ? {
        label, diagnosticOnly: true, observerVersion: "all-notes-scroll-200-v1",
        actorRawSha256: require("crypto").createHash("sha256").update(fs.readFileSync(__filename)).digest("hex"),
        oracleDelayMs: 900, oracleTolerancePx: 120, maxPolls: 60, pollElapsedBudgetMs: 3000,
        stopReason: "unknown", samples: [], laterRestorationRuledOut: false,
        observerEffect: "New actor: pre-click listeners/scroller lookup; extra geometry reads after original checks; later polls delay next leg.",
      } : null;
      try {
        await exec(`
        (() => {
          const cw = document.querySelector('.content-wrapper');
          cw.classList.toggle('split-view', ${splitView ? "true" : "false"});
          zoomLevel = ${zoom};
          updateZoom();
          cw.scrollTop = 0;
          document.getElementById('viewer').scrollTop = 0;
          updateNotesList();
          const item = document.querySelector('#notesList .notes-item');
          ${diagnostic ? `
            if (window.__patchNotesScroll) throw new Error('All Notes scroll observer already installed');
            const probe = (${createNotesScrollObservation.toString()})(
              getViewerScroller(), document.querySelector('#viewer [data-note-id="1"]'));
            probe.label = ${JSON.stringify(label)};
            probe.itemFound = !!item;
            window.__patchNotesScroll = probe;
            probe.clickRequestedAtMs = performance.now();
          ` : ""}
          if (item) item.click();
          return true;
        })()
        `);
        await sleep(900);
        const note = JSON.parse(
          await exec(`
          (() => {
            ${diagnostic ? "const readStartedAtMs = performance.now();" : ""}
            const s = getViewerScroller();
            const el = document.querySelector('#viewer [data-note-id="1"]');
            const sr = s.getBoundingClientRect();
            const er = el.getBoundingClientRect();
            const result = {
              // Both in viewport pixels, so this comparison needs no
              // conversion regardless of where the zoom sits.
              offsetFromCentre: Math.round(er.top + er.height / 2 - (sr.top + sr.height / 2)),
              scrollable: s.scrollHeight > s.clientHeight + 1,
              scrolled: Math.round(s.scrollTop),
            };
            ${diagnostic ? `
              window.__patchNotesScroll.original900ms = {
                readStartedAtMs, readFinishedAtMs: performance.now(),
                oracle: result, noteRect: window.__patchNotesScroll.box(er),
                scrollerRect: window.__patchNotesScroll.box(sr),
              };
            ` : ""}
            return JSON.stringify(result);
          })()
          `),
        );
        check(
          `the note really starts off screen in ${label}, so centring can fail`,
          note.scrollable === true && note.scrolled > 100,
          JSON.stringify(note),
        );
        // Generous but far tighter than the ~2000px a mis-scaled scroll produces.
        check(
          `clicking an All Notes entry centres the note in ${label}`,
          Math.abs(note.offsetFromCentre) < 120,
          JSON.stringify(note),
        );
        if (diagnostic) {
          diagnostic.afterOracle = JSON.parse(await exec(`JSON.stringify(window.__patchNotesScroll.snapshot())`));
          diagnostic.pageZoomFactor = win.webContents.getZoomFactor();
          await recordNotesScrollTail(exec, diagnostic);
        }
      } finally {
        if (diagnostic) {
          try {
            diagnostic.observer = JSON.parse(await exec(`
              (() => {
                const probe = window.__patchNotesScroll;
                if (!probe) return JSON.stringify({ cleanup: 'not-installed' });
                if (probe.label !== ${JSON.stringify(label)}) throw new Error('All Notes observer owner changed');
                probe.dispose();
                delete window.__patchNotesScroll;
                return JSON.stringify({ cleanup: 'removed', itemFound: probe.itemFound,
                  clickRequestedAtMs: probe.clickRequestedAtMs, original900ms: probe.original900ms,
                  events: probe.events });
              })()
            `));
          } finally {
            console.log("DIAGNOSTIC All Notes scroll: " + JSON.stringify(diagnostic));
          }
        }
      }
    }
  }
  await exec(
    `zoomLevel = 100; updateZoom(); document.querySelector('.content-wrapper').classList.remove('split-view'); true`,
  );

  // ---------------------------------------------------------------------
  // 3d. An ordered list's left gutter has to be at least as wide as its widest
  //     marker. `list-style-position: outside` lays the marker box out inside
  //     that padding, so anything wider spills out of the list box - in split
  //     view three-digit markers ended up hard against the pane edge, visibly
  //     out of line with the two-digit ones above them.
  //
  //     Upstream fixed this for TWO digits (b0e991b). That case does not
  //     reproduce here, so this is not a cherry-pick: measured in the app's own
  //     13px Fira Code, "10." occupies 24px and fits the 26px that 2em buys,
  //     while "100." occupies 40px and does not.
  //
  //     The marker is measured, not computed from a digit count and a canvas.
  //     A canvas measurement of the marker TEXT understates the marker BOX by
  //     exactly one character - the generated marker is "N." plus a separating
  //     space - and sizing the gutter to the bare glyphs left "9999." clipped
  //     even though the arithmetic said it fit. Flipping the list to
  //     `list-style-position: inside` puts the marker into the inline flow, so
  //     the distance the text shifts IS the marker's real advance, whatever the
  //     UA's suffix happens to be. Nothing about the font, the digit count or
  //     the suffix is assumed - which also removes any need to reconstruct the
  //     marker string from start/value attributes.
  // ---------------------------------------------------------------------
  const LIST_DOC =
    "# Lists\n\n- bullet alpha\n- bullet beta\n\n" +
    "1. item one\n2. item two\n\nA paragraph, so the next list is a separate list.\n\n" +
    "98. item ninety eight\n99. item ninety nine\n100. item one hundred\n101. item one hundred one\n\n" +
    "Another paragraph.\n\n" +
    "9998. item four digits\n9999. item four digits\n";
  await render(exec, LIST_DOC, "full");
  const gutter = JSON.parse(
    await exec(`
      (() => {
        // First line box only. If an item ever wraps, the bounding rect's left
        // is the content edge from the second line and would report no shift.
        const firstLineLeft = (li) => {
          const r = document.createRange();
          r.selectNodeContents(li);
          const rects = r.getClientRects();
          return rects.length ? rects[0].left : r.getBoundingClientRect().left;
        };
        const measure = (list) => {
          const items = [...list.querySelectorAll(':scope > li')];
          const before = items.map(firstLineLeft);
          list.style.listStylePosition = 'inside';
          const after = items.map(firstLineLeft);
          list.style.listStylePosition = '';
          return {
            // Every item, not just the last: "widest marker" has to mean what
            // it says even if a value= reset ever makes the tail narrower.
            widestMarker: Math.max(...after.map((x, i) => x - before[i])),
            padding: parseFloat(getComputedStyle(list).paddingLeft),
          };
        };
        const ul = document.querySelector('#viewer ul');
        return JSON.stringify({
          lists: [...document.querySelectorAll('#viewer ol')].map(measure),
          ulPadding: parseFloat(getComputedStyle(ul).paddingLeft),
          ulFontSize: parseFloat(getComputedStyle(ul).fontSize),
        });
      })()
    `),
  );
  const widest = Math.max(...gutter.lists.map((l) => l.widestMarker));
  // Vacuity guard, written against the two reverts it exists to keep honest
  // rather than against a marker string. R82 restores the 2em bullet gutter and
  // R83 restores the 3em upstream uses; if the sample ever stopped containing a
  // marker wider than both, both reverts would silently pass and the assertion
  // below would hold for any padding at all.
  check(
    "the ordered-list sample really has a marker too wide for both the bullet gutter and 3em",
    widest > 3 * gutter.ulFontSize,
    JSON.stringify({ widest, lists: gutter.lists }),
  );
  check(
    "every ordered list's gutter is wide enough for its widest marker",
    gutter.lists.every((l) => l.padding >= l.widestMarker),
    JSON.stringify(gutter),
  );
  // Records a deliberate decision rather than an accident: bullets keep the
  // narrower gutter, because a wide one reads as disconnected from a single dot
  // and widening it would re-indent every unordered list to fix a problem those
  // lists do not have.
  check(
    "bullet lists keep the narrower gutter",
    Math.abs(gutter.ulPadding - 2 * gutter.ulFontSize) < 0.5,
    JSON.stringify(gutter),
  );
  // Screenshots as artifacts, not baselines. The numbers above prove the gutter
  // is wide enough; only a human (or an agent reading the image) can say the
  // result still LOOKS like a list. Split view is captured because that is
  // where the overflow was actually visible - markers hard against the pane
  // edge, out of line with the ones above them.
  for (const splitView of [false, true]) {
    await exec(`
      (() => {
        document.querySelector('.content-wrapper').classList.toggle('split-view', ${splitView});
        return true;
      })()
    `);
    await sleep(200);
    await captureScreenshot(win, `patch-lists-${splitView ? "split" : "normal"}`);
  }
  await exec(
    `(() => { document.querySelector('.content-wrapper').classList.remove('split-view'); return true; })()`,
  );

  // ---------------------------------------------------------------------
  // 3e. A soft break in the source stays a line break on screen.
  //
  //     This pins a DELIBERATE DIVERGENCE from upstream, not an accident.
  //     Upstream's 6089305 flips marked's `breaks` to false, which is what
  //     CommonMark and GitHub do: consecutive source lines reflow into one
  //     paragraph. That half of the commit is deliberately not taken.
  //
  //     The reason is this fork's actual use: the documents opened here are
  //     written by AI agents and are hard-wrapped, and a reader who wrote three
  //     lines expects three lines. Measured on a sample of hard-wrapped prose,
  //     an address block and a wrapped list item, `breaks: false` produced 1
  //     <br> against 6, and collapsed the address onto a single line. The user
  //     was shown both renderings and chose to render as typed.
  //
  //     Asserted on the rendered DOM rather than on the options object, so it
  //     still holds if the option is ever renamed or moved: what is being
  //     defended is the output, not the setting.
  // ---------------------------------------------------------------------
  await render(exec, "line one\nline two\n\npara two\n", "full");
  const breaks = JSON.parse(
    await exec(`
      (() => {
        const ps = [...document.querySelectorAll('#viewer p')];
        return JSON.stringify({
          brs: document.querySelectorAll('#viewer p br').length,
          paras: ps.length,
          text: ps.map(p => p.textContent),
        });
      })()
    `),
  );
  // Vacuity guard: a sample that lost its second line, or that split into two
  // paragraphs, would satisfy the <br> count for the wrong reason.
  check(
    "the soft-break sample really is one paragraph holding both lines",
    breaks.paras === 2 && breaks.text[0].includes("line one") && breaks.text[0].includes("line two"),
    JSON.stringify(breaks),
  );
  check(
    "a soft break in the source renders as a line break, not a reflowed paragraph",
    breaks.brs === 1,
    JSON.stringify(breaks),
  );

  // ---------------------------------------------------------------------
  // 4. patchViewerDOM actually preserves unchanged blocks.
  //    Without flattenCollapsibleSections() this measured 1 preserved node out
  //    of 1263 on the equivalent document, and topLevelKept was 1.
  // ---------------------------------------------------------------------
  for (const mode of ["full", "light-format"]) {
    await render(exec, DOC, "full");
    const tagged = await exec(TAG_ALL);
    await render(exec, DOC_EDITED, mode);

    const survivors = JSON.parse(
      await exec(`
        (() => {
          flattenCollapsibleSections();
          const all = [...viewer.querySelectorAll('*')];
          const top = [...viewer.children];
          return JSON.stringify({
            nodesNow: all.length,
            preserved: all.filter(el => el.__probeTag).length,
            topLevelNow: top.length,
            topLevelKept: top.filter(el => el.__probeTag).length,
            replacedTags: top.filter(el => !el.__probeTag).map(el => el.tagName)
          });
        })()
      `),
    );
    check(`[${mode}] the tagging probe saw a populated document`, tagged > 100 && survivors.topLevelNow > 100, JSON.stringify({ tagged, survivors }));
    check(
      `[${mode}] a one-paragraph edit replaces exactly one top-level block`,
      survivors.topLevelKept === survivors.topLevelNow - 1 && JSON.stringify(survivors.replacedTags) === JSON.stringify(["P"]),
      JSON.stringify(survivors),
    );
    check(
      `[${mode}] almost every node in the document survives the re-render`,
      survivors.preserved / survivors.nodesNow > 0.95,
      JSON.stringify(survivors),
    );

    // ------------------------------------------------------------------
    // 5. Preserved code blocks are not re-tokenised.
    //    The full path called Prism.highlightAll(), which ignores the
    //    .prism-highlighted marker: every <code> node survived and 0 of its
    //    540 syntax spans did.
    // ------------------------------------------------------------------
    const prism = JSON.parse(
      await exec(`
        (() => {
          const spans = [...viewer.querySelectorAll('pre code span')];
          const codes = [...viewer.querySelectorAll('pre code')];
          return JSON.stringify({
            spanTotal: spans.length,
            spanKept: spans.filter(el => el.__probeTag).length,
            codeTotal: codes.length,
            codeKept: codes.filter(el => el.__probeTag).length,
            buttons: viewer.querySelectorAll('.code-block-container button').length
          });
        })()
      `),
    );
    check(`[${mode}] the document really does contain highlighted code to preserve`, prism.spanTotal > 100 && prism.codeTotal === 40, JSON.stringify(prism));
    check(`[${mode}] preserved code blocks keep their syntax highlighting spans`, prism.spanKept === prism.spanTotal, JSON.stringify(prism));
    check(`[${mode}] every code block still has exactly one copy button`, prism.buttons === prism.codeTotal, JSON.stringify(prism));
  }

  // ---------------------------------------------------------------------
  // 6. The collapse toggle keeps working across re-renders.
  //    Now that headings survive a render, re-attaching a listener per heading
  //    per render stacks them. Each stacked handler flips header.classList
  //    again, so the parity of the listener count decides the outcome: with an
  //    odd number the last handler happens to write the right value to the live
  //    wrapper and the bug is invisible. Asserting after one, two and three
  //    re-renders covers both parities - checking only one of them is how this
  //    assertion first passed against the very code it was written to reject.
  //    Delegation cannot accumulate, so all three counts behave identically.
  // ---------------------------------------------------------------------
  for (const extraRenders of [1, 2, 3]) {
    await render(exec, "# Unrelated\n\nresets the heading nodes\n", "full");
    await render(exec, DOC_ABC, "full");
    for (let i = 0; i < extraRenders; i++) await render(exec, DOC_ABC, "light-format");

    const toggles = JSON.parse(
      await exec(`
        (() => {
          collapsedHeaders.clear();
          const h = document.getElementById('beta');
          const w = viewer.querySelector('.collapsible-section[data-for-header="beta"]');
          if (!h || !w) return JSON.stringify({ err: 'beta section missing', seq: [] });
          w.classList.remove('collapsed');
          h.classList.remove('collapsed');
          const seq = [];
          h.click(); seq.push(w.classList.contains('collapsed'));
          h.click(); seq.push(w.classList.contains('collapsed'));
          h.click(); seq.push(w.classList.contains('collapsed'));
          return JSON.stringify({ seq, map: collapsedHeaders.get(_collapseKey('beta')) });
        })()
      `),
    );
    check(
      `after ${extraRenders} re-render(s) a heading still toggles its own section`,
      JSON.stringify(toggles.seq) === JSON.stringify([true, false, true]),
      JSON.stringify(toggles),
    );
    check(
      `after ${extraRenders} re-render(s) the collapsed map agrees with the DOM`,
      toggles.map === true,
      JSON.stringify(toggles),
    );
  }

  // Main authorizes external links from an admitted document and trusted input.
  await admitTestDocument(win, path.join(dir, "heading-link.md"),
    "# Plain\n\nbody\n\n# [Linked](https://example.invalid/x)\n\nmore body\n\n# [Internal](#plain)\n\ninternal body\n");
  await clearExternalOpens(win);
  const trapReady = await waitForExternalTrap(win);
  check(
    "external opens are trapped before any link is clicked, so the suite cannot reach the real browser",
    trapReady === true,
    String(trapReady),
  );
  let linkGuard = "trap-missing";
  if (trapReady) {
    const target = await exec(`(() => {
      const link=viewer.querySelector('h1 a');
      if(!link)return null;
      link.scrollIntoView({block:'center'});
      const rect=link.getBoundingClientRect();
      return {x:Math.round(rect.left+rect.width/2),y:Math.round(rect.top+rect.height/2)};
    })()`);
    if (target) {
      win.webContents.sendInputEvent({ type: "mouseDown", ...target, button: "left", clickCount: 1 });
      win.webContents.sendInputEvent({ type: "mouseUp", ...target, button: "left", clickCount: 1 });
      for (let attempt = 0; attempt < 100; attempt++) {
        if ((await readExternalOpens(win)).length) break;
        await sleep(30);
      }
      linkGuard = await exec(`(() => {
        const heading=viewer.querySelector('h1 a')?.closest('h1');
        const wrapper=heading&&viewer.querySelector('.collapsible-section[data-for-header="'+heading.id+'"]');
        return !wrapper?'missing section':wrapper.classList.contains('collapsed')?'collapsed':'ok';
      })()`);
    } else linkGuard = "no link in heading";
  }
  check("a trusted external heading link leaves its section expanded", linkGuard === "ok", linkGuard);
  const headingLinkOpens = await readExternalOpens(win);
  check(
    "clicking a link inside a heading hands the URL to the external opener",
    headingLinkOpens.length === 1 && headingLinkOpens[0] === "https://example.invalid/x",
    JSON.stringify(headingLinkOpens),
  );
  // HTTP clicks stop in preload capture; an internal link reaches the viewer.
  const internalLink = await exec(`(() => {
    const link=viewer.querySelector('h1 a[href="#plain"]');
    const heading=link?.closest('h1');
    const wrapper=heading&&viewer.querySelector('.collapsible-section[data-for-header="'+heading.id+'"]');
    if(!wrapper)return {missing:true};
    const initiallyExpanded=!wrapper.classList.contains('collapsed');
    heading.click();
    const collapsed=wrapper.classList.contains('collapsed');
    heading.click();
    const expanded=!wrapper.classList.contains('collapsed');
    let reachedViewer=false;
    const observe=event=>{if(event.target===link)reachedViewer=true;};
    viewer.addEventListener('click',observe);
    try{link.click();}finally{viewer.removeEventListener('click',observe);}
    return {initiallyExpanded,collapsed,expanded,reachedViewer,
      preserved:!wrapper.classList.contains('collapsed')};
  })()`);
  check("the internal heading's non-link click control collapses and expands its body",
    internalLink.initiallyExpanded && internalLink.collapsed && internalLink.expanded,
    JSON.stringify(internalLink));
  check("clicking a link inside a heading does not collapse the section",
    internalLink.reachedViewer && internalLink.preserved, JSON.stringify(internalLink));

  // ---------------------------------------------------------------------
  // 7. Wrapping is idempotent.
  //    makeHeadersCollapsible() is reachable from paths that do not run
  //    patchViewerDOM() first; without its own flatten it would nest every
  //    section inside a fresh wrapper on each call.
  // ---------------------------------------------------------------------
  await render(exec, DOC_ABC, "full");
  const idem = JSON.parse(
    await exec(`
      (() => {
        const once = viewer.querySelectorAll('.collapsible-section').length;
        makeHeadersCollapsible();
        const twice = viewer.querySelectorAll('.collapsible-section').length;
        makeHeadersCollapsible();
        makeHeadersCollapsible();
        return JSON.stringify({ once, twice, thrice: viewer.querySelectorAll('.collapsible-section').length });
      })()
    `),
  );
  check("re-wrapping an already-wrapped viewer does not nest wrappers", idem.once > 0 && idem.once === idem.twice && idem.twice === idem.thrice, JSON.stringify(idem));

  // Flattening must restore the original block order, not merely remove divs.
  const flatOrder = await exec(`
    (() => {
      flattenCollapsibleSections();
      return [...viewer.children].map(el => el.tagName + (el.id ? '#' + el.id : '')).join(',');
    })()
  `);
  check("flattening restores the original top-level block order", flatOrder === "H1#alpha,P,H1#beta,P,H1#gamma,P", flatOrder);

  // ---------------------------------------------------------------------
  // 8. A rendered mermaid diagram survives a re-render.
  //    Once drawn, a .mermaid element is wrapped in div.mermaid-container by
  //    the maximize button, so patchViewerDOM's mermaid branch - which used to
  //    require the 'mermaid' class on BOTH sides - stopped matching after the
  //    first render and threw the drawn diagram away. The full path redrew it,
  //    so nothing failed; it was found by looking at a screenshot.
  // ---------------------------------------------------------------------
  const MERMAID_DOC = "# Diagram Doc\n\nIntro.\n\n```mermaid\ngraph LR\n  PatchA --> PatchB\n```\n";
  const MERMAID_DOC2 = MERMAID_DOC.replace("Intro.", "Intro, edited.");
  await exec(`renderMarkdown(${JSON.stringify(MERMAID_DOC)}, 'full')`);
  await waitFor(exec, "the diagram to be drawn", `viewer.querySelectorAll('.mermaid svg').length === 1`);
  await waitFor(exec, "the maximize button to wrap it", `viewer.querySelectorAll('.mermaid-container').length === 1`);

  // Non-editor renders still take the Mermaid-aware path.
  const mermaidMode = await exec(`detectRenderMode(${JSON.stringify(MERMAID_DOC)}, ${JSON.stringify(MERMAID_DOC2)})`);
  check("a mermaid document is still routed through the full render path", mermaidMode === "full", mermaidMode);

  await exec(`
    (() => {
      viewer.querySelector('.mermaid-container').__probeCon = 1;
      viewer.querySelector('.mermaid').__probeMer = 1;
      return true;
    })()
  `);
  await exec(`renderMarkdown(${JSON.stringify(MERMAID_DOC2)})`);
  await waitFor(exec, "the edited paragraph to appear", `viewer.textContent.includes('Intro, edited.')`);
  await waitFor(exec, "a drawn diagram after the re-render", `viewer.querySelectorAll('.mermaid svg').length === 1`);

  const mermaidState = JSON.parse(
    await exec(`
      (() => {
        const c = viewer.querySelector('.mermaid-container');
        const m = viewer.querySelector('.mermaid');
        return JSON.stringify({
          containerSurvived: !!(c && c.__probeCon),
          mermaidSurvived: !!(m && m.__probeMer),
          drawn: viewer.querySelectorAll('.mermaid svg').length,
          labels: m ? m.textContent.replace(/\\s+/g, ' ').trim() : '',
          maxBtns: viewer.querySelectorAll('.mermaid-maximize-btn').length,
          errorCards: viewer.querySelectorAll('.mermaid [style*="color: red"]').length
        });
      })()
    `),
  );
  check("the drawn diagram element is reused rather than replaced", mermaidState.containerSurvived && mermaidState.mermaidSurvived, JSON.stringify(mermaidState));
  check("the diagram is still drawn, with its own labels, after the re-render", mermaidState.drawn === 1 && /PatchA/.test(mermaidState.labels) && /PatchB/.test(mermaidState.labels), JSON.stringify(mermaidState));
  check("the diagram did not collect a second maximize button or an error card", mermaidState.maxBtns === 1 && mermaidState.errorCards === 0, JSON.stringify(mermaidState));

  const firstFence = "```mermaid\ngraph LR\n  PatchA --> PatchB\n```";
  const secondFence = "```mermaid\ngraph LR\n  PatchC --> PatchD\n```";
  const previewDoc = [
    "# Diagram edit preview", "", "Mutable paragraph.", "",
    ...Array.from({ length: 38 }, (_, i) => `Unchanged paragraph ${i}.\n`),
    firstFence, "", secondFence, "",
  ].join("\n");
  await admitTestDocument(win, path.join(dir, "diagram-edit-preview.md"), previewDoc);
  await waitFor(exec, "owned diagram preview document",
    `viewer.querySelector('h1')?.textContent === 'Diagram edit preview' && readingDisplay?.finalized &&
      readingRenderCompletion === null && viewer.querySelectorAll('.mermaid svg').length === 2`);
  await exec(`if (!isEditMode) toggleEditBtn.click();true`);
  await waitFor(exec, "settled diagram preview in Split",
    `isEditMode && markdownEditor.value === ${JSON.stringify(previewDoc)} && readingRenderCompletion === null`);
  const previewLeg = async (before, after, changeTheme = false) => exec(`
    (async () => {
      const initial = {};
      await renderMarkdown(${JSON.stringify(before)}, 'full', initial);
      await initial.completion;
      const selectors = '.mermaid-container, .mermaid, .mermaid > svg, .mermaid-maximize-btn';
      const identities = [...viewer.querySelectorAll(selectors)];
      const paragraph = text => [...viewer.querySelectorAll('p')].find(p => p.textContent === text);
      const unchanged = paragraph('Unchanged paragraph 12.');
      const edited = paragraph('Mutable paragraph.');
      const ownsSource = !!readingPresentationContext() && readingDisplay.finalized &&
        readingDisplay.generation === renderGeneration && readingRenderCompletion === null &&
        readingDisplay.source.original === ${JSON.stringify(before)};
      const liveFrame = !!viewer.querySelector('iframe');
      const initialImage = viewer.querySelector('img')?.getAttribute('src');
      viewer.scrollTop = 500;
      const scrollTop = viewer.scrollTop;
      const inset = unchanged.getBoundingClientRect().top - viewer.getBoundingClientRect().top;
      let full = 0, light = 0;
      const realFull = renderMarkdownFull, realLight = renderLightFormat;
      const realDraw = runMermaidAtDocumentScale, dark = mermaidDesiredDark;
      let theme, releaseTheme, themeParked = false;
      renderMarkdownFull = (...args) => { full++; return realFull(...args); };
      renderLightFormat = (...args) => { light++; return realLight(...args); };
      const viewport = { editorPreview: true };
      try {
        if (${changeTheme}) {
          viewer.scrollTop = viewer.scrollHeight;
          let parked;
          const entered = new Promise(resolve => { parked = () => resolve(null); });
          runMermaidAtDocumentScale = async (...args) => {
            runMermaidAtDocumentScale = realDraw;
            await new Promise(resolve => { releaseTheme = resolve; parked(); });
            return realDraw(...args);
          };
          theme = applyMermaidTheme(!dark);
          let setupTimer;
          const setupFailure = await Promise.race([
            entered,
            theme.then(() => 'Theme redraw completed before reaching the hook',
              error => String(error?.stack || error)),
            new Promise(resolve => {
              setupTimer = setTimeout(() => resolve('Timed out waiting for the theme redraw hook'), 5000);
            }),
          ]).finally(() => clearTimeout(setupTimer));
          if (setupFailure) return { themeParked, setupFailure };
          themeParked = mermaidSvgCache.size === 0;
        }
        const done = renderMarkdown(${JSON.stringify(after)}, null, viewport);
        const overlayShown = loadingScreen.classList.contains('active');
        releaseTheme?.();
        await done;
        await viewport.completion;
        if (theme) { await theme; await whenMermaidSettled(); }
        const next = [...viewer.querySelectorAll(selectors)];
        return {
          ready: identities.length === 8 && scrollTop > 0 && !!edited,
          ownsSource, liveFrame, initialImage, finalImage: viewer.querySelector('img')?.getAttribute('src'),
          full, light, overlayShown, overlayCleared: !loadingScreen.classList.contains('active'),
          sameDiagrams: next.length === identities.length && next.every((node, i) => node === identities[i]),
          changed: !edited.isConnected && !!paragraph('Updated paragraph.'),
          retained: unchanged === paragraph('Unchanged paragraph 12.'),
          position: viewer.scrollTop === scrollTop &&
            Math.abs(unchanged.getBoundingClientRect().top - viewer.getBoundingClientRect().top - inset) <= 1,
          drawn: viewer.querySelectorAll('.mermaid svg').length,
          themeParked, currentThemeDrawn: [...viewer.querySelectorAll('.mermaid')].every(pre =>
            mermaidSvgCache.has(pre.dataset.mermaidSrc) && renderedBookmarkSvgs.get(pre) === pre.firstElementChild),
        };
      } finally {
        renderMarkdownFull = realFull;
        renderLightFormat = realLight;
        runMermaidAtDocumentScale = realDraw;
        if (theme) { releaseTheme?.(); await applyMermaidTheme(dark); await whenMermaidSettled(); }
      }
    })()
  `);
  const proseEdit = await previewLeg(previewDoc, previewDoc.replace("Mutable paragraph.", "Updated paragraph."));
  check("Mermaid editor preview starts with drawn diagrams and nonzero scroll", proseEdit.ready, JSON.stringify(proseEdit));
  check("ordinary editor text uses light-format without showing the loading screen",
    proseEdit.light === 1 && proseEdit.full === 0 && !proseEdit.overlayShown && proseEdit.overlayCleared,
    JSON.stringify(proseEdit));
  check("ordinary editor text preserves the exact Mermaid wrappers, SVGs and controls",
    proseEdit.ready && proseEdit.sameDiagrams, JSON.stringify(proseEdit));
  check("ordinary editor text replaces the changed block and keeps the preview position",
    proseEdit.ready && proseEdit.changed && proseEdit.retained && proseEdit.position, JSON.stringify(proseEdit));
  for (const [label, next, drawn] of [
    ["body", previewDoc.replace("PatchA", "PatchNew"), 2],
    ["body whitespace", previewDoc.replace("PatchA --> PatchB\n```", "PatchA --> PatchB  \n```"), 2],
    ["order", previewDoc.replace(`${firstFence}\n\n${secondFence}`, `${secondFence}\n\n${firstFence}`), 2],
    ["count", previewDoc.replace(firstFence, ""), 1],
    ["ownership", previewDoc.replace(secondFence, `<div>\n\n${secondFence}\n\n</div>`), 2],
    ["ownership inside stripped HTML", previewDoc.replace(firstFence, `<form>\n${firstFence}\n</form>`), 2],
  ]) {
    const state = await previewLeg(previewDoc, next);
    check(`Mermaid editor preview uses full render when fence ${label} changes`,
      next !== previewDoc && state.ready && state.full === 1 && state.overlayShown &&
        state.overlayCleared && state.drawn === drawn, JSON.stringify(state));
  }
  const duringTheme = await previewLeg(previewDoc, previewDoc.replace("Mutable paragraph.", "Updated paragraph."), true);
  check("Mermaid editor preview uses full render when a theme redraw is pending",
    duringTheme.themeParked && duringTheme.ready && duringTheme.light === 0 && duringTheme.full === 1 && duringTheme.overlayShown &&
      duringTheme.overlayCleared && duringTheme.drawn === 2 && duringTheme.currentThemeDrawn, JSON.stringify(duringTheme));
  async function openPreviewLeg(name, before, after) {
    await exec("if (isEditMode) exitEditBtn.click();true");
    await waitFor(exec, "previous editor preview returned to View", "!isEditMode && readingRenderCompletion === null");
    await admitTestDocument(win, path.join(dir, name), before);
    await waitFor(exec, "media preview fixture owns its exact source",
      `readingDisplay?.source.original === ${JSON.stringify(before)} &&
        readingDisplay.finalized && readingRenderCompletion === null`);
    await exec("toggleEditBtn.click();true");
    await waitFor(exec, "media preview fixture entered Split",
      `isEditMode && markdownEditor.value === ${JSON.stringify(before)} && readingRenderCompletion === null`);
    return previewLeg(before, after);
  }
  const withFrame = previewDoc.replace("Mutable paragraph.", "Mutable paragraph.\n\n<iframe></iframe>\n");
  const iframeEdit = await openPreviewLeg("live-frame-preview.md", withFrame,
    withFrame.replace("Mutable paragraph.", "Updated paragraph."));
  check("a live iframe sends Mermaid editor preview straight to full render without a light parse",
    iframeEdit.ready && iframeEdit.ownsSource && iframeEdit.liveFrame && iframeEdit.light === 0 && iframeEdit.full === 1 &&
      iframeEdit.overlayShown && iframeEdit.changed && iframeEdit.drawn === 2, JSON.stringify(iframeEdit));
  const pixel = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==";
  for (const name of ["preview-before.png", "preview-after.png", "preview(v1)-before.png", "preview(v1)-after.png"]) {
    fs.writeFileSync(path.join(dir, name), Buffer.from(pixel, "base64"));
  }
  for (const [label, prefix, alt, fixture] of [
    ["changed inline image targets", "preview", "pixel", "simple"],
    ["ambiguous inline image targets", "preview(v1)", "pixel", "parenthesized"],
    ["unrecognized inline image targets", "preview(v1)", "pixel [v1]", "nested-alt"],
    ["inline image targets with a link in the label", "preview", "pixel [v1](caption.md)", "linked-alt"],
    ["inline image targets with a code span in the label", "preview", "pixel `](caption.md)`", "code-alt"],
  ]) {
    const oldTarget = prefix + "-before.png", newTarget = prefix + "-after.png";
    const withImage = previewDoc.replace("Mutable paragraph.", `Mutable paragraph.\n\n![${alt}](${oldTarget})`);
    const imageEdit = await openPreviewLeg(`${fixture}-image-target.md`, withImage, withImage.replace(oldTarget, newTarget));
    check(`${label} send Mermaid editor preview straight to full render without a light parse`,
      imageEdit.ready && imageEdit.ownsSource && imageEdit.initialImage?.endsWith(oldTarget) &&
        imageEdit.finalImage?.endsWith(newTarget) && imageEdit.light === 0 && imageEdit.full === 1 &&
        imageEdit.overlayShown && imageEdit.drawn === 2, JSON.stringify(imageEdit));
  }
  await exec("if (isEditMode) exitEditBtn.click();true");
  await waitFor(exec, "diagram preview returned to View", "!isEditMode && readingRenderCompletion === null");

  const crlfPreview = previewDoc.replace(/\n/g, "\r\n");
  await admitTestDocument(win, path.join(dir, "diagram-edit-preview-crlf.md"), crlfPreview);
  await waitFor(exec, "CRLF diagram source rendered",
    `readingDisplay?.source.original === ${JSON.stringify(crlfPreview)} &&
      readingDisplay.finalized && readingRenderCompletion === null && viewer.querySelectorAll('.mermaid svg').length === 2`);
  await exec(`toggleEditBtn.click();true`);
  await waitFor(exec, "CRLF diagram source editor settled",
    `isEditMode && markdownEditor.value === ${JSON.stringify(previewDoc)} && readingRenderCompletion === null`);
  const inputBaseline = await exec(`(() => {
    window.__diagramEditorPreview = { full: 0, svg: [...viewer.querySelectorAll('.mermaid svg')],
      render: renderMarkdownFull, generation: renderGeneration };
    renderMarkdownFull = (...args) => { __diagramEditorPreview.full++; return __diagramEditorPreview.render(...args); };
    return readingDisplay.source.original === ${JSON.stringify(crlfPreview)} &&
      markdownEditor.value !== readingDisplay.source.original && __diagramEditorPreview.svg.length === 2;
  })()`);
  const inputLegs = [];
  try {
    for (const [previous, next] of [["Mutable", "Revised"], ["Revised", "Mutable"]]) {
      await exec(`(() => {
        markdownEditor.focus({preventScroll: true});
        const offset = markdownEditor.value.indexOf(${JSON.stringify(previous + " paragraph.")});
        if (offset < 0) throw new Error('Missing CRLF edit target');
        markdownEditor.setSelectionRange(offset, offset + ${previous.length});
      })()`);
      await win.webContents.insertText(next);
      await waitFor(exec, `the real CRLF editor input to publish ${next}`,
        `renderGeneration > __diagramEditorPreview.generation && readingRenderCompletion === null &&
          [...viewer.querySelectorAll('p')].some(p => p.textContent === ${JSON.stringify(next + " paragraph.")})`);
      inputLegs.push(await exec(`(() => {
        const p = __diagramEditorPreview;
        p.generation = renderGeneration;
        const exact = ${JSON.stringify(crlfPreview.replace("Mutable paragraph.", next + " paragraph."))};
        const nextSvg = [...viewer.querySelectorAll('.mermaid svg')];
        return p.full === 0 && nextSvg.length === p.svg.length && nextSvg.every((svg, i) => svg === p.svg[i]) &&
          readingDisplay?.finalized && readingDisplay.source.original === exact;
      })()`));
    }
  } finally {
    await exec("renderMarkdownFull = __diagramEditorPreview.render;delete window.__diagramEditorPreview;true");
  }
  check("two real CRLF editor inputs preserve the exact Mermaid fences and retain the same drawings",
    inputBaseline && inputLegs.length === 2 && inputLegs.every(Boolean), JSON.stringify({ inputBaseline, inputLegs }));
  await exec("exitEditBtn.click();true");
  await waitFor(exec, "the CRLF editor returned to View", "!isEditMode && readingRenderCompletion === null");

  const tablePreview = crlfPreview.replace("Mutable paragraph.",
    ["Mutable paragraph.", "", "| Field | Value |", "| --- | --- |", "| Sample | edit-A |"].join("\r\n"));
  const updatedTablePreview = tablePreview.replace("| Sample | edit-A |", "| Sample | edit-B |");
  const tablePreviewPath = path.join(dir, "table-update-preview.md");
  await admitTestDocument(win, tablePreviewPath, tablePreview);
  await waitFor(exec, "table preview fixture owns its exact source and two drawn diagrams",
    `readingDisplay?.source.original === ${JSON.stringify(tablePreview)} && readingDisplay.finalized &&
      readingRenderCompletion === null && viewer.querySelectorAll('.mermaid-container .mermaid svg').length === 2`);
  await exec("toggleEditBtn.click();true");
  await waitFor(exec, "table preview fixture entered Split", "isEditMode && readingRenderCompletion === null");
  await exec(`(() => {
    const svg=[...viewer.querySelectorAll('.mermaid-container .mermaid svg')];
    if (svg.length!==2) throw new Error('Expected two mounted diagram controls in Split');
    const show=showLoadingScreenFor;
    window.__tablePreview={show, svg, overlays:0};
    showLoadingScreenFor=(...args)=>{__tablePreview.overlays++;return show(...args);};
    rightClickTarget=viewer.querySelector('table').tBodies[0].rows[0].cells[1];
    captureTableMenuSelection(0, 0);
    openTableCellEditor(TableCellMode.UPDATE_TABLE);
    return true;
  })()`);
  try {
    await waitFor(exec, "the visual table editor is ready", "tableCellDialog.open && tableCellSession?.ready");
    await exec(`(() => {
      const cell=[...tableCellGrid.querySelectorAll('[contenteditable="true"]')].find(el=>el.textContent==='edit-A');
      if (!cell) throw new Error('Expected the editable sample cell');
      cell.focus({preventScroll:true});
      const range=document.createRange(), selection=getSelection();
      range.selectNodeContents(cell);
      selection.removeAllRanges();
      selection.addRange(range);
      return true;
    })()`);
    await win.webContents.insertText("edit-B");
    await exec("tableCellUpdate.click();true");
    await waitFor(exec, "visual table Update settles", `!tableCellDialog.open && readingRenderCompletion === null &&
      readingDisplay?.finalized && viewer.querySelector('table').tBodies[0].rows[0].cells[1].textContent==='edit-B'`);
    const tableEdit = await exec(`(() => {
      const next=[...viewer.querySelectorAll('.mermaid-container .mermaid svg')];
      return {sameDrawings:next.length===2 && next.every((svg,i)=>svg===__tablePreview.svg[i]),
        overlays:__tablePreview.overlays, dirty:hasUnsavedChanges,
        exact:readingDisplay.source.original===${JSON.stringify(updatedTablePreview)}};
    })()`);
    check("visual table Update keeps mounted Mermaid drawings without a loading overlay",
      tableEdit.sameDrawings && tableEdit.overlays === 0 && tableEdit.dirty, JSON.stringify(tableEdit));
    check("visual table Update presents the exact adopted CRLF source", tableEdit.exact, JSON.stringify(tableEdit));
  } finally {
    await exec("showLoadingScreenFor=__tablePreview.show;delete window.__tablePreview;true");
  }
  await exec("saveMarkdownFile();true");
  await waitFor(exec, "the table edit save settled", "!hasUnsavedChanges && !hasPendingSaveFor(currentFilePath)");
  check("visual table Update saves the exact adopted CRLF source",
    fs.readFileSync(tablePreviewPath, "utf8") === updatedTablePreview);
  await exec("exitEditBtn.click();true");
  await waitFor(exec, "the updated table returned to View", "!isEditMode && readingRenderCompletion === null");

  // ---------------------------------------------------------------------
  // 9. A .collapsible-section the DOCUMENT author wrote is not eaten.
  //    DOMPurify keeps `class`, so a document can legitimately contain one.
  //    An unscoped flatten deleted the author's div - and its id, styles and
  //    every other attribute - on every re-render.
  // ---------------------------------------------------------------------
  const AUTHORED = '# Authored\n\n<div class="collapsible-section" id="mine" data-for-header="pwn" style="border:1px solid red">author content</div>\n\ntail\n';
  await render(exec, AUTHORED, "full");
  await render(exec, AUTHORED, "light-format");
  await render(exec, AUTHORED, "light-format");
  const authored = JSON.parse(
    await exec(`
      (() => {
        const el = viewer.querySelector('#mine');
        return JSON.stringify({
          present: !!el,
          keptAttrs: el ? (el.getAttribute('style') || '') : '',
          text: el ? el.textContent : '',
          ownWrappers: viewer.querySelectorAll('.collapsible-section[data-mv-collapsible]').length
        });
      })()
    `),
  );
  check("a document-authored .collapsible-section survives repeated re-renders", authored.present === true && authored.text === "author content", JSON.stringify(authored));
  check("its attributes are not stripped by the flatten pass", /red/.test(authored.keptAttrs), JSON.stringify(authored));

  // ---------------------------------------------------------------------
  // 10. Duplicate ids arriving from raw HTML are re-slugged.
  //     collapsedHeaders and expandToHeader() both resolve ids with
  //     getElementById, which silently addresses only the first of a pair.
  // ---------------------------------------------------------------------
  await render(exec, '<h1 id="dup">First</h1>\n\na\n\n<h1 id="dup">Second</h1>\n\nb\n', "full");
  const dupes = await exec(`JSON.stringify([...viewer.querySelectorAll('h1')].map(h => h.id))`);
  const dupList = JSON.parse(dupes);
  check("two headings sharing a raw-HTML id do not both keep it", dupList.length === 2 && new Set(dupList).size === 2, dupes);
  check("the first heading keeps the id the author wrote", dupList[0] === "dup", dupes);

  // ---------------------------------------------------------------------
  // 11. Post-processing does not double-inject over preserved nodes.
  //     Everything that adds a button guards on a wrapper already existing;
  //     preserved nodes are the case those guards now actually have to handle.
  // ---------------------------------------------------------------------
  const INJ = "# Inject\n\nintro\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n```js\nconst a = 1;\n```\n";
  await render(exec, INJ, "full");
  await render(exec, INJ.replace("intro", "intro edited"), "full");
  await render(exec, INJ.replace("intro", "intro edited twice"), "full");
  const injected = JSON.parse(
    await exec(`
      JSON.stringify({
        copy: viewer.querySelectorAll('.code-block-container button').length,
        codeContainers: viewer.querySelectorAll('.code-block-container').length,
        tableBtns: viewer.querySelectorAll('.table-maximize-btn').length,
        tableContainers: viewer.querySelectorAll('.table-container').length
      })
    `),
  );
  check("preserved code blocks do not accumulate copy buttons or wrappers", injected.copy === 1 && injected.codeContainers === 1, JSON.stringify(injected));
  check("preserved tables do not accumulate maximize buttons or wrappers", injected.tableBtns === 1 && injected.tableContainers === 1, JSON.stringify(injected));

  // ---------------------------------------------------------------------
  // 12. Inserting a block in the MIDDLE preserves the blocks after it.
  //     The diff used to compare index i to index i, so a single inserted
  //     paragraph shifted every later block by one and the whole tail was
  //     rebuilt. Reverting to the positional loop preserves only the blocks
  //     ABOVE the insertion point and fails both assertions here.
  //     This is the most common edit shape there is - an agent appending a
  //     section to a file the reader has open - so it is the case the whole
  //     optimisation exists for.
  // ---------------------------------------------------------------------
  const paras = (extra) => {
    let md = "# Middle\n\n";
    for (let i = 1; i <= 10; i++) {
      md += `paragraph number ${i}\n\n`;
      if (extra && i === 5) md += "freshly inserted paragraph\n\n";
    }
    return md;
  };
  await render(exec, paras(false), "light-format");
  await exec(TAG_ALL);
  await render(exec, paras(true), "light-format");
  const mid = JSON.parse(
    await exec(`
      (() => {
        const tops = ${TOP_BLOCKS};
        const texts = tops.map(el => el.textContent.trim());
        return JSON.stringify({
          total: tops.length,
          tagged: tops.filter(el => el.__probeTag !== undefined).length,
          inserted: texts.filter(t => t === 'freshly inserted paragraph').length,
          after6kept: tops.filter(el => el.__probeTag !== undefined &&
            /^paragraph number (6|7|8|9|10)$/.test(el.textContent.trim())).length,
          order: texts.filter(t => /^paragraph number|freshly/.test(t)).join('|')
        });
      })()
    `),
  );
  check("the inserted paragraph appears exactly once, in the right place", mid.inserted === 1 && /number 5\|freshly inserted paragraph\|paragraph number 6/.test(mid.order), JSON.stringify(mid));
  check("every paragraph AFTER the insertion point is the same DOM node", mid.after6kept === 5, JSON.stringify(mid));

  // Deletion is the same problem mirrored.
  await render(exec, paras(false), "light-format");
  await exec(TAG_ALL);
  await render(exec, paras(false).replace("paragraph number 3\n\n", ""), "light-format");
  const del = JSON.parse(
    await exec(`
      (() => {
        const tops = ${TOP_BLOCKS};
        return JSON.stringify({
          gone: tops.filter(el => el.textContent.trim() === 'paragraph number 3').length,
          tailKept: tops.filter(el => el.__probeTag !== undefined &&
            /^paragraph number (4|5|6|7|8|9|10)$/.test(el.textContent.trim())).length
        });
      })()
    `),
  );
  check("a deleted paragraph is removed and the blocks below it are reused", del.gone === 0 && del.tailKept === 7, JSON.stringify(del));

  // ---------------------------------------------------------------------
  // 13. A heading whose slug collides with one of the app's own element ids
  //     must still be reachable by anchor. `# Viewer` is given id "viewer-1"
  //     to avoid clashing with the #viewer container, so a link to #viewer
  //     has to fall through to the slug search. Reverting the containment
  //     guard in the anchor handler makes this scroll to the top instead.
  // ---------------------------------------------------------------------
  await render(exec, "# Intro\n\n[Jump](#viewer)\n\n" + "filler\n\n".repeat(60) + "# Viewer\n\nthe real section\n\n" + "tail filler\n\n".repeat(60), "full");
  const collide = JSON.parse(
    await exec(`
      (async () => {
        const heads = [...viewer.querySelectorAll('h1')];
        const target = heads.find(h => h.textContent.trim() === 'Viewer');
        const link = [...viewer.querySelectorAll('a')].find(a => a.getAttribute('href') === '#viewer');
        contentWrapper.scrollTop = 0;
        if (link) link.click();
        // The handler scrolls with behavior:'smooth'; wait for it to settle.
        let last = -1, stable = 0;
        for (let i = 0; i < 60 && stable < 4; i++) {
          await new Promise(r => setTimeout(r, 50));
          if (contentWrapper.scrollTop === last) stable++; else { stable = 0; last = contentWrapper.scrollTop; }
        }
        const hRect = target ? target.getBoundingClientRect() : null;
        const cRect = contentWrapper.getBoundingClientRect();
        return JSON.stringify({
          headingId: target ? target.id : null,
          globalViewerIsContainer: document.getElementById('viewer') === viewer,
          hadLink: !!link,
          scrollTop: Math.round(contentWrapper.scrollTop),
          headingOffsetFromTop: hRect ? Math.round(hRect.top - cRect.top) : null
        });
      })()
    `),
  );
  check("a heading colliding with an app id is renamed, not left ambiguous", collide.headingId === "viewer-1" && collide.globalViewerIsContainer === true, JSON.stringify(collide));
  // The real assertion: clicking [Jump](#viewer) must land on the HEADING.
  // Without the containment guard, document.getElementById('viewer') returns
  // the app container, whose offset resolves to the very top - scrollTop 0.
  check("clicking an anchor that collides with an app id scrolls to the heading", collide.hadLink === true && collide.scrollTop > 200, JSON.stringify(collide));
  check("the heading ends up at the top of the reading area, not off screen", collide.headingOffsetFromTop !== null && Math.abs(collide.headingOffsetFromTop) < 60, JSON.stringify(collide));

  // ---------------------------------------------------------------------
  // 14. Wrappers added by post-processing must be visible to the diff.
  //     img-zoom-container / omniware-container were not in the wrapper list,
  //     so _getBlockHash() returned null for them and an unrelated edit
  //     elsewhere replaced an untouched image on every render. Removing them
  //     from _BLOCK_WRAPPER_CLASSES drops imgKept to 0.
  // ---------------------------------------------------------------------
  // A self-contained data: URI, deliberately. This block is compared by DOM
  // identity and a src that 404s renders a broken-image icon that the error
  // sentinel (quite rightly) fails the run for - so the image has to really
  // paint. It used to be a RELATIVE src="app-icon.png", which resolves against
  // whatever document happens to be open, i.e. against inherited session state.
  // That was green for months and then failed for real: a stray probe left a
  // temp directory as the restored session, the src resolved into it, and the
  // suite failed on a broken image that had nothing to do with the diff. Same
  // disease as the window bounds and the splitter ratio, both already fixed
  // here - a test that measures state it did not set measures history.
  const PROBE_PNG =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ" +
    "AAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const IMGDOC =
    '# Images\n\nintro paragraph\n\n<img src="' + PROBE_PNG + '" alt="one">\n\ntail paragraph\n';
  await render(exec, IMGDOC, "full");
  await exec(TAG_ALL);
  await render(exec, IMGDOC.replace("intro paragraph", "intro paragraph edited"), "full");
  const imgs = JSON.parse(
    await exec(`
      (() => {
        const tops = ${TOP_BLOCKS};
        const wrapped = tops.filter(el => el.querySelector && el.querySelector('img'));
        return JSON.stringify({
          imgBlocks: wrapped.length,
          imgKept: wrapped.filter(el => el.__probeTag !== undefined).length,
          painted: wrapped.filter(el => {
            const im = el.querySelector('img');
            return im && im.complete && im.naturalWidth > 0;
          }).length,
          tailKept: tops.filter(el => el.__probeTag !== undefined &&
            el.textContent.trim() === 'tail paragraph').length
        });
      })()
    `),
  );
  check("an untouched top-level image block is reused when an unrelated block changes", imgs.imgBlocks === 1 && imgs.imgKept === 1, JSON.stringify(imgs));
  check("the block after the image is reused too", imgs.tailKept === 1, JSON.stringify(imgs));
  // The reuse assertions above are satisfied by a wrapper around an image that
  // never loaded, so without this they would not notice the src breaking.
  check("the reused image really painted, so reuse is measured on a live node", imgs.painted === 1, JSON.stringify(imgs));

  // ---------------------------------------------------------------------
  // 15. Collapsed state must not leak between documents.
  //     Slug ids are content-derived, so two different files that both
  //     contain "# Setup" produce the same id. With a bare id key, collapsing
  //     that section in one tab collapsed it in the other - a direct
  //     consequence of moving off positional ids, and exactly the multi-tab
  //     case this app is built around. Reverting _collapseKey() to the raw
  //     header id makes docB.collapsedInB true.
  // ---------------------------------------------------------------------
  const DOC_A = "# Setup\n\nalpha body for document A\n\n# Other\n\ntail\n";
  const DOC_B = "# Setup\n\nbeta body for document B\n\n# Different\n\ntail\n";

  await exec(`window.currentFilePath = 'C:/docs/A.md'; null`);
  await render(exec, DOC_A, "full");
  await exec(`document.getElementById('setup') && document.getElementById('setup').click(); null`);
  const collapsedInA = await exec(`!!(document.getElementById('setup') || {}).classList && document.getElementById('setup').classList.contains('collapsed')`);

  await exec(`window.currentFilePath = 'C:/docs/B.md'; null`);
  await render(exec, DOC_B, "full");
  const collapsedInB = await exec(`!!(document.getElementById('setup') || {}).classList && document.getElementById('setup').classList.contains('collapsed')`);

  await exec(`window.currentFilePath = 'C:/docs/A.md'; null`);
  await render(exec, DOC_A, "full");
  const backInA = await exec(`!!(document.getElementById('setup') || {}).classList && document.getElementById('setup').classList.contains('collapsed')`);

  check("collapsing a heading in one document actually collapses it", collapsedInA === true, String(collapsedInA));
  check("a same-named heading in a DIFFERENT document is not collapsed too", collapsedInB === false, String(collapsedInB));
  check("returning to the first document restores its own collapsed state", backInA === true, String(backInA));
  await exec(`window.currentFilePath = null; null`);

  const noErrors = await exec(`JSON.stringify(window.__testErrors || [])`);
  check("no uncaught renderer errors", noErrors === "[]", noErrors);

  // Prove the watcher was actually watching. Without this, "no errors were
  // recorded" and "the watcher silently stopped working" are the same result -
  // the exact vacuity this harness exists to eliminate. Both detection paths
  // are checked because they fail independently.
  // ---------------------------------------------------------------------
  // Theme submenu selected-state. The Theme submenu shares the .tools-submenu
  // CSS family with the language menu that was removed, so it is pinned here
  // to prove the removal did not take its styling with it.
  //
  // The oracle deliberately measures the mechanism that ACTUALLY marks the
  // selection - the ::before checkmark and the icon opacity, both in
  // custom-styles.css - rather than colour or font-weight. Sampling the wrong
  // properties reports "no indicator" on a menu that is visibly ticked, which
  // is precisely the proxy-measurement error this project keeps re-learning.
  // ---------------------------------------------------------------------
  const themeState = await exec(`(() => {
    document.getElementById('viewBtn').click();
    const item = document.getElementById('customThemeMenuItem');
    if (item) item.classList.add('theme-open');
    const opts = [...document.querySelectorAll('.custom-theme-option')];
    const active = opts.find(o => o.classList.contains('active'));
    const inactive = opts.find(o => !o.classList.contains('active'));
    if (!active || !inactive) return JSON.stringify({ error: 'options missing', count: opts.length });
    const mark = (el) => getComputedStyle(el, '::before').content;
    const icon = (el) => {
      const i = el.querySelector('.theme-icon');
      return i ? getComputedStyle(i).opacity : null;
    };
    const sub = getComputedStyle(document.getElementById('customThemeSubmenu'));
    return JSON.stringify({
      count: opts.length,
      activeMode: active.dataset.mode,
      activeMark: mark(active),
      inactiveMark: mark(inactive),
      activeIconOpacity: icon(active),
      inactiveIconOpacity: icon(inactive),
      submenuDisplay: sub.display,
      submenuPosition: sub.position,
      submenuBackground: sub.backgroundColor,
      submenuZ: sub.zIndex,
    });
  })()`);
  const theme = JSON.parse(themeState);
  check(
    "the Theme submenu still offers all three modes after the language menu was removed",
    theme.count === 3,
    themeState,
  );
  check(
    "the Theme submenu still floats over the menu - the shared .tools-submenu rule survived",
    theme.submenuDisplay === "block" &&
      theme.submenuPosition === "absolute" &&
      theme.submenuZ === "1001" &&
      !/rgba\(0, 0, 0, 0\)/.test(theme.submenuBackground),
    themeState,
  );
  check(
    "the selected theme carries a checkmark the unselected ones do not",
    /\u2713/.test(theme.activeMark) && !/\u2713/.test(theme.inactiveMark),
    themeState,
  );
  check(
    "the selected theme's icon is emphasised relative to the unselected ones",
    theme.activeIconOpacity !== null &&
      parseFloat(theme.activeIconOpacity) > parseFloat(theme.inactiveIconOpacity),
    themeState,
  );

  // ---------------------------------------------------------------------
  // Edit Text: locating a DOM selection that spans markdown markers
  //
  // The reader selects RENDERED text. When that selection crosses inline
  // formatting, the string it yields does not exist anywhere in the source -
  // "one two three" is nowhere in `one *two* three` - so the exact search the
  // save path used simply failed and the edit was refused with "text not
  // found". Ported from upstream ef81474.
  //
  // Tested against the real renderer function rather than a copy, table-driven
  // because the interesting behaviour is entirely about index arithmetic and
  // every row is a boundary someone could get wrong. Each row states the source
  // it EXPECTS to be replaced, so a wrong offset shows up as the wrong text
  // rather than as a number nobody can interpret.
  // ---------------------------------------------------------------------
  {
    const rows = [
      // [label, source, selection, occurrence, expected replaced substring]
      ["plain text with no formatting at all", "one two three", "two", 0, "two"],
      ["an exact match is preferred over the projection", "a *b* a b", "a", 0, "a"],
      ["the occurrence index still selects the right exact match", "cat dog cat", "cat", 1, "cat"],
      ["a selection spanning an italic span", "one *two* three", "one two three", 0, "one *two* three"],
      ["a selection spanning bold", "say **loud** now", "say loud now", 0, "say **loud** now"],
      ["a selection spanning a code span", "run `cmd` now", "run cmd now", 0, "run `cmd` now"],
      ["a selection spanning a strikethrough", "was ~~old~~ new", "was old new", 0, "was ~~old~~ new"],
      ["a selection spanning an underscore span", "an _em_ word", "an em word", 0, "an _em_ word"],
      ["formatting in the middle, plain text on both sides", "one *two* three four", "one two three", 0, "one *two* three"],
      // The correction over upstream. The selection begins AFTER the opening
      // marker, so a range that starts at the letter leaves that marker
      // stranded: upstream produced `*newText`, which is not valid markdown and
      // silently italicises the rest of the document.
      ["a selection starting inside a span takes its opening marker too", "*hello* world", "hello world", 0, "*hello* world"],
      ["a selection ending inside a span takes its closing marker too", "one *two* three", "two three", 0, "*two* three"],
      ["text that is genuinely absent is reported as absent", "one two three", "nowhere", 0, null],
      // A LIMITATION, pinned deliberately rather than left as an omission.
      // GPT-5.4's review of this port found it. The projection strips `*_`~`
      // everywhere, including where those characters are literal CONTENT
      // inside a code span, so the rendered text still contains a character
      // the projection has removed and no match is possible.
      //
      // Measured against the pre-6e1 code: `findNthOccurrence` returned -1 for
      // these too, so this is an UNFIXED case, not a regression - 6e1 turns
      // four previously-unfindable cases into found ones and breaks none. The
      // property that matters is that it degrades to "not found", which leaves
      // the document untouched, rather than guessing a span and silently
      // corrupting it.
      ["literal markers inside a code span are not found - safely, not wrongly", "use `snake_case` now", "use snake_case now", 0, null],
      ["a literal asterisk inside a code span is not found - safely, not wrongly", "run `a*b` now", "run a*b now", 0, null],
    ];

    const found = await exec(`
      (() => (${JSON.stringify(rows)}).map(([label, source, sel, occ]) => {
        const r = findPlainTextInSource(source, sel, occ);
        return r === null ? null : source.substr(r.index, r.length);
      }))()
    `);

    rows.forEach(([label, source, sel, occ, expected], i) => {
      check(
        `Edit Text finds the source for: ${label}`,
        found[i] === expected,
        `source=${JSON.stringify(source)} selection=${JSON.stringify(sel)} expected=${JSON.stringify(expected)} got=${JSON.stringify(found[i])}`,
      );
    });

    // Vacuity guard. Every row above asserts on the value of a replaced
    // substring, so a function that always returned null would fail loudly -
    // but a function that was never CALLED (renamed, or not yet defined at this
    // point in the file) would throw and take the suite down instead of
    // reporting. Prove the symbol is the real one.
    check(
      "Edit Text's source locator is a real renderer function, not a test copy",
      (await exec(`typeof findPlainTextInSource === 'function' && findPlainTextInSource.length === 3`)) === true,
      "findPlainTextInSource must be defined in renderer.js and take (source, plainText, occurrence)",
    );

    // The whole point of replacing a WIDER span than the reader selected is
    // that what is left behind is still valid markdown. Assert that directly,
    // on the case that used to break, rather than trusting the offsets above.
    const balanced = await exec(`
      (() => {
        const src = '*hello* world';
        const r = findPlainTextInSource(src, 'hello world', 0);
        if (!r) return 'not found';
        const out = src.substring(0, r.index) + 'REPLACED' + src.substring(r.index + r.length);
        return out;
      })()
    `);
    check(
      "replacing a selection that spans formatting leaves no unbalanced marker",
      balanced === "REPLACED" && !/[*_\`~]/.test(balanced),
      `result=${JSON.stringify(balanced)}`,
    );
  }

  // ---------------------------------------------------------------------
  // Edit Text end to end, through the real dialog.
  //
  // The table above measures the locator in isolation. This drives the actual
  // product path - set the saved selection, open the dialog, type, click Save -
  // because the guard added alongside the locator lives in the SAVE handler,
  // not in the locator: partialDOMReplace rewrites one text node in place, so
  // it is only valid when the source matched exactly. A match that spanned
  // formatting covers more source than the node holds, and letting the fast
  // path take it would leave the DOM saying one thing and the source another -
  // a divergence that survives until the next full render and then silently
  // reverts the reader's edit.
  // ---------------------------------------------------------------------
  {
    const editTextEndToEnd = async (source, selection, replacement) => {
      await exec(`
        (async () => {
          isEditMode = false;
          originalMarkdown = ${JSON.stringify(source)};
          await renderMarkdown(${JSON.stringify(source)});
          savedSelection = ${JSON.stringify(selection)};
          savedSelectionOccurrence = 0;
          openEditTextDialog();
          editTextArea.textContent = ${JSON.stringify(replacement)};
          editTextSaveBtn.click();
          return true;
        })()
      `);
      await waitFor(exec, "the edited document to settle", RENDER_SETTLED);
      return exec(`({
        source: originalMarkdown,
        text: viewer.textContent.replace(/\\s+/g, ' ').trim(),
        dialogOpen: editTextOverlay.classList.contains('visible'),
      })`);
    };

    // The case that could not be edited at all before this port: the selection
    // is real on screen but appears nowhere in the source.
    const spanned = await editTextEndToEnd("one *two* three", "one two three", "REPLACED");
    check(
      "editing a selection that spans formatting rewrites the source",
      spanned.source === "REPLACED",
      JSON.stringify(spanned),
    );
    check(
      "editing a selection that spans formatting leaves the document readable",
      spanned.text === "REPLACED",
      JSON.stringify(spanned),
    );
    check(
      "the rendered document and the source agree after a spanning edit",
      spanned.text === spanned.source,
      `source=${JSON.stringify(spanned.source)} rendered=${JSON.stringify(spanned.text)}`,
    );
    check(
      "the Edit Text dialog closes after a spanning edit",
      spanned.dialogOpen === false,
      JSON.stringify(spanned),
    );

    // The ordinary case must keep working - this path is shared, and the fast
    // partial-DOM route is the one it takes.
    const plain = await editTextEndToEnd("alpha bravo charlie", "bravo", "DELTA");
    check(
      "editing a selection that needs no projection still works",
      plain.source === "alpha DELTA charlie" && plain.text === "alpha DELTA charlie",
      JSON.stringify(plain),
    );
  }

  // Edit-mode input qualification is separate from the legacy view-mode
  // locator probes above: select rendered text, use the production menu, and
  // let Chromium edit the focused control. Save already interprets Markdown;
  // the new requirement is formatting INSIDE the dialog before Save.
  {
    const evidence = path.join(__dirname, "..", "tmp", "edit-text-0113", "patch-native");
    fs.mkdirSync(evidence, { recursive: true });
    const fixture = path.join(dir, "edit-text-native.md");
    const source = "# Edit Text native input\n\nBefore edit-bold after.\n\nBefore edit-italic after.\n\nBefore edit-code after.\n\none **nest-owned** two.\n\nboundary **bold** *em* `code` tail.\n\nhistory-abcd\n\nraw-edit\n\npaste-edit\n\nUnselected **kept** and `owned`.\n";
    const observations = [];
    let expectedSource = source;
    let tabId;
    const nativeClick = async (selector, button = "left") => {
      const point = await exec(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el || !el.getClientRects().length) throw new Error('Missing native click target');
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
      })()`);
      win.webContents.sendInputEvent({ type: "mouseDown", ...point, button, clickCount: 1 });
      win.webContents.sendInputEvent({ type: "mouseUp", ...point, button, clickCount: 1 });
      await sleep(50);
    };
    const dialogState = () => exec(`(() => {
      const el = editTextArea, selection = getSelection();
      const text = typeof el.value === 'string' ? el.value : el.textContent;
      let caretEnd = false;
      if (typeof el.selectionStart === 'number') {
        caretEnd = el.selectionStart === text.length && el.selectionEnd === text.length;
      } else if (selection?.rangeCount === 1 && selection.isCollapsed && el.contains(selection.anchorNode)) {
        const before = document.createRange();
        before.selectNodeContents(el);
        before.setEnd(selection.anchorNode, selection.anchorOffset);
        caretEnd = before.toString().length === text.length;
      }
      return {
        open: editTextOverlay.classList.contains('visible'), active: document.activeElement === el,
        tag: el.tagName, text, html: el.innerHTML, caretEnd, error: document.getElementById('editTextError')?.textContent,
        label: document.getElementById(el.getAttribute('aria-labelledby'))?.textContent.trim() || '',
        owners: [...el.querySelectorAll('strong,b,em,i,code')].map(n => ({ tag: n.tagName, text: n.textContent })),
        document: markdownEditor.value, history: JSON.stringify(historySnapshot()),
        events: window.__editTextNativeEvents.slice()
      };
    })()`);
    const selectAndOpen = async (text) => {
      await waitFor(exec, "current rendered source is sealed before native selection",
        "editorScroll.isCurrentSource(markdownEditor.value) && !undoRedoRendering");
      const selected = await exec(`(async () => {
        const walker = document.createTreeWalker(viewer, NodeFilter.SHOW_TEXT);
        const nodes = [];
        for (let node; (node = walker.nextNode());) nodes.push(node);
        const joined = nodes.map(node => node.data).join('');
        const index = joined.indexOf(${JSON.stringify(text)});
        const point = (offset, end = false) => {
          for (const node of nodes) {
            if (offset < node.length || end && offset === node.length) return { node, offset };
            offset -= node.length;
          }
        };
        if (index >= 0) {
          const first = point(index), last = point(index + ${text.length}, true);
          first.node.parentElement.scrollIntoView({ block: 'center', behavior: 'instant' });
          const range = document.createRange();
          range.setStart(first.node, first.offset); range.setEnd(last.node, last.offset);
          const selection = getSelection();
          selection.removeAllRanges(); selection.addRange(range);
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          const rect = [...range.getClientRects()].find(rect => rect.width > 0 && rect.height > 0);
          window.__editTextNativeEvents.length = 0;
          return {
            text: selection.toString(), inViewer: viewer.contains(range.commonAncestorContainer),
            x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2),
            width: rect.width, height: rect.height
          };
        }
        throw new Error('Rendered Edit Text selection not found: ' + ${JSON.stringify(text)});
      })()`);
      check(`Edit Text native ${text}: a nonempty real viewer Range selects the target`,
        selected.text === text && selected.inViewer && selected.width > 0 && selected.height > 0,
        JSON.stringify(selected));
      let target;
      try {
        target = await waitFor(exec, "selected viewer text is the actual native right-click target", `(() => {
          const selection=getSelection();
          if(selection.rangeCount!==1)return false;
          const range=selection.getRangeAt(0);
          if(!viewer.contains(range.commonAncestorContainer))return false;
          const rect=[...range.getClientRects()].find(rect=>rect.width>0&&rect.height>0);
          if(!rect)return false;
          const pane=viewer.getBoundingClientRect();
          if(rect.top<pane.top||rect.bottom>pane.bottom) {
            // Document Undo can finish its pane-scroll restoration after the
            // render seals. Re-expose the real Range, not stale coordinates.
            const node=range.startContainer.nodeType===Node.ELEMENT_NODE?
              range.startContainer:range.startContainer.parentElement;
            node.scrollIntoView({block:'center',behavior:'instant'});return false;
          }
          const x=Math.round(rect.left+rect.width/2),y=Math.round(rect.top+rect.height/2);
          return viewer.contains(document.elementFromPoint(x,y)) ? {x,y} : false;
        })()`);
      } catch (error) {
        observations.push({ label: "selection-target-failure", selected, geometry: await exec(`({
          hit:document.elementFromPoint(${selected.x},${selected.y})?.outerHTML,
          active:document.activeElement.id,selection:getSelection().toString(),
          viewer:viewer.getBoundingClientRect().toJSON(),
          range:getSelection().rangeCount?getSelection().getRangeAt(0).getBoundingClientRect().toJSON():null,
          width:innerWidth,height:innerHeight
        })`) });
        throw error;
      }
      win.webContents.sendInputEvent({ type: "mouseDown", x: target.x, y: target.y, button: "right", clickCount: 1 });
      win.webContents.sendInputEvent({ type: "mouseUp", x: target.x, y: target.y, button: "right", clickCount: 1 });
      await waitFor(exec, "Edit Text production selection menu",
        `contextMenu.classList.contains('visible') && ctxEditText.offsetParent !== null`);
      const menu = await exec(`({
        selection: savedSelection, range: savedRange?.toString(),
        mode: isEditMode, owner: !!currentDocumentActionOwner()
      })`);
      check(`Edit Text native ${text}: production context menu captures that exact Range in edit mode`,
        menu.selection === text && menu.range === text && menu.mode && menu.owner, JSON.stringify(menu));
      await nativeClick("#ctxEditText");
      await waitFor(exec, "focused Edit Text dialog",
        `editTextOverlay.classList.contains('visible') && document.activeElement === editTextArea`);
      const opened = await dialogState();
      check(`Edit Text native ${text}: trusted context-menu and menu-click events open the focused dialog`,
        opened.events.some(e => e.type === "contextmenu" && e.trusted) &&
          opened.events.some(e => e.type === "click" && e.trusted && e.target === "ctxEditText") &&
          opened.text === text && opened.active && opened.label.length > 0,
        JSON.stringify(opened));
      return opened;
    };
    try {
      win.focus();
      await admitTestDocument(win, fixture, source);
      tabId = await exec(`window.CustomTabs.getActiveTabId()`);
      await nativeClick("#openEditorBtn");
      await waitFor(exec, "the admitted document's actual split editor",
        `isEditMode && markdownEditor.value === ${JSON.stringify(source)} &&
          contentWrapper.classList.contains('split-view') && ${RENDER_SETTLED}`);
      check("Edit Text native setup has an admitted clean document, exact disk bytes and rendered controls",
        !!tabId && fs.readFileSync(fixture, "utf8") === source &&
          await exec(`!hasUnsavedChanges && [...viewer.querySelectorAll('strong')].some(node => node.textContent === 'kept') &&
            [...viewer.querySelectorAll('code')].some(node => node.textContent === 'owned')`), fixture);
      await exec(`(() => {
        window.__editTextNativeEvents = [];
        window.__editTextNativeListener = event => {
          if (editTextOverlay.contains(event.target) || event.type === 'contextmenu' && viewer.contains(event.target) ||
              ctxEditText.contains(event.target)) {
            window.__editTextNativeEvents.push({
              type: event.type, trusted: event.isTrusted, inputType: event.inputType || null,
              data: event.data ?? null, composing: !!event.isComposing,
              target: ctxEditText.contains(event.target) ? 'ctxEditText' : event.target.id || event.target.nodeName
            });
          }
        };
        for (const type of ['contextmenu','click','beforeinput','input','compositionstart','compositionend']) {
          document.addEventListener(type, window.__editTextNativeListener, true);
        }
        return true;
      })()`);
      for (const [label, marker, word, tags] of [
        ["bold", "**", "bold", ["STRONG", "B"]],
        ["italic", "*", "italic", ["EM", "I"]],
        ["code", "`", "cmd", ["CODE"]],
      ]) {
        const token = "edit-" + label;
        const opened = await selectAndOpen(token);
        await win.webContents.insertText(marker + word);
        const unclosed = await dialogState();
        check(`Edit Text native ${label}: unclosed delimiters remain literal inside the editor`,
          unclosed.text === marker + word && unclosed.owners.length === 0, JSON.stringify(unclosed));
        await win.webContents.insertText(marker);
        const closed = await dialogState();
        const ownsWord = state => state.owners.some(n => tags.includes(n.tag) && n.text === word);
        check(`Edit Text native ${label}: closing typed delimiters formats immediately inside the editor`,
          ownsWord(closed), JSON.stringify(closed));
        await win.webContents.insertText(" tail");
        const continued = await dialogState();
        check(`Edit Text native ${label}: continued typing stays after the formatted owner with its caret at the end`,
          ownsWord(continued) && continued.owners.length === 1 &&
            continued.text.endsWith(" tail") && continued.caretEnd, JSON.stringify(continued));
        check(`Edit Text native ${label}: actual trusted input edits only the dialog before Save`,
          continued.events.some(e => e.type === "beforeinput" && e.trusted && e.inputType === "insertText") &&
            [marker + word, marker, " tail"].every(data =>
              continued.events.some(e => e.type === "beforeinput" && e.trusted &&
                e.inputType === "insertText" && e.data === data)) &&
            continued.events.filter(e => e.type === "input" && e.trusted).length >= 3 &&
            continued.document === expectedSource && continued.history === opened.history,
          JSON.stringify(continued));
        await exec(`new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))`);
        fs.writeFileSync(path.join(evidence, label + "-live.png"), (await win.webContents.capturePage()).toPNG());
        if (label === "bold") {
          // Call the native edit command directly: the current global Ctrl+Z
          // handler targets DOCUMENT history, not this popup's native history.
          win.webContents.undo();
          await sleep(80);
          const undone = await dialogState();
          check("Edit Text native Undo changes the dialog, not the document or document history",
            undone.text !== continued.text && undone.document === continued.document &&
              undone.history === continued.history &&
              undone.events.some(e => e.type === "input" && e.trusted && e.inputType === "historyUndo"),
            JSON.stringify(undone));
          win.webContents.redo();
          await sleep(80);
          const redone = await dialogState();
          check("Edit Text native Redo restores the exact local state without changing document history",
            redone.text === continued.text && redone.html === continued.html &&
              redone.document === continued.document && redone.history === continued.history &&
              redone.events.some(e => e.type === "input" && e.trusted && e.inputType === "historyRedo"),
            JSON.stringify(redone));
          win.webContents.sendInputEvent({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
          win.webContents.sendInputEvent({ type: "keyUp", keyCode: "Z", modifiers: ["control"] });
          await sleep(60);
          const shortcutUndo = await dialogState();
          win.webContents.sendInputEvent({ type: "keyDown", keyCode: "Y", modifiers: ["control"] });
          win.webContents.sendInputEvent({ type: "keyUp", keyCode: "Y", modifiers: ["control"] });
          await sleep(60);
          const shortcutRedo = await dialogState();
          check("Edit Text actual Ctrl+Z and Ctrl+Y stay in native popup history, never document history",
            shortcutUndo.html !== redone.html && shortcutRedo.html === redone.html &&
              shortcutUndo.document === continued.document && shortcutRedo.document === continued.document &&
              shortcutUndo.history === continued.history && shortcutRedo.history === continued.history,
            JSON.stringify({ shortcutUndo, shortcutRedo }));
          observations.push({ label: "native-history", continued, undone, redone });
        }
        const generation = await exec(`renderGeneration`);
        await nativeClick("#editTextSaveBtn");
        await waitFor(exec, "Edit Text Save to finish its actual preview render",
          `!editTextOverlay.classList.contains('visible') && renderGeneration > ${generation} && ${RENDER_SETTLED}`);
        expectedSource = expectedSource.replace(token, marker + word + marker + " tail");
        const saved = await exec(`({
          source: markdownEditor.value, dialogOpen: editTextOverlay.classList.contains('visible'),
          owners: [...viewer.querySelectorAll('strong,b,em,i,code')].map(n => ({ tag: n.tagName, text: n.textContent })),
          text: viewer.textContent, dirty: hasUnsavedChanges
        })`);
        check(`Edit Text native ${label}: AFTER Save preserves exact Markdown and every untargeted byte`,
          saved.source === expectedSource && !saved.dialogOpen && saved.dirty, JSON.stringify(saved));
        check(`Edit Text native ${label}: AFTER Save the real preview has the semantic owner and continued text`,
          ownsWord(saved) && saved.text.includes(word + " tail") &&
            saved.owners.some(n => n.tag === "STRONG" && n.text === "kept") &&
            saved.owners.some(n => n.tag === "CODE" && n.text === "owned"), JSON.stringify(saved));
        check(`Edit Text native ${label}: dialog Save never implicitly saves the file`,
          fs.readFileSync(fixture, "utf8") === source, fs.readFileSync(fixture, "utf8"));
        observations.push({ label, opened, unclosed, closed, continued, saved });
      }
      for (const continuation of ["undo", "redo", "whole-surface"]) {
        const opened = await selectAndOpen("abcd");
        await exec("window.__editHistoryFirst=editTextArea.firstChild;null");
        const sample = () => exec(`(() => {
          const range=getSelection().getRangeAt(0),prefix=document.createRange();
          prefix.selectNodeContents(editTextArea);prefix.setEnd(range.startContainer,range.startOffset);
          return {source:editTextSession.engine.readSource(),html:editTextArea.innerHTML,
            selected:range.toString(),start:prefix.toString().length,
            end:prefix.toString().length+range.toString().length,firstSame:editTextArea.firstChild===window.__editHistoryFirst};
        })()`);
        const select = at => exec(`(() => {
          const walker=document.createTreeWalker(editTextArea,NodeFilter.SHOW_TEXT),node=walker.nextNode();
          const range=document.createRange();editTextArea.focus();
          range.setStart(node,${at});range.setEnd(node,${at + 1});
          getSelection().removeAllRanges();getSelection().addRange(range);return true;
        })()`);
        const nativeHistory = async redo => {
          if (redo) win.webContents.redo(); else win.webContents.undo();
          await sleep(70); return sample();
        };
        const initial = await sample(), changes = [], undone = [], redone = [], finalUndo = [];
        if (continuation !== "whole-surface") win.webContents.debugger.attach("1.3");
        try {
          for (const [at, text] of continuation === "whole-surface" ? [[0, "X"], [3, "Y"]] : [[0, "X"], [0, "a"], [3, "Y"]]) {
            await select(at);
            const before = await sample();
            if (continuation === "whole-surface") await win.webContents.insertText(text);
            else {
              await win.webContents.debugger.sendCommand("Input.imeSetComposition",
                { text, selectionStart: 1, selectionEnd: 1 });
              await win.webContents.debugger.sendCommand("Input.insertText", { text });
            }
            await sleep(60);
            changes.push({ before, after: await sample() });
            if (continuation === "whole-surface") undone.push(await nativeHistory(false));
          }
        } finally {
          if (continuation !== "whole-surface") win.webContents.debugger.detach();
        }
        check(`Edit Text repeated native history ${continuation}: actual edits revisit identical owned DOM with conflicting selections`,
          changes[0].before.html === initial.html && changes.at(-1).before.html === initial.html &&
            changes[0].before.start === 0 && changes.at(-1).before.start === 3 &&
            (continuation === "whole-surface"
              ? changes[0].after.source === "Xbcd" && changes[1].after.source === "abcY"
              : JSON.stringify(changes.map(item => item.after.source)) === JSON.stringify(["Xbcd", "abcd", "abcY"])),
          JSON.stringify({ initial, changes }));
        if (continuation === "whole-surface") {
          redone.push(await nativeHistory(true)); finalUndo.push(await nativeHistory(false));
        } else {
          for (let at = 0; at < 3; at++) undone.push(await nativeHistory(false));
          for (let at = 0; at < 3; at++) redone.push(await nativeHistory(true));
          if (continuation === "undo") for (let at = 0; at < 3; at++) finalUndo.push(await nativeHistory(false));
        }
        check(`Edit Text repeated native history ${continuation}: native Undo and Redo restore the exact independent source states`,
          JSON.stringify(undone.map(item => item.source)) === JSON.stringify(
            continuation === "whole-surface" ? ["abcd", "abcd"] : ["abcd", "Xbcd", "abcd"]) &&
            JSON.stringify(redone.map(item => item.source)) === JSON.stringify(
              continuation === "whole-surface" ? ["abcY"] : ["Xbcd", "abcd", "abcY"]),
          JSON.stringify({ undone, redone, finalUndo }));
        const restored = await sample();
        await win.webContents.insertText("z");
        const continued = await sample(), state = await dialogState();
        const expected = continuation === "redo" ? "abcYz" : continuation === "whole-surface" ? "abcz" : "zbcd";
        check(`Edit Text repeated native history ${continuation}: continued typing uses the correct native occurrence selection`,
          continued.source === expected && state.document === expectedSource && state.history === opened.history &&
            state.events.some(event => event.trusted && event.type === "input" && event.inputType === "historyUndo") &&
            state.events.some(event => event.trusted && event.type === "input" && event.inputType === "historyRedo") &&
            (continuation === "whole-surface" || state.events.some(event => event.trusted && event.composing)) &&
            fs.readFileSync(fixture, "utf8") === source,
          JSON.stringify({ restored, continued, expected, state }));
        observations.push({ label: "repeated-history-" + continuation, initial, changes, undone, redone, finalUndo, restored, continued, expected });
        await nativeClick("#editTextCancelBtn");
        await exec("delete window.__editHistoryFirst;null");
      }
      for (const [selector, marker, word] of [["strong", "**", "bold"], ["em", "*", "em"], ["code", "`", "code"]]) {
        for (const side of ["before", "after"]) {
          const opened = await selectAndOpen("boundary bold em code tail.");
          await exec(`(() => {
            const owner=editTextArea.querySelector(${JSON.stringify(selector)}),range=document.createRange();
            range[${JSON.stringify(side === "before" ? "setStartBefore" : "setStartAfter")}](owner);range.collapse(true);
            getSelection().removeAllRanges();getSelection().addRange(range);return true;
          })()`);
          await win.webContents.insertText("x");
          await win.webContents.insertText("y");
          const unit = marker + word + marker, body = "boundary **bold** *em* `code` tail.";
          const expected = body.replace(unit, side === "before" ? "xy" + unit : unit + "xy");
          const state = await dialogState(), serialized = await exec("editTextSession.engine.readSource()");
          check(`Edit Text boundary ${selector} ${side}: distinct trusted insertions retain exact source and DOM-side affinity`,
            serialized === expected && state.owners.some(owner => owner.text === word) &&
              state.events.filter(event => event.type === "beforeinput" && event.trusted && ["x", "y"].includes(event.data)).length === 2 &&
              state.document === expectedSource && state.history === opened.history,
            JSON.stringify({ serialized, expected, state }));
          win.webContents.undo(); await sleep(50);
          const undone = await exec("editTextSession.engine.readSource()");
          win.webContents.redo(); await sleep(50);
          check(`Edit Text boundary ${selector} ${side}: local history restores exact owned source`,
            undone !== serialized && await exec("editTextSession.engine.readSource()") === serialized &&
              (await dialogState()).history === opened.history, JSON.stringify({ undone, serialized }));
          await win.webContents.insertText("z");
          const continued = await exec("editTextSession.engine.readSource()");
          check(`Edit Text boundary ${selector} ${side}: history-restored continued typing stays on the same semantic side`,
            continued === expected.replace("xy", "xyz"), JSON.stringify({ continued, expected }));
          observations.push({ label: "boundary-" + selector + "-" + side, state, serialized, undone, continued });
          await nativeClick("#editTextCancelBtn");
        }
      }
      const partialBefore = expectedSource;
      const partial = await selectAndOpen("ol");
      await win.webContents.insertText("XX");
      await nativeClick("#editTextSaveBtn");
      expectedSource = expectedSource.replace("**bold**", "**bXXd**");
      await waitFor(exec, "exact partial body transaction", `markdownEditor.value === ${JSON.stringify(expectedSource)} && ${RENDER_SETTLED}`);
      check("Edit Text exact partial ol changes only those UTF16 source units, preserves external bold markers and creates one document Undo",
        expectedSource !== partialBefore && await exec(`viewer.querySelector('strong').textContent === 'bXXd' &&
          historySnapshot().undo.length === ${JSON.parse(partial.history).undo.length + 1}`) &&
          fs.readFileSync(fixture, "utf8") === source, expectedSource);
      await exec(`historyUndo(); null`);
      await waitFor(exec, "one document Undo of Edit Text", `markdownEditor.value === ${JSON.stringify(partialBefore)} && ${RENDER_SETTLED}`);
      check("Edit Text one document Undo restores the entire exact prior transaction",
        await exec(`markdownEditor.value === ${JSON.stringify(partialBefore)}`));
      await exec(`historyRedo(); null`);
      await waitFor(exec, "document Redo of Edit Text", `markdownEditor.value === ${JSON.stringify(expectedSource)} && ${RENDER_SETTLED}`);

      const nestedOpened = await selectAndOpen("one nest-owned two.");
      check("Edit Text actual multi-node rendered selection recovers internal authored bold source without enlarging outside prose",
        await exec(`editTextSession.engine.readSource() === 'one **nest-owned** two.'`), JSON.stringify(nestedOpened));
      await win.webContents.insertText("**outer ");
      await win.webContents.insertText("`owned");
      await win.webContents.insertText("`");
      await win.webContents.insertText(" tail**");
      const nested = await dialogState();
      check("Edit Text and table consumers share nested emphasis conversion retaining a complete CODE owner one-for-one",
        nested.owners.filter(owner => owner.tag === "STRONG").length === 1 &&
          nested.owners.filter(owner => owner.tag === "CODE" && owner.text === "owned").length === 1 &&
          nested.text === "outer owned tail" && !nested.error, JSON.stringify(nested));
      await nativeClick("#editTextSaveBtn");
      expectedSource = expectedSource.replace("one **nest-owned** two.", "**outer `owned` tail**");
      await waitFor(exec, "nested exact-source Save", `markdownEditor.value === ${JSON.stringify(expectedSource)} && ${RENDER_SETTLED}`);
      observations.push({ label: "multi-node-source-and-nested-ownership", nestedOpened, nested, expectedSource });

      await selectAndOpen("raw-edit");
      const raw = "# Raw heading\n- item | [link](https://example.invalid/x)\n<span>**html**</span>\n<!-- kept -->\n\n```md\n**fenced**\n```\n\n";
      await exec(`window.__rawNative = []; window.__rawExecCommand = document.execCommand;
        document.execCommand = function (...args) {
          const result = window.__rawExecCommand.apply(this, args);
          if (args[0] === 'insertHTML') window.__rawNative.push({ expected: args[2], actual: editTextArea.innerHTML });
          return result;
        }; null`);
      await win.webContents.insertText(raw);
      await win.webContents.insertText("*live");
      await win.webContents.insertText("*");
      const rawState = await dialogState();
      rawState.native = await exec(`document.execCommand = window.__rawExecCommand; window.__rawNative`);
      check("Edit Text raw Markdown keeps headings lists links HTML pipes fences and newlines visible while only eligible typed emphasis formats",
        rawState.text === raw + "live" && rawState.owners.length === 1 &&
          rawState.owners[0].tag === "EM" && rawState.owners[0].text === "live" &&
          !await exec(`!!editTextArea.querySelector('a,pre,h1,li')`), JSON.stringify(rawState));
      await exec(`new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))`);
      fs.writeFileSync(path.join(evidence, "raw-markdown-live.png"), (await win.webContents.capturePage()).toPNG());
      await nativeClick("#editTextSaveBtn");
      expectedSource = expectedSource.replace("raw-edit", raw + "*live*");
      await waitFor(exec, "raw Markdown exact Save", `markdownEditor.value === ${JSON.stringify(expectedSource)} && ${RENDER_SETTLED}`);
      check("Edit Text raw source Save leaves all unsupported Markdown and untargeted bytes exact",
        await exec(`markdownEditor.value === ${JSON.stringify(expectedSource)}`) &&
          fs.readFileSync(fixture, "utf8") === source, expectedSource);
      observations.push({ label: "exact-partial-and-raw", partial, partialBefore, rawState, expectedSource });

      await selectAndOpen("paste-edit");
      await win.webContents.insertText("`left");
      await win.webContents.insertText("`");
      await exec(`(() => {
        const code = editTextArea.querySelector('code'), range = document.createRange();
        range.selectNodeContents(code); range.collapse(false);
        getSelection().removeAllRanges(); getSelection().addRange(range);
        const transfer = new DataTransfer();
        transfer.setData('text/plain', '\\nnext');
        transfer.setData('text/html', '<b>FORBIDDEN HTML</b>');
        const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: transfer });
        editTextArea.dispatchEvent(event);
        window.__editTextPastePrevented = event.defaultPrevented;
      })()`);
      const pasted = await dialogState();
      check("Edit Text plaintext multiline CODE paste retains newlines, rejects clipboard HTML and uses the shared native insertion",
        pasted.owners.some(owner => owner.tag === "CODE" && owner.text === "left\nnext") &&
          !pasted.text.includes("FORBIDDEN") && await exec(`window.__editTextPastePrevented === true`),
        JSON.stringify(pasted));
      await exec(`(() => {
        const transfer = new DataTransfer();
        transfer.setData('text/plain', '\\n\\nlast');
        editTextArea.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: transfer }));
      })()`);
      const demoted = await dialogState();
      check("Edit Text blank-line paste that invalidates CODE recovers raw delimiters and every pasted newline without HTML fallback",
        demoted.text === "\u0060left\nnext\n\nlast\u0060" && demoted.owners.length === 0 && demoted.caretEnd === false,
        JSON.stringify(demoted));
      await nativeClick("#editTextSaveBtn");
      expectedSource = expectedSource.replace("paste-edit", "\u0060left\nnext\n\nlast\u0060");
      await waitFor(exec, "multiline CODE raw-source Save", `markdownEditor.value === ${JSON.stringify(expectedSource)} && ${RENDER_SETTLED}`);
      check("Edit Text multiline paste saves exact raw source without table newline folding or implicit disk Save",
        fs.readFileSync(fixture, "utf8") === source &&
          await exec(`markdownEditor.value === ${JSON.stringify(expectedSource)}`), expectedSource);
      observations.push({ label: "multiline-plaintext-code-paste", pasted, demoted, expectedSource });

      await selectAndOpen("tail");
      win.webContents.debugger.attach("1.3");
      let composing, composed;
      try {
        await win.webContents.debugger.sendCommand("Input.imeSetComposition",
          { text: "`ime`", selectionStart: 5, selectionEnd: 5 });
        composing = await dialogState();
        await win.webContents.debugger.sendCommand("Input.insertText", { text: "`ime`" });
        await sleep(70);
        composed = await dialogState();
      } finally {
        win.webContents.debugger.detach();
      }
      check("Edit Text actual Chromium composition stays literal until commit, then uses shared CODE recognition without document mutation",
        composing.owners.length === 0 &&
          composing.events.some(event => event.type === "compositionstart" && event.trusted) &&
          composing.events.some(event => event.type === "input" && event.trusted && event.composing) &&
          // CDP's commit ends the real trusted IME input with an untrusted
          // compositionend; keep that distinction explicit, like the cell actor.
          composed.events.some(event => event.type === "compositionend" && event.data === "`ime`") &&
          composed.owners.some(owner => owner.tag === "CODE" && owner.text === "ime") &&
          composed.document === expectedSource && composing.history === composed.history,
        JSON.stringify({ composing, composed }));
      observations.push({ label: "native-composition", composing, composed });
      await nativeClick("#editTextCancelBtn");
      const beforeCancel = await selectAndOpen("italic");
      await win.webContents.insertText("cancelled replacement");
      const cancelInput = await dialogState();
      check("Edit Text native Cancel setup really changes the focused dialog",
        cancelInput.text === "cancelled replacement" && cancelInput.document === expectedSource,
        JSON.stringify(cancelInput));
      win.webContents.sendInputEvent({ type: "keyDown", keyCode: "Escape" });
      win.webContents.sendInputEvent({ type: "keyUp", keyCode: "Escape" });
      await waitFor(exec, "Edit Text Escape cancellation", `!editTextOverlay.classList.contains('visible')`);
      const cancelled = await dialogState();
      check("Edit Text native Escape cancels without changing source, history or disk",
        cancelled.document === expectedSource && cancelled.history === beforeCancel.history &&
          fs.readFileSync(fixture, "utf8") === source, JSON.stringify(cancelled));
      observations.push({ label: "cancel", beforeCancel, cancelInput, cancelled });

      const footerWitness = "\nNative footer source witness.";
      const footerSource = expectedSource;
      await exec(`markdownEditor.focus(); markdownEditor.setSelectionRange(markdownEditor.value.length, markdownEditor.value.length); null`);
      await win.webContents.insertText(footerWitness);
      expectedSource += footerWitness;
      const nativeSourceHistory = await exec(`(() => {
        const undone=document.execCommand('undo'), valueAfterUndo=markdownEditor.value;
        const redone=document.execCommand('redo');
        return {undone,redone,valueAfterUndo,valueAfterRedo:markdownEditor.value};
      })()`);
      check("Edit Text footer fixture proves live Chromium source Undo and Redo before testing modal containment",
        nativeSourceHistory.undone && nativeSourceHistory.redone &&
          nativeSourceHistory.valueAfterUndo === footerSource &&
          nativeSourceHistory.valueAfterRedo === expectedSource, JSON.stringify(nativeSourceHistory));
      await waitFor(exec, "footer source history settled", `${RENDER_SETTLED} && historyDebounceTimer === null`);
      for (const button of ["editTextSaveBtn", "editTextCancelBtn"]) {
        await selectAndOpen("kept");
        await win.webContents.insertText("pending footer edit");
        win.webContents.sendInputEvent({ type: "keyDown", keyCode: "Tab" });
        win.webContents.sendInputEvent({ type: "keyUp", keyCode: "Tab" });
        await sleep(50);
        if (button === "editTextCancelBtn") {
          win.webContents.sendInputEvent({ type: "keyDown", keyCode: "Tab" });
          win.webContents.sendInputEvent({ type: "keyUp", keyCode: "Tab" });
          await sleep(50);
        }
        const footerState = () => exec(`({
          source:markdownEditor.value,history:JSON.stringify(historySnapshot()),
          timers:[historyDebounceTimer,previewDebounceTimer],owner:currentDocumentActionOwner()?.id,
          current:editTextSession?.isCurrent(),generation:renderGeneration,
          reload:window.getReloadRequestDiagnostics(),saves:window.getPendingSaveStatus(),
          pending:editTextSession?.isCurrent() ? editTextSession.engine.readSource() : null,focus:document.activeElement.id
        })`);
        const control = await footerState(), keys = [];
        check(`Edit Text footer ${button}: actual Tab focuses the button while the pending popup edit is current`,
          control.focus === button && control.current && control.pending === "pending footer edit", JSON.stringify(control));
        for (const code of ["Z", "Y", "S", "R"]) {
          win.webContents.sendInputEvent({ type: "keyDown", keyCode: code, modifiers: ["control"] });
          win.webContents.sendInputEvent({ type: "keyUp", keyCode: code, modifiers: ["control"] });
          await sleep(70);
          const afterKey = await footerState().catch(error => ({ error: error.message }));
          keys.push({ code, afterKey });
          if (JSON.stringify(afterKey) !== JSON.stringify(control)) break;
        }
        check(`Edit Text footer ${button}: native Undo Redo Save Reload preserve source history timers owner disk and pending edit`,
          keys.length === 4 && keys.every(item => JSON.stringify(item.afterKey) === JSON.stringify(control)) &&
            fs.readFileSync(fixture, "utf8") === source, JSON.stringify({ control, keys }));
        if (keys.length === 4 && control.current) {
          await exec(`window.__editTextFooterHistory = [];
            window.__editTextFooterObserver = event => {
              if (!['historyUndo','historyRedo'].includes(event.inputType)) return;
              const record = {type:event.inputType,trusted:event.isTrusted,target:event.target.id,
                active:document.activeElement.id,cancelable:event.cancelable};
              Object.defineProperty(record, 'event', {value:event});
              window.__editTextFooterHistory.push(record);
            };
            window.addEventListener('beforeinput', window.__editTextFooterObserver, true); null`);
          win.webContents.undo(); await sleep(70);
          const nativeUndo = await footerState();
          win.webContents.redo(); await sleep(70);
          const nativeRedo = await footerState();
          const routed = await exec(`window.removeEventListener('beforeinput',window.__editTextFooterObserver,true);
            window.__editTextFooterHistory.map(record => ({...record,prevented:record.event.defaultPrevented}))`);
          check(`Edit Text footer ${button}: routed native history is observed and cancelled without reaching source or popup`,
            routed.some(event => event.trusted && event.prevented && event.type === "historyUndo") &&
              JSON.stringify(nativeUndo) === JSON.stringify(control) && JSON.stringify(nativeRedo) === JSON.stringify(control),
            JSON.stringify({ routed, nativeUndo, nativeRedo }));
          observations.push({ label: "footer-native-routing-" + button, routed, nativeUndo, nativeRedo });
          if (button === "editTextSaveBtn") {
            await nativeClick("#editTextSaveBtn");
            const committed = expectedSource.replace("**kept**", "**pending footer edit**");
            await waitFor(exec, "protected footer Save", `markdownEditor.value === ${JSON.stringify(committed)} && ${RENDER_SETTLED}`);
            check("Edit Text protected footer Save still commits one document Undo without disk Save",
              await exec(`historySnapshot().undo.length === ${JSON.parse(control.history).undo.length + 1}`) &&
                fs.readFileSync(fixture, "utf8") === source);
            await exec("historyUndo(); null");
            await waitFor(exec, "protected footer Save document Undo", `markdownEditor.value === ${JSON.stringify(expectedSource)} && ${RENDER_SETTLED}`);
          } else await nativeClick("#editTextCancelBtn");
        } else await nativeClick("#editTextCancelBtn");
        // A red footer control can invoke document Undo. Recover through the
        // real document Redo only after recording the failure and closing it.
        if (await exec("markdownEditor.value") !== expectedSource) {
          await exec("historyRedo(); null");
          await waitFor(exec, "red footer probe document recovery",
            `markdownEditor.value === ${JSON.stringify(expectedSource)} && ${RENDER_SETTLED}`);
        }
        check(`Edit Text footer ${button}: closing and any explicit document Undo leave no pending text applied`,
          !await exec("editTextOverlay.classList.contains('visible')") &&
            !await exec("markdownEditor.value.includes('pending footer edit')"));
        observations.push({ label: "footer-" + button, control, keys });
      }
      await selectAndOpen("kept");
      await win.webContents.insertText("STALE POPUP MUST NOT APPLY");
      await exec(`markdownEditor.focus(); markdownEditor.setSelectionRange(markdownEditor.value.length, markdownEditor.value.length); null`);
      await win.webContents.insertText("\nexternal-source-change");
      expectedSource += "\nexternal-source-change";
      await waitFor(exec, "actual external source typing to invalidate capture",
        `markdownEditor.value === ${JSON.stringify(expectedSource)}`);
      await nativeClick("#editTextSaveBtn");
      const stale = await dialogState();
      check("Edit Text stale source guard refuses captured popup text after actual trusted document typing, without overwriting newer bytes or disk",
        stale.open && !!stale.error && stale.document === expectedSource &&
          !stale.document.includes("STALE POPUP") && fs.readFileSync(fixture, "utf8") === source,
        JSON.stringify(stale));
      observations.push({ label: "stale-source", stale });
      await nativeClick("#editTextCancelBtn");
    } finally {
      await exec(`(() => {
        if (window.__rawExecCommand) {
          document.execCommand = window.__rawExecCommand;
          delete window.__rawExecCommand; delete window.__rawNative;
        }
        if (editTextOverlay.classList.contains('visible')) editTextCancelBtn.click();
        for (const type of ['contextmenu','click','beforeinput','input','compositionstart','compositionend']) {
          document.removeEventListener(type, window.__editTextNativeListener, true);
        }
        delete window.__editTextNativeListener; delete window.__editTextNativeEvents;
        return true;
      })()`);
      if (await exec(`isEditMode`)) {
        await nativeClick("#exitEditBtn");
        if (await exec(`document.getElementById('appMessageDialog')?.open`)) {
          await nativeClick('#appMessageDialog [data-dialog-choice="proceed"]');
        }
        await waitFor(exec, "disposable Edit Text editor cleanup",
          `!isEditMode && !hasUnsavedChanges && ${RENDER_SETTLED}`);
      }
      if (tabId) await exec(`window.CustomTabs.closeTab(${JSON.stringify(tabId)})`);
      check("Edit Text native cleanup discards the disposable editor and leaves disk bytes untouched",
        fs.readFileSync(fixture, "utf8") === source &&
          await exec(`!isEditMode && !editTextOverlay.classList.contains('visible') &&
            !window.CustomTabs.getTabs().some(t => t.id === ${JSON.stringify(tabId)})`), fixture);
      const alive = await proveSentinelAlive(win, sentinel);
      check("Edit Text native error sentinel proves both console and DOM channels are live",
        alive.console === true && alive.dom === true, JSON.stringify(alive));
      const report = await sentinel.stop();
      check("Edit Text native scenarios and cleanup introduce no renderer errors or sentinel stalls",
        report.hits.length === 0 && report.stalls.length === 0, JSON.stringify(report));
      observations.push({
        label: "sentinel-and-cleanup", alive, report,
        legacyIpcRenderer: await exec(`typeof ipcRenderer`),
      });
      fs.writeFileSync(path.join(evidence, "observations.json"), JSON.stringify(observations, null, 2) + "\n");
      sentinel = startErrorSentinel(win, { label: "patch" });
    }
  }

  // ---------------------------------------------------------------------
  // View-mode editing: the context menu is gated, and notes persist.
  //
  // The reader could reach a dozen editing actions from the viewer's own
  // context menu while in view mode, and NONE of them could reach the disk:
  // saveMarkdownFile() is only bound to a button inside the hidden editor
  // panel and to a Ctrl+S gated on isEditMode. Every one of those edits was
  // therefore discarded by the next reload, with no warning and no indicator.
  //
  // The decision (user's) was to split the surface rather than wire a
  // view-mode Save to all of it: notes stay, and auto-save; everything else
  // becomes edit-mode only, where the viewer is still on screen in split
  // view so no capability is actually lost.
  //
  // These assertions are on OBSERVED VISIBILITY and on DISK BYTES, never on
  // the isEditMode flag or on the gating function's own return value.
  //
  // A REAL file is opened first and left open for both blocks. That is not
  // scene-setting: several of these menu items are additionally gated on
  // `currentFilePath`, so probing them with no file open reports them hidden
  // for a reason that has nothing to do with the mode and would have made the
  // gating assertions agree with a broken implementation.
  // ---------------------------------------------------------------------
  const notePath = path.join(dir, "notes-autosave.md");
  {
    fs.writeFileSync(notePath, "# Notes\n\npick me up\n", "utf8");
  }

  const openNoteFileForReal = async () => {
    await admitTestDocument(win, notePath, fs.readFileSync(notePath, "utf8"));
    await waitFor(
      exec,
      "the file to open for real",
      `currentFilePath === ${JSON.stringify(notePath)} && originalMarkdown.indexOf('pick me up') !== -1`,
    );
    await waitFor(exec, "the opened document to settle", RENDER_SETTLED);
  };

  // Reading a file while the main process is truncating it for a rewrite
  // returns "" - which is not an assertion failure, it is a torn read. Poll
  // for a settled state rather than sampling once.
  const readWhenSettled = async (predicate) => {
    const started = Date.now();
    let text = "";
    while (Date.now() - started < 15000) {
      try {
        text = fs.readFileSync(notePath, "utf8");
      } catch (e) {
        text = "";
      }
      if (text.length > 0 && predicate(text)) return text;
      await sleep(100);
    }
    return text;
  };

  await openNoteFileForReal();

  {
    const menuState = await exec(`
      (async () => {
        const ids = ['ctxBold','ctxItalic','ctxCode','ctxList','ctxRemoveFormat',
                     'ctxEditText','ctxInsertImage','ctxDeleteImage',
                     'ctxInsertMermaid','ctxEditMermaid','ctxDeleteMermaid',
                     'ctxInsertTable','ctxEditTable','ctxDeleteTable',
                     'ctxCopy','ctxCopyPlain','ctxAddNote','ctxEditNote',
                     'ctxDeleteNote','ctxFindNote','ctxSelectAll'];

        const shown = () => {
          const o = {};
          ids.forEach(id => {
            const el = document.getElementById(id);
            o[id] = !!(el && el.offsetParent !== null);
          });
          return o;
        };

        // Separator hygiene, read off the LIVE menu rather than the markup:
        // no leading separator, no two visible in a row, none trailing.
        const separators = () => {
          const kids = Array.from(contextMenu.children);
          const seq = kids
            .filter(el => el.offsetParent !== null || el.classList.contains('context-menu-separator'))
            .filter(el => getComputedStyle(el).display !== 'none')
            .map(el => el.classList.contains('context-menu-separator') ? 'sep' : 'item');
          let bad = 0;
          if (seq[0] === 'sep') bad++;
          if (seq[seq.length - 1] === 'sep') bad++;
          for (let i = 1; i < seq.length; i++) if (seq[i] === 'sep' && seq[i - 1] === 'sep') bad++;
          return { bad, seq: seq.join(',') };
        };

        // A real right-click on a real element, so the click-target branches
        // run for real and the gating pass has something to override.
        const rightClick = (el) => {
          const r = el.getBoundingClientRect();
          el.dispatchEvent(new MouseEvent('contextmenu', {
            bubbles: true, cancelable: true,
            clientX: Math.round(r.left + r.width / 2),
            clientY: Math.round(r.top + Math.min(8, r.height / 2)),
          }));
        };

        const src = '# Doc\\n\\npick me up\\n\\n| a | b |\\n| - | - |\\n| 1 | 2 |\\n';
        const savedSource = originalMarkdown;
        originalMarkdown = src;
        isEditMode = false;
        await renderMarkdown(src);

        const para = Array.from(viewer.querySelectorAll('p'))
          .find(p => p.textContent.includes('pick me up'));
        const cell = viewer.querySelector('table td');
        if (!para || !cell) return { err: 'sample document did not render', para: !!para, cell: !!cell };

        // A selection, so the formatting items are not merely disabled for
        // want of one - that would make the gating assertion vacuous.
        const select = (el) => {
          const r = document.createRange();
          r.selectNodeContents(el);
          const s = window.getSelection();
          s.removeAllRanges();
          s.addRange(r);
        };

        select(para);
        rightClick(para);
        const viewPara = shown();
        const viewSeps = separators();

        rightClick(cell);
        const viewCell = shown();

        isEditMode = true;
        select(para);
        rightClick(para);
        const editPara = shown();

        rightClick(cell);
        const editCell = shown();

        isEditMode = false;
        hideContextMenu();
        window.getSelection().removeAllRanges();

        // Put the real document back. Leaving the store on this sample while
        // currentFilePath still points at the opened file is exactly the kind
        // of desync that later auto-saves the wrong bytes over a real file -
        // which is what happened the first time this ran.
        originalMarkdown = savedSource;
        await renderMarkdown(savedSource);

        return { viewPara, viewCell, editPara, editCell, viewSeps };
      })()
    `);

    check(
      "the view-mode context-menu probe rendered its sample document",
      !menuState.err,
      JSON.stringify(menuState),
    );

    const EDIT_ONLY = ['ctxBold','ctxItalic','ctxCode','ctxList','ctxRemoveFormat',
                       'ctxEditText','ctxInsertImage','ctxInsertMermaid','ctxInsertTable'];

    check(
      "no document-editing item is offered in view mode",
      EDIT_ONLY.every(id => menuState.viewPara[id] === false),
      JSON.stringify(menuState.viewPara),
    );

    check(
      "table edit and delete are not offered on a table in view mode",
      menuState.viewCell.ctxEditTable === false && menuState.viewCell.ctxDeleteTable === false,
      JSON.stringify(menuState.viewCell),
    );

    // Notes are the deliberate exception. If this fails the gating has taken
    // the one feature it was supposed to keep.
    check(
      "notes stay reachable in view mode",
      menuState.viewPara.ctxAddNote === true && menuState.viewPara.ctxFindNote === true,
      JSON.stringify(menuState.viewPara),
    );

    check(
      "the read-only items are untouched in view mode",
      menuState.viewPara.ctxCopy === true && menuState.viewPara.ctxCopyPlain === true
        && menuState.viewPara.ctxSelectAll === true,
      JSON.stringify(menuState.viewPara),
    );

    // THE REVERSIBILITY ASSERTION, and it is not hypothetical: the first
    // version of this gating only ever SET display:none, so the formatting
    // items - which no other code gives a display to - stayed hidden forever
    // once view mode had hidden them once. Entering edit mode has to bring
    // them back.
    check(
      "entering edit mode restores every editing item the gating hid",
      EDIT_ONLY.every(id => menuState.editPara[id] === true),
      JSON.stringify(menuState.editPara),
    );

    check(
      "table edit and delete come back on a table in edit mode",
      menuState.editCell.ctxEditTable === true && menuState.editCell.ctxDeleteTable === true,
      JSON.stringify(menuState.editCell),
    );

    // The other half of the target-decided rule: gating must not RESTORE an
    // item whose click target does not justify it.
    check(
      "edit mode offers generic table edit but hides table deletion on a paragraph",
      menuState.editPara.ctxEditTable === true && menuState.editPara.ctxDeleteTable === false,
      JSON.stringify(menuState.editPara),
    );

    check(
      "hiding a run of items leaves no stray separator behind",
      menuState.viewSeps && menuState.viewSeps.bad === 0,
      JSON.stringify(menuState.viewSeps),
    );
  }

  // ---------------------------------------------------------------------
  // Notes auto-save in view mode - measured on DISK, through the real file.
  //
  // The oracle is deliberately the file itself, read by the harness process
  // rather than by the renderer: the renderer's own idea of what it saved is
  // exactly the thing that was wrong before, so asking it would prove nothing.
  // ---------------------------------------------------------------------
  {
    await waitFor(exec, "the restored document to settle", RENDER_SETTLED);
    await exec(`isEditMode = false; null`);

    // Drive the real dialog: select the rendered text, open Add Note, type,
    // click Save. No product function is called directly.
    const addNoteInViewMode = async (title, body) => exec(`
      (async () => {
        const para = Array.from(viewer.querySelectorAll('p'))
          .find(p => p.textContent.includes('pick me up'));
        if (!para) return 'paragraph missing';
        savedSelection = 'pick me up';
        savedSelectionOccurrence = 0;
        rightClickTarget = para;
        openNoteDialog();
        noteTitleInput.value = ${JSON.stringify(title)};
        noteContentInput.value = ${JSON.stringify(body)};
        noteSaveBtn.click();
        return 'ok';
      })()
    `);

    const diskHas = (needle) => readWhenSettled((t) => t.includes(needle));

    // Vacuity guard: the note must not already be on disk, or "it is on disk
    // afterwards" measures nothing. Also proves the menu probe above put the
    // real document back rather than leaving its own sample in the store.
    const seeded = await readWhenSettled(() => true);
    check(
      "the note file starts without the note, holding the document that is open",
      seeded.indexOf("AUTOSAVED") === -1 && seeded.includes("# Notes"),
      JSON.stringify(seeded),
    );
    check(
      "the store and the file agree before the first note is added",
      (await exec(`originalMarkdown`)) === seeded,
      JSON.stringify({ store: await exec(`originalMarkdown`), disk: seeded }),
    );

    const added = await addNoteInViewMode("AUTOSAVED", "added in view mode");
    check("the Add Note dialog reached its Save button", added === "ok", String(added));

    const afterAdd = await diskHas("AUTOSAVED");
    check(
      "a note added in view mode is written to disk without any save action",
      afterAdd.includes("AUTOSAVED") && afterAdd.includes('class="noted-text"'),
      JSON.stringify(afterAdd),
    );

    // A write that leaves the document looking dirty is only half a fix - the
    // next Exit or refresh would still warn about changes that are on disk.
    const cleanAfterAdd = await waitFor(
      exec,
      "the unsaved indicator to clear after the auto-save",
      `(hasUnsavedChanges === false && unsavedIndicator.style.display === 'none') ? 'clean' : false`,
      15000,
    ).catch((e) => String(e && e.message));
    check(
      "the document is not left looking unsaved after a note auto-save",
      cleanAfterAdd === "clean",
      String(cleanAfterAdd),
    );

    // The user's ORIGINAL complaint in a new disguise: the tab layer caches
    // per-tab content, so a write that does not reach that cache reverts on
    // the next tab switch. custom-tabs re-reads from disk on save success,
    // which only happens because the note now goes through saveMarkdownFile().
    const tabCache = await exec(`
      (() => {
        if (!window.CustomTabs || !CustomTabs.getTabs) return 'no tab layer';
        const t = CustomTabs.getTabs().find(t => t.filePath === ${JSON.stringify(notePath)});
        if (!t) return 'tab not found';
        return {
          cached: (t.content || '').includes('AUTOSAVED'),
          // originalContent is the on-disk baseline the tab layer diffs against
          // to decide dirtiness. If content carries the note but originalContent
          // does not, the tab is permanently and wrongly dirty and the next
          // switch offers to discard a note that IS on disk.
          baseline: (t.originalContent || '').includes('AUTOSAVED'),
          dirty: !!t.hasUnsavedChanges,
        };
      })()
    `);
    check(
      "the tab cache holds the auto-saved note, so a tab switch cannot revert it",
      tabCache === 'no tab layer' || tabCache === 'tab not found'
        ? false
        : (tabCache.cached === true && tabCache.baseline === true && tabCache.dirty === false),
      JSON.stringify(tabCache),
    );

    // Edit an existing note. This path hand-rolls its own store update and
    // never went through commitViewModeEdit(), so it needed wiring separately.
    const edited = await exec(`
      (async () => {
        const noteEl = viewer.querySelector('.noted-text');
        if (!noteEl) return 'note element missing';
        rightClickTarget = noteEl;
        openNoteDialogForEdit(noteEl);
        noteTitleInput.value = 'REEDITED';
        noteContentInput.value = 'changed in view mode';
        noteSaveBtn.click();
        return 'ok';
      })()
    `);
    check("the Edit Note dialog reached its Save button", edited === "ok", String(edited));

    const afterEdit = await diskHas("REEDITED");
    check(
      "editing a note in view mode is written to disk",
      afterEdit.includes("REEDITED") && !afterEdit.includes("AUTOSAVED"),
      JSON.stringify(afterEdit),
    );

    // Delete it again, through the real context-menu handler.
    const deleted = await exec(`
      (async () => {
        const noteEl = viewer.querySelector('.noted-text');
        if (!noteEl) return 'note element missing';
        rightClickTarget = noteEl;
        ctxDeleteNote.click();
        return 'ok';
      })()
    `);
    check("the Delete Note handler ran", deleted === "ok", String(deleted));

    const afterDelete = await readWhenSettled((t) => !t.includes("REEDITED"));
    check(
      "deleting a note in view mode is written to disk",
      !afterDelete.includes("REEDITED") && afterDelete.includes("pick me up"),
      JSON.stringify(afterDelete),
    );

    // THE NON-REGRESSION. Edit mode keeps explicit-save semantics: a note
    // added there must NOT reach the disk on its own, or the auto-save has
    // quietly turned the whole editor into an autosaving one.
    //
    // The edit-mode branch of Add Note reads the TEXTAREA's own selection, not
    // `savedSelection` - the two halves of this feature take their input from
    // different places - so the selection has to be made there for this leg to
    // exercise anything.
    const beforeEditMode = await readWhenSettled(() => true);
    const editModeAdd = await exec(`
      (async () => {
        isEditMode = true;
        markdownEditor.value = originalMarkdown;
        const at = markdownEditor.value.indexOf('pick me up');
        if (at === -1) return 'anchor text missing from the editor';
        markdownEditor.focus();
        markdownEditor.selectionStart = at;
        markdownEditor.selectionEnd = at + 'pick me up'.length;
        savedSelection = 'pick me up';
        savedSelectionOccurrence = 0;
        rightClickTarget = null;
        openNoteDialog();
        noteTitleInput.value = 'EDITMODEONLY';
        noteContentInput.value = 'must not auto-save';
        noteSaveBtn.click();
        return 'ok';
      })()
    `);
    check("the edit-mode Add Note dialog reached its Save button", editModeAdd === "ok", String(editModeAdd));

    await sleep(1500);
    const afterEditMode = fs.readFileSync(notePath, "utf8");
    check(
      "a note added in edit mode is NOT auto-saved",
      !afterEditMode.includes("EDITMODEONLY") && afterEditMode === beforeEditMode,
      JSON.stringify(afterEditMode),
    );
    // ...and it really was added, so the assertion above is about the WRITE
    // and not about the note having failed to happen at all.
    check(
      "the edit-mode note really was added, in memory",
      (await exec(`markdownEditor.value.includes('EDITMODEONLY')`)) === true,
      await exec(`markdownEditor.value`),
    );
    // The dirty state has to survive too: an unsaved edit-mode note that
    // reports itself clean would be lost by the next exit without a warning.
    check(
      "an unsaved edit-mode note leaves the document marked dirty",
      (await exec(`hasUnsavedChanges === true && unsavedIndicator.style.display === 'inline'`)) === true,
      await exec(`JSON.stringify({dirty: hasUnsavedChanges, indicator: unsavedIndicator.style.display})`),
    );

    // The assertion above passes STRUCTURALLY - the edit-mode branch of Add
    // Note simply has no auto-save call in it - so on its own it says nothing
    // about the mode guard inside autoSaveViewModeNote(). That guard is the
    // function's CONTRACT, and it is what protects the explicit-save behaviour
    // if a future note path is wired up without noticing the distinction, so
    // it is worth pinning directly rather than deleting as unreachable.
    // Measured on disk, with a document that is genuinely dirty, so a write
    // would be both possible and visible.
    const guardDisk = await readWhenSettled(() => true);
    // Captured BEFORE the call. Reading it afterwards measures the aftermath,
    // not the precondition: with the guard removed the write succeeds, the
    // reply clears the dirty flag, and the vacuity guard destroys itself.
    const guardPrecondition = await exec(
      `JSON.stringify({dirty: hasUnsavedChanges, diverged: markdownEditor.value !== originalMarkdown})`,
    );
    const guardReturn = await exec(`autoSaveViewModeNote()`);
    await sleep(1200);
    check(
      "the guarded document really did have unsaved content to write",
      JSON.parse(guardPrecondition).dirty === true || JSON.parse(guardPrecondition).diverged === true,
      guardPrecondition,
    );
    check(
      "autoSaveViewModeNote() refuses to write while edit mode is on",
      guardReturn === false,
      `returned ${JSON.stringify(guardReturn)} with isEditMode=${await exec(`isEditMode`)}`,
    );
    check(
      "nothing reached the disk when the edit-mode guard refused",
      (await readWhenSettled(() => true)) === guardDisk,
      JSON.stringify({ before: guardDisk, after: await readWhenSettled(() => true) }),
    );

    await exec(`
      isEditMode = false;
      hasUnsavedChanges = false;
      updateUnsavedIndicator();
      markdownEditor.value = originalMarkdown;
      null
    `);
  }

  // The four note branches the first pass wired but never drove, plus the two
  // mutation paths that the context-menu gate does not cover. Every one of
  // these was raised by an independent reviewer against the first version of
  // this change: three of the seven auto-save call sites had no probe reaching
  // them at all, so removing the write from any of them left the suite green.
  {
    // The wait must reach the DOM, not just the store. renderMarkdown() is
    // async and originalMarkdown is assigned BEFORE it completes, so a
    // predicate that only reads the store is satisfied while the viewer still
    // holds the PREVIOUS document. Standalone the render won that race and the
    // block passed; under full-chain load it lost, and querySelector('img')
    // came back null - a test failure that names an image but is really about
    // ordering. Every body here opens with a distinct `# Heading`, and the
    // whole document is painted in one pass, so the heading landing in the
    // viewer is a sound proxy for "this document has rendered".
    const openFresh = async (file, body) => {
      const p = path.join(dir, file);
      const heading = /^#\s+(.+)$/m.exec(body)[1];
      fs.writeFileSync(p, body, "utf8");
      await exec(`window.__patchOpenConsent = confirmUnsavedAction;
        confirmUnsavedAction = async () => ({ approved: true, isCurrent: CustomTabs.captureDialogContext() }); null`);
      try {
        await admitTestDocument(win, p, body);
      } finally {
        await exec(`confirmUnsavedAction = window.__patchOpenConsent; delete window.__patchOpenConsent; null`);
      }
      await waitFor(
        exec,
        `${file} to become the open AND RENDERED document`,
        `(currentFilePath === ${JSON.stringify(p)} && originalMarkdown === ${JSON.stringify(body)}
          && !!window.CustomTabs?.getActiveDocumentIdentity(${JSON.stringify(p)}, saveRequestSession)
          && viewer.querySelector('h1')
          && viewer.querySelector('h1').textContent.trim() === ${JSON.stringify(heading)}) ? 'ok' : false`,
        20000,
      );
      return p;
    };
    // Torn reads are real: main.js truncates before it rewrites, so a poll that
    // lands mid-write returns "".
    const settle = async (p, predicate) => {
      const deadline = Date.now() + 15000;
      let text = "";
      while (Date.now() < deadline) {
        try {
          text = fs.readFileSync(p, "utf8");
        } catch { text = ""; }
        if (text.length > 0 && predicate(text)) return text;
        await sleep(120);
      }
      return text;
    };

    // A src that 404s paints a broken-image icon, which the error sentinel
    // fails the run for - quite rightly. Copying a real PNG in means the note
    // is attached to an image that actually painted, which is the stronger
    // measurement anyway.
    const realPng = path.join(__dirname, "..", "assets", "app-icon.png");
    for (const name of ["pic.png", "raw.png"]) {
      try {
        fs.copyFileSync(realPng, path.join(dir, name));
      } catch {
        // 1x1 transparent PNG, so the probe still has something that loads.
        fs.writeFileSync(
          path.join(dir, name),
          Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
            "base64",
          ),
        );
      }
    }

    // ---- 1. A note on a MARKDOWN image ----
    const imgPath = await openFresh("note-on-image.md", "# Img\n\n![pic](pic.png)\n");
    const imgAdd = await exec(`
      (async () => {
        const img = viewer.querySelector('img');
        if (!img) return 'no img element';
        savedSelection = null;
        rightClickTarget = img;
        editingNoteElement = null;
        openNoteDialog();
        noteTitleInput.value = 'IMGNOTE';
        noteContentInput.value = 'note on a markdown image';
        noteSaveBtn.click();
        return 'ok';
      })()
    `);
    check("the Add Note dialog ran against a markdown image", imgAdd === "ok", String(imgAdd));
    const imgDisk = await settle(imgPath, (t) => t.includes("IMGNOTE"));
    check(
      "a note on a markdown image is written to disk in view mode",
      imgDisk.includes("IMGNOTE") && imgDisk.includes("noted-image") && !imgDisk.includes("![pic]"),
      JSON.stringify(imgDisk),
    );

    // ---- 2. A note on a RAW <img>, which is a different branch: the markdown
    // image lookup misses and a regex fallback does the replacement. ----
    const rawPath = await openFresh("note-on-rawimg.md", '# Raw\n\n<img src="raw.png" alt="r">\n');
    const rawAdd = await exec(`
      (async () => {
        const img = viewer.querySelector('img');
        if (!img) return 'no img element';
        savedSelection = null;
        rightClickTarget = img;
        editingNoteElement = null;
        openNoteDialog();
        noteTitleInput.value = 'RAWNOTE';
        noteContentInput.value = 'note on a raw img tag';
        noteSaveBtn.click();
        return 'ok';
      })()
    `);
    check("the Add Note dialog ran against a raw <img>", rawAdd === "ok", String(rawAdd));
    const rawDisk = await settle(rawPath, (t) => t.includes("RAWNOTE"));
    check(
      "a note on a raw <img> is written to disk in view mode",
      rawDisk.includes("RAWNOTE") && rawDisk.includes("noted-image"),
      JSON.stringify(rawDisk),
    );

    // ---- 3. A LABEL BADGE, the no-selection branch ----
    const labelPath = await openFresh("note-label.md", "# Label\n\nplain body\n");
    const labelAdd = await exec(`
      (async () => {
        savedSelection = null;
        rightClickTarget = viewer.querySelector('p');
        editingNoteElement = null;
        rightClickLabelPos = { left: 40, top: 60 };
        openNoteDialog();
        noteTitleInput.value = 'BADGETITLE';
        noteContentInput.value = 'badge body';
        noteLabelInput.value = 'BADGE';
        noteSaveBtn.click();
        return 'ok';
      })()
    `);
    check("the Add Note dialog ran with no selection", labelAdd === "ok", String(labelAdd));
    const labelDisk = await settle(labelPath, (t) => t.includes("BADGE"));
    check(
      "a label badge added in view mode is written to disk",
      labelDisk.includes("note-label") && labelDisk.includes("BADGE"),
      JSON.stringify(labelDisk),
    );

    // ---- 4. Delete through the NOTES PANEL, which is a separate hand-rolled
    // implementation from the viewer's own Delete Note. ----
    const panelDeleted = await exec(`
      (async () => {
        const el = viewer.querySelector('.note-label');
        if (!el) return 'no note element';
        const nid = el.getAttribute('data-note-id');
        if (!nid) return 'note has no id';
        notesPanelContextNoteId = nid;
        ctxNotesPanelDelete.click();
        return 'ok';
      })()
    `);
    check("the notes-panel Delete handler ran", panelDeleted === "ok", String(panelDeleted));
    const panelDisk = await settle(labelPath, (t) => !t.includes("BADGE"));
    check(
      "deleting a note from the NOTES PANEL is written to disk in view mode",
      !panelDisk.includes("BADGE") && panelDisk.includes("plain body"),
      JSON.stringify(panelDisk),
    );

    // ---- 5. Undo/redo is edit-mode only ----
    // Both reviewers found this independently. In view mode historyUndo()
    // reassigned originalMarkdown without marking the document dirty, so the
    // store silently diverged from the file - and once notes auto-save, the
    // NEXT note writes that reverted document out, destroying every note saved
    // before it. Measured on the store AND on disk, after a real keystroke.
    const undoPath = await openFresh("note-undo.md", "# Undo\n\nundo body\n");
    await exec(`
      (async () => {
        savedSelection = 'undo body';
        savedSelectionOccurrence = 0;
        rightClickTarget = viewer.querySelector('p');
        editingNoteElement = null;
        openNoteDialog();
        noteTitleInput.value = 'KEEPME';
        noteContentInput.value = 'must survive undo';
        noteSaveBtn.click();
        return 'ok';
      })()
    `);
    const undoSeeded = await settle(undoPath, (t) => t.includes("KEEPME"));
    check(
      "a note exists on disk before the undo keystroke, so the probe can measure a loss",
      undoSeeded.includes("KEEPME"),
      JSON.stringify(undoSeeded),
    );
    const storeBeforeUndo = await exec(`originalMarkdown`);
    await exec(`
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
      null
    `);
    await sleep(600);
    check(
      "Ctrl+Z does not alter the document in view mode",
      (await exec(`originalMarkdown`)) === storeBeforeUndo,
      JSON.stringify({ before: storeBeforeUndo, after: await exec(`originalMarkdown`) }),
    );
    // Divergence is the actual defect, so the comparison has to be between the
    // file and the store AS IT IS NOW. Comparing the file to the PRE-undo
    // store cannot detect it: the file is unchanged either way, so that pair
    // matches precisely when the store has silently moved out from under it.
    const storeAfterUndo = await exec(`originalMarkdown`);
    check(
      "the store and the file still agree after a view-mode Ctrl+Z",
      (await settle(undoPath, () => true)) === storeAfterUndo,
      JSON.stringify({ disk: await settle(undoPath, () => true), store: storeAfterUndo }),
    );
    // Exact-source Undo requires the admitted Split editor, not just its flag.
    await verifyNotesEditorUndo(win, exec, undoPath, storeBeforeUndo);

    // ---- 6. A FAILED auto-save must not leave the note quietly discardable ----
    // View mode has no retry: Ctrl+S is edit-mode only and the Save button
    // lives in the editor panel. So a failed write has to keep the document
    // dirty AND carry that dirty state into edit mode, which is where the
    // retry lives. alert/confirm are stubbed because a real modal here would
    // hang the harness forever.
    const failPath = await openFresh("note-failsave.md", "# Fail\n\nfail body\n");
    const failedOpen = holdSaveOpens(failPath, true);
    await exec(`window.__patchRealAlert = showMessageDialog; window.__patchFaultMessages = []; null`);
    await sentinel.mute("view-mode auto-save failure recovery: EISDIR is provoked on purpose");
    let failState;
    try {
      const started = await exec(`
        (() => {
          showMessageDialog = (title, message) => { window.__patchFaultMessages.push(String(message)); };
          return commitViewModeNote(originalMarkdown + '\\nLOST NOTE\\n', 0);
        })()
      `);
      await waitFor(() => failedOpen.observed(), "the failed save to reach the disk open", "");
      failedOpen.releaseNext();
      await waitFor(exec, "the failed save result to settle", `!hasPendingSaveFor(${JSON.stringify(failPath)})`);
      await waitFor(exec, "the expected failure message to reach its actual nonmodal seam",
        `window.__patchFaultMessages.length > 0`);
      const afterFail = await exec(`({
        failed: saveFailedFor(currentFilePath),
        dirty: hasUnsavedChanges,
        guarded: hasUnsavedWork(),
        note: originalMarkdown.includes('LOST NOTE'),
      })`);
      await exec(`(isEditMode ? exitEditBtn : toggleEditBtn).click(); null`);
      await waitFor(exec, "entering edit mode after the failed save", `isEditMode`);
      const afterEnterEdit = await exec(`({ dirty: hasUnsavedChanges, mode: isEditMode })`);
      failState = {
        afterFail: { ...afterFail, wrote: started, diskUnchanged: fs.readFileSync(failPath, "utf8") === "# Fail\n\nfail body\n" },
        afterEnterEdit,
      };
    } finally {
      failedOpen.restore();
      await exec(`showMessageDialog = window.__patchRealAlert; delete window.__patchRealAlert; null`);
    }
    // The mute is asserted to have caught the failure it was opened for: a
    // mute that suppresses nothing is a mute that has stopped describing the
    // test, and would quietly hide a real regression later.
    const failMute = sentinel.currentMute();
    await sentinel.unmute();
    check(
      "the provoked save failure really did reach the console, so the mute is not hiding a silent no-op",
      failedOpen.observed() === 1 && !!failMute &&
        (failMute.suppressed || []).some((s) => String(s.detail || "").includes("EISDIR")),
      JSON.stringify(failMute && failMute.suppressed),
    );
    check(
      "a failed view-mode auto-save records the failure and keeps the document dirty",
      failState && failState.afterFail && failState.afterFail.wrote === true
        && failState.afterFail.failed === true && failState.afterFail.dirty === true
        && failState.afterFail.note === true && failState.afterFail.diskUnchanged === true,
      JSON.stringify(failState),
    );
    check(
      "a failed view-mode auto-save arms the reload/open guards",
      failState && failState.afterFail && failState.afterFail.guarded === true,
      JSON.stringify(failState && failState.afterFail),
    );
    check(
      "entering edit mode after a failed auto-save preserves the unsaved state, so the note can be retried",
      failState && failState.afterEnterEdit && failState.afterEnterEdit.dirty === true
        && failState.afterEnterEdit.mode === true,
      JSON.stringify(failState && failState.afterEnterEdit),
    );
    await exec(`saveMarkdownFile(); null`);
    await waitFor(exec, "failed note retry to settle", `!hasPendingSaveFor(${JSON.stringify(failPath)}) && !saveFailedFor(${JSON.stringify(failPath)})`);
    check(
      "retrying the failed note from edit mode writes it to disk",
      fs.readFileSync(failPath, "utf8").includes("LOST NOTE"),
      fs.readFileSync(failPath, "utf8"),
    );
    await exec(`(isEditMode ? exitEditBtn : toggleEditBtn).click(); null`);
    await waitFor(exec, "returning to view mode after failed note retry", `!isEditMode`);

    // ---- 7. A store that moves while a write is in flight ----
    // In view mode originalMarkdown IS the document, and a second note can be
    // confirmed before the first note's reply arrives. Adopting the in-flight
    // payload then drops the newer note from the store while its own write
    // still lands on disk, so store and file describe different documents and
    // the next note writes the stale one back out.
    //
    const movingPath = await openFresh("note-moving.md", "# Moving\n\nbody\n");
    const heldWrites = holdSaveOpens(movingPath);
    let inFlight;
    try {
      const started = await exec(`
        (() => ({
          first: commitViewModeNote(originalMarkdown + '\\nFIRST NOTE\\n', 0),
          second: commitViewModeNote(originalMarkdown + '\\nSECOND NOTE\\n', 0),
        }))()
      `);
      await waitFor(exec, "both note saves to be pending", `pendingSaves.size === 2`);
      await waitFor(() => heldWrites.observed(), "the first save to reach disk open", "");
      heldWrites.releaseNext();
      await waitFor(exec, "the older save reply while the newer save is pending",
        `pendingSaves.size === 1 && originalMarkdown.includes('SECOND NOTE')`);
      inFlight = await exec(`({
        kept: originalMarkdown.includes('FIRST NOTE') && originalMarkdown.includes('SECOND NOTE'),
        dirtyWhileNewerPending: hasUnsavedChanges,
      })`);
      inFlight.started = started.first && started.second;
      inFlight.firstOnDisk = fs.readFileSync(movingPath, "utf8").includes("FIRST NOTE");
      await waitFor(() => heldWrites.observed() === 2, "the second save to reach disk open", "");
      heldWrites.releaseNext();
      await waitFor(exec, "the newer save to settle", `pendingSaves.size === 0 && !hasUnsavedChanges`);
      inFlight.secondOnDisk = fs.readFileSync(movingPath, "utf8").includes("SECOND NOTE");
    } finally {
      heldWrites.restore();
    }
    check(
      "a save reply does not overwrite a view-mode store that moved while the write was in flight",
      inFlight && inFlight.started === true && inFlight.kept === true && inFlight.firstOnDisk === true,
      JSON.stringify(inFlight),
    );
    // Not keeping the store is only half of it: the document is now genuinely
    // unsaved (the newer note has no write of its own yet), so the flag has to
    // say so or the next reload discards it without a prompt.
    check(
      "a store that moved mid-write is left marked unsaved, not clean",
      inFlight && inFlight.dirtyWhileNewerPending === true && inFlight.secondOnDisk === true,
      JSON.stringify(inFlight),
    );

    // ---- 8. A local view-mode edit after one authorized save request ----
    // The preceding two-save test proves ordering: the older reply must not
    // adopt over the newer pending request. That deliberately makes its first
    // reply stale, though, so it cannot enter applyRendererSaveResultDecision's
    // authorized view-mode mismatch branch. Move this store through the normal
    // view-edit and tab-switch paths instead: exactly one save remains latest,
    // its first bytes reach disk, and the later local content must remain dirty.
    const singleSaveControlPath = await openFresh(
      "note-single-moving-control.md",
      "# Single moving control\n\nbody\n",
    );
    const singleSavePath = await openFresh(
      "note-single-moving.md",
      "# Single moving\n\nbody\n",
    );
    const heldSingleSave = holdSaveOpens(singleSavePath);
    let singleSave;
    try {
      const started = await exec(`
        commitViewModeNote(originalMarkdown + '\\nFIRST SINGLE NOTE\\n', 0)
      `);
      await waitFor(
        exec,
        "the controlled save to be the only pending request",
        `pendingSaves.size === 1 && hasPendingSaveFor(${JSON.stringify(singleSavePath)})`,
      );
      await waitFor(
        () => heldSingleSave.observed() === 1,
        "the controlled save to reach disk open",
        "",
      );
      const moved = await exec(`
        (async () => {
          const expectedPath = ${JSON.stringify(singleSavePath)};
          const controlPath = ${JSON.stringify(singleSaveControlPath)};
          const before = CustomTabs.getActiveTab();
          const localEdit = commitViewModeEdit(
            originalMarkdown + '\\nSECOND LOCAL NOTE\\n',
            contentWrapper.scrollTop,
          );
          const movedStore =
            localEdit === true &&
            originalMarkdown.includes('FIRST SINGLE NOTE') &&
            originalMarkdown.includes('SECOND LOCAL NOTE') &&
            hasUnsavedChanges === true;
          const control = CustomTabs.findTabByPath(controlPath);
          await CustomTabs.switchToTab(control.id);
          const activeAfterControl = CustomTabs.getActiveTab();
          const physicalTab = CustomTabs.findTabByPath(expectedPath);
          const movedTab =
            !!activeAfterControl &&
            activeAfterControl.id === control.id &&
            activeAfterControl.filePath === controlPath &&
            !!physicalTab &&
            physicalTab.content.includes('FIRST SINGLE NOTE') &&
            physicalTab.content.includes('SECOND LOCAL NOTE') &&
            physicalTab.hasUnsavedChanges === true;
          await CustomTabs.switchToTab(before.id);
          const activeAfterOwner = CustomTabs.getActiveTab();
          return {
            movedStore,
            movedTab,
            controlId: control.id,
            ownerId: before.id,
            control: activeAfterControl && {
              id: activeAfterControl.id,
              path: activeAfterControl.filePath,
            },
            owner: activeAfterOwner && {
              id: activeAfterOwner.id,
              path: activeAfterOwner.filePath,
            },
            pending: pendingSaves.size,
            secondPending: hasPendingSaveFor(expectedPath),
            content: originalMarkdown,
            dirty: hasUnsavedChanges,
          };
        })()
      `);
      singleSave = {
        started,
        pendingBeforeMove: heldSingleSave.observed() === 1,
        moved,
      };
      const realApply = await exec(`
        window.__patchRealApplyRendererSaveResultDecision =
          window.applyRendererSaveResultDecision;
        window.__patchLatestSingleSaveDecision = null;
        window.__patchLatestSingleSaveApplicationResult = null;
        window.applyRendererSaveResultDecision = function (decision) {
          const alreadyApplied =
            !!decision && appliedRendererSaveDecisions.has(decision);
          const result =
            window.__patchRealApplyRendererSaveResultDecision.apply(this, arguments);
          // A repeated delivery of the same immutable decision is intentionally
          // rejected. Preserve the first (and only mutating) application result.
          if (!alreadyApplied) {
            window.__patchLatestSingleSaveDecision = decision && {
              mayMutate: decision.mayMutate,
              settlementOnly: decision.settlementOnly,
              success: decision.success,
              sequence: decision.sequence,
              path: decision.path,
            };
            window.__patchLatestSingleSaveApplicationResult = result;
          }
          return result;
        };
        null
      `);
      heldSingleSave.releaseNext();
      await waitFor(
        exec,
        "the authorized single save result to settle",
        `pendingSaves.size === 0 && !hasPendingSaveFor(${JSON.stringify(singleSavePath)})`,
      );
      singleSave.after = await exec(`({
        decision: window.__patchLatestSingleSaveDecision,
        applied: window.__patchLatestSingleSaveApplicationResult,
        content: originalMarkdown,
        dirty: hasUnsavedChanges,
        tab: (() => {
          const tab = CustomTabs.findTabByPath(${JSON.stringify(singleSavePath)});
          return tab && { content: tab.content, dirty: tab.hasUnsavedChanges };
        })(),
      })`);
      singleSave.disk = fs.readFileSync(singleSavePath, "utf8");
    } finally {
      heldSingleSave.restore();
      await exec(`
        if (window.__patchRealApplyRendererSaveResultDecision) {
          window.applyRendererSaveResultDecision =
            window.__patchRealApplyRendererSaveResultDecision;
        }
        delete window.__patchRealApplyRendererSaveResultDecision;
        delete window.__patchLatestSingleSaveDecision;
        delete window.__patchLatestSingleSaveApplicationResult;
        null
      `);
    }
    check(
      "the controlled view-mode save is exactly one observed pending disk request",
      singleSave && singleSave.started === true &&
        singleSave.pendingBeforeMove === true &&
        singleSave.moved && singleSave.moved.pending === 1 &&
        singleSave.moved.secondPending === true,
      JSON.stringify(singleSave),
    );
    check(
      "a local view-mode mutation moves the store and physical tab without a second save",
      singleSave && singleSave.moved && singleSave.moved.movedStore === true &&
        singleSave.moved.movedTab === true &&
        singleSave.moved.control &&
        singleSave.moved.control.id ===
          singleSave.moved.controlId &&
        singleSave.moved.control.path === singleSaveControlPath &&
        singleSave.moved.owner &&
        singleSave.moved.owner.id === singleSave.moved.ownerId &&
        singleSave.moved.owner.path === singleSavePath &&
        singleSave.moved.dirty === true &&
        heldSingleSave.observed() === 1,
      JSON.stringify(singleSave),
    );
    check(
      "the held save result remains authorized and applies as the latest request",
      singleSave && singleSave.after && singleSave.after.decision &&
        singleSave.after.decision.mayMutate === true &&
        singleSave.after.decision.settlementOnly === false &&
        singleSave.after.decision.success === true &&
        singleSave.after.decision.path === singleSavePath &&
        singleSave.after.applied === true,
      JSON.stringify(singleSave && singleSave.after),
    );
    check(
      "an authorized latest save result keeps a locally moved view-mode store dirty",
      singleSave && singleSave.after &&
        singleSave.after.dirty === true &&
        singleSave.after.tab,
      JSON.stringify(singleSave),
    );
    check(
      "an authorized latest save result does not replace a newer local view-mode edit",
      singleSave && singleSave.after &&
        singleSave.disk.includes("FIRST SINGLE NOTE") &&
        !singleSave.disk.includes("SECOND LOCAL NOTE") &&
        singleSave.after.content.includes("FIRST SINGLE NOTE") &&
        singleSave.after.content.includes("SECOND LOCAL NOTE") &&
        singleSave.after.tab &&
        singleSave.after.tab.content.includes("SECOND LOCAL NOTE"),
      JSON.stringify(singleSave),
    );

    // ---- 9. A failed save is PER DOCUMENT, not a global flag ----
    // Both independent reviewers found this one. Documents are per-tab and
    // custom-tabs.js restores `hasUnsavedChanges` per tab, but it has no hook
    // for a renderer-global. A single boolean therefore fails in both
    // directions: a successful save on tab B disarms the guards protecting
    // tab A's unsaved note, and a failure on tab A makes clean tab B claim
    // unsaved changes it does not have.
    const tabAPath = await openFresh("fail-tab-a.md", "# A\n\nbody A\n");
    const heldA = holdSaveOpens(tabAPath, true);
    let crossTab;
    let tabBPath;
    try {
      const startedA = await exec(`commitViewModeNote(originalMarkdown + '\\nA UNSAVED NOTE\\n', 0)`);
      await waitFor(() => heldA.observed(), "tab A's save to reach disk open", "");
      tabBPath = await openFresh("fail-tab-b.md", "# B\n\nbody B\n");
      heldA.releaseNext();
      await waitFor(exec, "tab A's background save result to settle", `!hasPendingSaveFor(${JSON.stringify(tabAPath)})`);
      const bClean = await exec(`({
        dirty: hasUnsavedChanges, guarded: hasUnsavedWork(),
        on: currentFilePath === ${JSON.stringify(tabBPath)},
      })`);
      const startedB = await exec(`commitViewModeNote(originalMarkdown + '\\nB EDIT\\n', 0)`);
      await waitFor(exec, "tab B's save to settle", `!hasPendingSaveFor(${JSON.stringify(tabBPath)}) && !hasUnsavedChanges`);
      crossTab = {
        bClean,
        startedA,
        startedB,
        aDiskUnchanged: fs.readFileSync(tabAPath, "utf8") === "# A\n\nbody A\n",
        bOnDisk: fs.readFileSync(tabBPath, "utf8").includes("B EDIT"),
        afterBSaved: await exec(`({
          aStillFailed: saveFailedFor(${JSON.stringify(tabAPath)}),
          bFailed: saveFailedFor(${JSON.stringify(tabBPath)}),
          aTabDirty: CustomTabs.findTabByPath(${JSON.stringify(tabAPath)})?.hasUnsavedChanges,
        })`),
      };
    } finally {
      heldA.restore();
    }
    check(
      "the injected cross-tab failure reached an owned save without writing tab A",
      heldA.observed() === 1 && crossTab.startedA === true && crossTab.aDiskUnchanged === true,
      JSON.stringify(crossTab),
    );
    check(
      "a failure recorded for another document does not make the on-screen document look unsaved",
      crossTab && crossTab.bClean && crossTab.bClean.on === true
        && crossTab.bClean.dirty === false && crossTab.bClean.guarded === false,
      JSON.stringify(crossTab && crossTab.bClean),
    );
    check(
      "a successful save of one document does not clear another document's recorded failure",
      crossTab && crossTab.afterBSaved && crossTab.afterBSaved.aStillFailed === true
        && crossTab.afterBSaved.bFailed === false && crossTab.startedB === true && crossTab.bOnDisk === true,
      JSON.stringify(crossTab && crossTab.afterBSaved),
    );
    // And the failure must still be ARMED when the user comes back to A.
    const backOnA = await exec(`
      (async () => {
        const t = window.CustomTabs.findTabByPath(${JSON.stringify(tabAPath)});
        if (!t) return { found: false };
        const failedBefore = saveFailedFor(${JSON.stringify(tabAPath)});
        const tabDirtyBefore = t.hasUnsavedChanges;
        const onOtherTabBefore = currentFilePath === ${JSON.stringify(tabBPath)};
        const realBeginFileOpen = window.beginFileOpen;
        let lifecycle = null;
        try {
          window.beginFileOpen = function (...args) {
            const options = args.find((arg) =>
              arg && typeof arg === 'object' &&
              Object.prototype.hasOwnProperty.call(arg, 'clearFailedSave'));
            lifecycle = {
              clearFailedSaveIsFalse:
                !!options && options.clearFailedSave === false,
              clearFailedSaveType:
                options ? typeof options.clearFailedSave : 'missing',
              adoptsPathIdentity:
                !!options && options.adoptPathIdentity === true,
            };
            return realBeginFileOpen.apply(this, args);
          };
          await window.CustomTabs.switchToTab(t.id);
        } finally {
          window.beginFileOpen = realBeginFileOpen;
        }
        return {
          found: true, on: currentFilePath === ${JSON.stringify(tabAPath)},
          guarded: hasUnsavedWork(), note: originalMarkdown.includes('A UNSAVED NOTE'),
          failedBefore, failedAfter: saveFailedFor(${JSON.stringify(tabAPath)}),
          tabDirtyBefore, tabDirtyAfter: t.hasUnsavedChanges,
          rendererDirty: hasUnsavedChanges,
          onOtherTabBefore,
          lifecycleRan: lifecycle !== null,
          clearFailedSaveIsFalse: lifecycle && lifecycle.clearFailedSaveIsFalse,
          clearFailedSaveType: lifecycle && lifecycle.clearFailedSaveType,
          adoptsPathIdentity: lifecycle && lifecycle.adoptsPathIdentity,
        };
      })()
    `);
    check(
      "the tab being switched back to really was armed and dirty before the switch",
      backOnA && backOnA.found === true && backOnA.onOtherTabBefore === true &&
        backOnA.failedBefore === true && backOnA.tabDirtyBefore === true,
      JSON.stringify(backOnA),
    );
    check(
      "returning to the document whose save failed finds its reload guard still armed",
      backOnA && backOnA.found === true && backOnA.on === true &&
        backOnA.guarded === true && backOnA.note === true &&
        backOnA.failedAfter === true && backOnA.tabDirtyAfter === true &&
        backOnA.rendererDirty === true && backOnA.lifecycleRan === true &&
        backOnA.clearFailedSaveIsFalse === true &&
        backOnA.clearFailedSaveType === "boolean" &&
        backOnA.adoptsPathIdentity === false,
      JSON.stringify(backOnA),
    );
    await exec(`saveMarkdownFile(); null`);
    await waitFor(exec, "tab A's retry to settle", `!hasPendingSaveFor(${JSON.stringify(tabAPath)}) && !saveFailedFor(${JSON.stringify(tabAPath)})`);
    check(
      "retrying tab A writes its previously unsaved note",
      fs.readFileSync(tabAPath, "utf8").includes("A UNSAVED NOTE"),
      fs.readFileSync(tabAPath, "utf8"),
    );

    // ---- 9. A failure that arrives after the user has entered edit mode ----
    // Found by one reviewer only, and real: the failure branch used to ignore
    // any reply that landed while isEditMode was true. A view-mode note's write
    // can still be unanswered when the user enters edit mode (that is exactly
    // what the retry advice tells them to do), and which mode the user happens
    // to be in when the reply lands says nothing about whether the write
    // succeeded. Combined with entering edit mode zeroing the dirty flag, the
    // note ended up unsaved AND unmarked.
    // Same deliberate-failure treatment as the cross-tab probe above.
    const heldLate = holdSaveOpens(tabAPath, true);
    await exec(`window.__patchRealAlert = showMessageDialog; showMessageDialog = () => {}; null`);
    await sentinel.mute("late save failure: the reply is injected on purpose");
    let lateFail;
    try {
      await exec(`commitViewModeNote(originalMarkdown + '\\nLATE NOTE\\n', 0)`);
      await waitFor(() => heldLate.observed(), "the late save to reach disk open", "");
      await exec(`(isEditMode ? exitEditBtn : toggleEditBtn).click(); null`);
      await waitFor(exec, "entering edit mode with a save pending", `isEditMode`);
      const carried = await exec(`hasUnsavedChanges && markdownEditor.value.includes('LATE NOTE')`);
      heldLate.releaseNext();
      await waitFor(exec, "the late save result to settle", `!hasPendingSaveFor(${JSON.stringify(tabAPath)})`);
      lateFail = {
        carried,
        after: await exec(`({
          dirty: hasUnsavedChanges, recorded: saveFailedFor(currentFilePath),
          guarded: hasUnsavedWork(),
        })`),
        diskUnchanged: !fs.readFileSync(tabAPath, "utf8").includes("LATE NOTE"),
      };
    } finally {
      heldLate.restore();
      await exec(`showMessageDialog = window.__patchRealAlert; delete window.__patchRealAlert; null`);
    }
    const lateMute = sentinel.currentMute();
    await sentinel.unmute();
    check(
      "the injected late failure really did reach the console, so its mute is not vacuous",
      heldLate.observed() === 1 && !!lateMute && (lateMute.suppressed || []).some((s) =>
        String(s.detail || "").includes("EISDIR")),
      JSON.stringify(lateMute && lateMute.suppressed),
    );
    check(
      "entering edit mode with a write still unanswered keeps the document marked unsaved",
      lateFail && lateFail.carried === true,
      JSON.stringify(lateFail),
    );
    check(
      "a save failure arriving after the user entered edit mode is still recorded",
      lateFail && lateFail.after && lateFail.after.recorded === true
        && lateFail.after.dirty === true && lateFail.after.guarded === true
        && lateFail.diskUnchanged === true,
      JSON.stringify(lateFail && lateFail.after),
    );
    await exec(`saveMarkdownFile(); null`);
    await waitFor(exec, "late note retry to settle", `!hasPendingSaveFor(${JSON.stringify(tabAPath)}) && !saveFailedFor(${JSON.stringify(tabAPath)})`);
    await exec(`(isEditMode ? exitEditBtn : toggleEditBtn).click(); null`);
    await waitFor(exec, "returning to view mode after retry", `!isEditMode`);

    // ---- 10. A renderer-only delivery failure is stale after disk adoption ----
    // A synchronous IPC throw happens after CustomTabs prepared a clean save
    // request. It therefore belongs only to renderer.js's failedSaves set:
    // an unchanged switch must preserve it, but a later verified disk adoption
    // must replace its bytes and retire that stale failure.
    const rendererOnlyPath = await openFresh(
      "renderer-only-delivery.md",
      "# Renderer delivery\n\nclean cached bytes\n",
    );
    const rendererOnlyChanged = "# Renderer delivery adopted\n\nchanged disk bytes\n";
    let rendererOnlyFailure;
    let rendererOnlyMute;
    await sentinel.mute("renderer-only failed delivery: synchronous IPC throw is provoked on purpose");
    try {
      rendererOnlyFailure = await exec(`
        (async () => {
          const expectedPath = ${JSON.stringify(rendererOnlyPath)};
          const realPrepare = CustomTabs.prepareSaveRequest;
          const realSettle = settleUndeliveredSave;
          const realAlert = showMessageDialog;
          let attempts = 0;
          let requestPath = null;
          let requestId = null;
          let saveResult = null;
          const alertMessages = [];
          let report = null;
          try {
            showMessageDialog = (title, message) => { alertMessages.push(String(message)); };
            CustomTabs.prepareSaveRequest = function () {
              const request = realPrepare.apply(this, arguments);
              return request && { ...request, identity: { ...request.identity, documentRef: "invalid" } };
            };
            settleUndeliveredSave = function (entry, error) {
              attempts += 1;
              requestPath = entry.path;
              requestId = entry.requestId;
              return realSettle(entry, error);
            };
            saveResult = await saveMarkdownFile();
            const tab = CustomTabs.findTabByPath(expectedPath);
            const identity = CustomTabs.getActiveDocumentIdentity(
              expectedPath, saveRequestSession,
            );
            report = {
              attempts,
              requestPath,
              requestId,
              saveResult,
              alertMessages,
              exactOwner:
                currentFilePath === expectedPath &&
                !!tab &&
                tab.filePath === expectedPath &&
                !!identity &&
                identity.pathKey === fileTrackingPathKey(
                  ${JSON.stringify(fs.realpathSync.native(rendererOnlyPath))},
                ),
              customTabsClean:
                !!tab &&
                tab.hasUnsavedChanges === false &&
                tab.content === originalMarkdown &&
                originalMarkdown === "# Renderer delivery\\n\\nclean cached bytes\\n",
              rendererOnlyFailure:
                saveFailedFor(expectedPath) &&
                hasUnsavedWork() &&
                hasUnsavedChanges === false,
            };
          } finally {
            CustomTabs.prepareSaveRequest = realPrepare;
            settleUndeliveredSave = realSettle;
            showMessageDialog = realAlert;
            if (report) {
              report.sendIsOriginal = CustomTabs.prepareSaveRequest === realPrepare && settleUndeliveredSave === realSettle;
              report.alertIsOriginal = showMessageDialog === realAlert;
            }
          }
          return report;
        })()
      `);
    } finally {
      rendererOnlyMute = sentinel.currentMute();
      await sentinel.unmute();
    }
    check(
      "the synchronous delivery fault reached the exact clean tab owner",
      rendererOnlyFailure &&
        rendererOnlyFailure.attempts === 1 &&
        rendererOnlyFailure.requestPath === rendererOnlyPath &&
        Number.isSafeInteger(rendererOnlyFailure.requestId) &&
        rendererOnlyFailure.requestId > 0 &&
        rendererOnlyFailure.saveResult === false &&
        rendererOnlyFailure.alertMessages.length === 1 &&
        rendererOnlyFailure.alertMessages[0].includes("Invalid admitted document reference") &&
        rendererOnlyFailure.exactOwner === true &&
        rendererOnlyFailure.sendIsOriginal === true &&
        rendererOnlyFailure.alertIsOriginal === true,
      JSON.stringify(rendererOnlyFailure),
    );
    check(
      "the synchronous delivery fault really reached the console, so its mute is not vacuous",
      !!rendererOnlyMute && (rendererOnlyMute.suppressed || []).some((s) =>
        String(s.detail || "").includes("Invalid admitted document reference")),
      JSON.stringify(rendererOnlyMute && rendererOnlyMute.suppressed),
    );
    check(
      "a synchronous delivery failure is renderer-only while CustomTabs remains clean",
      rendererOnlyFailure &&
        rendererOnlyFailure.customTabsClean === true &&
        rendererOnlyFailure.rendererOnlyFailure === true,
      JSON.stringify(rendererOnlyFailure),
    );

    const rendererOnlyOtherPath = await openFresh(
      "renderer-only-other.md",
      "# Renderer delivery other\n\nother tab\n",
    );
    const unchangedSwitch = await exec(`
      (async () => {
        const expectedPath = ${JSON.stringify(rendererOnlyPath)};
        const tab = CustomTabs.findTabByPath(expectedPath);
        const realBeginFileOpen = window.beginFileOpen;
        let lifecycle = null;
        try {
          window.beginFileOpen = function (data, options) {
            if (data && data.path === expectedPath) {
              lifecycle = {
                clearFailedSave: options && options.clearFailedSave,
                adoptPathIdentity: options && options.adoptPathIdentity,
              };
            }
            return realBeginFileOpen.apply(this, arguments);
          };
          await CustomTabs.switchToTab(tab.id);
          return {
            switched: currentFilePath === expectedPath,
            failed: saveFailedFor(expectedPath),
            guarded: hasUnsavedWork(),
            customTabsClean: tab.hasUnsavedChanges === false,
            lifecycle,
          };
        } finally {
          window.beginFileOpen = realBeginFileOpen;
        }
      })()
    `);
    check(
      "an unchanged-disk switch preserves a renderer-only failed-save record",
      unchangedSwitch &&
        unchangedSwitch.switched === true &&
        unchangedSwitch.failed === true &&
        unchangedSwitch.guarded === true &&
        unchangedSwitch.customTabsClean === true &&
        unchangedSwitch.lifecycle &&
        unchangedSwitch.lifecycle.clearFailedSave === false &&
        unchangedSwitch.lifecycle.adoptPathIdentity === false,
      JSON.stringify(unchangedSwitch),
    );

    const movedToOther = await exec(`
      (async () => {
        const tab = CustomTabs.findTabByPath(${JSON.stringify(rendererOnlyOtherPath)});
        await CustomTabs.switchToTab(tab.id);
        return currentFilePath === ${JSON.stringify(rendererOnlyOtherPath)};
      })()
    `);
    const beforeExternalChange = fs.statSync(rendererOnlyPath);
    fs.writeFileSync(rendererOnlyPath, rendererOnlyChanged, "utf8");
    const afterExternalChange = fs.statSync(rendererOnlyPath);
    const diskVersionChanged = [
      "dev", "ino", "size", "mtimeMs", "ctimeMs",
    ].some((field) => beforeExternalChange[field] !== afterExternalChange[field]);
    check(
      "the external write changed the disk version before the auto-adopt switch",
      movedToOther === true &&
        fs.readFileSync(rendererOnlyPath, "utf8") === rendererOnlyChanged &&
        diskVersionChanged,
      JSON.stringify({
        movedToOther,
        before: {
          dev: beforeExternalChange.dev,
          ino: beforeExternalChange.ino,
          size: beforeExternalChange.size,
          mtimeMs: beforeExternalChange.mtimeMs,
          ctimeMs: beforeExternalChange.ctimeMs,
        },
        after: {
          dev: afterExternalChange.dev,
          ino: afterExternalChange.ino,
          size: afterExternalChange.size,
          mtimeMs: afterExternalChange.mtimeMs,
          ctimeMs: afterExternalChange.ctimeMs,
        },
      }),
    );
    const changedDiskSwitch = await exec(`
      (async () => {
        const expectedPath = ${JSON.stringify(rendererOnlyPath)};
        const tab = CustomTabs.findTabByPath(expectedPath);
        const realBeginFileOpen = window.beginFileOpen;
        let lifecycle = null;
        try {
          window.beginFileOpen = function (data, options) {
            if (data && data.path === expectedPath) {
              lifecycle = {
                clearFailedSave: options && options.clearFailedSave,
                adoptPathIdentity: options && options.adoptPathIdentity,
              };
            }
            return realBeginFileOpen.apply(this, arguments);
          };
          await CustomTabs.switchToTab(tab.id);
          return {
            switched: currentFilePath === expectedPath,
            tabContent: tab.content,
            rendererContent: originalMarkdown,
            failed: saveFailedFor(expectedPath),
            guarded: hasUnsavedWork(),
            customTabsClean: tab.hasUnsavedChanges === false,
            lifecycle,
          };
        } finally {
          window.beginFileOpen = realBeginFileOpen;
        }
      })()
    `);
    await waitFor(
      exec,
      "the changed disk document to render after its auto-adopt",
      `(currentFilePath === ${JSON.stringify(rendererOnlyPath)} &&
        originalMarkdown === ${JSON.stringify(rendererOnlyChanged)} &&
        viewer.querySelector('h1') &&
        viewer.querySelector('h1').textContent.trim() === "Renderer delivery adopted") ? 'ok' : false`,
    );
    const afterChangedDiskSwitch = await exec(`(() => {
      const visible = (id) => {
        const element = document.getElementById(id);
        return !!element && element.classList.contains("show");
      };
      return {
        notificationVisible: visible("notificationToast"),
        notificationMessage: document.getElementById("notificationMessage")?.textContent ?? null,
        updateVisible: visible("fileUpdateToast"),
      };
    })()`);
    check(
      "a changed-disk auto-adopt clears the stale renderer-only failed-save record",
      changedDiskSwitch &&
        changedDiskSwitch.switched === true &&
        changedDiskSwitch.tabContent === rendererOnlyChanged &&
        changedDiskSwitch.rendererContent === rendererOnlyChanged &&
        changedDiskSwitch.failed === false &&
        changedDiskSwitch.guarded === false &&
        changedDiskSwitch.customTabsClean === true &&
        changedDiskSwitch.lifecycle &&
        changedDiskSwitch.lifecycle.clearFailedSave === true &&
        changedDiskSwitch.lifecycle.adoptPathIdentity === true,
      JSON.stringify(changedDiskSwitch),
    );
    check(
      "the changed-disk auto-adopt shows its success notification, not a save error",
      afterChangedDiskSwitch &&
        afterChangedDiskSwitch.notificationVisible === true &&
        afterChangedDiskSwitch.updateVisible === false &&
        afterChangedDiskSwitch.notificationMessage === "File reloaded successfully",
      JSON.stringify(afterChangedDiskSwitch),
    );
  }

  // ---------------------------------------------------------------------
  // 19. Every documented keyboard shortcut is classified and checked on its
  //     supported input surface.
  //
  // THE ORACLE IS BEHAVIOURAL, NOT TEXTUAL. Grepping renderer.js for `'b'`
  // would prove nothing (this project's recurring anti-pattern): it cannot see
  // a listener that is registered but unreachable, and it cannot see one that
  // lives in a file the grep did not think to open. Instead a real cancelable
  // KeyboardEvent is dispatched at `document` and `defaultPrevented` is read
  // back. Every genuine Ctrl shortcut in this app calls e.preventDefault()
  // unconditionally inside its own branch, so that single property is a
  // uniform yes/no answer across the whole table with no per-row special
  // casing - and it is the real listener chain answering, not a copy of it.
  //
  // The classification is exhaustive BY CONSTRUCTION: every row parsed out of
  // the README's Keyboard table must fall into exactly one of measured /
  // main-process / element-scoped, and an unrecognised row FAILS. So a future
  // row added to the docs cannot be undocumented-by-omission here - either it
  // is measured, or somebody has to say in this file why it cannot be.
  // ---------------------------------------------------------------------
  {
    const readmeText = fs.readFileSync(path.join(__dirname, "..", "README.md"), "utf8");
    // Bounded at the next heading. An unbounded split runs on into the
    // provenance table much further down the file and silently classifies
    // "Electron" and "Fira Code" as undocumented keyboard shortcuts - caught
    // on the first run, and a reminder that a parser with no end marker
    // reports on text nobody claimed it was reading.
    const kbSection = (readmeText.split(/^### Keyboard$/m)[1] || "").split(/^#{1,6} /m)[0];
    const kbRows = kbSection
      .split(/\r?\n/)
      .filter((l) => /^\|/.test(l) && !/^\|\s*-+/.test(l) && !/^\|\s*Shortcut/.test(l))
      .map((l) => l.split("|")[1].trim());
    const documented = [];
    for (const cell of kbRows) {
      for (const tok of cell.split("/")) {
        const t = tok.trim().replace(/^`|`$/g, "").trim();
        if (t) documented.push(t);
      }
    }
    check(
      "the README's keyboard table was found and parsed",
      documented.length >= 10,
      JSON.stringify(documented),
    );

    // Handled in the MAIN process via webContents before-input-event, which is
    // fed by real OS input. A renderer-side dispatchEvent structurally cannot
    // reach it, so these are named rather than measured - see the
    // `before-input-event` listener in createWindow() (cited by the event name
    // rather than a line number, which this file has had rot on it before).
    //
    // F12 belongs here for the same structural reason - it is tested for in
    // that same listener, beside F11 - but it differs from the other two in
    // being CONDITIONAL, on devToolsAllowed(). That gate is deliberately not
    // re-checked here: it is a main-process source property and is already
    // pinned in test-packaging.js, which asserts both that toggleDevTools() is
    // wrapped in `if (devToolsAllowed())` and that the function's own body
    // consults app.isPackaged. Restating it here would be a second copy to
    // keep in step, not a second measurement.
    const MAIN_PROCESS = ["Ctrl+O", "F11", "F12"];
    // Bound to a specific element (a dialog overlay, the search box, the
    // editor textarea) rather than to `document`, so "did document's listener
    // chain cancel it" is the wrong question for them.
    const ELEMENT_SCOPED = ["Ctrl+Enter", "Enter", "Shift+Enter", "Escape", "Tab"];
    // key = the KeyboardEvent.key the handler actually tests for; mode = the
    // mode the README row claims it works in.
    const MEASURED = {
      "Ctrl+R": { key: "r", edit: false },
      "Ctrl+S": { key: "s", edit: true },
      "Ctrl+Z": { key: "z", edit: true },
      "Ctrl+Y": { key: "y", edit: true },
      "Ctrl+F": { key: "f", edit: false },
      "Ctrl++": { key: "+", edit: false },
      "Ctrl+-": { key: "-", edit: false },
      "Ctrl+0": { key: "0", edit: false },
    };
    // Bound at `document` like MEASURED, but deliberately CONDITIONAL: the
    // handler consumes the key ONLY when file navigation really happens, so
    // the flat "was it prevented" oracle above is the wrong question for them -
    // it would demand exactly the unconditional preventDefault() that was
    // measured to eat 240px of scrolling inside a focused scroller. They are
    // measured below instead, in BOTH states. \u2190 / \u2192 are the arrow
    // glyphs the README's table spells them with; written as escapes so this
    // classifier cannot be broken by a file-encoding change.
    const CONDITIONAL = ["\u2190", "\u2192"];
    const unclassified = documented.filter(
      (d) =>
        !MAIN_PROCESS.includes(d) &&
        !ELEMENT_SCOPED.includes(d) &&
        !CONDITIONAL.includes(d) &&
        !MEASURED[d],
    );
    check(
      "every documented shortcut is classified, so none can be skipped by omission",
      unclassified.length === 0,
      JSON.stringify(unclassified),
    );

    const ABSENT = { "Ctrl+B": "b", "Ctrl+I": "i", "Ctrl+`": "`", "Ctrl+D": "d" };
    check(
      "the README no longer claims the four shortcuts that were never implemented",
      Object.keys(ABSENT).every((key) => !documented.includes(key)),
      JSON.stringify(documented),
    );

    const kbFile = path.join(dir, "shortcuts.md");
    fs.writeFileSync(kbFile, "# Shortcuts\n\nbody\n", "utf8");
    await admitTestDocument(win, kbFile, fs.readFileSync(kbFile, "utf8"));
    await waitFor(
      exec,
      "the shortcut probe document to open",
      `currentFilePath === ${JSON.stringify(kbFile)} ? 'ok' : false`,
      20000,
    );

    // Undo/redo run against an EMPTY history on purpose: both handlers
    // preventDefault before historyUndo/historyRedo return early, so the
    // binding is measured without moving the document underneath the rest of
    // the suite. Ctrl+S is likewise pointed at unmodified content.
    const probe = await exec(`
      (async () => {
        const fire = (key) => {
          const ev = new KeyboardEvent('keydown', {
            key, ctrlKey: true, bubbles: true, cancelable: true,
          });
          document.dispatchEvent(ev);
          return ev.defaultPrevented;
        };
        const zoomBefore = zoomLevel;
        const searchWasOpen = searchPanel.classList.contains('active');
        historyClear();
        const handled = {};
        const spec = ${JSON.stringify(MEASURED)};
        for (const [label, s] of Object.entries(spec)) {
          if (s.edit) {
            isEditMode = true;
            markdownEditor.value = originalMarkdown;
            hasUnsavedChanges = false;
          } else {
            isEditMode = false;
          }
          handled[label] = fire(s.key);
        }
        isEditMode = false;
        const absent = Object.fromEntries(
          Object.entries(${JSON.stringify(ABSENT)}).map(([label, key]) => [label, fire(key)]),
        );
        // Put back everything the sweep was allowed to move.
        zoomLevel = zoomBefore;
        updateZoom();
        if (searchPanel.classList.contains('active') !== searchWasOpen) toggleSearchPanel();
        isEditMode = false;
        contentWrapper.classList.remove('split-view');
        hasUnsavedChanges = false;
        updateUnsavedIndicator();
        historyClear();
        return { handled, absent, zoom: zoomLevel };
      })()
    `);
    // Ctrl+R really does reload, and Ctrl+S really does write; let both land
    // before the suite's closing sentinel checks read the page.
    await sleep(1200);

    const unhandled = Object.keys(MEASURED).filter((k) => probe.handled[k] !== true);
    check(
      "every shortcut the README documents at document level is actually bound",
      unhandled.length === 0,
      JSON.stringify(probe.handled),
    );
    // Confirm that the actual dispatch reaches current shortcut handlers.
    check(
      "the dispatch probe can observe a handled key, so an unhandled result means something",
      probe.handled["Ctrl+F"] === true && probe.handled["Ctrl+0"] === true,
      JSON.stringify(probe.handled),
    );
    check(
      "the four shortcuts the README used to claim really are unimplemented",
      Object.keys(ABSENT).every((key) => probe.absent[key] === false),
      JSON.stringify(probe.absent),
    );
    check(
      "the shortcut sweep left the zoom level where it found it",
      probe.zoom === (await exec(`ZOOM_CONFIG.level`)),
      JSON.stringify({ after: probe.zoom }),
    );

    // --- the CONDITIONAL pair --------------------------------------------
    //
    // The arrow keys drive file back/forward. Their preventDefault() is narrow
    // BY DESIGN and that narrowing is the thing being pinned here: measured
    // with a trusted CDP key, an unconditional preventDefault() costs a reader
    // 240px of horizontal scrolling inside a focused `pre.language-js` and
    // 200px inside a focused .content-wrapper. Nothing in the shipped product
    // focuses a scroller today, so the harm is LATENT - which is exactly why it
    // needs an assertion rather than a comment.
    //
    // The block is HERMETIC, and that is now a PROVEN property rather than a
    // stated one. `open-file-path` is recorded and never forwarded, so the
    // sweep cannot move the document under the rest of the suite, and the
    // recorded send is also the only honest oracle for "navigation really
    // happened". Every other channel still goes out.
    //
    // The restoration used to sit at the END of the probe, so it ran only on
    // NORMAL COMPLETION: any throw inside the sweep - a renamed product global,
    // a KeyboardEvent the runtime rejects, an assertion added later that reads
    // something absent - left navigation and confirmation functions STUBBED,
    // the navigation history seeded with two synthetic entries, and a stray
    // <textarea> on the body for every assertion that followed. The failure the
    // reader would then be handed is whatever broke next, not the probe. It is
    // a `finally` now, and the fault-injection leg below is what stops that
    // being a comment nobody can check.
    //
    // NOTE FOR EDITORS: never a backtick or a dollar-brace inside these
    // template literals - it terminates them, and this file has been bitten by
    // that four times. The fault leg is selected through a window flag for that
    // reason, where an interpolated argument would have been the obvious way.
    //
    // ONE ORACLE, installed once and read by the probe, by its fault leg and by
    // the two assertions, so all three compare exactly the same fields. Two
    // hand-written copies of this list would be free to drift apart, and the
    // one that mattered would be the one that stopped looking at the stubs.
    //
    // EVERY FIELD OF EVERY HISTORY ENTRY, not just `filePath`. An entry also
    // carries `scrollPosition`, and the product writes to it
    // (addToNavigationHistory records the current scroll before navigating
    // away), so a restore that put the right paths back with the wrong offsets
    // - or that rebuilt entries and dropped a field added later - would have
    // been invisible to a path list. Keys are sorted before joining so that key
    // ORDER cannot make two equal entries compare unequal.
    //
    // The `__navProbeStub` markers below are EVIDENCE ONLY. They say "something
    // stubbed this", which is not the same as "this is the object the probe
    // borrowed" - the restoration oracle is exact function identity, computed
    // page-side; see recordRestoration() in the probe.
    const navigationListeners = ipcMain.listeners("open-file-path");
    const navigationDispatches = [];
    const holdNavigation = (event, payload) => {
      if (event.sender === win.webContents) navigationDispatches.push(payload);
    };
    navigationListeners.forEach(listener => ipcMain.removeListener("open-file-path", listener));
    ipcMain.on("open-file-path", holdNavigation);
    try {
    await exec(`
      window.__navProbeSnap = () => ({
        histLen: navigationHistory.length,
        hist: navigationHistory.map((h) =>
          h && typeof h === 'object'
            ? Object.keys(h).sort().map((k) => k + '=' + JSON.stringify(h[k])).join('&')
            : String(h)),
        idx: navigationIndex,
        pending: pendingNavigationRequest
          ? Object.keys(pendingNavigationRequest).sort().map(k => k + '=' + JSON.stringify(pendingNavigationRequest[k])).join('&')
          : null,
        navSequence: navigationRequestSequence,
        navResult: lastNavigationRequestResult,
        dirty: hasUnsavedChanges,
        edit: isEditMode,
        sendStubbed: requestHistoryNavigation.__navProbeStub === true,
        confirmStubbed: confirmUnsavedAction.__navProbeStub === true,
        bodyTextareas: document.querySelectorAll('body > textarea').length,
      });
      window.__navProbeFault = false;
      window.__navProbeEvidence = null;
      null;
    `);
    const navProbeSource = `
      (async () => {
        const fire = async (key, target) => {
          const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
          (target || document).dispatchEvent(ev);
          await new Promise(resolve => setTimeout(resolve, 40));
          return ev.defaultPrevented;
        };
        const before = window.__navProbeSnap();
        // Always present, so the finally can write into it whether or not the
        // fault leg armed it, and so a rejected exec still leaves its evidence
        // behind - a throw takes the return value with it.
        window.__navProbeEvidence = { before: before, dirty: null, restored: null };
        const histBefore = navigationHistory.slice();
        const idxBefore = navigationIndex;
        const pendingBefore = pendingNavigationRequest;
        const sequenceBefore = navigationRequestSequence;
        const resultBefore = lastNavigationRequestResult;
        const dirtyBefore = hasUnsavedChanges;
        const editBefore = isEditMode;
        const realSend = requestHistoryNavigation;
        const realConfirm = confirmUnsavedAction;
        const sent = [];
        let ta = null;
        // EVERYTHING THE BODY BELOW IS ALLOWED TO MOVE, put back in one place.
        // The stubs are restored FIRST: a throw inside one of the product calls
        // that follow would otherwise leave them installed, which is the exact
        // leak this function exists to prevent.
        const restore = () => {
          requestHistoryNavigation = realSend;
          confirmUnsavedAction = realConfirm;
          if (ta) { ta.remove(); ta = null; }
          navigationHistory.length = 0;
          for (const h of histBefore) navigationHistory.push(h);
          navigationIndex = idxBefore;
          pendingNavigationRequest = pendingBefore;
          navigationRequestSequence = sequenceBefore;
          lastNavigationRequestResult = resultBefore;
          hasUnsavedChanges = dirtyBefore;
          isEditMode = editBefore;
          updateUnsavedIndicator();
          // The product's own state-restoring paths call this, and the two
          // globals it reads are both moved above. RECOMPUTING from the
          // restored history is the contract, not preserving whatever the
          // buttons happened to show: navigationIndex and navigationHistory are
          // authoritative, so a disabled flag that disagreed with them before
          // the probe was already wrong and preserving it would preserve the
          // inconsistency. It is INERT today either way, and that is measured
          // rather than assumed: navBackBtn and navForwardBtn both resolve to
          // null - the file-info bar that held them was deleted - so
          // updateNavButtons() guards on them and does nothing, and the two
          // contracts are indistinguishable. It is called anyway, because the
          // alternative is a restore that is silently incomplete the day those
          // buttons come back.
          updateNavButtons();
        };
        // READ AFTER restore() HAS RETURNED, deliberately, and from outside it.
        // Function objects cannot cross executeJavaScript - they serialise to
        // nothing - so "is this the object the probe borrowed" has to be decided
        // HERE, in the same invocation that captured realSend and realConfirm,
        // and only the boolean travels. Computing it inside restore(), on the
        // line after the assignment, would be very nearly a tautology; from out
        // here it also catches a restore that assigned some OTHER function, or
        // anything that re-stubbed during restore()'s own tail.
        const recordRestoration = () => {
          if (!window.__navProbeEvidence) return;
          window.__navProbeEvidence.restored = {
            state: window.__navProbeSnap(),
            sendIsOriginal: requestHistoryNavigation === realSend,
            confirmIsOriginal: confirmUnsavedAction === realConfirm,
          };
        };
        const out = {};
        try {
          const sendStub = async function () {
            const dispatched = await realSend.apply(this, arguments);
            if (dispatched) sent.push(pendingNavigationRequest?.token);
            return dispatched;
          };
          sendStub.__navProbeStub = true;
          requestHistoryNavigation = sendStub;
          // Marked so the snapshot can tell a stub from the real thing by
          // identity rather than by guessing from behaviour.
          const stubConfirm = (fn) => {
            const stub = async () => ({ approved: fn(), isCurrent: () => true });
            stub.__navProbeStub = true; confirmUnsavedAction = stub; return stub;
          };
          const seed = (idx) => {
            navigationHistory.length = 0;
            navigationHistory.push({ filePath: currentFilePath, scrollPosition: 0 });
            navigationHistory.push({ filePath: currentFilePath, scrollPosition: 0 });
            navigationIndex = idx;
            pendingNavigationRequest = null;
            isEditMode = false;
            hasUnsavedChanges = false;
            sent.length = 0;
          };
          stubConfirm(() => true);
          seed(1); out.backPossible = { prevented: await fire('ArrowLeft'), sends: sent.length };
          seed(0); out.backAtStart = { prevented: await fire('ArrowLeft'), sends: sent.length };
          seed(0); out.fwdPossible = { prevented: await fire('ArrowRight'), sends: sent.length };
          seed(1); out.fwdAtEnd = { prevented: await fire('ArrowRight'), sends: sent.length };

          let asked = 0;
          stubConfirm(() => { asked++; return false; });
          seed(1); isEditMode = true; hasUnsavedChanges = true;
          out.dirtyDeclined = { prevented: await fire('ArrowLeft'), sends: sent.length, asked: asked };
          asked = 0;
          stubConfirm(() => { asked++; return true; });
          seed(1); isEditMode = true; hasUnsavedChanges = true;
          out.dirtyAccepted = { prevented: await fire('ArrowLeft'), sends: sent.length, asked: asked };

          stubConfirm(() => true);
          seed(1);
          ta = document.createElement('textarea');
          document.body.appendChild(ta);
          out.inTextarea = { prevented: await fire('ArrowLeft', ta), sends: sent.length };

          if (window.__navProbeFault) {
            // Recorded BEFORE the throw, because the whole point is that the
            // state is dirty at this instant and clean once the finally has
            // run. Without it the assertion below could not tell restoration
            // from a leg that never mutated anything. The two identity
            // booleans are the mirror of recordRestoration()'s: false here,
            // true afterwards, both decided against the same two captured
            // objects.
            window.__navProbeEvidence.dirty = {
              state: window.__navProbeSnap(),
              sendIsOriginal: requestHistoryNavigation === realSend,
              confirmIsOriginal: confirmUnsavedAction === realConfirm,
            };
            throw new Error('navprobe fault injection');
          }
        } finally {
          restore();
          recordRestoration();
        }
        return out;
      })()
    `;
    const navProbe = await exec(navProbeSource);
    check("navigation controls really deliver through the frozen approved-document bridge to Main",
      navigationDispatches.length === 3 && navigationDispatches.every(payload =>
        payload && typeof payload.filePath === "string" && Number.isSafeInteger(payload.openRequest?.token)),
      JSON.stringify(navigationDispatches));
    // THE POSITIVE CONTROL for every "not prevented" reading below. Without it
    // a dispatch that never reaches the handler at all reports prevented=false
    // everywhere and the narrowing assertions pass for the worst possible
    // reason - the recorded "an absence check fails open" disease.
    check(
      "the arrow keys really are bound: a possible navigation is consumed and sent",
      navProbe.backPossible.prevented === true &&
        navProbe.backPossible.sends === 1 &&
        navProbe.fwdPossible.prevented === true &&
        navProbe.fwdPossible.sends === 1,
      JSON.stringify(navProbe),
    );
    check(
      "an arrow key at the end of the history is left alone, not swallowed",
      navProbe.backAtStart.prevented === false &&
        navProbe.backAtStart.sends === 0 &&
        navProbe.fwdAtEnd.prevented === false &&
        navProbe.fwdAtEnd.sends === 0,
      JSON.stringify(navProbe),
    );
    check(
      "arrow-key navigation asks before discarding unsaved work, and declining stops it",
      navProbe.dirtyDeclined.asked === 1 &&
        navProbe.dirtyDeclined.sends === 0 &&
        navProbe.dirtyDeclined.prevented === true,
      JSON.stringify(navProbe.dirtyDeclined),
    );
    // The other half of the same guard: without this, "sends 0" above would be
    // equally satisfied by navigation that had stopped working altogether.
    check(
      "accepting the unsaved-work prompt lets the arrow-key navigation through",
      navProbe.dirtyAccepted.asked === 1 &&
        navProbe.dirtyAccepted.sends === 1 &&
        navProbe.dirtyAccepted.prevented === true,
      JSON.stringify(navProbe.dirtyAccepted),
    );
    check(
      "an arrow key typed into a textarea is never hijacked by file navigation",
      navProbe.inTextarea.prevented === false && navProbe.inTextarea.sends === 0,
      JSON.stringify(navProbe.inTextarea),
    );

    // --- the probe's own HERMETICITY, by fault injection ------------------
    //
    // The restoration above is a `finally`, and a `finally` that always runs is
    // indistinguishable from a restoration written straight after the body -
    // the two differ ONLY on the throwing path, and nothing in this suite
    // throws. So a comment claiming "hermetic" would be unfalsifiable and would
    // stay green through the exact refactor that unwrapped it. R534.
    //
    // The same probe source is run a second time with a flag that makes it
    // throw AFTER it has stubbed both globals, seeded the history and attached
    // its textarea. It is the SAME SOURCE deliberately - a parallel copy would
    // prove a copy hermetic - and the leg is cheap: the sweep it repeats is
    // seven synthetic key events.
    await exec(`window.__navProbeFault = true; window.__navProbeEvidence = null; null;`);
    let navFaultThrew = null;
    await exec(navProbeSource).catch((e) => {
      navFaultThrew = String((e && e.message) || e);
    });
    await exec(`window.__navProbeFault = false; null;`);
    const navFault = await exec(`
      (() => ({ evidence: window.__navProbeEvidence, after: window.__navProbeSnap() }))()
    `);
    // THE POSITIVE CONTROL, and this pair is useless without it. "State is
    // where it was" is trivially true of a leg that never ran, never stubbed
    // anything and never threw - the absence check failing open, again - so the
    // fault leg has to prove it reached the throw with the page genuinely dirty
    // before the restoration assertion below means anything at all.
    check(
      "the nav probe's fault leg really threw, with both stubs installed and the history seeded",
      navFaultThrew !== null &&
        /navprobe fault injection/.test(navFaultThrew) &&
        navFault.evidence !== null &&
        navFault.evidence.dirty !== null &&
        // IDENTITY, not the marker: at the instant of the throw NEITHER global
        // was still the object the probe borrowed. The `__navProbeStub` flags
        // travel in `state` as evidence, but they are not what is asserted -
        // "something stubbed this" and "this is not the original" are different
        // claims, and only the second one makes the restoration assertion below
        // mean anything.
        navFault.evidence.dirty.sendIsOriginal === false &&
        navFault.evidence.dirty.confirmIsOriginal === false &&
        navFault.evidence.dirty.state.histLen === 2 &&
        navFault.evidence.dirty.state.idx === 1 &&
        navFault.evidence.dirty.state.bodyTextareas ===
          navFault.evidence.before.bodyTextareas + 1,
      JSON.stringify({ navFaultThrew, evidence: navFault.evidence }),
    );
    check(
      "a nav probe that throws still puts back every global and both stubs it borrowed",
      navFault.evidence !== null &&
        // Null here is the shape a revert of the `finally` produces: the
        // restoration never ran at all, so nothing was ever recorded.
        navFault.evidence.restored !== null &&
        // EXACT FUNCTION IDENTITY, decided page-side. A function that merely
        // lacks the probe's marker satisfies a shape check while being some
        // other function entirely - a re-wrapped stub, or a fresh no-op left by
        // a half-written restore. These two booleans are the only thing that
        // distinguishes "put back" from "replaced with something plausible".
        navFault.evidence.restored.sendIsOriginal === true &&
        navFault.evidence.restored.confirmIsOriginal === true &&
        // EVERY captured field, entry by entry - `hist` carries each entry's
        // whole contents, scrollPosition included, so a restore that kept the
        // paths and lost the offsets fails here.
        JSON.stringify(navFault.evidence.restored.state) ===
          JSON.stringify(navFault.evidence.before) &&
        // ...and it is STILL restored when the assertion reads it, which the
        // in-probe snapshot alone cannot say.
        JSON.stringify(navFault.after) === JSON.stringify(navFault.evidence.before),
      JSON.stringify(navFault),
    );
    } finally {
      ipcMain.removeListener("open-file-path", holdNavigation);
      navigationListeners.forEach(listener => ipcMain.on("open-file-path", listener));
    }
    check("navigation probe restores the exact Main listeners after its real and throwing legs",
      ipcMain.listeners("open-file-path").length === navigationListeners.length &&
        ipcMain.listeners("open-file-path").every((listener, index) => listener === navigationListeners[index]));
  }

  // --- 16. Replacing the document detaches the new blocks in BULK -------------
  //
  // A performance property asserted structurally rather than by timing, so it
  // is deterministic and names what broke.
  //
  // Measured in Blink (Electron 43): removing a child from a container costs
  // time proportional to the CONTAINER's size, so draining one child at a time
  // is O(n^2). On a 1 MB document (29,055 blocks) the move loop took 23.7s.
  // Inserting nodes that have NO PARENT is linear and effectively free - the
  // same 29,055 insertions took 10ms - and a bulk clear of the whole container
  // costs 16ms. Draining first therefore turns 23.7s into 36ms.
  //
  // The counter-intuitive part, and the reason this needs a permanent guard:
  // batching the INSERT side does not help. viewer.append(...nodes), a
  // DocumentFragment and replaceChildren(...nodes) were all measured and are
  // all just as slow, because each one still detaches every argument from its
  // current parent first. So an "optimisation" that replaced the insert loop
  // with any of those would look obviously better and be no faster at all.
  // What makes it fast is that the nodes are ALREADY PARENTLESS when they
  // arrive, and that is exactly what this measures.
  //
  // Two documents with no block in common, so the LCS finds no reuse and the
  // whole viewer is replaced - the path a tab switch and a refresh both take.
  {
    const A = Array.from({ length: 120 }, (_, i) => `Alpha paragraph ${i} aaa.`).join("\n\n");
    const B = Array.from({ length: 120 }, (_, i) => `Beta paragraph ${i} bbb.`).join("\n\n");
    const drain = JSON.parse(
      await exec(`
        (async () => {
          const sleep = (ms) => new Promise(r => setTimeout(r, ms));
          await renderMarkdown(${JSON.stringify(A)}, "full");
          await sleep(900);

          const viewer = document.getElementById('viewer');
          let inserts = 0, stillAttached = 0, viewerRemovals = 0, stagingRemovals = 0;
          const realInsert = Node.prototype.insertBefore;
          const realAppend = Node.prototype.appendChild;
          const realRemove = Element.prototype.remove;
          const realRemoveChild = Node.prototype.removeChild;
          // Counted by EFFECT, not by which method was called. An earlier
          // version watched only insertBefore and Element.remove, so the very
          // optimisations this guard exists to reject - draining the viewer with
          // removeChild, or staging nodes through appendChild - would have kept
          // it green while restoring the quadratic.
          const noteInsert = (parent, n) => {
            if (parent === viewer) { inserts++; if (n && n.parentNode) stillAttached++; }
          };
          const noteRemoval = (parent) => {
            if (parent === viewer) viewerRemovals++;
            else if (parent && parent.nodeType === 1 && !parent.isConnected) stagingRemovals++;
          };
          Node.prototype.insertBefore = function (n) {
            noteInsert(this, n);
            return realInsert.apply(this, arguments);
          };
          Node.prototype.appendChild = function (n) {
            noteInsert(this, n);
            return realAppend.apply(this, arguments);
          };
          Element.prototype.remove = function () {
            noteRemoval(this.parentNode);
            return realRemove.apply(this, arguments);
          };
          Node.prototype.removeChild = function () {
            noteRemoval(this);
            return realRemoveChild.apply(this, arguments);
          };
          try {
            await renderMarkdown(${JSON.stringify(B)}, "full");
            await sleep(900);
          } finally {
            Node.prototype.insertBefore = realInsert;
            Node.prototype.appendChild = realAppend;
            Element.prototype.remove = realRemove;
            Node.prototype.removeChild = realRemoveChild;
          }

          return JSON.stringify({
            inserts,
            stillAttached,
            viewerRemovals,
            stagingRemovals,
            // The document really was replaced, not merely reordered.
            blocks: viewer.children.length,
            beta: (viewer.textContent || '').includes('Beta paragraph 119'),
            alpha: (viewer.textContent || '').includes('Alpha paragraph 119'),
          });
        })()
      `),
    );
    // Vacuity guards. An insert loop that ran zero times, or a diff that
    // happened to reuse everything, would satisfy the assertions below by
    // doing nothing.
    check(
      "the bulk-drain probe really replaced a whole document",
      drain.inserts >= 100 && drain.beta === true && drain.alpha === false,
      JSON.stringify(drain),
    );
    check(
      "every new block is already detached when it is inserted",
      drain.inserts >= 100 && drain.stillAttached === 0,
      JSON.stringify(drain),
    );
    check(
      "a full replacement clears the viewer in one go rather than node by node",
      drain.viewerRemovals === 0,
      JSON.stringify(drain),
    );
    // The other half of the same property. Draining the staging container one
    // child at a time is just as quadratic as draining the viewer one child at
    // a time, and it is the shape an "optimisation" that stages through a
    // DocumentFragment would naturally take, so it is asserted separately
    // rather than left to the viewer-side count.
    check(
      "the staging container is drained in one go rather than node by node",
      drain.stagingRemovals === 0,
      JSON.stringify(drain),
    );
  }

  // ---------------------------------------------------------------------
  // F25. Emoji shortcodes must resolve identically on BOTH render paths.
  //
  // renderLightFormat() used to skip parseEmojis() entirely, so :star: stayed
  // literal while editing and turned into a star only once some later edit
  // happened to select the full path - the same block of text rendering two
  // different ways depending on which diff the dispatcher took.
  //
  // The oracle is deliberately TWO-SIDED. Asserting only "no :star: remains"
  // would also pass if a bug stripped text wholesale, so an UNKNOWN shortcode
  // must survive verbatim in the same breath. That is the positive control:
  // it proves the assertion is reading real rendered text and that parseEmojis
  // is selective rather than eating every colon-delimited run.
  // ---------------------------------------------------------------------
  {
    const EMOJI_A = "# Emoji\n\nAlpha :star: and :rocket: plus :notanemoji_xyz: kept.\n";
    const EMOJI_B = "# Emoji\n\nBravo :star: and :rocket: plus :notanemoji_xyz: kept.\n";
    const READ_EMOJI = `
      (() => {
        const t = viewer.textContent || '';
        return JSON.stringify({
          star: (t.match(/\u2b50/g) || []).length,
          rocket: (t.match(/\ud83d\ude80/g) || []).length,
          literalStar: t.includes(':star:'),
          unknownKept: t.includes(':notanemoji_xyz:')
        });
      })()
    `;

    await render(exec, EMOJI_A, "full");
    const full = JSON.parse(await exec(READ_EMOJI));
    // light-format needs a prior render to diff against, which the line above
    // provides; EMOJI_B differs from EMOJI_A only in one word so the dispatcher
    // has a formatting-only edit to patch.
    await render(exec, EMOJI_B, "light-format");
    const light = JSON.parse(await exec(READ_EMOJI));

    check(
      "[full] emoji shortcodes resolve",
      full.star === 1 && full.rocket === 1 && !full.literalStar,
      JSON.stringify(full),
    );
    check(
      "[light-format] emoji shortcodes resolve",
      light.star === 1 && light.rocket === 1 && !light.literalStar,
      JSON.stringify(light),
    );
    check(
      "the two render paths agree on emoji, so an edit cannot flip them",
      full.star === light.star && full.rocket === light.rocket && full.literalStar === light.literalStar,
      JSON.stringify({ full, light }),
    );
    check(
      "an unknown shortcode survives verbatim on both paths (oracle control)",
      full.unknownKept === true && light.unknownKept === true,
      JSON.stringify({ full, light }),
    );
  }

  const alive = await proveSentinelAlive(win, sentinel);
  check(
    "the error sentinel was demonstrably watching both channels",
    alive.console === true && alive.dom === true,
    JSON.stringify(alive),
  );

  const sentinelReport = await sentinel.stop();
  check(
    "nothing rendered a visible error at any point during the suite",
    sentinelReport.hits.length === 0,
    JSON.stringify(sentinelReport.hits),
  );
  check(...stallVerdict("contract: patch final sentinel reports no stalls", sentinelReport, true));

  const calls = [];
  const observed = { live: false, pendingThroughStop: false, released: false, settled: false };
  const exerciseErrors = [];
  const cleanupErrors = [];
  const isRoundTrip = (args) => args.length === 2 && args[0] === "void 0" && args[1] === true;
  let controlSentinel, controlReport, hold, release;
  let stopRequested = false;
  try {
    hold = new Promise((resolve) => { release = resolve; }).then(() => { observed.settled = true; });
    const { EventEmitter } = require("events");
    const webContents = new EventEmitter();
    webContents.executeJavaScript = (...args) => {
      const call = { args };
      calls.push(call);
      if (calls.length === 1 && isRoundTrip(args)) return hold;
      // drain() swallows a non-timeout rejection, so retain it at the boundary.
      const error = new Error(`unexpected patch control transport call #${calls.length}`);
      call.errorStack = stallErrorDetail(error);
      return Promise.reject(error);
    };
    const privateWin = { isDestroyed: () => false, webContents };
    observed.live = privateWin.isDestroyed() === false;
    controlSentinel = startErrorSentinel(privateWin, { label: "patch-control", trapExternal: false, drainTimeoutMs: 25 });
    observed.afterStart = webContents.listenerCount("console-message");
    stopRequested = true;
    const stopped = controlSentinel.stop();
    controlReport = await stopped;
    observed.afterStop = webContents.listenerCount("console-message");
    observed.pendingThroughStop = !observed.released && !observed.settled;
  } catch (error) {
    exerciseErrors.push(stallErrorDetail(error));
  } finally {
    if (controlSentinel && !stopRequested) {
      try { await controlSentinel.stop(); } catch (error) { cleanupErrors.push(stallErrorDetail(error)); }
    }
    try {
      if (release) {
        release();
        observed.released = true;
        await hold;
      }
    } catch (error) {
      cleanupErrors.push(stallErrorDetail(error));
    }
  }

  let validWitness = false;
  let callsDetail, reportDetail;
  try {
    callsDetail = JSON.stringify(calls);
    const { hits, stalls } = controlReport ?? {};
    const stall = Array.isArray(stalls) ? stalls[0] : undefined;
    const call = calls[0];
    validWitness = observed.live && observed.afterStart === 1 && observed.afterStop === 0 &&
      calls.length === 1 && isRoundTrip(call.args) && !Object.hasOwn(call, "errorStack") &&
      observed.pendingThroughStop && observed.released && observed.settled &&
      Array.isArray(hits) && hits.length === 0 && Array.isArray(stalls) && stalls.length === 1 &&
      stall?.phase === "renderer round-trip" && typeof stall.at === "string" && Number.isFinite(Date.parse(stall.at));
    reportDetail = JSON.stringify(controlReport);
  } catch (error) {
    exerciseErrors.push(stallErrorDetail(error));
  }
  const setupOK = validWitness && exerciseErrors.length === 0 && cleanupErrors.length === 0;
  callsDetail ??= `${calls.length} recorded; stacks=${JSON.stringify(calls.map((call) => call.errorStack))}`;
  const setupDetail = stallDetail(
    `${JSON.stringify(observed)}; calls=${callsDetail}; report=${reportDetail}; ` +
    `exercise errors=${JSON.stringify(exerciseErrors)}; cleanup errors=${JSON.stringify(cleanupErrors)}`,
  );
  check("contract: held patch probe records only the live renderer round-trip stall", setupOK, setupDetail);

  const rejectName = "contract: patch rejects a stalled terminal observation with no error hits";
  const rejectErrors = [];
  if (setupOK) {
    for (const [input, expected] of [[controlReport, true], [null, false], [{ hits: [] }, false]]) {
      const inputDetail = input === controlReport ? reportDetail : JSON.stringify(input);
      try {
        const [, ok, detail] = stallVerdict(rejectName, input, false);
        if (ok !== expected) rejectErrors.push(`input=${inputDetail}: expected ok=${expected}, got ${ok}; ${detail}`);
      } catch (error) {
        rejectErrors.push(`input=${inputDetail}: ${stallErrorDetail(error)}`);
      }
    }
  } else {
    rejectErrors.push(`NOT RUN (setup invalid): ${setupDetail}`);
  }
  check(rejectName, rejectErrors.length === 0, stallDetail(rejectErrors.join("; ")));
}

app.whenReady().then(async () => {
  if (!BrowserWindow.getAllWindows().length) {
    console.log("FAIL  no window at ready - another instance is probably holding the single-instance lock.");
  }

  const watchdog = setTimeout(() => {
    const summary = "=== timed out after 180s ===";
    console.log(summary);
    writeReport(summary);
    app.exit(1);
  }, 180000);

  const win = BrowserWindow.getAllWindows()[0];
  try {
    if (win.webContents.isLoading()) {
      await new Promise((r) => win.webContents.once("did-finish-load", r));
    }
    await win.webContents.executeJavaScript(
      `window.__testErrors = []; window.addEventListener('error', e => window.__testErrors.push(String(e.message))); null`,
      true,
    );
    await run(win);
  } catch (e) {
    check("harness completed without throwing", false, String(e && e.stack));
  }

  clearTimeout(watchdog);
  const passed = results.filter((r) => r.ok).length;
  const summary = `=== ${passed}/${results.length} passed ===`;
  console.log(summary);
  writeReport(summary);
  try {
    require("./test-visual-utils").releaseTempDir(dir);
  } catch (e) {}
  app.exit(passed === results.length ? 0 : 1);
});
