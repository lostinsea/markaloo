// F22 process-isolated Electron worker.  It is driven only by
// bench/run-f22-shutdown.js; the parent owns fixture/profile/result cleanup.
const { app, BrowserWindow, dialog, ipcMain } = require("electron");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const {
  NEWLINE_DIAGNOSTICS_MODE,
  installPackagedEquivalentNewlineDiagnostics,
} = require("./f22-measurement-mode");

const WORKER_VERSION = 1;
const args = process.argv.slice(2);
const marker = args.indexOf("--f22-worker");
const jobPath = marker >= 0 ? args[marker + 1] : null;

if (!jobPath) {
  console.error("F22 worker must be run by node bench/run-f22-shutdown.js");
  process.exit(2);
}

let job;
try {
  job = JSON.parse(fs.readFileSync(jobPath, "utf8"));
} catch (error) {
  console.error(`F22 worker could not read job: ${error.message}`);
  process.exit(2);
}

if (
  job.protocolVersion !== WORKER_VERSION ||
  !job.token ||
  !job.profile ||
  !job.resultFile ||
  !job.digest ||
  (job.fixtureKind !== "primary" && job.fixtureKind !== "crlf")
) {
  console.error("F22 worker received an invalid job envelope");
  process.exit(2);
}
if (job.newlineDiagnostics !== NEWLINE_DIAGNOSTICS_MODE) {
  console.error(`F22 worker requires job.newlineDiagnostics=${NEWLINE_DIAGNOSTICS_MODE}`);
  process.exit(2);
}

// This must happen before main.js creates its window. The parent created and
// checked this unique empty profile while holding the benchmark lock.
fs.mkdirSync(job.profile, { recursive: true });
app.setPath("userData", job.profile);
if (path.resolve(app.getPath("userData")) !== path.resolve(job.profile)) {
  console.error("F22 worker could not select its unique userData profile");
  process.exit(2);
}

const { __shutdown } = require("../src/main.js");
const newlineDiagnostics = installPackagedEquivalentNewlineDiagnostics(ipcMain);
const { OwnedDialogs } = require("../src/owned-dialogs");
const failures = [];
const lifecycle = [];
let phase = "startup";
let lifecycleExitResult = null;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function fail(reason, detail) {
  failures.push(detail ? `${reason}: ${detail}` : reason);
}

function finite(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function verifyFixtures() {
  if (
    !Array.isArray(job.files) ||
    !Array.isArray(job.fixtureBytes) ||
    !Array.isArray(job.fixtureDigests) ||
    job.files.length !== job.tabCount ||
    job.fixtureBytes.length !== job.files.length ||
    job.fixtureDigests.length !== job.files.length
  ) {
    throw new Error("fixture manifest is incomplete");
  }
  const fixtures = job.files.map((file, index) => {
    const bytes = fs.statSync(file).size;
    const fileDigest = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
    if (bytes !== job.fixtureBytes[index] || fileDigest !== job.fixtureDigests[index]) {
      throw new Error(`fixture mismatch ${path.basename(file)}`);
    }
    if (job.fixtureKind !== "crlf" && bytes !== job.fixtureRequestedBytes) {
      throw new Error(`fixture target mismatch ${path.basename(file)} bytes=${bytes}`);
    }
    if (job.fixtureKind === "crlf" && bytes <= job.fixtureRequestedBytes) {
      throw new Error(`CRLF framing mismatch ${path.basename(file)} bytes=${bytes}`);
    }
    return { file: path.basename(file), bytes, digest: fileDigest };
  });
  return fixtures;
}

function replaceMethod(target, name, impl) {
  const own = Object.getOwnPropertyDescriptor(target, name);
  Object.defineProperty(target, name, {
    value: impl,
    writable: true,
    configurable: true,
    enumerable: own ? own.enumerable : false,
  });
  return () => {
    if (own) Object.defineProperty(target, name, own);
    else delete target[name];
  };
}

async function waitUntil(predicate, timeoutMs) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await predicate()) return true;
    await sleep(10);
  }
  return false;
}

async function quiesce(exec) {
  return exec(`
    (async () => {
      for (let frame = 0; frame < 3; frame += 1) {
        await new Promise(requestAnimationFrame);
      }
      const loading = document.getElementById("loadingScreen");
      return !loading || !loading.classList.contains("active");
    })()
  `);
}

async function generationRoundTrip(exec) {
  const deadlineMs = 2000;
  const started = process.hrtime.bigint();
  const deadlineError = () => new Error(`Approval generation liveness probe exceeded ${deadlineMs}ms`);
  let timer;
  try {
    const generation = await Promise.race([
      new Promise((_, reject) => { timer = setTimeout(() => reject(deadlineError()), deadlineMs); }),
      exec("window.markaloo.getQuitApprovalGeneration()"),
    ]);
    const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;
    if (elapsedMs >= deadlineMs) throw deadlineError();
    if (!Number.isSafeInteger(generation) || generation <= 0 ||
        generation !== __shutdown.state().rendererGeneration) {
      throw new Error(`Unexpected approval generation in liveness probe: ${generation}`);
    }
    return elapsedMs;
  } finally {
    clearTimeout(timer);
  }
}

async function admittedFixtureDigests() {
  const encoder = new TextEncoder();
  const receipts = [];
  for (const tab of window.CustomTabs.getTabs()) {
    const bytes = encoder.encode(tab.originalContent);
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    receipts.push({
      filePath: tab.filePath, bytes: bytes.byteLength,
      digest: Array.from(hash, byte => byte.toString(16).padStart(2, "0")).join(""),
    });
  }
  return receipts;
}

function fixtureDigestsMatch(receipts, files, sizes, digests) {
  return Array.isArray(receipts) && receipts.length === files.length &&
    receipts.every((receipt, index) => receipt?.filePath === files[index] &&
      receipt.bytes === sizes[index] && receipt.digest === digests[index]);
}

function observeApprovalReplies(win, generation, receive) {
  const contents = win.webContents;
  const frame = contents.mainFrame;
  const observe = (event, reply) => {
    if (event.sender === contents && event.senderFrame === frame &&
        reply?.gen === generation && Number.isSafeInteger(reply.id)) receive(reply);
  };
  ipcMain.prependListener("quit-approval-response", observe);
  return () => ipcMain.removeListener("quit-approval-response", observe);
}

async function requestApproval(win, generation, id) {
  const dispatchToken = id; // Every synthetic request in this worker has a unique, increasing id.
  let started;
  let timedReply;
  const stop = observeApprovalReplies(win, generation, reply => {
    if (reply.id === id && reply.dispatchToken === dispatchToken) {
      timedReply = { answer: reply, elapsedMs: Number(process.hrtime.bigint() - started) / 1e6 };
    }
  });
  try {
    started = process.hrtime.bigint();
    win.webContents.send("quit-approval-request", { id, reason: "window-close", gen: generation, dispatchToken });
    if (!await waitUntil(() => timedReply, 2000)) {
      throw new Error(`Approval control did not receive request ${id}`);
    }
    return timedReply;
  } finally {
    stop();
  }
}

async function setUpTabs(win, exec, files) {
  let pickerCalls = 0;
  const restorePicker = replaceMethod(dialog, "showOpenDialog", async owner => {
    if (owner !== win || ++pickerCalls !== 1) throw new Error("Unexpected F22 file picker");
    return { canceled: false, filePaths: files };
  });
  const originalMessageBox = dialog.showMessageBox;
  const restoreConfirm = replaceMethod(dialog, "showMessageBox", (owner, options) =>
    owner === win && options?.title === "Large document"
      ? Promise.resolve({ response: 0 })
      : originalMessageBox.call(dialog, owner, options));
  try {
    await exec(`
      (() => {
        const actualRender = window.renderMarkdown;
        if (typeof actualRender !== "function" || window.CustomTabs.getTabs().length !== 0 ||
            window.CustomTabs.__inEditMode()) throw new Error("F22 did not start with a clean View window");
        window.__f22Setup = { actualRender, suppressedRenders: 0 };
        // Admit the actual files, but keep parsing out of the shutdown workload.
        window.renderMarkdown = () => {
          window.__f22Setup.suppressedRenders += 1;
          return Promise.resolve();
        };
        window.markaloo.openFileDialog();
        return true;
      })()
    `);
    if (!await waitUntil(() => exec(`
      window.CustomTabs.getTabs().length === ${files.length} &&
      window.currentFilePath === ${JSON.stringify(files[0])} &&
      window.__f22Setup.suppressedRenders > 0
    `), 30000)) throw new Error("F22 fixture admission did not finish");
    if (pickerCalls !== 1) throw new Error(`F22 fixture picker was called ${pickerCalls} times`);
    return await exec(`
      (() => {
        const paths = ${JSON.stringify(files)};
        const { getTabs, getActiveTab, getActiveDocumentIdentity } = window.CustomTabs;
        const tabs = getTabs(), first = getActiveTab();
        return {
          tabs: tabs.length,
          pathsMatch: tabs.every((tab, index) => tab.filePath === paths[index]),
          activeMatches: first === tabs[0] && !!getActiveDocumentIdentity(
            first.filePath, window.getReloadRequestSession()),
          originalsMatch: tabs.every(tab => tab.content === tab.originalContent),
          snapshotMatches: window.originalMarkdown === first.originalContent,
          suppressedRenders: window.__f22Setup.suppressedRenders,
          headings: (first.content.match(/^#{1,6}\\s/gm) || []).length,
        };
      })()
    `);
  } finally {
    restoreConfirm();
    restorePicker();
    await exec(`
      if (window.__f22Setup) {
        window.renderMarkdown = window.__f22Setup.actualRender;
        delete window.__f22Setup;
      }
      true
    `);
  }
}

function timingDiagnosis(record) {
  if (!record) return "missing-record";
  if (record.fallbackAt !== null) {
    return record.rendererLateResponseAt !== null
      ? `fallback-${record.fallbackCause}-late-response`
      : `fallback-${record.fallbackCause}-no-response`;
  }
  return record.rendererResponseAt === null ? "no-renderer-response" : "clean-response";
}

async function run() {
  const startedAt = process.hrtime.bigint();
  let win;
  let exec;
  let closes = 0;
  let modals = 0;
  let lastCloseAt = 0n;
  let dirtySample = null;
  const cleanup = [];
  const diagnostics = {
    startupMs: null,
    setup: null,
    setupErrors: [],
    lifecycle,
    samples: [],
  };

  try {
    await app.whenReady();
    win = BrowserWindow.getAllWindows()[0];
    if (!win) throw new Error("main.js did not create its document window");
    const contents = win.webContents;
    const recordSetupError = ({ level, message }) => {
      if (level === "error" && diagnostics.setupErrors.length < 20) {
        diagnostics.setupErrors.push({ phase, message });
      }
    };
    contents.on("console-message", recordSetupError);
    const stopRecordingSetup = () => contents.removeListener("console-message", recordSetupError);
    cleanup.push(stopRecordingSetup);
    win.show();
    win.focus();
    if (typeof win.webContents.setBackgroundThrottling === "function") {
      win.webContents.setBackgroundThrottling(false);
      diagnostics.backgroundThrottlingDisabled = true;
    } else {
      diagnostics.backgroundThrottlingDisabled = false;
    }
    exec = (code) => win.webContents.executeJavaScript(code, true);
    const ready = await waitUntil(() => __shutdown.state().renderer === "ready", 30000);
    if (!ready) throw new Error(`renderer was not ready: ${JSON.stringify(__shutdown.state())}`);
    diagnostics.startupMs = Number(process.hrtime.bigint() - startedAt) / 1e6;

    const recordLifecycle = (kind) => {
      lifecycle.push({
        kind,
        phase,
        atMs: Number(process.hrtime.bigint()) / 1e6,
        isLoading: win.webContents.isLoading(),
        state: __shutdown.state(),
        timing: __shutdown.timing.state(),
      });
    };
    win.on("unresponsive", () => recordLifecycle("unresponsive"));
    win.on("responsive", () => recordLifecycle("responsive"));

    cleanup.push(
      replaceMethod(dialog, "showMessageBox", async () => {
        modals += 1;
        return { response: 1 };
      }),
      replaceMethod(dialog, "showMessageBoxSync", () => {
        modals += 1;
        return 1;
      }),
    );
    if (job.mode !== "lifecycle") {
      cleanup.push(
        replaceMethod(win, "close", () => {
          closes += 1;
          lastCloseAt = process.hrtime.bigint();
        }),
      );
    }

    diagnostics.fixtures = verifyFixtures();
    phase = "setup";
    const fixture = await setUpTabs(win, exec, job.files);
    diagnostics.setup = fixture;
    if (
      fixture.tabs !== job.tabCount ||
      !fixture.pathsMatch ||
      !fixture.activeMatches ||
      !fixture.originalsMatch ||
      !fixture.snapshotMatches ||
      fixture.suppressedRenders !== 1
    ) {
      throw new Error(`fixture invariant failed: ${JSON.stringify(fixture)}`);
    }
    // Hash the admitted strings, not just the disk files: both renderer
    // caches could agree on normalized LF and silently invalidate a CRLF job.
    const admitted = await exec(`(${admittedFixtureDigests.toString()})()`);
    if (!fixtureDigestsMatch(admitted, job.files, job.fixtureBytes, job.fixtureDigests)) {
      throw new Error(`admitted fixture bytes differ from disk: ${JSON.stringify(admitted)}`);
    }
    diagnostics.setup.admittedDigestsVerified = true;
    phase = "barrier";
    if (!(await quiesce(exec))) throw new Error("renderer did not quiesce");
    diagnostics.setup.generationRoundTripMs = await generationRoundTrip(exec);
    if (lifecycle.some((entry) => entry.kind === "unresponsive")) {
      throw new Error(`setup health failed: ${JSON.stringify(lifecycle)}`);
    }
    stopRecordingSetup();

    __shutdown.timing.enable();
    const show = OwnedDialogs.prototype.show;
    cleanup.push(replaceMethod(OwnedDialogs.prototype, "show", function (owner, options) {
      if (owner !== win) return show.call(this, owner, options);
      // Stop the clock where Main asks, before constructing or painting the child.
      const askedAt = process.hrtime.bigint();
      modals += 1;
      const producer = show.call(this, owner, options);
      const sample = dirtySample;
      if (!sample) return producer;
      const state = __shutdown.state();
      const request = this.owners.get(owner)?.active;
      const reply = sample.reply;
      const dirtyCount = reply?.dirtyFiles?.length;
      if (sample.question || sample.replyCount !== 1 || reply?.id !== sample.id ||
          reply.gen !== sample.generation || contents.mainFrame !== sample.frame ||
          state.pendingId !== sample.id || state.pendingReason !== "window-close" ||
          state.pendingDispatchedTo !== sample.generation ||
          state.rendererGeneration !== sample.generation ||
          state.rendererPageSession !== sample.pageSession ||
          request?.options !== options || request.owner !== win || request.sender !== contents ||
          !this.current(request) || options.title !== "Unsaved changes" ||
          options.buttons.length !== 2 || options.buttons[0] !== "Discard changes" ||
          options.buttons[options.cancelId] !== "Cancel" || request.cancelId !== options.cancelId ||
          !Number.isSafeInteger(dirtyCount) || dirtyCount < 1 ||
          options.message !== (dirtyCount === 1 ? `"${reply.dirtyFiles[0]}" has unsaved changes.` :
            `${dirtyCount} open documents have unsaved changes.`)) {
        sample.questionError = `Unexpected owned question: ${options.title}: ${options.message}`;
        return producer;
      }
      sample.askedAt = askedAt;
      sample.question = { id: sample.id, generation: sample.generation, brokerId: request.id };
      this.finish(request, request.cancelId);
      return producer;
    }));
    if (["crlf", "dirty-lf", "dirty-crlf", "edit-lf", "edit-crlf"].includes(job.mode)) {
      cleanup.push(observeApprovalReplies(win, __shutdown.state().rendererGeneration, reply => {
        if (!dirtySample) return;
        dirtySample.replyCount += 1;
        dirtySample.reply = reply;
      }));
    }

    if (job.mode === "lifecycle") {
      const observed = {
        nativeClose: false,
        windowDestroyed: false,
        windowAllClosed: false,
        beforeQuit: false,
        willQuit: false,
      };
      win.once("close", () => { observed.nativeClose = true; });
      win.once("closed", () => { observed.windowDestroyed = true; });
      app.prependOnceListener("window-all-closed", () => {
        observed.windowAllClosed = true;
      });
      app.once("before-quit", () => { observed.beforeQuit = true; });
      app.once("will-quit", () => {
        observed.willQuit = true;
        lifecycleExitResult = {
          status:
            observed.nativeClose &&
            observed.windowDestroyed &&
            observed.windowAllClosed &&
            observed.beforeQuit
              ? "ok"
              : "failed",
          diagnostics: {
            ...diagnostics,
            lifecycleControl: observed,
            samples: [{ index: 0, elapsedMs: 0 }],
          },
        };
      });
      phase = "sample";
      win.close();
      return;
    }
    const closeClean = async (sampleIndex, warmup) => {
      phase = warmup ? "warmup" : "sample";
      __shutdown.reset();
      closes = 0;
      const modalBefore = modals;
      const lifecycleBefore = lifecycle.length;
      const beforeId = __shutdown.state().lastRequestId;
      const event = { prevented: false, preventDefault() { this.prevented = true; } };
      const started = process.hrtime.bigint();
      win.emit("close", event);
      const continued = await waitUntil(() => closes === 1, 2000);
      const state = __shutdown.state();
      const request = __shutdown.timing.state().requests.at(-1);
      const sample = {
        index: sampleIndex,
        warmup,
        elapsedMs: continued ? Number(lastCloseAt - started) / 1e6 : null,
        modalDelta: modals - modalBefore,
        prevented: event.prevented,
        state,
        request,
        timingDiagnosis: timingDiagnosis(request),
        lifecycle: lifecycle.slice(lifecycleBefore),
      };
      if (
        !continued ||
        !event.prevented ||
        sample.modalDelta !== 0 ||
        state.lastRequestId !== beforeId + 1 ||
        state.settleWhy !== "clean" ||
        !request ||
        request.rendererDispatchedAt === null ||
        request.rendererResponseAt === null ||
        request.settledAt === null ||
        request.continuationInvokedAt === null ||
        request.fallbackAt !== null ||
        request.rendererLateResponseAt !== null ||
        sample.lifecycle.some((entry) => entry.kind === "unresponsive")
      ) {
        throw new Error(`shutdown protocol failed: ${JSON.stringify(sample)}`);
      }
      return sample;
    };
    const closeDirty = async (index, timeoutMs, expectedNames) => {
      phase = "sample";
      __shutdown.reset();
      const state = __shutdown.state();
      const sample = {
        id: state.lastRequestId + 1,
        generation: state.rendererGeneration,
        pageSession: state.rendererPageSession,
        frame: contents.mainFrame,
        replyCount: 0,
      };
      dirtySample = sample;
      const modalBefore = modals;
      const event = { prevented: false, preventDefault() { this.prevented = true; } };
      const started = process.hrtime.bigint();
      try {
        win.emit("close", event);
        const settled = await waitUntil(() => sample.questionError ||
          (sample.question && __shutdown.state().pendingId === 0), timeoutMs);
        const request = __shutdown.timing.state().requests.at(-1);
        if (!settled || sample.questionError || !sample.question || modals !== modalBefore + 1 ||
            !event.prevented || request?.id !== sample.id || request.reason !== "window-close" ||
            request.rendererDispatchedAt === null || request.rendererResponseAt === null ||
            request.fallbackAt !== null || request.settledAt === null ||
            request.rendererLateResponseAt !== null || request.continuationInvokedAt !== null ||
            __shutdown.state().settleWhy !== "user") {
          throw new Error(`Dirty close failed: ${JSON.stringify({
            mode: job.mode, event, request, question: sample.question,
            questionError: sample.questionError, replyCount: sample.replyCount, lifecycle,
          })}`);
        }
        diagnostics.samples.push({
          index, elapsedMs: Number(sample.askedAt - started) / 1e6, prevented: event.prevented,
          request, question: sample.question,
        });
        const names = sample.reply?.dirtyFiles;
        if (sample.replyCount !== 1 || sample.reply?.id !== sample.id ||
            !Array.isArray(names) || names.length !== expectedNames.length ||
            !expectedNames.every((name, at) => name === names[at])) {
          throw new Error(`Dirty filename oracle failed: ${JSON.stringify({
            index, expected: expectedNames, actual: names, replyCount: sample.replyCount,
          })}`);
        }
        return names;
      } finally {
        dirtySample = null;
      }
    };

    if (job.mode === "cold") {
      diagnostics.samples.push(await closeClean(0, false));
    } else if (job.mode === "warm") {
      for (let index = 0; index < 10; index += 1) await closeClean(index, true);
      phase = "barrier";
      if (!(await quiesce(exec))) throw new Error("warm renderer did not quiesce");
      diagnostics.warmGenerationRoundTripMs = await generationRoundTrip(exec);
      for (let index = 0; index < 40; index += 1) {
        diagnostics.samples.push(await closeClean(index, false));
      }
    } else if (job.mode === "listener") {
      phase = "control";
      // This control includes real IPC. It is not the historical direct
      // listener timer, nor does it time the budgeted Main close path.
      const generation = __shutdown.state().rendererGeneration;
      let answers = 0;
      const stopCounting = observeApprovalReplies(win, generation, () => { answers += 1; });
      try {
        for (let index = 0; index < 50; index += 1) {
          const { answer, elapsedMs } = await requestApproval(win, generation, 900000000000 + index);
          if (!finite(elapsedMs) || !Array.isArray(answer.dirtyFiles) || answer.dirtyFiles.length) {
            throw new Error(`Listener control received an invalid clean reply: ${JSON.stringify(answer)}`);
          }
          if (index >= 10) diagnostics.samples.push({ index: index - 10, elapsedMs });
        }
        if (answers !== 50) throw new Error(`Listener control received ${answers} replies, expected 50`);
      } finally {
        stopCounting();
      }
      diagnostics.listenerControl = {
        measurement: "approval-ipc-round-trip",
        answers,
        dirtyFiles: 0,
      };
    } else if (job.mode === "anti") {
      phase = "control";
      const generation = __shutdown.state().rendererGeneration;
      const filename = await exec(`
        (() => {
          const tab = window.CustomTabs.getTabs().at(-1);
          tab.content = tab.originalContent.slice(0, -1) + "X";
          // The shutdown snapshot folds the active View source back over its tab.
          window.originalMarkdown = window.CustomTabs.getActiveTab().content;
          return tab.filename;
        })()
      `);
      let proof;
      try {
        const { answer } = await requestApproval(win, generation, 950000000000);
        proof = { filename, dirtyFiles: answer.dirtyFiles };
      } finally {
        await exec(`
          (() => {
            const tab = window.CustomTabs.getTabs().at(-1);
            tab.content = tab.originalContent;
            tab.hasUnsavedChanges = false;
            window.originalMarkdown = window.CustomTabs.getActiveTab().originalContent;
          })()
        `);
      }
      if (
        !proof ||
        !Array.isArray(proof.dirtyFiles) ||
        proof.dirtyFiles.length !== 1 ||
        proof.dirtyFiles[0] !== proof.filename
      ) {
        throw new Error(`anti-vacuity failed: ${JSON.stringify(proof)}`);
      }
      diagnostics.antiVacuity = proof;
      diagnostics.samples.push({ index: 0, elapsedMs: 0 });
    } else if (job.mode === "crlf") {
      const expectedNames = [diagnostics.fixtures.at(-1).file];
      for (let index = 0; index < 20; index += 1) {
        await exec(`
          (() => {
            const tab = window.CustomTabs.getTabs().at(-1);
            tab.content = tab.originalContent.slice(0, -1) + "X";
            tab.hasUnsavedChanges = false;
            // Keeps the active document's live copy in step with its cache, so
            // the shutdown snapshot folds nothing back over it. A no-op at 25
            // tabs, where the dirtied tab is a background one, and the reason
            // this stays correct if that ever changes.
            window.originalMarkdown = window.CustomTabs.getActiveTab().content;
          })()
        `);
        await closeDirty(index, 2000, expectedNames);
        await exec(`
          (() => {
            const tab = window.CustomTabs.getTabs().at(-1);
            tab.content = tab.originalContent;
            tab.hasUnsavedChanges = false;
            window.originalMarkdown =
              window.CustomTabs.getActiveTab().originalContent;
          })()
        `);
      }
    } else if (
      job.mode === "dirty-lf" ||
      job.mode === "dirty-crlf" ||
      job.mode === "edit-lf" ||
      job.mode === "edit-crlf"
    ) {
      // THE ACTIVE DOCUMENT'S REAL RECONCILIATION PATH. The dirty-* modes put
      // every tab's text in through `tab.content`, which is the background-tab
      // path - correct for the 24 tabs nobody is looking at, but it never
      // reaches the branch of snapshotActiveTab() that matters most: the one
      // that reconciles the EDITOR against the cache. The edit-* modes enter
      // real edit mode (the same `.content-wrapper.split-view` class
      // renderer.js toggles, which is what inEditMode() reads) and put the
      // active tab's edit into the textarea, so the close pays the genuine
      // textarea-vs-cache comparison on a 2 MB document. The other 24 tabs are
      // still late-edited in the background, and the filename oracle still
      // demands all 25.
      const editMode = job.mode === "edit-lf" || job.mode === "edit-crlf";
      // THE TERMINAL CHARACTER THE EDITOR HOLDS, and it is deliberately not in
      // EDIT_ALPHABET below. The editor buffer is written ONCE (see the setup
      // block); every sample then rewrites the CACHE to a different terminal
      // character, so the fold always finds the live copy and the cache
      // disagreeing and always performs a real 2 MB reconciliation. If the two
      // could ever coincide, that sample would measure a no-op.
      const EDITOR_TERMINAL = "~";
      if (editMode) {
        // MODE IS CONFIGURED BEFORE THE GIANT BUFFER EXISTS ANYWHERE NEAR THE
        // EDITOR, and configuring it renders nothing: `.content-wrapper
        // .split-view` is the class renderer.js toggles and the class
        // inEditMode() reads, and adding it does not re-run the preview.
        //
        // THE EDITOR'S BOX IS THEN TAKEN OUT OF LAYOUT for the duration. This
        // is the one accommodation this observation makes, and it is disclosed
        // rather than implied: laying out two million characters of text costs
        // Chromium SECONDS, the renderer cannot answer a liveness ping while it
        // does so, and the run's own health check - correctly - fails on that.
        // Measured: two `unresponsive` lifecycle events per worker, about five
        // seconds apart, on a sample loop whose measured work was six
        // milliseconds. Nothing in the shutdown scan reads layout: it reads
        // `editor.value` and compares strings, and that path is untouched by
        // whether the box is painted. `editorRendered` records the choice so
        // the parent can assert it rather than inherit an assumption.
        const entered = await exec(`
          (() => {
            const wrapper = document.querySelector(".content-wrapper");
            if (!wrapper || !window.markdownEditor) return null;
            wrapper.classList.add("split-view");
            window.__f22EditorDisplay = window.markdownEditor.style.display;
            window.markdownEditor.style.display = "none";
            return {
              splitView: wrapper.classList.contains("split-view"),
              inEditMode: window.CustomTabs.__inEditMode(),
              editorRendered: window.markdownEditor.offsetParent !== null,
              editorLength: window.markdownEditor.value.length,
            };
          })()
        `);
        if (
          !entered ||
          entered.inEditMode !== true ||
          entered.splitView !== true ||
          entered.editorRendered !== false
        ) {
          throw new Error(`edit-mode setup failed: ${JSON.stringify(entered)}`);
        }
        // THE 2 MB BUFFER GOES IN ONCE, HERE, IN SETUP - not on every sample.
        // Re-assigning it per sample was the other half of the hang, and it was
        // never necessary: what the timed window has to pay is the READ and the
        // COMPARISON of two 2 MB documents, and those happen whether or not the
        // buffer was rewritten first.
        const loaded = await exec(`
          (() => {
            const active = window.CustomTabs.getActiveTab();
            const edited =
              active.originalContent.slice(0, -1) + ${JSON.stringify(EDITOR_TERMINAL)};
            window.markdownEditor.value = edited;
            // Flattened here, outside the timed window, for the same reason the
            // background tabs are: a cons or sliced string would otherwise pay
            // a 2 MB flatten inside sameDocument that a real edited document,
            // held flat by the editor, never pays.
            window.markdownEditor.value.indexOf("\\u0000");
            return {
              editorLength: window.markdownEditor.value.length,
              endsWithTerminal: window.markdownEditor.value.endsWith(
                ${JSON.stringify(EDITOR_TERMINAL)},
              ),
            };
          })()
        `);
        if (!loaded || loaded.endsWithTerminal !== true || loaded.editorLength < 1000) {
          throw new Error(`edit-mode buffer setup failed: ${JSON.stringify(loaded)}`);
        }
        entered.editorLength = loaded.editorLength;
        // AND THEN WAIT FOR THE RENDERER TO GO QUIET. Two animation frames plus
        // a round trip: the frames prove a render cycle completed, the round
        // trip proves the main thread is answering again. Everything above is
        // setup, and the health check below must see a settled renderer before
        // the first sample rather than a busy one.
        await exec(`
          new Promise((resolve) => {
            requestAnimationFrame(() =>
              requestAnimationFrame(() => setTimeout(() => resolve(true), 0)),
            );
          })
        `);
        await exec(`window.CustomTabs.getTabs().length`);
        diagnostics.editSetup = entered;
      }
      // WORST CASE: EVERY OPEN DOCUMENT EDITED, EVERY SAMPLE, AT EQUAL LENGTH.
      // Three separate fast paths have to be defeated for this to measure what
      // it claims to, and each of them was measured rather than assumed:
      //
      //  - THE MEMO. isDirty() caches on the exact (content, originalContent)
      //    pair, compared by VALUE. Re-assigning the same text is therefore a
      //    HIT, not a miss, however many new string objects it builds - so the
      //    edited VALUE has to differ from the previous sample's. It cycles
      //    through EDIT_ALPHABET below.
      //  - LENGTH. `a === b` on strings of different lengths returns without
      //    reading a byte, and so does the memo's own comparison. An edit that
      //    lengthens the document therefore measures nothing but the two
      //    indexOf scans. Replacing the final character keeps the lengths
      //    equal, so every comparison in the chain runs to completion.
      //  - LAZY STRINGS. `slice()` yields a sliced string and `+ "A"` a cons
      //    string, both unflattened; the first read inside sameDocument would
      //    otherwise pay a 2 MB flatten that a real edited document - held flat
      //    by the editor - never pays. `indexOf` on an absent character forces
      //    the flatten, and it happens in setup, outside the timed window.
      const EDIT_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
      const expectedNames = diagnostics.fixtures.map(fixture => fixture.file);
      const oracle = { samples: 0, dirtyFiles: null };
      const editReconciled = { samples: 0, length: 0 };
      try {
        // No untimed edit warm-up: in the 2026-12-06 Sandbox A/B, adding ten
        // closes tripped the existing edit-lf unresponsive check late in the
        // 30-close lane in every run; diagnostics-off alone passed 4 of 5 A/B
        // runs, 9 of 10 including the final runs. See bench/BASELINE.md.
        for (let index = 0; index < 20; index += 1) {
          const editChar = EDIT_ALPHABET[index % EDIT_ALPHABET.length];
          const dirtied = await exec(`
            (() => {
              const tabs = window.CustomTabs.getTabs();
              for (const tab of tabs) {
                tab.content = tab.originalContent.slice(0, -1) + ${JSON.stringify(editChar)};
                tab.hasUnsavedChanges = false;
                tab.content.indexOf("\\u0000");
              }
              const active = window.CustomTabs.getActiveTab();
              if (${editMode ? "true" : "false"}) {
                // THE EDITOR IS NOT TOUCHED HERE. Its 2 MB buffer was written
                // once in setup and ends in a character no sample ever writes,
                // so the cache assignment above has just made the live copy and
                // the cache disagree - which is exactly the state
                // snapshotActiveTab() has to reconcile, and it will read and
                // compare both documents in full to do it. Rewriting the
                // textarea per sample bought nothing and cost a multi-second
                // relayout that the run's own liveness check failed on.
                window.markdownEditor.value.indexOf("\\u0000");
              } else {
                // The ACTIVE tab's edit has to exist where a view-mode edit
                // really lives, or the shutdown snapshot folds the pristine
                // text back over it and reports that one document clean -
                // which would silently make this a 24-of-25 measurement.
                window.originalMarkdown = active.content;
              }
              return tabs.every(tab => tab.content.length === tab.originalContent.length)
                ? tabs.length
                : -1;
            })()
          `);
          if (dirtied !== job.tabCount) {
            throw new Error(`all-dirty setup dirtied ${dirtied} of ${job.tabCount}`);
          }
          // THE ANSWER IS THE ORACLE. A close that raised the modal proves a
          // dialog appeared, not that anything was scanned - so the exact list
          // the renderer sent is read back and compared, by the parent, against
          // the exact fixture filenames. Every sample must produce the same
          // list; a run whose answer drifted measured two workloads and can
          // average neither.
          const answered = await closeDirty(index, 20000, expectedNames);
          if (oracle.dirtyFiles === null) {
            oracle.dirtyFiles = answered;
          } else if (JSON.stringify(oracle.dirtyFiles) !== JSON.stringify(answered)) {
            throw new Error(
              `all-dirty oracle drifted: ${JSON.stringify(oracle.dirtyFiles)} then ${JSON.stringify(answered)}`,
            );
          }
          oracle.samples += 1;
          if (editMode) {
            // THE RECONCILIATION IS WITNESSED, NOT ASSUMED. The editor holds a
            // buffer ending in a character no sample ever writes to the cache,
            // so a cache that now ends in it can only have been adopted from
            // the editor - which is proof that snapshotActiveTab() really took
            // the edit-mode branch and really read the 2 MB textarea. Without
            // this the observation could measure a view-mode fold and report an
            // edit-mode number.
            const reconciled = await exec(`
              (() => {
                const active = window.CustomTabs.getActiveTab();
                return {
                  adopted: active.content.endsWith(${JSON.stringify(EDITOR_TERMINAL)}),
                  length: active.content.length,
                };
              })()
            `);
            if (!reconciled || reconciled.adopted !== true) {
              throw new Error(
                `edit-mode sample ${index} did not reconcile the editor into the cache: ` +
                  JSON.stringify(reconciled),
              );
            }
            editReconciled.samples += 1;
            editReconciled.length = reconciled.length;
          }
          await exec(`
            (() => {
              for (const tab of window.CustomTabs.getTabs()) {
                tab.content = tab.originalContent;
                tab.hasUnsavedChanges = false;
              }
              const active = window.CustomTabs.getActiveTab();
              window.originalMarkdown = active.originalContent;
              // THE EDITOR IS LEFT ALONE IN EDIT MODE. Its buffer is written
              // once, in setup; rewriting 2 MB into a textarea here would put
              // the multi-second relayout back into the loop, which is the
              // defect this whole arrangement exists to remove.
              if (window.markdownEditor && ${editMode ? "false" : "true"}) {
                window.markdownEditor.value = active.originalContent;
              }
              return true;
            })()
          `);
        }
      } finally {
        await exec(`
          (() => {
            // Leave the window exactly as it was found: an edit-mode class that
            // outlived its observation would silently change what every later
            // job in this process measures, and an editor left out of layout
            // would hide a real render cost from whatever ran next.
            const wrapper = document.querySelector(".content-wrapper");
            if (wrapper) wrapper.classList.remove("split-view");
            if (window.markdownEditor && typeof window.__f22EditorDisplay === "string") {
              window.markdownEditor.value = "";
              window.markdownEditor.style.display = window.__f22EditorDisplay;
            }
            delete window.__f22EditorDisplay;
            return true;
          })()
        `);
      }
      diagnostics.dirtyOracle = oracle;
      if (editMode) diagnostics.editReconciled = editReconciled;
    } else {
      throw new Error(`unsupported primary mode ${job.mode}`);
    }

    phase = "complete";
    if (lifecycle.some((entry) => entry.kind === "unresponsive")) {
      throw new Error(`unresponsive lifecycle event: ${JSON.stringify(lifecycle)}`);
    }
    writeResult("ok", diagnostics);
  } catch (error) {
    fail("worker exception", error.stack || String(error));
    writeResult("failed", diagnostics);
  } finally {
    __shutdown.timing.disable();
    while (cleanup.length) cleanup.pop()();
  }
}

function writeResult(status, diagnostics) {
  const result = {
    protocolVersion: WORKER_VERSION,
    token: job.token,
    id: job.id,
    mode: job.mode,
    point: job.point,
    digest: job.digest,
    pid: process.pid,
    status,
    failures,
    diagnostics: { ...diagnostics, newlineDiagnostics: { ...newlineDiagnostics } },
  };
  const temporary = `${job.resultFile}.tmp-${process.pid}`;
  try {
    fs.writeFileSync(temporary, JSON.stringify(result), "utf8");
    fs.renameSync(temporary, job.resultFile);
  } catch (error) {
    console.error(`F22 worker could not atomically publish result: ${error.message}`);
    process.exitCode = 1;
    return;
  }
  process.exitCode = status === "ok" ? 0 : 1;
}

process.once("exit", () => {
  if (lifecycleExitResult) {
    writeResult(lifecycleExitResult.status, lifecycleExitResult.diagnostics);
  }
});

app.whenReady().then(run).then(() => {
  if (job.mode === "lifecycle") {
    // THE LIFECYCLE WORKER STILL HAS TO DIE. Its whole point is to reach real
    // application termination through the product's own path, so it must not be
    // exited from here - but if that path does not complete, this process would
    // sit on the machine holding the parent's exclusivity open until the
    // parent's timeout killed it. The watchdog is a long backstop, not a
    // schedule: a lifecycle quit that is working finishes in milliseconds, and
    // anything still here after this has already failed.
    //
    // DELIBERATELY REFERENCED. It was unref'd, which makes it a timer that only
    // fires if something else is already keeping the loop alive - precisely not
    // guaranteed for the case it exists to cover. A successful lifecycle quit
    // ends the process through app.quit() long before this, so holding a handle
    // costs a working run nothing.
    setTimeout(() => {
      console.error("F22 lifecycle worker did not terminate through the product path");
      app.exit(process.exitCode || 1);
    }, 30000);
    return;
  }
  setTimeout(() => app.exit(process.exitCode || 0), 20).unref?.();
}).catch((error) => {
  // run() handles its own failures, so reaching here means the failure was in
  // the teardown itself. A worker that neither published nor exited is the one
  // outcome the parent cannot resolve except by timing out and killing it, so
  // this exits explicitly rather than leaving the process on the machine.
  console.error(
    "F22 worker teardown failed:",
    error && error.stack ? error.stack : error,
  );
  app.exit(process.exitCode || 1);
});
