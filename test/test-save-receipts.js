"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { getEventListeners } = require("node:events");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { queryObjects } = require("node:v8");
const { createHash } = crypto;
const { createSaveReceipts, exactSaveBody } = require("../src/save-receipts");
const cases = [];
const test = (name, run) => cases.push({ name, run });

const request = (slot, id, previous = null) => ({
  slot, id, previous, owner: `page\0tab\0doc`, sourceRevision: id, length: 9,
});

test("UTF-16 identity and UTF-8 round trip describe the same exact source", () => {
  const source = "\ufeffA\r\nB\nZ\r\n";
  const length = Buffer.alloc(8);
  length.writeBigUInt64LE(BigInt(source.length));
  const expected = createHash("sha256").update(length).update(source, "utf16le").digest("hex");
  assert.equal(exactSaveBody(source).hash, expected);
  assert.deepEqual(exactSaveBody(source).bytes, Buffer.from(source, "utf8"));
  assert.notEqual(exactSaveBody(source.replace("\r\n", "\n\r")).hash, expected);
  assert.equal(exactSaveBody("\ud800"), null);
});

test("a live slot blocks reuse and a lost final reply survives unrelated saves", () => {
  const receipts = createSaveReceipts(2);
  const first = receipts.reserve(request(0, 1));
  assert.ok(first);
  assert.equal(receipts.reserve(request(0, 99)), null);
  assert.equal(receipts.reserve(request(2, 100)), null);
  assert.equal(receipts.lookup(0, 1, first.token), first);
  receipts.finish(first, "verified outcome");
  assert.equal(receipts.release(first), null, "an unacknowledged outcome still pins the slot");
  assert.equal(receipts.acknowledge(first, "changed outcome"), false);
  assert.equal(receipts.acknowledge(first, "verified outcome"), true);
  assert.equal(receipts.acknowledge(first, "verified outcome"), true);
  const lostReply = receipts.release(first);
  assert.ok(lostReply);
  assert.equal(receipts.hasPending(), false);
  assert.equal(Object.hasOwn(receipts.lookup(0, 1, first.token), "outcome"), false,
    "the released slot retains no outcome object");
  let previous = null;
  for (let id = 2; id < 40; id++) {
    const next = receipts.reserve(request(1, id, previous));
    assert.ok(next, "the unobserved release did not consume another slot");
    receipts.finish(next, "other outcome");
    assert.equal(receipts.acknowledge(next, "other outcome"), true);
    previous = receipts.release(next).witness;
  }
  assert.deepEqual(receipts.release(receipts.lookup(0, 1, first.token)), lostReply);
  assert.equal(receipts.reserve(request(0, 100)), null, "the old release must have been observed");
  assert.ok(receipts.reserve(request(0, 100, lostReply.witness)));
  assert.equal(receipts.lookup(0, 1, first.token), null);
  assert.equal(receipts.release(first), null, "an old in-memory callback has no authority");
});

test("a body enters a reserved slot only once; late body delivery cannot beat refusal", () => {
  const receipts = createSaveReceipts(1);
  const first = receipts.reserve(request(0, 1));
  assert.equal(receipts.lookup(0, 1, "unrelated"), null);
  assert.equal(receipts.submit(first), true);
  assert.equal(receipts.submit(first), false);
  receipts.finish(first, "uncertain");
  assert.equal(receipts.finish(first, "not written"), false);
  assert.equal(receipts.acknowledge(first, "not written"), false);
  assert.equal(receipts.acknowledge(first, "uncertain"), true);
  const release = receipts.release(first);
  const second = receipts.reserve(request(0, 2, release.witness));
  assert.ok(second);
  assert.equal(receipts.finish(second, "reservation expired"), true);
  assert.equal(receipts.submit(second), false);
});

test("a submitted write records its disposition after page retirement without gaining new receipt authority", () => {
  const receipts = createSaveReceipts(1);
  const old = receipts.reserve(request(0, 1));
  assert.equal(receipts.submit(old), true);
  receipts.retirePage();
  const current = receipts.reserve(request(0, 1));
  assert.ok(current, "the new page has its own slot");
  assert.equal(receipts.lookup(0, 1, old.token), null);
  assert.equal(receipts.finish(old, "verified"), true, "the in-flight callback still owns disposition");
  assert.equal(receipts.finish(old, "uncertain"), false, "detached disposition is immutable");
  assert.equal(receipts.acknowledge(old, "verified"), false);
  assert.equal(current.phase, "reserved", "recording an old effect cannot settle the new page");
});

function source(filename) {
  return fs.readFileSync(path.join(__dirname, "..", "src", filename), "utf8").replace(/\r\n/g, "\n");
}

function between(text, start, end) {
  const from = text.indexOf(start);
  const to = text.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `${start} and ${end} both exist in production source`);
  return text.slice(from, to);
}

async function withDeadline(operation, message) {
  let deadline;
  try {
    return await Promise.race([
      operation,
      new Promise((_, reject) => {
        deadline = setTimeout(() => reject(new Error(message)), 2000);
      }),
    ]);
  } finally {
    clearTimeout(deadline);
  }
}

test("Main reserves the actual selected owner, not a generically known tab", async () => {
  const main = source("main.js");
  const methods = new Map(), queued = [], delivered = [];
  const file = "C:\\fixture\\A.md";
  const frame = { frameTreeNodeId: 10 };
  const sender = {};
  const selected = {
    pageSession: "page", rendererGeneration: 1, tabId: 1,
    documentGeneration: 1, documentRef: "A", pathKey: file, spelling: file,
    selectionGeneration: 3,
  };
  const owners = new Map([[1, { ...selected, readTarget: file }],
    [2, { ...selected, tabId: 2, documentRef: "B", readTarget: file }]]);
  const context = vm.createContext({
    crypto, approvalRendererState: "ready", approvalRendererPageSession: "page", approvalRendererGeneration: 1,
    selectedSaveOwner: null, watchedOwner: selected, watchedFilePath: file,
    knownDocumentOwners: owners, documentOwnerKey: owner => owner.tabId,
    isKnownDocumentOwner: owner => owners.has(owner.tabId),
    isApprovalSender: event => event.sender === sender && event.senderFrame === frame,
    saveLifecycleEpoch: 1, shutdownCommitIngressBlocked: false, deletionEvidenceCapacityLatched: false,
    saveReceipts: createSaveReceipts(2), latestAcceptedSaveSequenceByDocument: new Map(),
    unsubmittedSaves: new Set(), activeSaveCorrelations: new Map(), pendingSaveOutcomeDeliveries: new Map(),
    liveSaveGate: null, SAVE_SUBMISSION_TIMEOUT_MS: 15000,
    saveScopeUnreachableWhy: () => null,
    queueSave: (...args) => queued.push(args),
    clearSaveOutcomeDeliveryAttempt() {},
    deliverSaveOutcome: record => delivered.push(record.payload),
    reconsiderShutdownAfterSaveSettlement() {},
    setTimeout, clearTimeout,
    ipcMain: { on: (channel, handler) => methods.set(channel, handler),
      handle: (channel, handler) => methods.set(channel, handler) },
  });
  vm.runInContext(
    between(main, "function sameDocumentOwner(", "// An owner with a save in flight") +
    between(main, "function validSaveRequestId(", "function clearSaveOutcomeDeliveryAttempt(") +
    between(main, "function releaseSaveOutcomeDelivery(", "function scheduleSaveOutcomeRetry(") +
    between(main, "function queueSaveOutcomeDelivery(", "// WHETHER THE PAGE CAN STILL BE TOLD.") +
    between(main, "function reserveSave(event", 'ipcMain.on("save-markdown-file",') +
    between(main, 'ipcMain.handle("save-markdown-result-ack",', "// IPC HANDLERS - File Watching"),
    context,
  );
  const envelope = {
    path: file, requestId: 1, saveRequestSession: "page", saveSlot: 0, previousRelease: null,
    saveRequest: { ...selected, requestId: 1, sequence: 1, sourceRevision: 0, sourceLength: 4 },
  };
  delete envelope.saveRequest.spelling; // Not a field sent by preload.
  const reserve = (payload, frameArg = frame) => {
    const writes = [];
    methods.get("reserve-markdown-save")({ sender, senderFrame: frameArg,
      set returnValue(value) { writes.push(value); } }, payload);
    assert.equal(writes.length, 1);
    return writes[0];
  };
  assert.equal(reserve(envelope).accepted, false, "watch-like registration without selection cannot reserve");
  context.selectedSaveOwner = selected;
  assert.equal(reserve({ ...envelope, saveRequest: { ...envelope.saveRequest, tabId: 2, documentRef: "B" } }).accepted, false);
  assert.equal(reserve(envelope, { frameTreeNodeId: 11 }).accepted, false);
  assert.equal(queued.length, 0, "the three refusals created no queue work");
  const accepted = reserve(envelope);
  assert.equal(accepted.accepted, true);
  assert.equal(queued.length, 1, "the successful initial reply already holds its queue position");
  assert.equal(queued[0][2], file);
  const event = { sender, senderFrame: frame };
  const handle = { ...envelope, saveToken: accepted.token };
  assert.equal(methods.get("recover-markdown-save")(event, envelope).token, accepted.token);
  methods.get("cancel-markdown-save-submission")(event, { ...handle, saveToken: "foreign" });
  assert.equal(context.unsubmittedSaves.size, 1);
  methods.get("cancel-markdown-save-submission")(event, handle);
  assert.equal(context.unsubmittedSaves.size, 0, "exact cancellation consumed the reservation");
  await withDeadline(queued[0][1](file), "Cancelled Save queue did not settle");
  const outcome = delivered[0];
  assert.equal(outcome.success, false);
  assert.equal(outcome.failurePhase, "pre-write");
  assert.equal(outcome.diskDisposition, "not-written");
  const wrongToken = { ...outcome, saveToken: "foreign" };
  const wrongResult = { ...outcome, saveResultToken: "foreign" };
  assert.equal(methods.get("save-markdown-result-ack")(event, wrongToken), false);
  assert.equal(methods.get("save-markdown-result-ack")(event, wrongResult), false);
  assert.equal(methods.get("save-markdown-result-ack")(event, { ...outcome, diskDisposition: "uncertain" }), false);
  assert.equal(methods.get("save-markdown-result-ack")(event, { ...outcome, conflict: null }), false);
  assert.equal(methods.get("save-markdown-result-ack")(event, outcome), true);
  assert.equal(methods.get("save-markdown-result-ack")(event, outcome), true);
  assert.equal(context.activeSaveCorrelations.size, 1, "ACK alone does not retire owner custody");
  assert.equal(methods.get("release-markdown-save")(event, wrongToken), null);
  assert.equal(methods.get("release-markdown-save")(event, wrongResult), null);
  const release = methods.get("release-markdown-save")(event, outcome);
  assert.deepEqual(methods.get("release-markdown-save")(event, outcome), release);
  assert.equal(context.activeSaveCorrelations.size, 0);
});

for (const [trip, disposition, name, probe] of [
  ["before", "not-written", "denied exclusive create leaves no file and reports not-written"],
  ["after", "uncertain", "Save reports uncertain when validation fails after exclusive create"],
  [null, "verified", "successful exclusive create verifies the exact saved bytes"],
  [null, "not-written", "the fixed Save port refuses malformed text before submitting a body", "malformed"],
  [null, "verified", "the fixed ACK port refuses changed content without consuming its receipt", "changed-ack"],
  [null, "not-written", "an unapproved external version returns a reviewable Save conflict without writing", "disk-conflict"],
  [null, "verified", "an exact approved external version overwrites through the ordinary Save receipt", "overwrite"],
  [null, "not-written", "overwrite re-reads the approved bytes even when disk metadata matches", "overwrite-moved"],
]) test(name, async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "markaloo-save-create-"));
  const filePath = path.join(folder, "new.md");
  try {
    const overwrite = probe === "overwrite" || probe === "overwrite-moved";
    const existing = overwrite || probe === "disk-conflict";
    const observed = "\uFEFFA\r\nDisk version\n";
    const actual = probe === "overwrite-moved" ? observed.replace("Disk", "Next") : observed;
    if (existing) fs.writeFileSync(filePath, actual);
    const main = source("main.js");
    const methods = new Map(), outcomes = [], closed = [], errors = [], queued = [], calls = [];
    const receipts = createSaveReceipts(1);
    const event = { sender: {}, senderFrame: { frameTreeNodeId: 10 } };
    const selected = {
      pageSession: "page", rendererGeneration: 1, tabId: 1, documentGeneration: 1,
      documentRef: "a".repeat(64), selectionGeneration: 1, pathKey: filePath,
    };
    const owner = { ...selected, spelling: filePath };
    let lstatCalls = 0, openedFd = null;
    const context = vm.createContext({
      crypto, Buffer, exactSaveBody, saveReceipts: receipts, liveSaveGate: null,
      approvalRendererState: "ready", approvalRendererPageSession: "page", approvalRendererGeneration: 1,
      selectedSaveOwner: owner, watchedOwner: owner, watchedFilePath: filePath,
      knownDocumentOwners: new Map([[1, { ...owner, readTarget: filePath }]]),
      documentOwnerKey: entry => entry.tabId, isKnownDocumentOwner: entry => entry === owner,
      saveLifecycleEpoch: 1, shutdownCommitIngressBlocked: false, SAVE_SUBMISSION_TIMEOUT_MS: 15000,
      activeSaveCorrelations: new Map(), latestAcceptedSaveSequenceByDocument: new Map(), unsubmittedSaves: new Set(),
      pendingSaveOutcomeDeliveries: new Map(), activeSaveVerifications: new Map(),
      isApprovalSender: senderEvent => senderEvent === event,
      saveScopeUnreachableWhy: () => null, saveScopeState: () => null, saveScopeLifecycleExpired: () => false,
      canonicalFileKey: name => name, resolveCanonicalFileKey: name => name, resolveCanonicalFilePath: name => name,
      documentHasSaveBaseline: () => existing, documentDeletionUnresolved: () => false,
      conflictsWithDocumentBaseline: () => existing, markDocumentChangedExternally() {},
      rememberVerifiedSaveVersion: () => filePath,
      deliverSaveOutcome: record => outcomes.push({ ...record.payload, saveResultAttempt: 1 }),
      queueSave: (name, run, key) => queued.push({ name, run, key }),
      reconsiderShutdownAfterSaveSettlement() {},
      deletionEvidenceCapacityLatched: false, saveAuthorityLatchReason: "full", deletionEvidenceCapacityLatchWhy: "test",
      noteDeletionEvidenceCapacityRefusal() {}, watchingPaused: true, MAX_STABLE_FILE_READ_ATTEMPTS: 2,
      console: { error: (...args) => errors.push(args), log() {}, warn() {} },
      ipcMain: { on: (channel, handler) => methods.set(channel, handler),
        handle: (channel, handler) => methods.set(channel, handler) },
      setTimeout, clearTimeout,
      fs: {
        ...fs,
        openSync(...args) { openedFd = fs.openSync(...args); return openedFd; },
        closeSync(fd) { fs.closeSync(fd); closed.push(fd); },
        promises: {
          ...fs.promises,
          async lstat(name) {
            lstatCalls++;
            if ((trip === "before" && lstatCalls === 2) || (trip === "after" && lstatCalls === 3)) {
              assert.equal(fs.existsSync(name), trip === "after", "latch fires at the intended disk boundary");
              context.deletionEvidenceCapacityLatched = true;
            }
            return fs.promises.lstat(name);
          },
        },
      },
    });
    vm.runInContext(
      between(main, "function sameDocumentOwner(", "// An owner with a save in flight") +
      between(main, "function diskVersionFromStats(", "function rememberDocumentVersion(") +
      between(main, "function diskVersionChanged(", "function readDocumentStats(") +
      between(main, "function sameDiskVersion(", "function documentContentFromDisk(") +
      between(main, "async function openedHandleMatchesPath(", "function queueSave(") +
      between(main, "function validSaveRequestId(", "function scheduleSaveOutcomeRetry(") +
      between(main, "function queueSaveOutcomeDelivery(", "// WHETHER THE PAGE CAN STILL BE TOLD.") +
      between(main, "class SaveConflictError", "function documentHasSaveBaseline(") +
      between(main, "class ExistingSaveOpenDeniedError", "// IPC HANDLERS - File Watching"),
      context,
    );
    const dispatch = (channel, data) => {
      calls.push({ channel, data });
      return methods.get(channel)(event, data);
    };
    const page = {};
    vm.runInNewContext(source("main-preload.js"), {
      window: page, process: { argv: [], isMainFrame: true }, crypto: crypto.webcrypto, TextEncoder,
      require(module) {
        assert.equal(module, "electron");
        return {
          contextBridge: { exposeInMainWorld(key, api) { page[key] = api; } },
          ipcRenderer: {
            on() {},
            send: dispatch,
            sendSync(channel, data) {
              dispatch(channel, data);
              return event.returnValue;
            },
            invoke: dispatch,
          },
        };
      },
    });
    assert.deepEqual(Object.keys(page), ["markaloo"], "the renderer has no raw IPC escape");
    const api = page.markaloo;
    const content = probe === "malformed" ? "\ud800" : "\uFEFFA\r\nB\n";
    const envelope = {
      path: filePath, requestId: 1, saveRequestSession: selected.pageSession, saveSlot: 0, previousRelease: null,
      saveRequest: { ...selected, requestId: 1, sequence: 1, sourceRevision: 0, sourceLength: content.length },
    };
    const reservation = api.reserveSave(envelope);
    assert.equal(reservation.accepted, true);
    assert.equal(queued.length, 1);
    assert.equal(queued[0].key, filePath);
    const row = receipts.lookup(0, 1, reservation.token);
    const payload = { ...envelope, saveToken: reservation.token, content };
    if (overwrite) payload.overwriteDisk = {
      content: observed,
      diskVersion: context.diskVersionFromStats(fs.statSync(filePath)),
    };
    let rejectedBody = null;
    if (probe === "malformed") {
      try { await api.saveMarkdown(payload); }
      catch (error) { rejectedBody = error.message; }
      api.cancelSaveSubmission(payload);
    } else {
      await api.saveMarkdown(payload);
      assert.equal(calls[1].channel, "save-markdown-file");
      assert.equal(calls[1].data.saveBodyHash, exactSaveBody(content).hash);
      if (overwrite) assert.equal(calls[1].data.overwriteDisk.hash,
        crypto.createHash("sha256").update(observed).digest("hex"));
      assert.equal(row.phase, "submitted");
    }
    assert.equal(context.unsubmittedSaves.size, 0, "the real submission or cancellation consumed the reservation");
    await withDeadline(queued[0].run(queued[0].key), "Save queue did not settle");
    assert.equal(outcomes.length, 1);
    const result = outcomes[0];
    assert.equal(result.success, disposition === "verified", errors[0]?.[1]?.stack ?? result.error);
    assert.equal(result.diskDisposition, disposition);
    if (probe === "disk-conflict") assert.equal(result.diskConflict, true);
    assert.equal(result.failurePhase,
      trip === "after" ? "after-write" : disposition === "not-written" ? "pre-write" : undefined);
    assert.equal(row.phase, "finished");
    if (result.success) {
      assert.equal(result.savedContent, content);
      assert.equal(result.saveBodyHash, exactSaveBody(content).hash);
    }
    const ackCount = () => calls.filter(({ channel }) => channel === "save-markdown-result-ack").length;
    let changedAck = null, changedAckError = null;
    if (probe === "changed-ack") {
      try {
        changedAck = await api.acknowledgeSaveResult({ ...result, savedContent: content.replace("A", "Z") });
      } catch (error) {
        changedAckError = error;
      }
    }
    const prematureAcks = ackCount();
    const phaseBeforeExactAck = row.phase;
    if (result.success) {
      assert.equal(await dispatch("save-markdown-result-ack", {
        ...result, saveBodyHash: exactSaveBody(content + "!").hash,
      }), false, "Main independently rejects a mismatched exact-body proof");
      assert.equal(row.phase, "finished");
    }
    assert.equal(await api.acknowledgeSaveResult(result), true, "the real projected result ACK settles");
    assert.equal(ackCount(), prematureAcks + (result.success ? 2 : 1));
    assert.equal(row.phase, "acknowledged");
    assert.ok(await api.releaseSave(result), "the authentic ACK leaves a final witness");
    assert.equal(receipts.hasPending(), false);
    assert.equal(context.pendingSaveOutcomeDeliveries.size, 0);
    assert.equal(context.activeSaveCorrelations.size, 0);
    assert.equal(errors.length, trip ? 1 : 0);
    assert.equal(lstatCalls, existing ? 1 : probe === "malformed" ? 0 : trip === "before" ? 2 : 3);
    if (existing) {
      assert.deepEqual(fs.readFileSync(filePath), Buffer.from(result.success ? content : actual));
    } else if (disposition === "not-written") {
      assert.equal(openedFd, null);
      assert.equal(fs.existsSync(filePath), false);
    } else {
      assert.deepEqual(closed, [openedFd], "the created handle closed exactly once");
      assert.deepEqual(fs.readFileSync(filePath), trip ? Buffer.alloc(0) : exactSaveBody(content).bytes);
    }
    if (probe === "malformed") {
      assert.equal(rejectedBody, "Save text cannot be encoded exactly as UTF-8");
      assert.equal(calls.some(({ channel }) => channel === "save-markdown-file"), false);
    }
    if (probe === "changed-ack") {
      if (changedAckError) throw changedAckError;
      assert.equal(changedAck, false);
      assert.equal(prematureAcks, 0);
      assert.equal(phaseBeforeExactAck, "finished");
    }
  } finally {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    fs.rmdirSync(folder);
  }
});

test("exact Merge preserves the BOM, duplicate text, and untouched newline spellings", () => {
  const tabs = source("custom-tabs.js");
  const main = source("main.js");
  const ctx = vm.createContext({ TextDecoder });
  vm.runInContext(
    between(tabs, "  function mergeExactSource(", "  function hasSaveConflict(") +
    between(main, "function decodeExactDiskSource(", "// This parser authenticates"), ctx);
  const base = "\uFEFF# Title\r\n\r\nRepeat.\n\nRepeat.\r\n\r\nLast.\n";
  const draft = base.replace("Title", "Draft title");
  const disk = Buffer.from(base.replace("Last.", "Disk edit.").replace("Repeat.\n", "Repeat.\r"));
  const exactDisk = ctx.decodeExactDiskSource(disk);
  assert.ok(Buffer.from(exactDisk).equals(disk));
  assert.equal(ctx.mergeExactSource(base, draft, exactDisk),
    "\uFEFF# Draft title\r\n\r\nRepeat.\r\nRepeat.\r\n\r\nDisk edit.\n");
  assert.equal(ctx.mergeExactSource(base, draft, base.replace("Title", "Disk title")), null);
  assert.equal(ctx.mergeExactSource(base, draft, "\ud800"), null);
  assert.throws(() => ctx.decodeExactDiskSource(Buffer.from([0xff])), { name: "TypeError" });
});

test("Merge refuses an equally valid repeated-line alignment that can overlap the other edit", () => {
  const ctx = vm.createContext({});
  vm.runInContext(between(source("custom-tabs.js"), "  function mergeExactSource(", "  function hasSaveConflict("), ctx);
  const base = "first\nrepeat\nrepeat\nlast\n";
  const draft = "first\nrepeat\nlast\n";
  const disk = "first\nchanged\nrepeat\nlast\n";
  assert.equal(ctx.mergeExactSource(base, draft, disk), null);
});

for (const lateComposition of [true, false]) test(lateComposition
  ? "late Visual composition vetoes active-tab disk adoption and editor replacement"
  : "a settled active editor lets the refreshed exact source reach replacement", async () => {
  const tabsSource = source("custom-tabs.js");
  const version = { mtimeMs: 1 }, newVersion = { mtimeMs: 2 };
  const tab = { id: 1, filePath: "A.md", content: "loaded", diskVersion: version };
  const owner = { pageSession: "page", rendererGeneration: 1, documentGeneration: 1,
    pathKey: tab.filePath, documentRef: "owner" };
  const state = { pathKey: tab.filePath, admission: {}, generation: 1, mutationRevision: 0 };
  const approval = { capability: {} }, effects = [];
  const producer = { composing: false, text: "" };
  let finishRead, finishAttestation, attestationStarted;
  const read = new Promise(resolve => { finishRead = resolve; });
  const attestation = new Promise(resolve => { finishAttestation = resolve; });
  const attesting = new Promise(resolve => { attestationStarted = resolve; });
  const boundary = new Error("stop at synchronous renderer replacement boundary");
  const context = vm.createContext({
    tabs: [tab], activeTabId: 1, latestTabSwitchIntent: 0, pendingConfirmedReload: null,
    pendingActivationTabs: new Set(), appliedDiskAdoptionApprovals: new Set(),
    mayMutateDocument: () => true, isDocumentFrozen: () => false, isDirty: () => false,
    documentState: new Map([[tab, state]]), documentIdentity: () => owner,
    normaliseDiskVersion: disk => disk, sameDiskVersion: (a, b) => a === b,
    liveDocument: () => "loaded", snapshotActiveTab() { effects.push("snapshot"); },
    reserveDocumentIdentity: () => ({ documentGeneration: 2 }),
    async verifyDiskAdoption(target, filePath, content, mtime, diskVersion) {
      assert.equal(target, tab);
      assert.equal(diskVersion, newVersion);
      assert.equal(content, "new exact disk source\r\n");
      attestationStarted();
      return attestation;
    },
    matchesDiskAdoptionApproval: candidate => candidate === approval,
    snapshotTabAdoption: target => ({ ...target }),
    adoptCleanDocument(target, content) {
      target.content = content;
      effects.push("adopt");
      return true;
    },
    restoreTabAdoption(target, prior) { Object.assign(target, prior); effects.push("restore"); },
    abandonDiskAdoption(token) { assert.equal(token, approval.capability); effects.push("abandon"); },
    queuePreHandshakeTrackingAssertion() {},
    notify() { effects.push("blocked"); },
    window: {
      readingViewport: { beginIntent() {} }, getReloadRequestSession: () => "page",
      prepareOwnedEditorRead: () => !producer.composing,
      markaloo: { refreshOwnedTabDiskSnapshot: () => read },
      beginFileOpen(data) {
        assert.equal(data.content, "new exact disk source\r\n");
        effects.push("replace");
        throw boundary;
      },
      completeFileOpen() {},
    },
  });
  vm.runInContext(
    between(tabsSource, "  function refreshTabFromDisk(", "  // Tab Management Functions") +
    between(tabsSource, "  async function switchToTab(", "  // Mirrors main's safeFileLabel."),
    context,
  );
  const switching = context.switchToTab(1).then(value => ({ value }), error => ({ error }));
  finishRead({ status: "changed", content: "new exact disk source\r\n", modifiedTime: 2, diskVersion: newVersion });
  const reachedAttestation = await withDeadline(Promise.race([
    attesting.then(() => true), switching.then(() => false),
  ]), "active refresh never reached attestation");
  assert.equal(reachedAttestation, true, "the test is holding the real refresh attestation");
  assert.equal(tab.content, "loaded", "the attestation is held before adoption");
  if (lateComposition) Object.assign(producer, { composing: true, text: "native preedit" });
  finishAttestation(approval);
  const result = await withDeadline(switching, "active refresh did not settle");
  if (lateComposition) {
    assert.deepEqual(effects, ["snapshot", "blocked", "abandon"]);
    assert.equal(result.value, false);
    assert.deepEqual(producer, { composing: true, text: "native preedit" });
  } else {
    assert.equal(result.error, boundary);
    assert.deepEqual(effects, ["snapshot", "adopt", "replace", "restore", "abandon"]);
  }
  assert.equal(tab.content, "loaded");
  assert.equal(tab.diskVersion, version);
});

function f22SavePreflight() {
  const nativeSuite = fs.readFileSync(path.join(__dirname, "test-tab-refresh.js"), "utf8").replace(/\r\n/g, "\n");
  const context = vm.createContext({});
  vm.runInContext(between(nativeSuite, "function createDeletionEvidencePlan(", "async function deletionEvidencePlanSelfcheck("),
    context);
  return context;
}

test("F22 preflight follows the real Save v2 delivery and receipt handlers", () => {
  const context = f22SavePreflight();
  const classification = context.deriveDeletionContracts({ mainSource: source("main.js") });
  assert.equal(classification.prerequisite.saveResultAdvertised, true);
  assert.equal(classification.prerequisite.saveResultCorrelation, true);
  assert.equal(context.deletionCapabilityClassificationSelfcheck(), true);
});

test("F22 Save matching rejects decoy identity, unprojected results and unbound ACKs", () => {
  assert.equal(f22SavePreflight().saveResultCorrelationSelfcheck(), true);
});

for (const lateProducer of [true, false]) test(lateProducer
  ? "a late foreground producer vetoes clean Reload after attestation"
  : "without a late producer clean Reload reaches the foreground selection", async () => {
  const producer = { draft: "late Visual composition", pending: false };
  const tab = { id: 1, filePath: "A.md", content: "committed" };
  const capability = {}, effects = [];
  const packet = { success: true, path: tab.filePath,
    reloadRequest: { tabId: tab.id, snapshot: tab.content }, content: "changed on disk" };
  const ctx = vm.createContext({
    tabs: [tab], getActiveTab: () => tab,
    validateReloadResult: (incoming, target, active) => {
      assert.equal(target, tab); assert.equal(active, tab);
      assert.equal(incoming.reloadRequest.snapshot, tab.content);
      return null;
    },
    isDocumentFrozen: () => false, mayMutateDocument: () => true,
    pendingConfirmedReload: null, latestTabSwitchIntent: 1,
    reserveDocumentIdentity: () => ({ documentGeneration: 2 }),
    verifyDiskAdoption: async () => {
      assert.equal(producer.pending, false);
      producer.pending = lateProducer;
      return { capability };
    },
    normaliseAdoptionDiskVersion: () => ({}), approvedReloadSnapshotMatches: () => true,
    matchesDiskAdoptionApproval: () => true, captureAnchor: () => { effects.push("anchor"); },
    rendererReloadHandlers: [() => {}], documentState: new Map([[tab, { generation: 1 }]]),
    rejectReloadResult: (_tab, _active, reason) => effects.push(reason),
    abandonDiskAdoption: actual => { assert.equal(actual, capability); effects.push("abandoned"); },
    notify: text => effects.push(text),
    window: {
      getPendingSaveStatus: () => ({ pending: false }),
      hasUnsettledDocumentProducer: () => producer.pending,
      selectStagedFileReload: () => { effects.push("selected"); return null; },
    },
  });
  vm.runInContext(between(source("custom-tabs.js"), "    const handleReloadResult = async", "    const dispatchReloadResult =") +
    "\nglobalThis.handle = handleReloadResult;", ctx);
  await ctx.handle(null, packet);
  assert.deepEqual(effects, lateProducer
    ? ["The editor has an unfinished edit. Its draft was kept; finish it before reloading.", "abandoned"]
    : ["anchor", "selected", "tracking-selection-refused", "abandoned"]);
  assert.equal(producer.draft, "late Visual composition");
  assert.equal(tab.content, "committed");
});

for (const [scenario, name] of [
  ["merge", "a changed exact Merge read cannot advance the baseline or consume the draft"],
  ["late", "a late affirmative Save conflict reply cannot submit an overwrite"],
  ["mermaid", "Use disk verifies raw standalone diagram bytes and restores the fenced editor source"],
]) test(name, async () => {
  const lateReply = scenario === "late", diagram = scenario === "mermaid";
  const tabs = source("custom-tabs.js");
  const filePath = diagram ? "C:\\fixture\\A.mmd" : "C:\\fixture\\A.md";
  const base = diagram ? "```mermaid\nflowchart LR\nA --> B\n```" : "\uFEFF# A\r\n\r\nAlternate.\n";
  const draft = diagram ? base.replace("B", "C") : base.replace("# A", "# B");
  const disk = diagram ? "\uFEFFflowchart LR\r\nA --> D" : base.replace("Alternate.", "Disk edit.");
  const displayDisk = "```mermaid\nflowchart LR\r\nA --> D\n```";
  const tab = { id: 1, filePath, filename: "A.md", content: draft };
  const state = { originalContent: base, reloadConflict: true, saveFailure: false };
  const version = Object.freeze({ dev: 1, ino: 1, size: disk.length, mtimeMs: 2, ctimeMs: 3 });
  const checked = { content: diagram ? disk : disk.replace("\r\n", "\n"), diskVersion: version, modifiedTime: 2 };
  const reads = [{ content: disk, diskVersion: version, modifiedTime: 2 }, checked];
  const notices = [], effects = [];
  let current = true;
  const context = vm.createContext({
    getActiveTab: () => tab, documentState: new WeakMap([[tab, state]]),
    fileHelpers: require("../src/file-helpers-core"),
    inEditMode: () => true, mayMutateDocument: () => true,
    documentIdentity: () => ({ rendererGeneration: 1 }), captureDialogContext: () => () => true,
    snapshotActiveTab() {}, safeDocumentLabel: name => name,
    sameDiskVersion: (first, second) => first === second,
    approvedReloadSnapshotMatches: () => true,
    verifyDiskAdoption: async (_tab, _path, content, _mtime, _version, options) => {
      assert.equal(content, disk);
      assert.equal(options.exactSource, true);
      return { capability: "merge" };
    },
    completeDiskAdoption: () => { effects.push("complete"); return true; },
    installReadingCache: (target, _state, content) => { target.content = content; },
    installOriginalContent: (target, content) => { target.originalContent = content; },
    normaliseNewlines: value => value.replace(/\r\n/g, "\n"),
    isDirty: () => state.dirty, bumpDocumentRevision() {},
    dismissUpdatePrompt() {}, renderTabs() {}, saveTabs() {},
    abandonDiskAdoption: value => effects.push(`abandon:${value}`),
    notify: text => notices.push(text),
    window: {
      getPendingSaveStatus: () => ({ pending: false }),
      markaloo: { readOwnedTabDiskSnapshot: async request => {
        assert.equal(request.exactSource, true);
        assert.equal(request.filePath, filePath);
        return reads.shift();
      } },
      MarkalooDialogs: { show: async spec => {
        if (diagram) {
          assert.ok(spec.buttons.some(button => button.id === "use-disk"));
          return { cause: "choice", choice: "use-disk" };
        }
        if (lateReply) {
          assert.ok(spec.buttons.some(button => button.id === "overwrite"));
          assert.equal(spec.isCurrent(), true);
          current = false;
          return { cause: "choice", choice: "overwrite" };
        }
        assert.ok(spec.buttons.some(button => button.id === "merge"));
        return { cause: "choice", choice: "merge" };
      } },
      installMergedEditorSource: (before, next, baseline) => effects.push({ before, next, baseline }),
    },
  });
  vm.runInContext(between(tabs, "  function normaliseFileContent(", "  // renderer.js owns the toast") +
    between(tabs, "  function mergeExactSource(", "  function tabForDocumentIdentity("), context);
  const resolution = lateReply || diagram ? {
    isCurrent: () => current, overwrite: () => effects.push("overwrite"),
  } : undefined;
  assert.equal(await context.reviewSaveConflict(filePath, "page", resolution), true);
  assert.equal(reads.length, lateReply ? 1 : 0);
  assert.deepEqual(effects, diagram
    ? ["complete", { before: draft, next: displayDisk, baseline: displayDisk }]
    : lateReply ? [] : ["abandon:merge"]);
  assert.equal(tab.content, diagram ? displayDisk : draft);
  assert.equal(state.originalContent, diagram ? displayDisk : base);
  assert.equal(state.reloadConflict, !diagram);
  if (scenario === "merge") assert.match(notices[0], /draft was kept/);
});

async function settleInRenderer({ failFold = false, failWarning = false } = {}) {
  const renderer = source("renderer.js");
  const current = { identity: { ref: "A" }, identityKey: "owner", path: "A.md",
    sequence: 1, phase: "writing", saveSlot: 0 };
  const pendingSaves = new Map([[1, current]]);
  const original = "\uFEFFA\r\nB\n";
  let live = original;
  let baseline = "";
  let acks = 0, releases = 0, folds = 0, presentations = 0, retries = 0;
  let conflicts = 0, messages = 0;
  const context = vm.createContext({
    pendingSaves, savePageActive: true, saveReleaseWitnesses: [],
    saveRequestAuthorizesEntry: (_data, entry) => entry === current,
    currentSaveDocumentIdentity: () => "owner", saveDocumentIdentityKey: value => value,
    editorHistoryComposing: () => false, visualSurface: null,
    updateSaveControls() {},
    retrySaveControl: async () => { retries++; },
    settleSaveResult: data => ({ success: true, savedContent: data.savedContent }),
    applyRendererSaveResultDecision: () => { presentations++; return true; },
    markReloadConflict: path => { assert.equal(path, current.path); conflicts++; },
    showMessageDialog: title => {
      assert.equal(title, "Save confirmation could not finish");
      messages++;
      if (failWarning) throw new Error("controlled warning failure");
    },
    finishPendingSave: (entry, success) => {
      assert.equal(entry, current);
      assert.equal(success, !failFold);
      pendingSaves.delete(1);
    },
    console: { error() {} },
    window: {
      CustomTabs: {
        applySaveResultDecision(decision) {
          assert.notEqual(live, original);
          folds++;
          if (failFold) throw new Error("controlled local fold failure");
          baseline = decision.savedContent;
          return true;
        },
        retainSaveSettlementConflict(identity) {
          assert.equal(identity, current.identity);
          return true;
        },
      },
      markaloo: {
        async acknowledgeSaveResult(data) {
          assert.equal(data.savedContent, original);
          if (++acks === 1) throw new Error("lost ACK response");
          return true;
        },
        async releaseSave() {
          assert.equal(baseline, failFold ? "" : original, "apply or explicit refusal precedes release");
          if (++releases === 1) throw new Error("lost release response");
          return "release witness";
        },
      },
    },
  });
  vm.runInContext(between(renderer, "async function handleSaveMarkdownResult(", "\ndocumentEvents.on('save-markdown-result'"), context);
  const outcome = { requestId: 1, savedContent: original };
  const settling = context.handleSaveMarkdownResult(null, outcome);
  live = original + "late draft";
  await context.handleSaveMarkdownResult(null, outcome);
  await settling;
  assert.equal(acks, 2);
  assert.equal(folds, 1);
  assert.equal(presentations, failFold ? 0 : 1);
  assert.equal(releases, 2);
  assert.equal(retries, 2);
  assert.equal(live, original + "late draft");
  assert.equal(context.saveReleaseWitnesses[0], "release witness");
  assert.equal(pendingSaves.size, 0);
  assert.equal(conflicts, failFold ? 1 : 0);
  assert.equal(messages, failFold ? 1 : 0);
}
test("renderer retries ACK and release without applying the Save to later editor text twice",
  () => settleInRenderer());
test("a local Save fold failure keeps the current draft conflicted and releases the receipt",
  () => settleInRenderer({ failFold: true }));
test("a failed conflict warning cannot strand an acknowledged receipt",
  () => settleInRenderer({ failFold: true, failWarning: true }));

for (const held of ["ACK", "release"]) test(`a stalled ${held} warns without resending or abandoning the Save`, async () => {
  const renderer = source("renderer.js");
  const entry = { requestId: 1, saveSlot: 0, sequence: 1, identityKey: "owner", phase: "writing" };
  const pendingSaves = new Map([[entry.requestId, entry]]);
  let finish, fireNotice, delayed = 0, acks = 0, releases = 0, folded = 0, cleared = 0;
  const reply = new Promise(resolve => { finish = resolve; });
  const notices = [];
  entry.promise = new Promise(resolve => { entry.resolve = resolve; });
  const context = vm.createContext({
    pendingSaves, savePageActive: true, saveReleaseWitnesses: [],
    currentFilePath: "A.md", pendingSaveMatchesPath: (candidate, path) => candidate === entry && path === "A.md",
    saveRequestAuthorizesEntry: (_data, candidate) => candidate === entry,
    saveDocumentIdentityKey: identity => identity, currentSaveDocumentIdentity: () => "owner",
    editorHistoryComposing: () => false, visualSurface: null,
    settleSaveResult: () => ({ success: true }), applyRendererSaveResultDecision: () => true,
    showNotification: text => notices.push(text),
    updateSaveControls() { if (entry.settlementDelayed) delayed++; },
    publishPendingSaveStatusChange() {}, releaseSaveOrderingState() {},
    retrySaveControl() { assert.fail("a pending invocation must not create another call"); },
    setTimeout(callback, delay) { assert.equal(delay, 10000); fireNotice = callback; return 12; },
    clearTimeout(timer) { assert.equal(timer, 12); cleared++; },
    window: {
      CustomTabs: { applySaveResultDecision: () => { folded++; return true; } },
      markaloo: {
        acknowledgeSaveResult() { acks++; return held === "ACK" ? reply : true; },
        releaseSave() { releases++; return held === "release" ? reply : "witness"; },
      },
    },
  });
  vm.runInContext(
    between(renderer, "function finishPendingSave(", "function retrySaveControl(") +
    between(renderer, "function watchSaveSettlement(", "function currentSaveDocumentIdentity(") +
    between(renderer, "async function handleSaveMarkdownResult(", "\ndocumentEvents.on('save-markdown-result'"),
    context,
  );
  context.watchSaveSettlement(entry);
  const result = { requestId: 1 };
  const settling = context.handleSaveMarkdownResult(null, result);
  await Promise.resolve();
  fireNotice();
  await context.handleSaveMarkdownResult(null, result);
  assert.equal(pendingSaves.get(1), entry);
  assert.equal(delayed, 1);
  assert.match(notices[0], /copy your draft/);
  assert.equal(acks, 1);
  assert.equal(releases, held === "ACK" ? 0 : 1);
  assert.equal(folded, held === "ACK" ? 0 : 1);
  finish(held === "ACK" ? true : "witness");
  await settling;
  assert.equal(await entry.promise, true);
  assert.equal(acks, 1);
  assert.equal(releases, 1);
  assert.equal(folded, 1);
  assert.equal(cleared, 1);
  assert.equal(pendingSaves.size, 0);
});

test("contextual editor text blocks destructive reads and closing the editor wakes shutdown", () => {
  const renderer = source("renderer.js");
  const events = [];
  let open = true;
  const context = vm.createContext({
    window: { dispatchEvent: event => events.push(event.type) },
    Event: class { constructor(type) { this.type = type; } },
    PENDING_SAVE_STATUS_EVENT: "pending-status",
    mermaidTemplateOverlay: { classList: {
      contains: flag => flag === "visible" && open,
      remove: flag => { assert.equal(flag, "visible"); open = false; },
    } },
    mermaidTemplateCode: { value: "draft Mermaid" }, mermaidDialogSession: 1,
    mermaidDialogSubmitting: true, visualMermaidContext: null, editingMermaidGeneration: 1,
    clearTimeout, mermaidPreviewDebounce: null, mermaidPreviewCounter: 0, legacyMermaidInsertOwner: null,
    editorHistoryComposing: () => false, visualSurface: null, tableCellSession: null,
  });
  vm.runInContext(
    between(renderer, "function prepareOwnedEditorRead(", "\nwindow.installMergedEditorSource") +
    between(renderer, "function closeMermaidTemplateDialog(", "\nasync function insertMermaidFromDialog("),
    context,
  );
  assert.equal(context.window.hasUnsettledDocumentProducer(), true);
  const destructiveReadAllowed = context.prepareOwnedEditorRead();
  assert.equal(context.prepareOwnedEditorRead(false, true), true, "the dialog can still apply its own draft");
  assert.equal(context.mermaidTemplateCode.value, "draft Mermaid");
  context.closeMermaidTemplateDialog();
  assert.equal(context.window.hasUnsettledDocumentProducer(), false);
  assert.equal(context.prepareOwnedEditorRead(), true);
  assert.deepEqual({ destructiveReadAllowed, events }, { destructiveReadAllowed: false, events: ["pending-status"] });
});

function visualFieldActor({ empty = false } = {}) {
  const renderer = source("renderer.js"), tabs = source("custom-tabs.js");
  const surface = fs.readFileSync(path.join(__dirname, "..", "poc", "wysiwyg", "markaloo.mjs"), "utf8")
    .replace(/\r\n/g, "\n");
  const active = { id: 1, filename: "Exact.md" };
  const exact = empty ? "" : "\ufeff# Exact\r\n\r\n```javascript\r\nKeep this line.\n```\r\n";
  const editor = { value: exact };
  const block = { from: exact.indexOf("```"), to: exact.length };
  const repaintTimers = [], patches = [], gaps = [], errors = [], hiddenLoads = [], retiredFields = [];
  const compositionFrames = [], compositionRepairs = [], statusEvents = [];
  const inputEvents = [], retries = [], notifications = [], applied = [], commits = [];
  let commit;
  let focused, completePick, rejectApply = true, liveOwner = 1, liveTab = active, documentRef = "original";
  let pendingSave = false, presented = false;
  const document = Object.assign(new EventTarget(), {
    body: {}, createElement: name => new Element(name), createTextNode: textContent => ({ textContent }),
    getSelection: () => ({ collapse: node => assert.equal(node, focused) }), hasFocus: () => true,
  });
  Object.defineProperty(document, "activeElement", { get: () => focused });
  class Element extends EventTarget {
    constructor(name) { super(); this.tagName = name.toUpperCase(); this.children = []; this.attributes = {}; }
    setAttribute(name, value) { this.attributes[name] = value; }
    removeAttribute(name) { delete this.attributes[name]; }
    append(...children) { for (const child of children) { child.parentElement = this; this.children.push(child); } }
    appendChild(child) { this.append(child); }
    replaceChildren(...children) {
      for (const child of this.children) child.parentElement = null;
      this.children = [];
      this.append(...children);
    }
    remove() {
      if (this.parentElement) this.parentElement.children.splice(this.parentElement.children.indexOf(this), 1);
      this.parentElement = null;
      if (focused === this) focused = document.body;
    }
    before(node) { this.insertSibling(node, 0); }
    after(node) { this.insertSibling(node, 1); }
    insertSibling(node, shift) {
      const parent = this.parentElement;
      parent.children.splice(parent.children.indexOf(this) + shift, 0, node);
      node.parentElement = parent;
    }
    contains(node) { return node === this || [...this.descendants()].includes(node); }
    closest() { return null; }
    *descendants() { for (const child of this.children) { yield child; if (child.descendants) yield* child.descendants(); } }
    querySelector() { return null; }
    focus() {
      if (focused === this) return;
      focused = this;
      document.dispatchEvent(new Event("focusin"));
    }
    showModal() {
      this.open = true;
      if (focused?.className === "wysiwyg-gap") context.clearGap(); // opener loses focus to the modal
    }
    close() { this.open = false; focused = document.body; }
  }
  const outside = new Element("nav");
  const page = Object.assign(new EventTarget(), {
    markdownEditor: editor, markaloo: { wysiwygPocEnabled: true,
      requestQuitApprovalRetry: witness => retries.push({ ...witness, source: editor.value, presented }),
      onQuitApprovalCommit: handler => { commit = handler; },
      respondToQuitCommit: result => commits.push(result),
    },
    CustomTabs: { getActiveTab: () => liveTab, hasReadingSource: () => true,
      snapshotExactEditorContent: () => editor.value },
    getPendingSaveStatus: () => ({ pending: pendingSave }),
  });
  page.addEventListener("pending-status", event => statusEvents.push(event.type));
  const draft = { source: exact, renderedBlocks: () => empty ? [] : [block] };
  const codeResult = language => exact.replace("```javascript", "```" + language);
  const submit = (kind, value, candidate = exact + value) => {
    if (rejectApply) return { status: "rejected", reason: "Exact source transaction rejected" };
    applied.push([kind, value]);
    draft.source = editor.value = candidate;
    return { status: "changed" };
  };
  draft.insertImage = (_at, fields) => submit("image", fields.path);
  draft.updateCodeLanguage = (from, to, language, _guard, viewport) => {
    const candidate = codeResult(language), splice = { from: from + 3, to: from + 13 };
    Object.assign(viewport.code, { from, to, end: to + candidate.length - exact.length, splice });
    if (!context.commitVisualSource(1, exact, candidate, "local", splice, viewport)) {
      return { status: "rejected", reason: "Code projection no longer owns the target" };
    }
    return submit("code", language, candidate);
  };
  const viewer = new Element("article");
  function project(generation) {
    const body = new Element("pre");
    viewer.replaceChildren(...(empty ? [] : [body]));
    return { source: editor.value, sequence: liveOwner, generation, blocks: empty ? [] : [{ ...block, type: "code", body }] };
  }
  const mapping = project(17);
  const context = vm.createContext({
    window: page, document: Object.assign(document, { getElementById: () => null }), Node: { ELEMENT_NODE: 1 },
    Event, Option: class { constructor(_name, value) { this.value = value; } },
    FormData: class { constructor(form) { return [...form.descendants()].filter(node => node.name)
      .map(node => [node.name, node.value]); } },
    session: draft, owner: 1, mapping, visualRendered: mapping, visualRepaintReservation: null,
    visualProjectedDraft: null, renderGeneration: mapping.generation, _lastRenderedContent: exact, viewer, project,
    rawHtmlDocuments: new Map(),
    current: () => liveTab && context.mapping?.source === draft.source &&
      context.owner === liveOwner && editor.value === draft.source,
    ownsVisualSource: (owner, before) => owner === liveOwner && before === editor.value,
    currentSaveDocumentIdentity: () => liveTab && { id: liveOwner, documentRef },
    saveDocumentIdentityKey: identity => identity?.id ?? null,
    visualOpaqueGuard: { prepare: () => true },
    composing: false, activeImage: null, blockedImage: false, contextTarget: null,
    compositionFinish: null, compositionCaret: null, repairNeeded: false, compositionErrorRevision: 0,
    checkRecoveryFocus: false,
    requestAnimationFrame: operation => compositionFrames.push(operation),
    watchCaretNavigation: () => () => {},
    imageHosts: new Map(), listTextHosts: new Map(),
    block, gap: null, captureCaret: () => null, fieldHistoryCaret: null,
    gapRevision: 0, pendingCaret: null, hosts: new Map(), keyboardTables: new Map(),
    warningFocus: null, status: {}, dismissWarning: {},
    focusTableInput() {}, cancelMouseDrag() {}, selectImage() {}, releaseCodeFocus: null,
    codeLanguageCommand: () => true, presentResult: () => { presented = true; },
    notify: text => assert.match(text, /^IME input is not applied in Visual\./),
    callbacks: { codeLanguages: ["javascript", "ruby"],
      expandAncestors: element => gaps.push(element), fieldDraftRetired: () => retiredFields.push(true),
      noteAttribute() {},
      render: source => compositionRepairs.push(source),
      pickImagePath: () => new Promise(resolve => { completePick = resolve; }),
      captureFieldOwner: () => context.captureVisualFieldOwner(),
      isFieldOwnerCurrent: witness => context.isVisualFieldOwnerCurrent(witness),
    },
    editorHistoryComposing: () => false, tableCellSession: null, mermaidTemplateOverlay: null,
    PENDING_SAVE_STATUS_EVENT: "pending-status", documentRevision: 0, pendingSaveShutdownRetry: null,
    frozenDocumentOperationsDropped: false, approvalRendererGeneration: 8,
    console: { error(message, error) {
      if (message === "Error rendering markdown:") errors.push(error);
      else assert.equal(error.code, "MARKALOO_PENDING_SAVE");
    } },
    bumpDocumentRevision() { context.documentRevision++; },
    mayMutateRendererDocument: () => true, isEditMode: true, advancedSequence: null, fileOpenSequence: 1,
    currentDocumentActionOwner: () => liveTab, editorModeRevision: 0,
    showNotification: text => notifications.push(text),
    hideDocumentContextMenus() {}, tableColumnSizing: { reset() {} },
    getViewerScroller: () => ({ getBoundingClientRect: () => ({ top: 0, bottom: 100 }), scrollTop: 0, scrollLeft: 0 }),
    readingViewport: { invalidate() {}, capturePermit: () => ({}), beginRequest: () => ({}), isPermitCurrent: () => true },
    editorScroll: { start() {}, source: content => content, retirePreview() {} }, captureReadingAdmission: () => null,
    buildTableOfContents() {}, tocTracking: { retirePreview() {} },
    showLoadingScreenFor() {}, hideLoadingScreenFor: generation => hiddenLoads.push(generation),
    setTimeout: resolve => repaintTimers.push(resolve),
    retireReadingPresentation() { context.readingDisplay = null; },
    noteViewerMutation() {}, flattenCollapsibleSections() {},
    i18n: key => key, errorText: error => error.message,
    notesPanel: { classList: { contains: () => false } }, searchPanel: { classList: { contains: () => false } },
    failRender: null, pauseRender: null, pauseBind: null, publishPreviewOwners: null,
    readingRenderCompletion: null, visualHeadingEdit: null, patches,
    readingDisplay: { finalized: true, generation: mapping.generation, selection: 1, tab: active },
    frozenForShutdown: () => false, recordFieldStatus: value => inputEvents.push(value),
    tabs: [active], activeTabId: active.id, mayMutateDocument: () => true, inEditMode: () => true,
    isDirty: () => editor.value !== exact, foldDocumentContent(tab, value) { tab.content = value; },
  });
  page.MarkalooHeadingFolds = require("../src/heading-folds");
  vm.runInContext(
    between(renderer, "function normaliseReloadSnapshot(", "function setDocumentDirtyState(") +
    between(renderer, "const headingFolds =", "function setHeadersCollapsed(") +
    "Object.assign(callbacks, {\n" + between(renderer, "    editingStatusChanged: ", "\n    fieldDraftRetired:") + "\n});\n" +
    between(surface, "function createFieldDialog(", "\nfunction domTextOffset(")
      .replace("    dialog,\n    hasChangedDraft:", "    dialog,\n    get latestEntry() { return latest; },\n    hasChangedDraft:") +
    between(surface, "  const notify = message => {", "\n  dismissWarning.addEventListener(")
      .replace("  const notify = ", "  var notifyBoundWarning = ") + "\n" +
    between(surface, "  document.addEventListener('focusin', () => {", "\n  const imageHosts =") +
    between(surface, "  function clearGap(", "\n  function place(") +
    between(surface, "  function bind(", "\n  function imageAt(") +
    between(surface, "  function captureCaret(", "\n  function selectionPoints(")
      .replace("function captureCaret(", "function captureBoundCaret(") +
    between(surface, "  function topBody(", "\n  function patchGapParagraph(") +
    between(surface, "  function blockComposition(", "\n  window.addEventListener('pointerdown'") +
    between(surface, "  function openReadOnlyCodeLanguage(", "\n  }") + "\n}\n" +
    between(surface, "  function ownsFieldOpening(", "\n  for (const controls of controlGroups)") +
    "var fieldDialog = createFieldDialog((fieldSettled, restoreGap) => {\n" +
    "  recordFieldStatus(fieldDialog.hasChangedDraft()); callbacks.editingStatusChanged(fieldSettled, restoreGap);\n" +
    "});\n" +
    "var visualSurface = { hasChangedFieldDraft: fieldDialog.hasChangedDraft, capturePresentationSelection: () => null,\n" +
    "  get composing() { return composing; }, owner,\n" +
    between(surface, "    beforeRender(", "\n    show(") + "};\n" +
    between(renderer, "function prepareOwnedEditorRead(", "\nwindow.installMergedEditorSource") +
    between(renderer, "function switchVisualPresentation(", "  const revision = ++editorModeRevision;") + "return 'admitted';\n}\n" +
    between(renderer, "function saveMarkdownFile(", "  if (!currentFilePath)") + "return 'admitted';\n}\n" +
    between(renderer, "function commitVisualSource(", "    code.local =") + "}\nreturn true;\n}\n" +
    between(renderer, "function isCurrentVisualSource(", "\nfunction keepsVisualCodeSpecialBlocks(") +
    between(renderer, "function retireVisualProjection(", "\n// Read the same logical children") +
    between(renderer, "function renderMarkdown(", "\n// Full render pipeline") +
    between(renderer, "async function renderMarkdownFull(", "\n  try {") +
    "\n  try {\n" +
    "    if (pauseRender) await pauseRender;\n" +
    "    if (failRender) throw failRender;\n" +
    "    patches.push(generation); beginViewerPatch(scrollSource);\n" +
    "    if (visualEdit) {\n" +
    "      const projection = visualRendered = project(generation);\n" +
    "      if (pauseBind) await pauseBind;\n" +
    "      bind(projection);\n" +
    "    }\n" +
    "    publishPreviewOwners?.(scrollSource);\n" +
    "    readingDisplay = { finalized: true, generation, selection: fileOpenSequence };\n" +
    between(renderer, "  } catch (error) {\n    console.error('Error rendering markdown:'", "\n// Space left either side") +
    between(renderer, "function currentViewBookmarkDisplay(", "\nfunction viewBookmarkGeometry(") +
    between(tabs, "  function snapshotActiveTab(", "  // Bumped on every switch") +
    between(tabs, "  function pendingSaveStatusForShutdown(", "\n  // ============================================") +
    between(tabs, "  window.markaloo.onQuitApprovalCommit(", "\n  window.markaloo.onQuitApprovalThaw"),
    context,
  );
  const dialog = context.fieldDialog.dialog;
  const find = match => [...dialog.descendants()].find(match);
  const field = name => find(node => node.name === name);
  function click(text) { find(node => node.textContent === text).dispatchEvent(new Event("click")); }
  return {
    context, dialog, field, click, inputEvents, retries, applied, exact, editor, notifications, codeResult, patches,
    viewer, gaps, errors, hiddenLoads, retiredFields, compositionFrames, compositionRepairs, statusEvents,
    focusOutside() {
      const control = new Element("button");
      outside.append(control);
      control.focus();
      return control;
    },
    focusViewerControl(publish) {
      const control = new Element(publish ? "a" : "iframe");
      (viewer.children[0] ?? viewer).append(control);
      if (publish) control.focus();
      else focused = control; // Focus entered a child document; no parent focusin.
      return control;
    },
    gap(at, reuse) {
      context.openGap(at, null, reuse);
      assert.equal(context.gap.at, at);
      assert.equal(context.gap.element, focused);
      return context.gap;
    },
    repaint() {
      const completion = context.renderMarkdown(exact, "full");
      const resume = repaintTimers.shift();
      assert.equal(typeof resume, "function", "the actual repaint reserved a generation and yielded");
      return async () => { resume(); await completion; };
    },
    async commit(revision) { await commit({ id: 7, gen: 8, revision }); return commits.at(-1); },
    open(kind) {
      if (kind === "image") context.openImageFields(null);
      else if (kind === "code") context.openCodeLanguage(null, block, { editable: true, language: "javascript" });
      else context.openReadOnlyCodeLanguage("unknown");
      assert.equal(dialog.open, true);
    },
    change(name, value) {
      const input = field(name);
      input.value = value;
      input.dispatchEvent(new Event("input"));
      input.dispatchEvent(new Event("change"));
    },
    submit() { find(node => node.tagName === "FORM").dispatchEvent(new Event("submit")); },
    escape() { dialog.dispatchEvent(new Event("cancel")); },
    alert: () => find(node => node.attributes?.role === "alert").textContent,
    loseOwner() { liveOwner++; },
    replaceAdmission() { documentRef = "replacement"; },
    retireTab() { liveTab = null; },
    focus: () => focused,
    blur: () => { focused = document.body; },
    finishBrowse(value) { assert.ok(completePick); completePick(value); },
    acceptApply() { rejectApply = false; },
    transport(pending) {
      pendingSave = pending;
      page.dispatchEvent(new Event("pending-status"));
    },
    parkVote() {
      context.pendingSaveShutdownRetry = { response: { id: 7, gen: 8, dispatchToken: 9 }, sent: false };
    },
  };
}

function fullVisualFieldActor(failure) {
  const actor = visualFieldActor(), { context, editor, viewer, exact } = actor;
  const renderer = source("renderer.js"), mutations = [], transactions = [], rawMarkup = [];
  Object.assign(context, {
    markdownEditor: editor, undoHistory: [], MAX_UNDO_HISTORY: 20, redoHistory: [],
    exactTypingSource: exact, originalMarkdown: exact,
    visualOpaqueGuard: { prepare: () => () => {} },
    cancelEditorDeferredWork() {}, retainCurrentDocumentEditor() {},
    setDocumentDirtyFromContent() {},
    updateEditorHistoryControls() { transactions.push(["history", context.undoHistory.at(-1).source]); },
    getViewerScroller: () => viewer,
    rawHtmlDocuments: new Map([["mounted", {}]]),
    parseEmojis: null, marked: null, RAW_HTML_FENCE: null, MERMAID_FENCE: null, mermaidPreMarkup: null,
    escapeHtml: text => text, createBlockPlaceholders: () => ({}), eachRawHtmlBlock: text => text,
    sanitizeHtml(html) {
      if (failure) {
        assert.equal(rawMarkup.length, 1, "the error occurs after staging");
        throw failure;
      }
      return html;
    },
    noteViewerMutation() { mutations.push("viewer"); },
  });
  const replace = viewer.replaceChildren.bind(viewer);
  viewer.replaceChildren = (...children) => { mutations.push("replace"); replace(...children); };
  context.editorScroll.source = original => ({
    original,
    prepare: () => original, replaceSpecial: () => original, parse: () => "<pre>candidate</pre>",
    restore(_blocks, kind, html, emit) {
      if (kind === "raw") rawMarkup.push(emit("<p>candidate</p>"));
      return html;
    },
  });
  context.visualSurface.captureHistoryCaret = () => null;
  context.visualSurface.captureHistoryBlock = () => null;
  context.visualSurface.rebaseListGapDrafts = () => {};
  context.visualSurface.mayAdoptField = context.fieldDialog.mayAdopt;
  context.window.CustomTabs.adoptExactEditorContent = candidate => {
    transactions.push(["adopt", candidate]);
    context.window.CustomTabs.getActiveTab().content = candidate;
    return true;
  };
  vm.runInContext([
    between(renderer, "function buildRawHtmlDocument(", "\n// ============================================"),
    between(renderer, "function _blockHash(", "\n// Wrappers"),
    between(renderer, "async function renderMarkdownFull(", "\n// Space left either side"),
    between(renderer, "function patchViewerDOM(", "\nfunction "),
    between(renderer, "function ownsVisualSource(", "\nfunction captureVisualContextViewport("),
    between(renderer, "function captureVisualContextViewport(", "\nfunction "),
    between(renderer, "function commitVisualSource(", "\nfunction openVisualContextual("),
    between(renderer, "function historyPushExact(", "\nfunction historyCurrentFor("),
  ].join("\n"), context);
  actor.acceptApply();
  return { ...actor, mutations, transactions, rawMarkup };
}

for (const path of ["normal", "error"]) {
  for (const move of ["ineffective Close", "reentrant Code", "newer generation", "replaced owner", "replaced projection", "changed Source"]) {
    test(`full Visual ${path} refusal: ${move}`, async () => {
      const failure = path === "error" ? new Error("controlled full-render failure") : null;
      const actor = fullVisualFieldActor(failure);
      const { context: c, dialog, editor, exact, viewer, mutations, transactions } = actor;
      const projection = c.visualRendered, body = projection.blocks[0].body;
      const reading = c.readingDisplay, raw = c.rawHtmlDocuments, owner = c.captureVisualFieldOwner();
      const newerRaw = new Map([["successor", {}]]);
      assert.equal(c.renderGeneration, 17);
      assert.equal(projection.generation, 17);
      assert.equal(projection.source, exact);
      assert.equal(c.mapping, projection);
      assert.equal(c.visualRepaintReservation, null);
      assert.equal(viewer.contains(body), true);
      actor.open("code");
      const originalEntry = c.fieldDialog.latestEntry, close = dialog.close.bind(dialog);
      const canApply = move === "ineffective Close" || move === "reentrant Code";
      let attempts = 0;
      dialog.close = () => {
        attempts++;
        assert.equal(c.renderGeneration, 18);
        assert.equal(c.visualRepaintReservation, null, "Visual edits do not install a loading reservation");
        assert.equal(c.visualRendered, projection);
        dialog.close = close;
        if (move === "reentrant Code") {
          close();
          actor.open("code");
          actor.change("language", "ruby");
          assert.notEqual(c.fieldDialog.latestEntry, originalEntry);
          assert.equal(c.isVisualFieldOwnerCurrent(owner), true);
          assert.equal(c.mapping, projection);
        } else if (move === "newer generation") {
          c.renderGeneration++;
          c._lastRenderedContent = "successor memo";
          c.rawHtmlDocuments = newerRaw;
        } else if (move === "replaced owner") {
          actor.replaceAdmission();
        } else if (move === "replaced projection") {
          c.mapping = c.visualRendered = { ...projection };
        } else if (move === "changed Source") {
          editor.value = exact + "\r\n";
        }
      };

      const viewport = { visualEdit: true };
      await c.renderMarkdown(exact, "full", viewport);
      await viewport.completion;
      assert.equal(attempts, 1, "the actual full render reached the field Close");
      assert.deepEqual(actor.errors, failure ? [failure] : []);
      assert.deepEqual(actor.hiddenLoads, [18]);
      assert.deepEqual(mutations, [], "refusal leaves the mounted frame untouched");
      assert.deepEqual(viewer.children, [body]);
      assert.equal(c.readingDisplay, reading);
      assert.equal(c.rawHtmlDocuments, move === "newer generation" ? newerRaw : raw);
      assert.equal(projection.generation, 17, "refusal does not restamp the old frame");
      assert.deepEqual(transactions, []);
      assert.equal(c.undoHistory.length, 0);
      assert.equal(dialog.open, true);
      assert.equal(editor.value, move === "changed Source" ? exact + "\r\n" : exact);

      const retained = c.visualRepaintReservation;
      actor.change("language", "ruby");
      actor.submit();
      if (!canApply) {
        assert.equal(retained, null);
        assert.equal(c.visualRepaintReservation, null);
        assert.equal(c._lastRenderedContent, move === "newer generation" ? "successor memo" : null);
        assert.equal(c.renderGeneration, move === "newer generation" ? 19 : 18);
        assert.equal(dialog.open, true);
        assert.deepEqual(transactions, []);
        assert.equal(c.undoHistory.length, 0);
        return;
      }
      const candidate = actor.codeResult("ruby");
      assert.equal(editor.value, candidate, "the next Apply adopts the vetoed frame's exact splice");
      assert.equal(c.exactTypingSource, candidate);
      assert.equal(c.window.CustomTabs.getActiveTab().content, candidate);
      assert.equal(retained.projection, projection);
      assert.equal(retained.generation, 18);
      assert.equal(retained.vetoed, true);
      assert.equal(c.isVisualFieldOwnerCurrent(retained.owner), true);
      assert.equal(dialog.open, false);
      actor.submit();
      assert.deepEqual(transactions, [["adopt", candidate], ["history", exact]]);
      assert.equal(c.undoHistory.length, 1);
      assert.equal(c.undoHistory[0].source, exact);
    });
  }
}

function rawMapRenderActor({ navigation = false } = {}) {
  const actor = fullVisualFieldActor(), { context: c, viewer, exact } = actor;
  const frames = new Map(), writes = [], publications = [], commits = [];
  const restore = c.editorScroll.source;
  const mounted = navigation ? mountPreviewOwners(actor) : null;
  const sourceFor = c.editorScroll.source.bind(c.editorScroll);
  if (mounted) {
    c.readingPresentationRevision = 0;
    c.readingPresentationContext = () => null;
    vm.runInContext(between(source("renderer.js"), "function retireReadingPresentation(",
      "\nfunction captureReadingAdmission("), c);
  }
  c.editorScroll.source = text => Object.assign(mounted ? sourceFor(text) : {}, restore(text), { parse: () => text });
  c.editorScroll.commit = source => {
    mounted?.publish(source);
    commits.push(source.original);
  };
  Object.assign(c, {
    restoreMermaidSourceAttributes() {}, applyNoteStyles() {}, addTableMaximizeButtons() {},
    initImageZoom() {}, makeHeadersCollapsible() {}, applyTableBreakout() {}, undoRedoRendering: true,
    highlightNewElements() {}, addCodeBlockCopyButtons() {}, updateShowNotesToggleVisibility() {}, updateNotesList() {},
    publishReadingPresentation(source) {
      c.readingDisplay = { source, generation: c.renderGeneration };
      publications.push(source.original);
    },
    patchViewerDOM(text, source, permit, admission, mode, _mermaidCount, ownsPatch) {
      if (!c.beginViewerPatch(source, permit, admission, mode, ownsPatch)) return null;
      viewer.replaceChildren(...frames.get(text));
    },
  });
  const query = viewer.querySelectorAll;
  viewer.querySelectorAll = selector => {
    if (selector === ".mermaid") return [];
    if (selector === "iframe.raw-html-block") return viewer.children.filter(node => node.tagName === "IFRAME");
    assert.ok(mounted, `unexpected test selector ${selector}`);
    return query(selector);
  };
  const renderer = source("renderer.js");
  vm.runInContext(between(renderer, "function renderLightFormat(", "\n// Highlight only elements") + "\n" +
    between(renderer,
    "window.addEventListener('message', function(e) {\n  if (!e.data || e.data.type !== 'markaloo-rawhtml-resize')",
    "\n// ============================================================"), c);
  function frame() {
    const node = c.document.createElement("iframe"), set = node.setAttribute.bind(node);
    node.dataset = { rawhtmlKey: c._blockHash("<p>candidate</p>") };
    node.style = {};
    node.contentWindow = {};
    node.getAttribute = name => node.attributes[name];
    node.setAttribute = (name, value) => {
      if (name === "srcdoc") writes.push(node);
      set(name, value);
    };
    return node;
  }
  function resize(node, h) {
    c.window.dispatchEvent(Object.assign(new Event("message"), {
      data: { type: "markaloo-rawhtml-resize", h }, source: node.contentWindow,
    }));
  }
  function render(text = exact, targets = [frame()], light = false) {
    const generation = ++c.renderGeneration;
    if (mounted) c.markdownEditor.value = text.replace(/\r\n/g, "\n");
    frames.set(text, targets);
    return light ? c.renderLightFormat(text, generation, null) :
      c.renderMarkdownFull(text, generation, null, false, null, null, true);
  }
  async function checkNavigation(entry) {
    mounted.drain();
    assert.ok(entry?.header && viewer.contains(entry.header));
    assert.equal(c.liveToc()[0], entry);
    assert.equal(c.editorScroll.isCurrentSource(c.markdownEditor.value), true);
    assert.equal(c.editorScroll.diagnostics().ready, true);
    assert.ok(mounted.resizes.some(observer => observer.targets.has(entry.header)));
    entry.item.dispatchEvent(new Event("click"));
    await Promise.resolve();
    assert.deepEqual(mounted.jumps, [entry.header]);
  }
  return { ...actor, frame, resize, render, writes, publications, commits, checkNavigation };
}

test("admitted full-render errors retire the unmounted raw HTML registry without another bind", async () => {
  for (const point of ["before patch", "after patch"]) {
    const actor = rawMapRenderActor(), { context: c, viewer, exact, publications, commits } = actor;
    const mounted = actor.frame(), pending = actor.frame();
    await actor.render(exact, [mounted]);
    const old = c.rawHtmlDocuments, key = mounted.dataset.rawhtmlKey;
    assert.equal(viewer.contains(mounted), true);
    assert.equal(old.get(key).doc, mounted.attributes.srcdoc);
    actor.resize(mounted, 72);
    assert.equal(mounted.style.height, "72px", "the old sender really could resize its live frame");
    const failure = new Error(`controlled failure ${point}`);
    let displaced;
    if (point === "before patch") {
      c.sanitizeHtml = html => {
        assert.equal(viewer.contains(mounted), true);
        assert.equal(c.rawHtmlDocuments, old);
        assert.ok(actor.rawMarkup.at(-1).includes(key));
        displaced = old;
        throw failure;
      };
    } else {
      c.applyNoteStyles = () => {
        assert.equal(viewer.contains(pending), true);
        displaced = c.rawHtmlDocuments;
        assert.notEqual(displaced, old);
        assert.equal(displaced.get(key).doc, pending.attributes.srcdoc);
        throw failure;
      };
    }
    await actor.render(exact + "\n", [pending]);
    assert.deepEqual(actor.errors, [failure]);
    assert.equal(viewer.children[0].className, "render-error");
    assert.notEqual(c.rawHtmlDocuments, displaced);
    assert.equal(c.rawHtmlDocuments.size, 0);
    assert.equal(viewer.contains(mounted) || viewer.contains(pending), false);
    assert.deepEqual(publications, [exact]);
    assert.deepEqual(commits, [exact]);
    assert.equal(c.readingDisplay, null);
    actor.resize(mounted, 96);
    actor.resize(pending, 96);
    assert.equal(mounted.style.height, "72px");
    assert.equal(pending.style.height, undefined);
  }
});

test("a stale pre-patch catch leaves the exact admitted raw HTML map and Viewer untouched", async () => {
  for (const supersession of ["generation", "same-generation owner", "map only", "admitted successor"]) {
    const actor = rawMapRenderActor(), { context: c, exact, viewer } = actor;
    const frame = actor.frame();
    await actor.render(exact, [frame]);
    const old = c.rawHtmlDocuments, succeeds = supersession === "admitted successor";
    const next = succeeds ? actor.frame() : frame, nextSource = exact + "\r\n";
    const outgoingOwner = c.captureVisualFieldOwner(), generation = c.renderGeneration + 1;
    let successor, owner, reading, completion;
    const failure = new Error("superseded during sanitization");
    c.sanitizeHtml = html => {
      assert.equal(c.rawHtmlDocuments, old, "staging has not touched the live map");
      assert.ok(actor.rawMarkup.at(-1).includes(frame.dataset.rawhtmlKey));
      if (supersession === "generation") ++c.renderGeneration;
      if (supersession === "same-generation owner") actor.replaceAdmission();
      if (succeeds) {
        actor.replaceAdmission();
        c.sanitizeHtml = value => value;
        completion = actor.render(nextSource, [next]);
        assert.equal(c.readingDisplay.source.original, nextSource);
      } else if (supersession === "map only") {
        c.rawHtmlDocuments = new Map(old);
      }
      successor = c.rawHtmlDocuments;
      reading = c.readingDisplay;
      owner = c.captureVisualFieldOwner();
      throw failure;
    };
    await actor.render(exact + "\n");
    if (succeeds) await completion;
    assert.deepEqual(actor.errors, [failure]);
    assert.equal(c.renderGeneration, generation + Number(supersession === "generation" || succeeds));
    assert.equal(c.isVisualFieldOwnerCurrent(outgoingOwner), supersession !== "same-generation owner" && !succeeds);
    assert.equal(successor === old, supersession === "generation" || supersession === "same-generation owner");
    assert.equal(c.rawHtmlDocuments, successor);
    assert.equal(successor.size, old.size);
    const key = next.dataset.rawhtmlKey;
    assert.equal(successor.get(key).doc, next.attributes.srcdoc);
    assert.equal(successor.get(key).count, 1);
    assert.equal(c.isVisualFieldOwnerCurrent(owner), true);
    assert.deepEqual(viewer.children, [next]);
    assert.equal(c.readingDisplay, reading);
    assert.deepEqual(actor.publications, succeeds ? [exact, nextSource] : [exact]);
    actor.resize(next, 88);
    assert.equal(next.style.height, "88px");
  }
});

test("a newer owner admitted during error replacement keeps its exact registry, frame and navigation", async () => {
  const actor = rawMapRenderActor({ navigation: true }), { context: c, exact, viewer } = actor;
  const old = actor.frame(), next = actor.frame(), extra = actor.frame();
  await actor.render(exact, [old]);
  const oldMap = c.rawHtmlDocuments, owner = c.captureVisualFieldOwner();
  const failure = new Error("replace the old Viewer");
  c.sanitizeHtml = () => { throw failure; };
  const replace = viewer.replaceChildren;
  const newSource = exact.replace(/\r\n/g, "\n");
  let successor, display, toc, completion;
  viewer.replaceChildren = (...children) => {
    replace(...children);
    if (children[0]?.className !== "render-error") return;
    assert.equal(viewer.contains(old), false);
    assert.equal(c.rawHtmlDocuments, oldMap, "retirement belongs to error replacement, not staging");
    actor.replaceAdmission();
    c.sanitizeHtml = html => html;
    completion = actor.render(newSource, [next, extra]);
    successor = c.rawHtmlDocuments;
    display = c.readingDisplay;
    [toc] = c.liveToc();
    assert.notEqual(successor, oldMap);
    assert.equal(display.source.original, newSource);
  };
  await actor.render(exact + "\n");
  assert.ok(completion, "a different owner really admitted its patch within replacement");
  await completion;
  assert.deepEqual(actor.errors, [failure]);
  assert.equal(c.isVisualFieldOwnerCurrent(owner), false);
  assert.equal(c.rawHtmlDocuments, successor);
  assert.equal(c.readingDisplay, display);
  assert.deepEqual(viewer.children, [next, extra, toc.header]);
  const entry = successor.get(next.dataset.rawhtmlKey);
  assert.equal(entry.count, 1);
  assert.equal(next.attributes.srcdoc, entry.doc);
  assert.equal(extra.attributes.srcdoc, undefined, "a duplicate claim has no registry budget");
  c.applyRawHtmlDocuments();
  assert.deepEqual(actor.writes, [old, next], "an unchanged srcdoc is not set again");
  actor.resize(old, 99);
  actor.resize(next, 81);
  assert.equal(old.style.height, undefined);
  assert.equal(next.style.height, "81px");
  assert.deepEqual(actor.commits, [exact, newSource]);
  await actor.checkNavigation(toc);
});

for (const path of ["the old full patch", "the old light patch", "error retirement"]) {
  test(`a newer owner admitted from the Reading notification survives ${path}`, async () => {
    const failing = path === "error retirement";
    const actor = rawMapRenderActor({ navigation: true }), { context: c, exact, viewer } = actor;
    const old = actor.frame(), next = actor.frame();
    const winner = exact.replace(/\r\n/g, "\n");
    await actor.render(exact, [old]);
    const oldMap = c.rawHtmlDocuments, oldOwner = c.captureVisualFieldOwner();
    const failure = new Error("fail before patching");
    if (failing) c.sanitizeHtml = () => { throw failure; };
    let replaced, mapAtNotification, successor, toc, completion;
    c.window.addEventListener("reading-location-availability-changed", () => {
      replaced = !viewer.contains(old);
      mapAtNotification = c.rawHtmlDocuments;
      actor.replaceAdmission();
      c.sanitizeHtml = html => html;
      completion = actor.render(winner, [next]);
      successor = c.rawHtmlDocuments;
      [toc] = c.liveToc();
    }, { once: true });

    await actor.render(exact + "\n", undefined, path === "the old light patch");
    assert.ok(completion, "the real Reading retirement notification admitted the successor");
    await completion;
    assert.equal(replaced, failing);
    if (!failing) assert.equal(mapAtNotification, oldMap, "neither patch publishes its stage during retirement");
    assert.deepEqual(actor.errors, failing ? [failure] : []);
    assert.equal(c.isVisualFieldOwnerCurrent(oldOwner), false);
    assert.notEqual(successor, oldMap);
    assert.equal(c.rawHtmlDocuments, successor);
    assert.equal(next.attributes.srcdoc, successor.get(next.dataset.rawhtmlKey).doc);
    assert.deepEqual(viewer.children, [next, toc.header]);
    assert.deepEqual(actor.commits, [exact, winner]);
    assert.deepEqual(actor.publications, [exact, winner]);
    await actor.checkNavigation(toc);
  });
}

function mountPreviewOwners(actor, tracking = true) {
  const { context: c, editor, viewer } = actor;
  const { document, window } = c, create = document.createElement;
  const frames = new Map(), resizes = [], mutations = [], jumps = [], returnedErrors = [];
  let nextFrame = 0;
  const heading = create("h1"), indexList = create("nav"), wrapper = create("section");
  heading.id = "exact";
  heading.textContent = "Exact";
  function geometry(node, top = 0) {
    const rect = () => ({ top, bottom: top + 20, height: 20, width: 200 });
    const classes = new Set();
    return Object.assign(node, { isConnected: true, clientWidth: 200, offsetWidth: 200, clientTop: 0,
      scrollTop: 0, scrollHeight: 300, clientHeight: 100, style: { getPropertyValue: () => "" },
      dataset: {}, checkVisibility: () => true, getBoundingClientRect: rect, getClientRects: () => [rect()],
      classList: { add: name => classes.add(name), remove: name => classes.delete(name),
        contains: name => classes.has(name) || node.className?.split(" ").includes(name) },
    });
  }
  document.createElement = tag => {
    const node = geometry(create(tag));
    if (tag === "span") node.firstChild = {};
    return node;
  };
  document.body = create("body");
  document.fonts = new EventTarget();
  document.createDocumentFragment = () => create("fragment");
  document.createRange = () => ({ setStart() {}, setEnd() {}, getBoundingClientRect: () => ({ top: 0 }) });
  c.markdownEditor = Object.assign(geometry(create("textarea")), { value: editor.value.replace(/\r\n/g, "\n") });
  geometry(viewer); geometry(wrapper); geometry(indexList); geometry(heading, 10);
  Object.defineProperties(indexList, {
    firstElementChild: { get: () => indexList.children[0] },
    innerHTML: { set(value) {
      const empty = document.createElement("div");
      empty.className = "index-empty";
      indexList.replaceChildren(...(value ? [empty] : []));
    } },
  });
  viewer.append(heading);
  const unrelated = document.createElement("h1");
  unrelated.id = heading.id;
  document.body.append(wrapper, indexList, unrelated);
  wrapper.append(viewer);
  Object.assign(c, {
    crypto, performance, indexList, contentWrapper: wrapper, welcomeScreen: null,
    Node: { ELEMENT_NODE: 1 }, getComputedStyle: () => ({ lineHeight: "20px" }),
    ResizeObserver: class {
      constructor() { resizes.push(this); this.targets = new Set(); }
      observe(node) { this.targets.add(node); }
      disconnect() { this.targets.clear(); }
    },
    MutationObserver: class {
      constructor() { mutations.push(this); this.records = []; }
      observe() {}
      takeRecords() { return this.records.splice(0); }
      disconnect() { this.takeRecords(); }
    },
    requestAnimationFrame: callback => { frames.set(++nextFrame, callback); return nextFrame; },
    cancelAnimationFrame: id => frames.delete(id),
    getDocumentElementById: () => unrelated,
    getViewerScroller: () => viewer, scrollerScale: () => 1,
    readingHistory: { async jump(target) { jumps.push(target); } },
    reportReadingHistoryError: error => returnedErrors.push(error),
  });
  c.readingViewport.beginIntent = () => ({});
  viewer.querySelectorAll = () => viewer.children.filter(node => node.tagName === "H1");
  vm.runInContext(source("editor-scroll.js") + "\n" +
    between(source("renderer.js"), "function assignHeadingIds(", "\n// Horizontal table wrappers") +
    "\nvar liveToc = () => tocEntries; var liveTracking = tocTracking;", c);
  c.editorScroll = window.createEditorScroll({
    editor: c.markdownEditor, preview: viewer, active: () => true,
    frozen: () => false, identity: () => c.fileOpenSequence, scale: () => 1,
  });
  // The VM substitutes one verified binding for HTML parsing, then runs the
  // shipping scroll commit/observers and the actual TOC construction/tracker.
  const commit = c.editorScroll.commit.bind(c.editorScroll);
  const mapping = c.editorScroll.source(c.markdownEditor.value);
  mapping.bindings.push({ element: heading, block: heading, start: 0, end: 7, lines: [] });
  commit(mapping, { textPending: true });
  wrapper.classList.add("visual-edit");
  c.buildTableOfContents([heading]);
  c.liveTracking.setEnabled(tracking);
  const publish = (source, next = Object.assign(document.createElement("h1"),
    { id: heading.id, textContent: heading.textContent })) => {
    viewer.append(next);
    source.bindings.push({ element: next, block: next, start: 0, end: 7, lines: [] });
    commit(source, { textPending: true });
    c.buildTableOfContents([next]);
  };
  c.publishPreviewOwners = publish;
  function drain() {
    for (let count = 0; frames.size; count++) {
      assert.ok(count < 10, "preview frames settle");
      const [id, callback] = frames.entries().next().value;
      frames.delete(id);
      callback();
    }
  }
  drain();
  const [entry] = c.liveToc(), button = entry.item;
  assert.equal(c.editorScroll.diagnostics().ready, true);
  assert.equal(resizes[1].targets.has(heading), true);
  assert.equal(entry.header, heading);
  assert.equal(button.parentElement, indexList);
  assert.equal(button.classList.contains("active"), tracking);
  return { heading, mapping, entry, button, frames, mutations, resizes, unrelated, jumps, returnedErrors, drain, publish,
    scrollFromPreview(top) {
      viewer.scrollTop = top;
      viewer.dispatchEvent(new Event("scroll"));
      drain();
      return c.markdownEditor.scrollTop;
    },
  };
}

for (const producer of ["image typing", "image Browse", "code language"]) {
  test(`owned Visual ${producer} blocks departure, Save, Advanced and shutdown while an earlier Save settles`, async () => {
    const actor = visualFieldActor(), { context, exact, editor, retries } = actor;
    const code = producer === "code language", name = code ? "language" : "path";
    const value = code ? "ruby" : "different.png";
    actor.open(code ? "code" : "image");
    assert.equal(context.saveMarkdownFile(), "admitted", "untouched is not a producer");
    actor.transport(true);
    actor.parkVote();
    assert.throws(() => context.dirtyTabNames(), { code: "MARKALOO_PENDING_SAVE" });
    const earlierRevision = context.documentRevision;
    if (producer === "image Browse") {
      actor.click("Open...");
      actor.finishBrowse(value);
      await new Promise(setImmediate);
    } else actor.change(name, value);
    assert.equal(actor.field(name).value, value);
    assert.deepEqual(actor.inputEvents, [true], "a value transition publishes only once");
    const read = context.prepareOwnedEditorRead();
    const allowedByContextBypass = context.prepareOwnedEditorRead(false, true);
    const save = context.saveMarkdownFile();
    const advanced = context.switchVisualPresentation(true);
    const settlement = context.snapshotActiveTab({ capturePosition: false, forSaveSettlement: true });
    assert.equal(settlement.content, exact);
    assert.equal(actor.dialog.open, true);
    assert.equal(actor.field(name).value, value);
    actor.transport(false);
    const transportWoke = retries.length;
    const departure = () => context.snapshotActiveTab({ capturePosition: false });
    assert.deepEqual({ read, allowedByContextBypass, save, advanced, transportWoke },
      { read: false, allowedByContextBypass: false, save: null, advanced: true, transportWoke: 0 });
    assert.equal(context.editorModeRevision, 0);
    assert.throws(departure, /close the contextual editor/);
    assert.throws(() => context.dirtyTabNames(), { code: "MARKALOO_PENDING_SAVE" });
    const commit = await actor.commit(earlierRevision);
    assert.equal(commit.committed, false, "an older Close approval cannot cross a newly changed field");
    assert.equal(commit.why, "pending-save");
    assert.ok(commit.revision > earlierRevision);
    actor.submit();
    assert.equal(actor.alert(), "Exact source transaction rejected");
    assert.equal(actor.field(name).value, value);
    assert.equal(retries.length, 0);
    assert.equal(editor.value, exact);
    const apply = code || producer === "image Browse";
    if (apply) {
      actor.acceptApply();
      actor.submit();
      assert.deepEqual(actor.applied, [[code ? "code" : "image", value]]);
    } else actor.escape();
    assert.equal(actor.dialog.open, false);
    assert.deepEqual([...context.dirtyTabNames()], apply ? ["Exact.md"] : []);
    assert.equal(retries.length, 1);
    assert.deepEqual(retries[0], { id: 7, gen: 8, dispatchToken: 9, revision: context.documentRevision,
      source: code ? actor.codeResult(value) : apply ? exact + value : exact, presented: apply });
    actor.transport(false);
    assert.equal(retries.length, 1, "a later status event cannot send a duplicate retry");
  });
}

test("a field that changes during a reserved repaint can still apply to its exact code projection", async () => {
  const actor = visualFieldActor(), { context, editor, exact } = actor;
  actor.open("code");
  assert.equal(context.prepareOwnedEditorRead(), true);
  const projection = context.visualRendered, previous = context.renderGeneration;
  const resume = actor.repaint();
  assert.equal(context.renderGeneration, previous + 1);
  assert.equal(projection.generation, previous, "the mounted projection was not restamped");
  actor.change("language", "ruby");
  await resume();
  assert.equal(actor.dialog.open, true);
  assert.deepEqual(actor.patches, []);
  assert.equal(editor.value, exact);
  actor.acceptApply();
  actor.submit();
  assert.equal(editor.value, actor.codeResult("ruby"));
  assert.deepEqual(actor.applied, [["code", "ruby"]]);
  assert.equal(actor.dialog.open, false);
  actor.submit();
  assert.deepEqual(actor.applied, [["code", "ruby"]], "the accepted field transaction runs once");
});

test("a superseded repaint cannot replace the field projection or carry its reservation past Cancel and patch", async () => {
  const actor = visualFieldActor(), { context, editor, exact } = actor;
  actor.open("code");
  const stale = actor.repaint(), latest = actor.repaint();
  await stale();
  assert.equal(context.visualRepaintReservation.generation, context.renderGeneration);
  assert.deepEqual(actor.patches, []);
  actor.change("language", "ruby");
  actor.parkVote();
  actor.click("Cancel");
  assert.equal(actor.retries.length, 1);
  assert.equal(editor.value, exact);
  await latest();
  assert.deepEqual(actor.patches, [context.renderGeneration]);
  assert.equal(context.visualRepaintReservation, null);
  assert.equal(context.visualRendered, null);
  assert.deepEqual(actor.applied, []);
});

test("Cancel after a late repaint veto restores Reader bookmark admission under a fresh generation", async () => {
  const actor = visualFieldActor(), { context, editor, exact } = actor;
  assert.ok(context.currentViewBookmarkDisplay(true));
  actor.open("code");
  const resume = actor.repaint();
  const vetoedGeneration = context.renderGeneration;
  actor.change("language", "ruby");
  await resume();
  assert.equal(context.currentViewBookmarkDisplay(true), null);
  assert.equal(actor.dialog.open, true);
  assert.deepEqual(actor.patches, []);
  actor.parkVote();
  actor.click("Cancel");
  assert.equal(editor.value, exact);
  assert.equal(context.visualRepaintReservation, null);
  assert.deepEqual(actor.patches, [vetoedGeneration + 1]);
  context.isEditMode = false;
  assert.equal(context.currentViewBookmarkDisplay().generation, vetoedGeneration + 1);
  assert.equal(actor.retries.length, 1);
});

for (const dismiss of ["Cancel", "Escape"]) {
  test(`${dismiss} after a late repaint veto restores the exact Insert Image gap once`, async () => {
    for (const empty of [false, true]) {
      const actor = visualFieldActor({ empty }), { context, exact, gaps } = actor;
      const at = empty ? 0 : context.block.from;
      const original = actor.gap(at, true);
      actor.open("image");
      assert.equal(context.gap, null, "opening the modal removed the original gap element");
      assert.equal(actor.viewer.contains(original.element), false);
      const resume = actor.repaint(), vetoedGeneration = context.renderGeneration;
      actor.change("path", "not-applied.png");
      await resume();
      assert.equal(context.visualRepaintReservation?.vetoed, true);
      assert.deepEqual(actor.patches, []);
      actor.parkVote();
      const cancel = () => dismiss === "Cancel" ? actor.click("Cancel") : actor.escape();
      cancel();
      assert.deepEqual(actor.patches, [vetoedGeneration + 1]);
      assert.equal(context.mapping, context.visualRendered);
      assert.equal(context.mapping.generation, vetoedGeneration + 1);
      assert.equal(context.gap?.at, at);
      assert.equal(context.gap.reuseGap, true);
      assert.equal(context.gap.element, actor.focus());
      assert.equal(actor.viewer.contains(context.gap.element), true);
      assert.deepEqual(gaps, [original.element, context.gap.element]);
      assert.equal(actor.editor.value, exact);
      assert.deepEqual(actor.applied, []);
      assert.equal(actor.retries.length, 1);
      cancel();
      assert.equal(gaps.length, 2);
      assert.equal(actor.retries.length, 1);
    }
  });
}

test("ordinary Insert Image Cancel restores its gap without repainting", () => {
  const actor = visualFieldActor(), { context } = actor;
  actor.gap(context.block.from, true);
  actor.open("image");
  actor.change("path", "ordinary.png");
  actor.click("Cancel");
  assert.equal(context.gap?.at, context.block.from);
  assert.equal(context.gap.reuseGap, true);
  assert.equal(context.gap.element, actor.focus());
  assert.deepEqual(actor.patches, []);
});

test("an older Insert Image cancellation cannot repaint or erase a newer gap", async () => {
  const actor = visualFieldActor(), { context, exact, gaps } = actor;
  actor.gap(context.block.from, true);
  actor.open("image");
  const resume = actor.repaint(), generation = context.renderGeneration;
  actor.change("path", "old.png");
  await resume();
  // Exercise the cancellation after the veto, even in a supersession of the old focus producer.
  const reservation = context.visualRepaintReservation;
  assert.equal(reservation?.vetoed, true);
  const newer = actor.gap(exact.length, false);
  actor.escape();
  assert.deepEqual(actor.patches, []);
  assert.equal(context.renderGeneration, generation);
  assert.equal(context.gap, newer);
  assert.equal(context.visualRepaintReservation, reservation);
  assert.equal(actor.viewer.contains(newer.element), true);
  assert.equal(gaps.length, 2);
});

async function vetoInsertImageRepaint(actor) {
  const { context } = actor;
  const at = Math.max(0, context.block.from);
  actor.gap(at, true);
  actor.open("image");
  const resume = actor.repaint();
  actor.change("path", "not-applied.png");
  await resume();
  assert.equal(context.visualRepaintReservation?.vetoed, true);
}

test("consuming Insert Image Cancel releases its dismissed entry before repaint retirement", async () => {
  const actor = visualFieldActor(), { context, dialog } = actor;
  await vetoInsertImageRepaint(actor);
  const entry = context.fieldDialog.latestEntry;
  const projection = context.mapping, generation = context.renderGeneration;
  assert.equal(dialog.open, true);
  assert.equal(entry.isCurrent(), true);
  assert.equal(typeof entry.action, "function");
  assert.equal(typeof entry.restore, "function");
  let resume;
  context.pauseRender = new Promise(resolve => { resume = resolve; });
  actor.click("Cancel");
  const completion = context.readingRenderCompletion;
  try {
    assert.ok(completion);
    assert.equal(context.renderGeneration, generation + 1);
    assert.equal(dialog.open, false);
    assert.equal(context.mapping, projection, "the admitted repaint has not retired the projection");
    assert.equal(context.visualRendered, projection);
    assert.deepEqual(actor.patches, []);
    assert.equal(context.fieldDialog.latestEntry, null);
    assert.deepEqual([entry.action, entry.restore, entry.isCurrent], [null, null, null]);
  } finally {
    resume();
    await completion;
  }
  assert.deepEqual(actor.errors, []);
  assert.deepEqual(actor.patches, [generation + 1]);
});

test("a failed Insert Image recovery cannot hand its pending gap to a later repaint", async () => {
  for (const mode of ["nonempty", "new-focus", "new-owner", "no-owner"]) {
    const empty = mode !== "nonempty";
    const actor = visualFieldActor({ empty }), { context, exact } = actor;
    await vetoInsertImageRepaint(actor);
    const failure = context.failRender = new Error("recovery failed before patch");
    const oldGeneration = context.renderGeneration;
    actor.click("Cancel");
    assert.deepEqual(actor.errors, [failure]);
    assert.equal(actor.viewer.children[0].className, "render-error");
    assert.equal(context.visualRendered, null);
    assert.equal(context.renderGeneration, oldGeneration + 1);
    const newerFocus = mode === "new-focus" || mode === "new-owner" ? actor.focusOutside() : actor.focus();
    if (mode === "new-owner") {
      const oldRef = context.captureVisualFieldOwner().ref;
      actor.replaceAdmission();
      assert.notEqual(context.captureVisualFieldOwner().ref, oldRef);
    }
    context.failRender = null;
    if (mode === "no-owner") {
      actor.retireTab();
      assert.equal(context.currentDocumentActionOwner(), null);
      // A delayed bind must not consider a projection with no admitted document.
      context.bind(context.project(oldGeneration + 2));
      assert.equal(!!context.current(), false);
    } else {
      await context.renderVisualSource(exact, true);
      assert.equal(!!context.current(), true);
    }
    assert.equal(context.mapping.generation, oldGeneration + 2);
    assert.equal(context.gap, null);
    assert.equal(actor.focus(), newerFocus);
    assert.equal(actor.gaps.length, 1);
  }
});

test("a failed Insert Image recovery drops detached caret and field authority before any later bind", async () => {
  const actor = visualFieldActor(), { context, exact, viewer } = actor;
  const mounted = mountPreviewOwners(actor);
  const oldClick = getEventListeners(mounted.button, "click")[0];
  assert.equal(typeof oldClick, "function");
  mounted.button.dispatchEvent(new Event("click"));
  assert.deepEqual(mounted.jumps, [mounted.heading]);
  await vetoInsertImageRepaint(actor);
  const previous = context.mapping, oldBody = previous.blocks[0].body;
  const entry = context.fieldDialog.latestEntry;
  assert.equal(viewer.contains(oldBody), true);
  assert.equal(typeof entry.isCurrent, "function");
  assert.equal(typeof entry.action, "function");
  assert.equal(typeof entry.restore, "function");
  const update = context.callbacks.editingStatusChanged;
  let replay;
  context.callbacks.editingStatusChanged = (settled, restore) => {
    replay = restore;
    return update(settled, restore);
  };
  let resume;
  context.pauseRender = new Promise(resolve => { resume = resolve; });
  actor.click("Cancel");
  const completion = context.readingRenderCompletion;
  const generation = context.renderGeneration;
  const failure = context.failRender = new Error("failed after preparing the gap handoff");
  for (const observer of mounted.mutations) observer.records.push({ removedNodes: [mounted.heading] });
  try {
    assert.ok(completion);
    assert.equal(context.pendingCaret?.repaintGeneration, generation);
    assert.equal(context.pendingCaret.ownsGap(), true);
    assert.equal(typeof replay, "function");
  } finally {
    resume();
    await completion;
  }
  assert.deepEqual(actor.errors, [failure]);
  assert.equal(viewer.contains(oldBody), false);
  assert.equal(context.mapping, null);
  assert.equal(context.visualRendered, null);
  assert.equal(context.pendingCaret, null, "failed retirement must drop the admitted pending caret");
  assert.equal(context.fieldDialog.latestEntry, null);
  assert.equal(entry.action, null);
  assert.equal(entry.restore, null);
  assert.equal(entry.isCurrent, null);
  assert.deepEqual(actor.patches, []);
  assert.equal(context.editorScroll.diagnostics().mappedSelection, null);
  assert.equal(mounted.mapping.bindings.length, 0, "a held Source no longer retains the old node");
  assert.deepEqual([...mounted.resizes[1].targets], []);
  assert.ok(mounted.mutations.every(observer => observer.records.length === 0));
  assert.equal(mounted.frames.size, 0);
  assert.equal(context.liveToc().length, 0);
  assert.equal(mounted.entry.header, null);
  assert.equal(mounted.button.parentElement, null);
  assert.equal(mounted.button.classList.contains("active"), false);
  assert.deepEqual(getEventListeners(mounted.button, "click"), []);
  // Make even the old target pass the live-node check: the retired click and
  // a held callback still have no authority without any later bind or render.
  viewer.append(mounted.heading);
  try {
    mounted.button.dispatchEvent(new Event("click"));
    oldClick();
    assert.deepEqual(mounted.jumps, [mounted.heading]);
    assert.deepEqual(mounted.returnedErrors, []);
  } finally {
    mounted.heading.remove();
  }
  assert.equal(mounted.unrelated.parentElement, context.document.body);

  // Even a replay with the exact old projection witness cannot re-arm a retired entry.
  context.mapping = previous;
  try {
    assert.equal(context.current(), true);
    assert.equal(replay(generation), false);
  } finally {
    context.mapping = null;
  }
  context.failRender = null;
  const focused = actor.focusOutside();
  await context.renderVisualSource(exact, true);
  assert.deepEqual(actor.patches, [generation + 1]);
  mounted.drain();
  const [next] = context.liveToc();
  assert.notEqual(next.item, mounted.button);
  assert.ok(mounted.resizes[1].targets.has(next.header));
  assert.equal(mounted.scrollFromPreview(200), 200);
  next.item.dispatchEvent(new Event("click"));
  assert.deepEqual(mounted.jumps, [mounted.heading, next.header]);
  assert.equal(replay(generation + 1), false);
  assert.equal(context.pendingCaret, null);
  assert.equal(context.gap, null);
  assert.equal(actor.focus(), focused);
  assert.equal(actor.gaps.length, 1);
});

test("the current preview still synchronizes scroll and keeps the exact admitted TOC button", () => {
  const actor = visualFieldActor(), { context, viewer } = actor;
  const mounted = mountPreviewOwners(actor, false);
  const { heading, button, entry, unrelated, jumps } = mounted;
  assert.equal(mounted.scrollFromPreview(200), 200);
  context.buildTableOfContents([heading]);
  assert.equal(context.liveToc()[0], entry);
  assert.equal(context.liveToc()[0].item, button);
  assert.notEqual(heading, unrelated);
  assert.equal(heading.id, unrelated.id, "duplicate ID decoy");
  assert.equal(viewer.contains(unrelated), false);
  button.dispatchEvent(new Event("click"));
  assert.deepEqual(jumps, [heading]);
  assert.equal(mounted.mapping.bindings[0].element, heading);
});

test("a pending copy timer cannot own a superseded preview mapping", async () => {
  const actor = visualFieldActor(), { context: c, exact, viewer } = actor;
  const { heading, publish } = mountPreviewOwners(actor);
  class SupersededSourceWitness {}
  const { document } = c, create = document.createElement, timers = [], seals = [], copied = [];
  const marked = require("marked");
  c.window.MarkalooTableMarked = require("../src/table-marked");
  let latest, sealedQuote = 0;
  document.createElement = tag => {
    const node = create(tag);
    const first = create("span"), second = create("span");
    node.classList.toggle = () => {};
    if (tag === "button") node.querySelector = selector => selector === ".copy-icon" ? first : second;
    node.insertBefore = (child, before) => {
      child.parentElement = node;
      node.children.splice(node.children.indexOf(before), 0, child);
    };
    Object.defineProperty(node, "parentNode", { get: () => node.parentElement });
    return node;
  };
  const delay = c.setTimeout;
  Object.assign(c, {
    readingGeneratedContainers: new WeakMap(), readingPatchBodies: new WeakMap(),
    async copyTextToClipboard(text) { copied.push(text); return true; },
    setTimeout(callback, ms) { return ms === 2000 ? timers.push(callback) : delay(callback, ms); },
  });
  c.editorScroll.captureTableDecoration = () => "before";
  c.editorScroll.sealTableDecoration = (source, table, before) => seals.push({
    owner: source?.copyLifetimeWitness ? "superseded" : source && source === latest ? "current" : "none",
    table, before,
  });
  vm.runInContext(between(source("renderer.js"), "const codeBlockCopySources =", "\n// Extract table data"), c);
  const quote = document.createElement("blockquote"), prose = document.createElement("p");
  const table = document.createElement("table"), others = document.createElement("table");
  quote.append(prose, table);
  prose.append({ data: "prose", length: 5 });
  c.NodeFilter = { SHOW_TEXT: 4 };
  document.createTreeWalker = root => {
    const text = [...root.descendants()].filter(node => typeof node.data === "string");
    return { nextNode: () => text.shift() };
  };
  Object.defineProperty(quote, "innerHTML", { get() { sealedQuote++; return "<p>prose</p>"; } });
  function makePre(parent, text) {
    const pre = document.createElement("pre"), code = document.createElement("code");
    code.textContent = text;
    code.append({ data: text, length: text.length });
    pre.append(code);
    parent.append(pre);
    pre.closest = selector => selector === "table" ? parent : null;
    pre.querySelector = selector => selector === "code" ? code : null;
    return pre;
  }
  const discarded = makePre(table, "discarded"), reused = makePre(others, "reused");
  viewer.append(quote, others);
  async function beginCopy() {
    const source = c.editorScroll.source("# Heading\r\n\r\n> prose\r\n>\r\n> ```\r\n> discarded\r\n> ```\r\n");
    source.copyLifetimeWitness = new SupersededSourceWitness();
    source.parse(marked);
    const view = source.descriptors.find(descriptor => descriptor.kind === "text" && descriptor.view.text === "prose")?.view;
    assert.ok(view?.exact(0) && view.exact(5), "the parsed quote has an exact prose run");
    assert.equal(view.at(0), source.source.indexOf("prose"));
    source.editableText.push({ element: quote, text: "prosediscarded", runs: [{ from: 0, display: "prose", view }] });
    source.bindings.push({ element: heading, block: heading, start: 0, end: 7, lines: [] });
    c.markdownEditor.value = source.source;
    c.editorScroll.commit(source);
    assert.equal(sealedQuote, 1, "the shipping text sealer stored the mixed root's receipt");
    for (const pre of [discarded, reused]) {
      c.addCodeBlockCopyButtons(source, pre);
      const callback = getEventListeners(pre.parentElement.children[1], "click")[0];
      await callback();
    }
  }
  await beginCopy();
  assert.equal(queryObjects(SupersededSourceWitness), 1);
  assert.deepEqual(copied, ["discarded", "reused"]);
  assert.equal(timers.length, 2);
  assert.deepEqual(seals.map(seal => seal.owner), Array(4).fill("superseded"));
  const reusedButton = reused.parentElement.children[1];
  c.markdownEditor.value = exact.replace(/\r\n/g, "\n");
  c.publishPreviewOwners = source => {
    latest = source;
    publish(source, heading);
    viewer.append(others);
    c.addCodeBlockCopyButtons(source, reused);
  };
  await c.renderVisualSource(exact, true);
  assert.equal(viewer.contains(discarded), false);
  assert.equal(viewer.contains(heading), true);
  assert.equal(reused.parentElement.children[1], reusedButton);
  timers.pop()();
  assert.deepEqual(seals.at(-1), { owner: "current", table: others, before: "before" });
  assert.equal(quote.contains(discarded), true, "the pending control still reaches the text receipt's DOM key");
  assert.equal(quote.parentElement, null);
  await new Promise(setImmediate); // WeakRef dereferences keep their targets for the current job.
  assert.equal(queryObjects(SupersededSourceWitness), 0, "a live text receipt and timer must not own the earlier Source");

  const failure = c.failRender = new Error("failed preview replacement while copy feedback is pending");
  await c.renderVisualSource(exact, true);
  assert.deepEqual(actor.errors, [failure]);
  assert.equal(viewer.children[0].className, "render-error");
  assert.equal(viewer.contains(heading), false);
  assert.equal(timers.length, 1, "the discarded PRE's feedback timer has not run");
  assert.equal(actor.patches.length, 1, "no further bind or patch retired the superseded source");
  assert.equal(queryObjects(SupersededSourceWitness), 0, "the queued timer must not own the earlier Source");
  timers.pop()();
  assert.deepEqual(seals.at(-1), { owner: "none", table, before: "before" });
});

test("mounted Insert Image listeners and a pending Browse cannot retain a failed projection", async () => {
  const actor = visualFieldActor(), { context, viewer, dialog } = actor;
  class ProbeProjection {}
  class ProbeBody extends context.mapping.blocks[0].body.constructor {}
  Object.setPrototypeOf(context.mapping, ProbeProjection.prototype);
  Object.setPrototypeOf(context.mapping.blocks[0].body, ProbeBody.prototype);
  assert.equal(queryObjects(ProbeProjection), 1);
  assert.equal(queryObjects(ProbeBody), 1);
  context.hosts.set(context.mapping.blocks[0].body, { element: context.mapping.blocks[0].body });
  context.selectionPoints = () => {
    const host = context.hosts.get(context.mapping?.blocks[0]?.body);
    return host && { start: host, end: host, anchor: 0, head: 0 };
  };
  const warning = "Use Advanced for this selection.";
  context.notifyBoundWarning(warning);
  assert.equal(context.warningFocus.start.element, context.mapping.blocks[0].body);
  await vetoInsertImageRepaint(actor);
  const field = actor.field("path");
  const picker = [...dialog.descendants()].find(node => node.textContent === "Open...");
  actor.click("Open...");
  assert.equal(picker.disabled, true);
  let resume;
  context.pauseRender = new Promise(resolve => { resume = resolve; });
  actor.click("Cancel");
  const completion = context.readingRenderCompletion;
  const failure = context.failRender = new Error("failed with Browse pending");
  try {
    assert.ok(completion);
    assert.ok(context.pendingCaret?.ownsGap());
  } finally {
    resume();
    await completion;
  }
  assert.deepEqual(actor.errors, [failure]);
  assert.equal(viewer.children[0].className, "render-error");
  assert.equal(dialog.contains(field), true);
  assert.equal(picker.disabled, true);
  assert.equal(context.status.textContent, warning);
  assert.equal(context.dismissWarning.hidden, false);
  // Force collection with the warning, mounted dialog and pending picker still live.
  await new Promise(setImmediate);
  assert.equal(queryObjects(ProbeProjection), 0);
  assert.equal(queryObjects(ProbeBody), 0);
  assert.equal(context.warningFocus, null);

  const focused = actor.focusOutside();
  actor.finishBrowse("stale.png");
  await new Promise(setImmediate);
  assert.equal(picker.disabled, false);
  assert.equal(field.value, "not-applied.png");
  assert.equal(actor.focus(), focused);
  assert.deepEqual(actor.patches, []);
});

test("an unbound Insert Image caret cannot transfer to a different generation", async () => {
  const actor = visualFieldActor(), { context, exact } = actor;
  await vetoInsertImageRepaint(actor);
  let finishBind;
  context.pauseBind = new Promise(resolve => { finishBind = resolve; });
  actor.escape();
  const completion = context.readingRenderCompletion;
  const generation = context.renderGeneration;
  try {
    assert.ok(completion);
    assert.equal(context.pendingCaret?.repaintGeneration, generation);
    assert.equal(context.pendingCaret.ownsGap(), true);
    context.bind(context.project(generation + 1));
    assert.equal(context.mapping.generation, generation + 1);
    assert.equal(context.pendingCaret, null);
    assert.equal(context.gap, null);
    assert.equal(actor.gaps.length, 1);
  } finally {
    finishBind();
    await completion;
  }
});

test("an Insert Image recovery gap expires if the exact document owner changes before bind", async () => {
  const actor = visualFieldActor(), { context } = actor;
  await vetoInsertImageRepaint(actor);
  let finishBind;
  context.pauseBind = new Promise(resolve => { finishBind = resolve; });
  actor.escape();
  const completion = context.readingRenderCompletion;
  assert.ok(completion);
  assert.equal(context.mapping, null);
  assert.equal(context.visualRendered.generation, context.renderGeneration);
  actor.replaceAdmission();
  finishBind();
  await completion;
  assert.equal(context.mapping, context.visualRendered);
  assert.equal(context.gap, null);
  assert.equal(actor.gaps.length, 1);
});

test("an Insert Image recovery cannot reclaim newer viewer focus while its bind is pending", async () => {
  for (const [empty, publish, blur] of [[false, true, false], [false, false, false], [true, true, true]]) {
    const actor = visualFieldActor({ empty }), { context } = actor;
    await vetoInsertImageRepaint(actor);
    let finishBind;
    context.pauseBind = new Promise(resolve => { finishBind = resolve; });
    actor.click("Cancel");
    const completion = context.readingRenderCompletion;
    assert.ok(completion);
    assert.equal(context.mapping, null);
    assert.equal(context.visualRendered.generation, context.renderGeneration);
    const focused = actor.focusViewerControl(publish);
    assert.equal(actor.focus(), focused);
    if (blur) actor.blur();
    const newerFocus = actor.focus();
    finishBind();
    await completion;
    assert.equal(context.mapping, context.visualRendered);
    assert.equal(actor.focus(), newerFocus);
    assert.equal(context.gap, null);
    assert.equal(actor.gaps.length, 1);
  }
});

test("a current full-render error detaches every Visual authority without blocking current source reads or edits", async () => {
  const actor = visualFieldActor(), { context, exact } = actor;
  const projection = context.visualRendered, oldBody = projection.blocks[0].body;
  actor.open("image");
  actor.click("Open...");
  const oldInput = actor.field("path");
  const resume = actor.repaint(), generation = context.renderGeneration;
  assert.equal(context.visualRepaintReservation.projection, projection);
  assert.equal(actor.viewer.contains(oldBody), true);
  assert.equal(context.prepareOwnedEditorRead(), true, "the opened field is untouched");
  context.visualProjectedDraft = { sequence: context.owner };
  const failure = context.failRender = new Error("controlled render failure");
  await resume();
  assert.deepEqual(actor.errors, [failure]);
  assert.ok(actor.hiddenLoads.includes(generation));
  assert.equal(actor.viewer.children[0].className, "render-error");
  assert.equal(actor.viewer.contains(oldBody), false);
  assert.equal(context.visualRepaintReservation, null);
  assert.equal(context.visualRendered, null);
  assert.equal(context.visualProjectedDraft, null);
  assert.equal(context.mapping, null);
  assert.equal(actor.dialog.open, false);
  oldInput.value = "detached.png";
  oldInput.dispatchEvent(new Event("input"));
  actor.finishBrowse("late-browse.png");
  await new Promise(setImmediate);
  assert.equal(oldInput.value, "detached.png");
  assert.equal(context.canPatchVisualProjection(context.owner, projection, exact), false);
  assert.equal(context.window.hasUnsettledDocumentProducer(), false);
  assert.equal(context.prepareOwnedEditorRead(), true);
  assert.equal(context.snapshotActiveTab({ capturePosition: false, forSaveSettlement: true }).content, exact);
  assert.equal(actor.editor.value, exact);
  assert.deepEqual(actor.inputEvents, []);
  assert.deepEqual(actor.applied, []);
  assert.deepEqual(actor.retries, []);

  context.failRender = null;
  await context.renderVisualSource(exact, true);
  assert.notEqual(context.mapping, projection);
  actor.open("code");
  actor.change("language", "ruby");
  assert.equal(context.prepareOwnedEditorRead(), false);
  assert.equal(context.snapshotActiveTab({ capturePosition: false, forSaveSettlement: true }).content, exact);
  actor.acceptApply();
  actor.submit();
  assert.equal(actor.editor.value, actor.codeResult("ruby"));
});

test("a delayed full-render error cannot retire a newer generation or a same-generation successor owner", async () => {
  for (const move of ["newGeneration", "replaceAdmission"]) {
    const actor = visualFieldActor(), { context, exact } = actor;
    const mounted = mountPreviewOwners(actor, move === "newGeneration");
    let fail;
    context.pauseRender = new Promise(resolve => { fail = resolve; });
    const resume = actor.repaint(), oldRender = resume();
    await Promise.resolve(); // The old repaint passed admission and reached the held pipeline.
    context.pauseRender = null;
    if (move === "newGeneration") await context.renderVisualSource(exact, true);
    else actor.replaceAdmission();
    const [liveEntry] = context.liveToc();
    assert.ok(liveEntry?.header && actor.viewer.contains(liveEntry.header));
    actor.open("image");
    actor.change("path", "current.png");
    const live = context.visualRendered;
    const failure = context.failRender = new Error("stale render failure");
    fail();
    await oldRender;
    assert.deepEqual(actor.errors, [failure]);
    assert.deepEqual(actor.retiredFields, []);
    assert.equal(context.visualRendered, live);
    assert.equal(actor.viewer.contains(live.blocks[0].body), true);
    assert.equal(context.liveToc()[0], liveEntry);
    assert.equal(context.editorScroll.diagnostics().mappedSelection, context.fileOpenSequence);
    liveEntry.item.dispatchEvent(new Event("click"));
    assert.deepEqual(mounted.jumps, [liveEntry.header]);
    assert.equal(actor.dialog.open, true);
    assert.equal(context.prepareOwnedEditorRead(), false);
    assert.equal(context.prepareOwnedEditorRead(true), true);
  }
});

test("a full-render error retires detached Visual composition without settling it or blocking current reads", async () => {
  for (const queued of [false, true]) {
    const actor = visualFieldActor(), { context, exact } = actor;
    const resume = actor.repaint();
    const oldBody = context.visualRendered.blocks[0].body;
    oldBody.focus();
    context.blockComposition();
    context.repairNeeded = true; // Browser-only preedit never became authored Markdown.
    if (queued) context.finishComposition("end");
    assert.equal(actor.compositionFrames.length, Number(queued));
    assert.equal(context.visualSurface.composing, true);
    assert.equal(context.prepareOwnedEditorRead(true), false);
    assert.equal(context.switchVisualPresentation(true), true);
    assert.deepEqual(actor.statusEvents, ["pending-status"]);
    actor.parkVote();
    const failure = context.failRender = new Error("render failed with composing host");
    await resume();
    assert.deepEqual(actor.errors, [failure]);
    assert.equal(actor.viewer.children[0].className, "render-error");
    assert.equal(actor.viewer.contains(oldBody), false);
    assert.equal(context.visualSurface.composing, false);
    const newerFocus = actor.focusOutside();
    for (const finish of actor.compositionFrames) finish();
    assert.equal(actor.focus(), newerFocus);
    assert.equal(context.mapping, null);
    assert.deepEqual(actor.patches, []);
    assert.deepEqual(actor.compositionRepairs, []);
    assert.deepEqual(actor.statusEvents, ["pending-status"]);
    assert.deepEqual(actor.retries, []);
    assert.equal(context.prepareOwnedEditorRead(), true);
    assert.equal(context.snapshotActiveTab({ capturePosition: false, forSaveSettlement: true }).content, exact);
    assert.equal(context.switchVisualPresentation(true), "admitted");
    assert.equal(actor.editor.value, exact);
    context.editorHistoryComposing = () => true;
    assert.equal(context.prepareOwnedEditorRead(true), false, "source editor composition still owns its read guard");
  }
});

test("a failed Visual composition repair cannot restore the retired caret or heading viewport", async () => {
  const actor = visualFieldActor(), { context, exact } = actor;
  const heading = context.visualRendered.blocks[0].body;
  const viewportRestores = [];
  let repair;
  context.hosts.set(heading, { block: { type: "heading" } });
  context.captureCaret = () => ({ from: 1, anchor: 0, head: 0 });
  context.callbacks.captureHeadingViewport = () => ({ anchor: {}, permit: {} });
  context.callbacks.isViewportPermitCurrent = () => true;
  context.callbacks.restoreHeadingViewport = (...args) => viewportRestores.push(args);
  context.callbacks.render = (...args) => { repair = context.renderVisualSource(...args); return repair; };
  heading.focus();
  context.blockComposition();
  context.repairNeeded = true;
  context.finishComposition("end");
  assert.equal(actor.compositionFrames.length, 1);
  const failure = context.failRender = new Error("composition repair failed");
  actor.compositionFrames[0]();
  assert.ok(repair, "the real Visual repair render started");
  await repair;
  assert.deepEqual(actor.errors, [failure]);
  assert.equal(actor.viewer.children[0].className, "render-error");
  assert.equal(actor.viewer.contains(heading), false);
  assert.equal(context.pendingCaret, null);
  assert.deepEqual(viewportRestores, []);
  assert.deepEqual(actor.statusEvents, ["pending-status", "pending-status"], "only the real composition start/end reported");
  assert.equal(context.prepareOwnedEditorRead(true), true);
  assert.equal(actor.editor.value, exact);
});

async function failEmptyVisualRepair(actor) {
  const { context, exact } = actor;
  const writingGap = context.gap ?? actor.gap(0, true);
  assert.equal(actor.focus(), writingGap.element);
  context.captureCaret = context.captureBoundCaret;
  let repair;
  context.callbacks.render = (...args) => { repair = context.renderVisualSource(...args); return repair; };
  context.blockComposition();
  assert.equal(context.compositionCaret.gapAt, 0);
  context.repairNeeded = true;
  context.finishComposition("end");
  const failure = context.failRender = new Error("empty composition repair failed");
  actor.compositionFrames.shift()();
  assert.ok(repair);
  await repair;
  assert.equal(actor.errors.at(-1), failure);
  assert.equal(actor.viewer.children[0].className, "render-error");
  assert.equal(actor.viewer.contains(writingGap.element), false);
  assert.equal(context.mapping, null);
  assert.equal(context.gap, null);
  assert.equal(actor.editor.value, exact);
  context.failRender = null;
}

for (const mode of ["newer control", "no control", "retired control", "failure after recovery"]) {
  test(`empty Visual recovery respects commit-time focus: ${mode}`, async () => {
    const actor = visualFieldActor({ empty: true }), { context, exact, gaps } = actor;
    await failEmptyVisualRepair(actor);
    if (mode === "failure after recovery") {
      await context.renderVisualSource(exact, true);
      assert.equal(actor.focus(), context.gap?.element);
      assert.equal(context.gap?.reuseGap, false);
      await failEmptyVisualRepair(actor);
      assert.equal(actor.errors.length, 2);
    }

    let bind;
    context.pauseBind = new Promise(resolve => { bind = resolve; });
    const recovery = context.renderVisualSource(exact, true);
    assert.equal(context.mapping, null);
    const gapCount = gaps.length;
    const focused = mode === "no control" ? context.document.body :
      mode === "failure after recovery" ? actor.focusViewerControl(false) : actor.focusOutside();
    assert.equal(actor.focus(), focused);
    if (mode === "retired control") {
      focused.remove();
      assert.equal(actor.focus(), context.document.body);
    }
    bind();
    await recovery;
    assert.equal(context.mapping, context.visualRendered);
    assert.ok(context.current());
    if (mode === "newer control" || mode === "failure after recovery") {
      assert.equal(actor.focus(), focused);
      assert.equal(context.gap, null);
      assert.equal(gaps.length, gapCount);
    } else {
      assert.equal(context.gap?.at, 0);
      assert.equal(context.gap.reuseGap, false);
      assert.equal(actor.focus(), context.gap.element);
      assert.equal(gaps.length, gapCount + 1);
    }
  });
}

test("a same-generation repaint and field lose authority when the active tab retires or its admission changes", async () => {
  for (const move of ["retireTab", "replaceAdmission"]) {
    const actor = visualFieldActor(), { context } = actor;
    actor.open("code");
    const resume = actor.repaint(), generation = context.renderGeneration;
    actor.change("language", "ruby");
    actor[move]();
    assert.equal(context.prepareOwnedEditorRead(), true, "the old field no longer owns the editor");
    actor.acceptApply();
    actor.submit();
    assert.match(actor.alert(), /no longer matches/);
    await resume();
    assert.equal(context.renderGeneration, generation);
    assert.deepEqual(actor.patches, []);
    assert.deepEqual(actor.applied, []);
    assert.equal(context.visualRepaintReservation, null);
  }
});

test("Visual unchanged, reverted, read-only and unowned fields are not producers", () => {
  const actor = visualFieldActor(), { context } = actor;
  actor.open("code");
  assert.equal(context.prepareOwnedEditorRead(), true);
  actor.change("language", "ruby");
  actor.change("language", "javascript");
  assert.deepEqual(actor.inputEvents, [true, false]);
  assert.equal(context.prepareOwnedEditorRead(), true);
  actor.click("Cancel");
  actor.open("read-only");
  actor.change("language", "different");
  assert.equal(context.prepareOwnedEditorRead(), true);
  actor.click("Close");
  actor.open("image");
  actor.change("path", "new.png");
  actor.loseOwner();
  assert.equal(context.prepareOwnedEditorRead(), true);
  actor.submit();
  assert.match(actor.alert(), /no longer matches/);
  assert.deepEqual(actor.applied, []);
  actor.click("Cancel");
  assert.deepEqual(actor.inputEvents, [true, false, true], "stale Cancel is not a producer wake");
});

test("retiring a Visual field never wakes shutdown or gives late Browse authority over a successor", async () => {
  const actor = visualFieldActor(), { context, exact } = actor;
  actor.open("image");
  actor.change("alt", "first draft");
  actor.click("Open...");
  const oldInput = actor.field("path");
  actor.parkVote();
  assert.equal(context.fieldDialog.retire(), true);
  assert.deepEqual(actor.inputEvents, [true], "implicit retirement publishes no resolution");
  assert.equal(actor.retries.length, 0);
  actor.transport(true);
  actor.open("image");
  actor.change("path", "successor.png");
  actor.blur();
  const focus = actor.focus();
  oldInput.dispatchEvent(new Event("input"));
  actor.finishBrowse("late.png");
  await new Promise(setImmediate);
  assert.equal(oldInput.value, "");
  assert.equal(actor.field("path").value, "successor.png");
  assert.equal(actor.focus(), focus);
  assert.equal(actor.retries.length, 0);
  actor.click("Cancel");
  assert.equal(actor.editor.value, exact);
  assert.deepEqual(actor.inputEvents, [true, true, false]);
  assert.equal(actor.retries.length, 0);
  actor.transport(false);
  assert.equal(actor.retries.length, 1);
});

test("Table remains a Save and shutdown blocker without a Visual field", () => {
  const { context } = visualFieldActor();
  context.tableCellSession = {};
  assert.equal(context.saveMarkdownFile(), null);
  assert.equal(context.prepareOwnedEditorRead(false, true), true);
  assert.throws(() => context.dirtyTabNames(), { code: "MARKALOO_PENDING_SAVE" });
});

test("shutdown refuses an admitted fallback at commit when a live page has returned", () => {
  const main = source("main.js");
  const record = { id: 1, reason: "window-close", revision: null, continuation() {} };
  const events = [], questions = [];
  let crashed = true;
  const owner = { webContents: { isDestroyed: () => false, isCrashed: () => crashed } };
  const context = vm.createContext({
    shutdownOwnerWindow: () => owner,
    shutdownDocumentSession: () => ({ ownerId: 17, rendererGeneration: 2 }),
    approvalRendererPageSession: "retired-page",
    pendingShutdown: record, queuedShutdown: null,
    isCurrentOrdinaryShutdownIntent: intent => intent === record,
    currentShutdownIntents: intents => intents,
    markShutdownTiming() {}, log() {},
    saveQueuePendingCount: 0, saveReceipts: { hasPending: () => false },
    shutdownRequestSeq: record.id,
    revokeShutdownAuthorization: () => events.push("revoke"),
    releaseShutdownFreeze: () => events.push("release"),
    completeShutdownTiming() {},
    declineIntent: (_intent, why) => events.push(why),
    showOwnedMessage: async () => { events.push("warning"); },
    runApprovedContinuations: () => events.push("approved"),
    markShutdownFallbackTiming() {}, deletionEvidenceCapacityLatched: false,
    askShutdownQuestion: (record, options) => questions.push({ record, options }),
  });
  vm.runInContext(between(main, "function settleShutdown(", "  // A revision is local to one renderer") +
    "\n}\n" + between(main, "function askFallbackApproval(", "// SAVING IS OFF"), context);
  context.askFallbackApproval(record, "unresponsive");
  assert.equal(questions.length, 1, "actual process loss keeps the protective fallback");
  assert.equal(questions[0].record, record);
  assert.equal(questions[0].options.why, "fallback-unresponsive");
  assert.equal(context.pendingShutdown, record);
  assert.deepEqual(events, []);

  // The question predates the admitted replacement page. Its answer has no revision.
  crashed = false;
  context.approvalRendererPageSession = "replacement-page";
  assert.equal(record.revision, null);
  context.settleShutdown(questions[0].record, true, questions[0].options.why);
  assert.equal(context.pendingShutdown, null);
  assert.deepEqual(events, ["revoke", "release", "live-document-vote-required", "warning"]);
  assert.equal(events.includes("approved"), false);
});

async function runLayoutFailureActor(scenario) {
  const main = source("main.js"), tabs = source("custom-tabs.js");
  const original = "\ufeff# Exact\r\n\r\nRepeat.\nRepeat.\r\n";
  const draft = original + "Keep this draft.\r\n";
  const active = { filename: "Exact.md", content: original };
  const state = { admission: { entryId: "1".repeat(32), ref: "a".repeat(64) } };
  const entry = { id: state.admission.entryId, filePath: "C:\\fixture\\Exact.md" };
  const page = { markdownEditor: { value: original, readOnly: false }, originalMarkdown: original };
  const document = { body: { inert: false } };
  const receiptBook = createSaveReceipts(1);
  const phaseOne = scenario.startsWith("vote-"), commitDeadline = scenario.startsWith("commit-deadline");
  const deferredUpdater = scenario.startsWith("vote-deferred-updater");
  const closeFirstUpdater = scenario.startsWith("vote-close-first-updater");
  const closeFirstLost = scenario === "vote-close-first-updater-lost-retry";
  const deadlineScenario = phaseOne || commitDeadline;
  const events = [], warnings = [], genericFallback = [], declines = [], immediate = [], timers = new Map(), logs = [];
  const closeEdges = new Map(), retries = [];
  const heldVotes = [];
  const heldVoteReplies = [];
  let rendererCrashed = false;
  let rendererSavePending = false;
  let producerPending = false, droppedRetry = null;
  let refuseVoteRequest = scenario === "vote-request-transport-failure";
  let heldFailureReply, heldCommitReply;
  const rendererEvents = new Map(), mainEvents = new Map();
  const event = {};
  let closes = 0, installs = 0, writes = 0, dirtyApprovals = 0, failureEffect, fixtureError;
  let diskLayout = "previous exact layout";
  const reason = deferredUpdater ? "update-install" : deadlineScenario ? "window-close"
    : { updater: "update-install", "window-close": "window-close", "ctrl-q": "ctrl-q" }[scenario] || "app-quit";
  const record = {
    id: 1, reason, dispatchedTo: 3, dispatchToken: 1,
    continuation() {
      assert.equal(mainContext.shutdownAuthorized, true);
      closes++;
      return true;
    },
    onDeclined: why => declines.push(why),
  };
  const send = (channel, payload) => {
    events.push({ channel, payload });
    if (deadlineScenario && channel === "quit-approval-request") {
      if (refuseVoteRequest) throw new Error("test request transport refused");
      heldVotes.push(() => rendererEvents.get(channel)(event, payload));
      return;
    }
    if (scenario === "commit-deadline-transport-failure" && channel === "quit-approval-thaw") {
      throw new Error("test transport refused");
    }
    rendererEvents.get(channel)(event, payload);
  };
  const owner = {
    on(name, callback) { closeEdges.set(name, callback); },
    webContents: { id: 17, isDestroyed: () => false, isCrashed: () => rendererCrashed, send,
      mainFrame: { isDestroyed: () => false, detached: scenario === "detached" } },
  };
  event.sender = owner.webContents;
  const mainContext = vm.createContext({
    AbortController, NO_WINDOW_APPROVABLE: new Set(["window-close", "ctrl-q", "app-quit"]),
    win: owner, app: owner, updaterQuitBoundary: null, holdStartupClosing: () => false,
    hasCurrentShutdownAuthorization: () => mainContext.shutdownAuthorized,
    closeApprovedWindow: () => {
      assert.equal(closeFirstUpdater && mainContext.shutdownAuthorized, true,
        "A failed commit may not close the window");
      closes++;
      return true;
    },
    quitApprovedApp: () => assert.fail("A failed commit may not quit"),
    ipcMain: { on: (channel, callback) => mainEvents.set(channel, callback),
      handle: (channel, callback) => mainEvents.set(channel, callback) },
    QUIT_APPROVAL_REQUEST: "quit-approval-request", QUIT_APPROVAL_READY: "quit-approval-ready",
    QUIT_APPROVAL_COMMIT: "quit-approval-commit", QUIT_APPROVAL_THAW: "quit-approval-thaw",
    QUIT_APPROVAL_COMMITTED: "quit-approval-committed", QUIT_APPROVAL_VERIFY: "quit-approval-verify",
    QUIT_APPROVAL_VERIFIED: "quit-approval-verified", QUIT_APPROVAL_RESPONSE: "quit-approval-response",
    QUIT_APPROVAL_RETRY: "quit-approval-retry",
    SHUTDOWN_RESPONSE_TIMEOUT_MS: 30000, SHUTDOWN_COMMIT_TIMEOUT_MS: 5000,
    SHUTDOWN_CONTINUATION_PENDING: Symbol("pending"),
    setTimeout(fn, ms) { timers.set(fn, ms); return fn; }, clearTimeout(fn) { timers.delete(fn); },
    setImmediate: fn => immediate.push(fn),
    pendingShutdown: record, queuedShutdown: null, pendingShutdownCommit: null,
    shutdownRequestSeq: record.id, shutdownDispatchSeq: 0, shutdownCommitSeq: 0,
    shutdownRedispatchCount: 0, lastShutdownDispatchToken: 0,
    shutdownSendFailureCount: 0, lastRendererUnusableReason: null,
    shutdownCommitIngressBlocked: false,
    shutdownCommitIngressOwnerId: 0,
    shutdownContinuationEpoch: 7, updaterContinuationEpoch: 0, shutdownDraftWarning: null,
    shutdownAuthorized: false, shutdownAuthorizationOwnerId: 0, shutdownAuthorizationGeneration: 0,
    shutdownAuthorizationCapacityLatched: false,
    approvalRendererPageSession: "exact-page", approvalRendererGeneration: 3,
    approvalRendererState: "ready", saveQueuePendingCount: 0, saveReceipts: receiptBook,
    startupContext: { drain() {} }, nativeDocumentOpenTickets: new Map(),
    activeDialogExtraBatch: null, overlayProbeOwner: null,
    deletionEvidenceRevision: 0, deletionEvidenceCapacityLatched: false,
    documentDeletionTombstones: new Map(), deletionOverflowEvidence: new Map(), deletedDocuments: new Set(),
    deletionEvidenceTombstoneFileLabels: () => [],
    MAX_SESSION_DOCUMENTS: 512, documentSessionFailure: null,
    documentSessionManifest: { entries: [entry], approvedEntries: [entry], activeEntryId: entry.id },
    documentAdmissions: new Map(),
    admittedDocumentReference: ref => scenario !== "invalid-admission" && ref === state.admission.ref
      ? { sender: event.sender, descriptor: { entryId: entry.id } } : null,
    admissionScopeIsCurrent: () => false,
    unavailableSessionEntries: new Set(), protectedSessionEntries: new Set(),
    async persistLiveDocumentSession() {
      writes++;
      if (deferredUpdater || closeFirstUpdater || ["durable", "vote-timeout-replay", "vote-ready-after-fallback", "vote-lost-producer-retry",
        "vote-request-transport-failure"].includes(scenario) || commitDeadline) {
        diskLayout = JSON.stringify(mainContext.documentSessionManifest);
        return true;
      }
      await Promise.resolve();
      try { failureEffect?.(); } catch (error) { fixtureError = error; }
      throw new Error("EACCES");
    },
    console: { error() {} },
    staleShutdownCommitCount: 0, staleShutdownResponseCount: 0, shutdownCommitRefusedCount: 0,
    shutdownCommitTimeoutCount: 0, staleShutdownCommitTimeoutCount: 0,
    lastShutdownCommitRefusedWhy: null, lastShutdownSettleWhy: null,
    isApprovalSender: candidate => candidate === event,
    isUpdaterShutdownReason: name => name === "update-install",
    shutdownRank: name => ({ "window-close": 1, "ctrl-q": 2, "app-quit": 2, "update-install": 3 })[name],
    isMarkalooInstalledUpdateLaunchPending: () => false,
    activeUpdaterInstallAttempt: null,
    shutdownOwnerWindow: () => owner,
    shutdownDocumentSession: () => ({ ownerId: owner.webContents.id, rendererGeneration: 3 }),
    isSameShutdownDocumentSession: (id, gen) => id === owner.webContents.id && gen === mainContext.approvalRendererGeneration,
    isCurrentOrdinaryShutdownIntent: intent => !!intent,
    currentShutdownIntents: intents => intents,
    beginShutdownTiming() {}, markShutdownTiming() {}, completeShutdownTiming() {},
    markShutdownLateResponseTiming() {},
    log(...messages) { logs.push(messages); },
    markShutdownFallbackTiming() {},
    scheduleStartupDocumentPump() {}, cancelDocumentReplacementConsents() {},
    grantShutdownAuthorization() { mainContext.shutdownAuthorized = true; },
    revokeShutdownAuthorization() { mainContext.shutdownAuthorized = false; },
    declineIntent(intent, why) { intent?.onDeclined?.(why); },
    requestShutdown: next => retries.push(next),
    askDiscardApproval(current) {
      assert.equal(scenario, "dirty");
      dirtyApprovals++;
      assert.equal(closes, 0);
      mainContext.settleShutdown(current, true, "user");
    },
    askShutdownQuestion(_record, options) { genericFallback.push(options); },
    showOwnedMessage(_owner, options, priority) {
      warnings.push({ options, priority });
      return Promise.resolve({ cause: "choice", response: 0 });
    },
  });
  const tabContext = vm.createContext({
    window: page, document, tabs: [active], documentState: new Map([[active, state]]),
    approvalRendererGeneration: 3, documentRevision: 13, shutdownFreeze: null, dialogDecisionIntent: 0,
    pendingSaveShutdownRetry: null, highestShutdownRequestId: 0, latestShutdownDispatchToken: 0,
    frozenDocumentOperationsDropped: false, frozenDocumentOperations: [],
    frozenMutationAttemptCount: 0, frozenMutationAttemptsBySource: new Map(),
    frozenMutationAttemptsByCategory: new Map(),
    PENDING_SAVE_STATUS_EVENT: "save-status", getActiveTab: () => active, inEditMode: () => true,
    isDocumentFrozen: () => tabContext.shutdownFreeze !== null,
    isDirty: () => active.content !== original,
    snapshotActiveTab() { active.content = page.markdownEditor.value; },
    getScroller: () => ({ scrollTop: 42 }),
    captureAnchor: () => scenario === "invalid-anchor"
      ? { scrollTop: 42, delta: 0, ordinal: 1, text: "x".repeat(1024 * 1024 + 1) } : null,
    replayFrozenDocumentOperations() {}, notify() {},
    console: { log() {}, error() {} },
  });
  const pageListeners = new Map();
  page.addEventListener = (name, callback) => pageListeners.set(name, callback);
  page.dispatchEvent = notification => pageListeners.get(notification.type)(notification);
  page.prepareOwnedEditorRead = () => true;
  page.getPendingSaveStatus = () => ({ pending: rendererSavePending });
  page.hasUnsettledDocumentProducer = () => producerPending;
  vm.runInNewContext(source("main-preload.js"), {
    window: page, process: { argv: [], isMainFrame: true }, crypto: crypto.webcrypto,
    require: () => ({
      contextBridge: { exposeInMainWorld(key, api) { page[key] = api; } },
      ipcRenderer: {
        on: (channel, callback) => rendererEvents.set(channel, callback),
        send(channel, payload) {
          events.push({ channel, payload });
          if (scenario === "vote-timeout-replay" && channel === "quit-approval-response") {
            heldVoteReplies.push(() => mainEvents.get(channel)(event, payload));
            return;
          }
          if (scenario === "vote-response-transport-failure" && channel === "quit-approval-response") {
            throw new Error("test response transport refused");
          }
          if ((closeFirstLost || ["vote-lost-producer-retry", "vote-deferred-updater-lost-retry"].includes(scenario)) &&
              channel === "quit-approval-retry") {
            droppedRetry = () => mainEvents.get(channel)(event, payload);
            return;
          }
          if (scenario === "composition-in-transit" && channel === "quit-approval-committed") {
            assert.equal(payload.committed, false);
            assert.equal(payload.why, "session-layout-persistence-failed");
            heldFailureReply = () => mainEvents.get(channel)(event, payload);
            return;
          }
          if (commitDeadline && channel === "quit-approval-committed") {
            assert.equal(payload.committed, true);
            assert.equal(heldCommitReply, undefined);
            heldCommitReply = () => mainEvents.get(channel)(event, payload);
            return;
          }
          return mainEvents.get(channel)(event, payload);
        },
        async invoke(channel, payload) {
          assert.equal(channel, "save-document-session-layout");
          assert.equal(payload.entries[0].id, state.admission.entryId);
          assert.equal(payload.layoutRevision, writes + 1);
          if (scenario === "transport-error") throw new Error("EACCES remote invocation failed");
          const outcome = await mainEvents.get(channel)(event, payload);
          return scenario === "wrong-write-revision" ? { ...outcome, layoutRevision: 2 } : outcome;
        },
      },
    }),
  });
  vm.runInContext(
    between(source("owned-dialogs.js"), "function ownerRendererAvailable(", "// This host has no document bridge") +
    between(main, "function validSessionAnchor(", "function bootstrapDocumentSession(") +
    between(main, 'ipcMain.handle("save-document-session-layout",', "function sameDiskVersion(") +
    between(main, "function revokeShutdownAuthorization(", "function grantShutdownAuthorization(") +
    between(main, "function markRendererUnusable(", "// Filenames come from") +
    between(main, "function askFallbackApproval(", "// SAVING IS OFF") +
    between(main, "ipcMain.on(QUIT_APPROVAL_READY,", "function quitApprovedApp(") +
    between(main, '  win.on("close", (event) => {', "\n  // TEARDOWN.") +
    between(main, 'app.on("before-quit", (event) => {', "\n// ============================================\n// Auto-Updater"),
    mainContext,
  );
  vm.runInContext(
    between(tabs, "  function mutationCategory(", "  function deferFrozenDocumentOperation(") +
    between(tabs, "  function bumpTabMutationRevision(", "\n  // Both halves at once") +
    between(tabs, "  let sessionRestoreStarted = false;", "  async function loadSavedTabs(") +
    between(tabs, "  const shutdownResponses = new Map();", "  // Export API"),
    tabContext,
  );
  let startVisualComposition;
  if (scenario === "composition-in-transit" || closeFirstUpdater) {
    const renderer = source("renderer.js");
    const surface = fs.readFileSync(path.join(__dirname, "..", "poc", "wysiwyg", "markaloo.mjs"), "utf8")
      .replace(/\r\n/g, "\n");
    const visualContext = vm.createContext({
      window: page, Event: class { constructor(type) { this.type = type; } },
      PENDING_SAVE_STATUS_EVENT: "save-status",
      document: { activeElement: null }, hosts: new Map(), captureCaret: () => null,
      composing: false, compositionFinish: null, notify() {},
      repairNeeded: false, compositionCaret: null, owner: 3, session: { source: original },
      requestAnimationFrame: callback => frames.push(callback),
      editorHistoryComposing: () => false, tableCellSession: null, mermaidTemplateOverlay: null,
    });
    const frames = [];
    vm.runInContext(
      "const callbacks = {\n" + between(renderer, "    editingStatusChanged: ", "\n    undo:") + "\n};\n" +
      between(renderer, "function prepareOwnedEditorRead(", "\nwindow.installMergedEditorSource") +
      between(surface, "  function blockComposition(", "\n  window.addEventListener('pointerdown'") +
      "\nconst visualSurface = { get composing() { return composing; }, hasChangedFieldDraft: () => false, capturePresentationSelection: () => null };",
      visualContext,
    );
    startVisualComposition = () => {
      const rev = tabContext.documentRevision;
      visualContext.blockComposition();
      assert.equal(page.hasUnsettledDocumentProducer(), true);
      assert.equal(tabContext.documentRevision, rev + 1);
      return () => {
        assert.equal(page.hasUnsettledDocumentProducer(), true);
        visualContext.finishComposition("end");
        assert.equal(frames.length, 1);
        frames.shift()();
        assert.equal(page.hasUnsettledDocumentProducer(), false);
        assert.equal(tabContext.documentRevision, rev + 2);
      };
    };
  }
  const nativeEffects = [];
  const driveCloseEdges = () => {
    for (const edge of ["before-quit", "close"]) {
      let held = false;
      closeEdges.get(edge)({ preventDefault() { held = true; } });
      if (!held) nativeEffects.push(edge);
    }
  };
  if (deadlineScenario) {
    Object.assign(mainContext, {
      pendingShutdown: null, shutdownRequestSeq: 0, absorbedUserShutdown: null,
      absorbedUserShutdownSeq: 0,
      startupClosingState: { ordinaryGeneration: 1, held: false },
    });
    vm.runInContext(between(main, "function holdAbsorbedUserShutdown(",
      "// The single decision for"), mainContext);
    vm.runInContext(between(main, "function requestShutdown(", "// The page is not loading"), mainContext);
    const request = (fallbackCause) => mainContext.requestShutdown(reason,
      deferredUpdater ? () => { installs++; return true; } : record.continuation, {
        onDeclined: record.onDeclined, fallbackCause, forceFresh: deferredUpdater,
      });
    const timer = ms => {
      assert.deepEqual([...timers.values()], [ms]);
      return timers.keys().next().value;
    };
    const stayedOpen = () => {
      assert.equal(closes, 0);
      assert.equal(mainContext.shutdownAuthorized, false);
      assert.equal(mainContext.pendingShutdown, null);
      assert.equal(mainContext.pendingShutdownCommit, null);
      assert.equal(mainContext.shutdownCommitIngressBlocked, false);
      assert.equal(timers.size, 0);
      assert.equal(immediate.length, 0);
      assert.equal(genericFallback.length, 0);
      assert.deepEqual(declines, ["declined-live-document-vote-unavailable"]);
      assert.equal(warnings.length, 1);
      assert.deepEqual(Array.from(warnings[0].options.buttons), ["OK"]);
      assert.match(warnings[0].options.message, /could not confirm/);
      assert.equal(warnings[0].priority, "terminal");
    };
    if (closeFirstUpdater) {
      const pause = {};
      let pauses = 0, resumes = 0;
      const publications = [];
      Object.assign(mainContext, {
        isUpdaterSender: candidate => candidate === event,
        process: { platform: "win32" }, isPortable: false,
        downloadedUpdatePath: "C:\\fixture\\update.exe",
        getAutoUpdater: () => ({}), windowsInstalledUpdateLaunchPlan() {},
        updaterDownloadInFlight: false, updateInstallApprovalPending: false,
        updateInstallStarted: false, pendingUpdaterInstallCommit: null,
        updateSchedule: { beginManualAction() {} },
        performUpdateInstall() { assert.fail("These scenarios must not install"); },
        updateState: {
          snapshot: () => ({ canInstall: !mainContext.updateInstallApprovalPending }),
          beginInstall() { assert.equal(mainContext.updateInstallApprovalPending, true); },
          publish() { publications.push(mainContext.updateInstallApprovalPending); },
        },
      });
      Object.assign(mainContext.startupContext, {
        pauseForUpdate() {
          assert.equal(pauses, resumes, "only one install may own the admission pause");
          pauses++;
          return pause;
        },
        resumeAfterUpdate(handle) {
          assert.equal(handle, pause);
          assert.equal(pauses, resumes + 1);
          resumes++;
        },
        hasPendingRequests: () => false,
      });
      vm.runInContext(
        between(main, "function invalidateDeferredUpdaterContinuations(", "function isSameShutdownDocumentSession(") +
        between(main, 'ipcMain.on("install-update",', "function isExistingRegularFile("),
        mainContext,
      );
      let prevented = false;
      closeEdges.get("close")({ preventDefault() { prevented = true; } });
      assert.equal(prevented, true);
      assert.equal(heldVotes.length, 1);
      const close = mainContext.pendingShutdown;
      const closeToken = close.dispatchToken;
      const voteDeadline = timer(30000);
      assert.equal(close.reason, "window-close");
      const finishComposition = startVisualComposition();
      const earlyInstall = scenario === "vote-close-first-updater-current-retry";
      if (earlyInstall) {
        page.markaloo.installUpdate();
        assert.equal(timer(30000), voteDeadline, "Install cannot replace an in-flight Close vote");
      }
      heldVotes[0]();
      assert.equal(close.waitingForPendingSaves, true);
      assert.equal(close.dispatchedTo, 0);
      if (!earlyInstall) {
        assert.equal(timers.size, 0, "ordinary Close alone has no producer deadline");
        page.markaloo.installUpdate();
      }
      assert.equal(mainContext.pendingShutdown, close);
      assert.equal(mainContext.queuedShutdown?.reason, "update-install");
      assert.equal(mainContext.updateInstallApprovalPending, true);
      const queuedDeadline = timer(30000);
      assert.notEqual(queuedDeadline, voteDeadline);
      voteDeadline();
      page.markaloo.installUpdate();
      assert.equal(pauses, 1, "another click cannot acquire or extend the queued Install");
      assert.equal(timer(30000), queuedDeadline);
      assert.deepEqual(publications, [true]);

      if (closeFirstLost) {
        finishComposition();
        assert.equal(typeof droppedRetry, "function", "the real producer retry reached the dropping transport");
        assert.equal(heldVotes.length, 1);
        const receipt = receiptBook.reserve({ slot: 0, id: 1, previous: null });
        assert.ok(receipt && receiptBook.finish(receipt, "outcome awaiting ACK"));
        queuedDeadline();
        assert.equal(mainContext.pendingShutdown, close, "only Install expired; ordinary Close is still parked");
        assert.equal(close.dispatchToken, closeToken);
        assert.equal(close.waitingForPendingSaves, true);
        assert.equal(mainContext.queuedShutdown, null);
        assert.equal(mainContext.updateInstallApprovalPending, false);
        assert.equal(resumes, 1);
        assert.deepEqual(publications, [true, false]);
        assert.equal(timers.size, 0);
        assert.equal(heldVotes.length, 1);
        assert.equal(receiptBook.lookup(0, 1, receipt.token), receipt);
        assert.equal(receipt.phase, "finished");
        assert.equal(receiptBook.reserve({ slot: 0, id: 2, previous: null }), null,
          "expiry must not free the occupied quota");
        assert.equal(page.markdownEditor.value, original);
        assert.equal(page.markdownEditor.readOnly, false);
        assert.equal(writes + closes + warnings.length + genericFallback.length + immediate.length, 0);
        assert.equal(mainContext.shutdownAuthorized, false);
        assert.equal(mainContext.pendingShutdownCommit, null);
        assert.equal(receiptBook.acknowledge(receipt, "outcome awaiting ACK"), true);
        assert.ok(receiptBook.release(receipt));
        droppedRetry();
        const resumedVote = timer(30000);
        queuedDeadline();
        droppedRetry();
        assert.equal(timer(30000), resumedVote, "expired callback and duplicate retry cannot touch the new vote");
        assert.equal(heldVotes.length, 2);
        assert.equal(mainContext.pendingShutdown, close);
        assert.notEqual(close.dispatchToken, closeToken);
        heldVotes[1]();
        await withDeadline(new Promise(resolve => setImmediate(resolve)), "Ordinary Close did not commit");
        assert.equal(immediate.length, 1);
        immediate.shift()();
        assert.equal(closes, 1);
        assert.equal(resumes, 1);
        assert.equal(timers.size, 0);
        return;
      }

      if (!earlyInstall) {
        mainContext.cancelUpdateOriginShutdownState("test-updater-cancelled");
        assert.equal(timers.size, 0, "explicit cancellation must remove only the queued deadline");
        assert.equal(mainContext.updateInstallApprovalPending, false);
        page.markaloo.installUpdate();
        const replacement = timer(30000);
        queuedDeadline();
        assert.equal(timer(30000), replacement, "cancelled callback cannot release a new Install on the same dispatch");
        assert.equal(mainContext.updateInstallApprovalPending, true);
        replacement();
        assert.equal(mainContext.pendingShutdown, close);
        assert.equal(mainContext.queuedShutdown, null);
        assert.equal(mainContext.updateInstallApprovalPending, false);
        assert.equal(resumes, 2);
        assert.equal(timers.size, 0);
        assert.deepEqual(publications, [true, false, false]);
        assert.equal(close.dispatchToken, closeToken);
        assert.equal(heldVotes.length, 1);
        assert.deepEqual(warnings, []);
        return;
      }

      finishComposition();
      const resumedVote = timer(30000);
      assert.equal(mainContext.pendingShutdown, close);
      assert.notEqual(close.dispatchToken, closeToken);
      assert.equal(close.dispatchedTo, mainContext.approvalRendererGeneration);
      assert.equal(close.waitingForPendingSaves, false);
      assert.equal(heldVotes.length, 2);
      assert.notEqual(queuedDeadline, resumedVote);
      assert.equal(timers.has(queuedDeadline), false, "the retry has retired the queued deadline");
      const queuedInstall = mainContext.queuedShutdown;
      assert.equal(queuedInstall?.reason, "update-install");
      assert.equal(mainContext.updateInstallApprovalPending, true);
      queuedDeadline();
      assert.equal(timer(30000), resumedVote, "the retired queued deadline cannot retire a valid retry");
      assert.equal(mainContext.pendingShutdown, close);
      assert.equal(mainContext.queuedShutdown, queuedInstall);
      assert.equal(mainContext.updateInstallApprovalPending, true);
      assert.equal(resumes, 0, "the retired callback cannot release the queued Install");
      heldVotes[1]();
      assert.equal(mainContext.pendingShutdown?.reason, "update-install");
      assert.notEqual(mainContext.pendingShutdown.id, close.id, "Install must take its own fresh vote");
      assert.equal(mainContext.pendingShutdownCommit, null);
      assert.equal(mainContext.shutdownAuthorized, false);
      assert.equal(heldVotes.length, 3);
      const installVote = timer(30000);
      resumedVote();
      assert.equal(timer(30000), installVote);
      const receipt = receiptBook.reserve({ slot: 0, id: 1, previous: null });
      assert.ok(receipt && receiptBook.finish(receipt, "outcome awaiting ACK"));
      assert.equal(receiptBook.acknowledge(receipt, "outcome awaiting ACK"), true);
      assert.ok(receiptBook.release(receipt));
      assert.equal(receiptBook.hasPending(), false);
      assert.equal(mainContext.shutdownNeedsLiveDocumentVote(), true);
      installVote();
      assert.equal(mainContext.lastShutdownSettleWhy, "live-document-vote-unavailable",
        "fresh Install expiry must veto fallback at the ask path after the receipt was released");
      assert.deepEqual(genericFallback, []);
      assert.equal(warnings.length, 1);
      assert.equal(warnings[0].priority, "terminal");
      assert.equal(mainContext.pendingShutdownCommit, null);
      assert.equal(mainContext.shutdownAuthorized, false);
      assert.equal(mainContext.updateInstallApprovalPending, false);
      assert.equal(resumes, 1);
      assert.equal(closes, 0);
      assert.equal(mainContext.pendingShutdown, null);
      assert.equal(timers.size, 0);
      return;
    }
    if (scenario === "vote-ready-after-fallback") {
      rendererCrashed = true;
      mainContext.approvalRendererState = "unusable";
      mainContext.saveQueuePendingCount = 1;
      request("unresponsive");
      const deferred = mainContext.pendingShutdown;
      assert.equal(deferred.fallbackCause, "unresponsive");
      assert.equal(deferred.waitingForPendingSaves, true);
      assert.equal(timers.size, 0);
      assert.equal(heldVotes.length, 0);

      rendererCrashed = false;
      page.markaloo.announceQuitApprovalReady({ gen: 3, pageSession: "exact-page" });
      assert.equal(heldVotes.length, 1, "READY sent a fresh vote");
      const readyDeadline = timer(30000);
      mainContext.saveQueuePendingCount = 0;
      heldVotes[0]();
      assert.equal(mainContext.pendingShutdownCommit?.id, deferred.id,
        "Main must accept the vote it dispatched after READY");
      assert.equal(timers.has(readyDeadline), false);
      await withDeadline(new Promise(resolve => setImmediate(resolve)), "READY commit did not settle");
      assert.equal(immediate.length, 1);
      immediate.shift()();
      assert.equal(closes, 1);
      assert.deepEqual(warnings, []);
      assert.equal(timers.size, 0);
      return;
    }
    request();
    if (scenario === "vote-request-transport-failure") {
      assert.equal(mainContext.shutdownSendFailureCount, 1);
      assert.match(logs.flat().join(" "), /test request transport refused/);
      assert.equal(heldVotes.length, 0);
      stayedOpen();
      assert.equal(mainContext.approvalRendererState, "ready", "a send failure must not revoke live Save authority");
      refuseVoteRequest = false;
      request();
      assert.equal(heldVotes.length, 1, "same page can answer a fresh close without a reload");
      assert.equal(mainContext.pendingShutdown.dispatchedTo, 3);
      heldVotes[0]();
      await withDeadline(new Promise(resolve => setImmediate(resolve)), "Recovered close did not commit");
      assert.equal(immediate.length, 1);
      immediate.shift()();
      assert.equal(closes, 1);
      assert.equal(timers.size, 0);
      return;
    }
    const voteDeadline = timer(30000);
    assert.equal(heldVotes.length, 1);
    if (phaseOne) {
      if (deferredUpdater) {
        const deferred = mainContext.pendingShutdown;
        const deferralToken = deferred.dispatchToken;
        producerPending = true;
        heldVotes[0]();
        assert.equal(deferred.waitingForPendingSaves, true);
        const deferralDeadline = timer(30000);
        assert.notEqual(deferralDeadline, voteDeadline);
        voteDeadline();
        assert.equal(timer(30000), deferralDeadline, "old vote timeout cannot retire the updater deferral");
        producerPending = false;
        if (scenario === "vote-deferred-updater-lost-retry") {
          mainContext.requestShutdown("window-close", record.continuation);
          assert.equal(mainContext.absorbedUserShutdown?.reason, "window-close");
          page.dispatchEvent({ type: "save-status" });
          assert.equal(typeof droppedRetry, "function");
          deferralDeadline();
          assert.equal(installs, 0);
          assert.equal(mainContext.pendingShutdown, null);
          assert.equal(mainContext.shutdownAuthorized, false);
          assert.equal(declines.length, 1, "expiry must release the updater's approval latch");
          assert.equal(warnings.length, 1);
          assert.equal(immediate.length, 1, "expiry must replay the held ordinary intent");
          immediate.shift()();
          assert.equal(mainContext.pendingShutdown?.reason, "window-close");
          assert.notEqual(mainContext.pendingShutdown.id, deferred.id);
          const replacementDeadline = timer(30000);
          droppedRetry();
          assert.equal(timer(30000), replacementDeadline, "expired updater retry cannot affect the ordinary vote");
        } else {
          page.dispatchEvent({ type: "save-status" });
          assert.equal(mainContext.pendingShutdown, deferred);
          assert.notEqual(deferred.dispatchToken, deferralToken);
          const replacementDeadline = timer(30000);
          deferralDeadline();
          assert.equal(timer(30000), replacementDeadline, "a valid retry cancels the updater deferral deadline");
          assert.equal(installs, 0);
        }
        assert.equal(heldVotes.length, 2);
        heldVotes[1]();
        assert.equal(installs, 0, "dispatching or answering a vote must not install before commit");
        await withDeadline(new Promise(resolve => setImmediate(resolve)), "Replacement approval did not commit");
        assert.equal(immediate.length, 1);
        immediate.shift()();
        assert.equal(installs, scenario === "vote-deferred-updater-lost-retry" ? 0 : 1);
        assert.equal(closes, scenario === "vote-deferred-updater-lost-retry" ? 1 : 0);
        assert.equal(timers.size, 0);
        return;
      } else if (scenario === "vote-timeout-replay") {
        vm.runInContext(between(main, "function reconsiderShutdownAfterSaveSettlement(",
          "function conflictsWithDocumentBaseline("), mainContext);
        const deferred = mainContext.pendingShutdown;
        const receipt = receiptBook.reserve({ slot: 0, id: 1, previous: null });
        assert.ok(receipt && receiptBook.hasPending());
        rendererSavePending = true;
        heldVotes[0]();
        assert.equal(heldVoteReplies.length, 1, "the real pending-Save reply is in transit");
        assert.equal(events.at(-1).payload.pendingSaves, true);
        rendererCrashed = true;
        voteDeadline();
        assert.equal(deferred.fallbackCause, "unresponsive");
        assert.equal(deferred.waitingForPendingSaves, true);
        assert.equal(timers.size, 0);

        rendererCrashed = rendererSavePending = false;
        receiptBook.finish(receipt, "saved");
        receiptBook.acknowledge(receipt, "saved");
        assert.ok(receiptBook.release(receipt) && !receiptBook.hasPending());
        mainContext.reconsiderShutdownAfterSaveSettlement();
        assert.equal(immediate.length, 1);
        immediate.shift()();
        const retriedDeadline = timer(30000);
        assert.notEqual(retriedDeadline, voteDeadline);
        assert.equal(heldVotes.length, 2);
        assert.equal(mainContext.pendingShutdown, deferred);
        const requests = events.filter(({ channel }) => channel === "quit-approval-request");
        assert.equal(requests[0].payload.id, requests[1].payload.id);
        assert.equal(requests[0].payload.gen, requests[1].payload.gen);
        heldVotes[1]();
        assert.equal(heldVoteReplies.length, 2, "the real replacement vote is in transit");
        assert.deepEqual(Array.from(events.at(-1).payload.dirtyFiles), []);
        heldVotes[0]();
        assert.equal(heldVoteReplies.length, 2, "replayed old requests cannot generate another vote");

        const stale = mainContext.staleShutdownResponseCount;
        heldVoteReplies[0]();
        const afterReplay = {
          deadlineActive: timers.has(retriedDeadline), dispatchedTo: deferred.dispatchedTo,
          waitingForPendingSaves: deferred.waitingForPendingSaves,
          staleCount: mainContext.staleShutdownResponseCount - stale,
        };
        heldVoteReplies[1]();
        assert.deepEqual({ ...afterReplay, commitId: mainContext.pendingShutdownCommit?.id }, {
          deadlineActive: true, dispatchedTo: requests[1].payload.gen, waitingForPendingSaves: false,
          staleCount: 1, commitId: deferred.id,
        }, "an old pending-Save reply must not park a replacement vote");
        assert.notEqual(requests[0].payload.dispatchToken, requests[1].payload.dispatchToken);
        timer(5000);
        await withDeadline(new Promise(resolve => setImmediate(resolve)), "Replacement commit did not settle");
        assert.equal(immediate.length, 1);
        immediate.shift()();
        assert.equal(closes, 1);
        assert.equal(mainContext.pendingShutdownCommit, null);
        assert.equal(timers.size, 0);
        assert.deepEqual(warnings, []);
        return;
      } else if (scenario === "vote-save-deferral-redispatch") {
        const deferred = mainContext.pendingShutdown;
        const firstToken = deferred.dispatchToken;
        rendererSavePending = true;
        heldVotes[0]();
        assert.equal(deferred.waitingForPendingSaves, true);
        assert.equal(timers.size, 0, "an answered Save deferral does not retain the vote deadline");
        const pending = events.at(-1).payload;
        heldVotes[0]();
        assert.deepEqual(events.at(-1).payload, pending, "a duplicate dispatch repeats the original deferral");
        assert.equal(timers.size, 0);
        page.markaloo.requestQuitApprovalRetry({ id: deferred.id, gen: 3, dispatchToken: firstToken + 1 });
        assert.equal(deferred.waitingForPendingSaves, true, "unrelated retry cannot release a deferred vote");
        assert.equal(heldVotes.length, 1);
        rendererSavePending = false;
        page.dispatchEvent({ type: "save-status" });
        const retry = events.find(({ channel, payload }) =>
          channel === "quit-approval-retry" && payload.dispatchToken === firstToken);
        assert.ok(retry, "the real renderer retry echoes the deferred dispatch");
        const retriedDeadline = timer(30000);
        assert.notEqual(retriedDeadline, voteDeadline);
        assert.equal(heldVotes.length, 2);
        voteDeadline();
        assert.equal(mainContext.pendingShutdown, deferred, "the old callback cannot retire a redispatched vote");
        assert.equal(warnings.length, 0);
        retriedDeadline();
      } else if (scenario === "vote-lost-producer-retry") {
        const deferred = mainContext.pendingShutdown;
        const staleToken = deferred.dispatchToken;
        producerPending = true;
        heldVotes[0]();
        assert.equal(deferred.waitingForPendingSaves, true);
        assert.equal(receiptBook.hasPending(), false);
        assert.equal(timers.size, 0);
        producerPending = false;
        page.dispatchEvent({ type: "save-status" });
        assert.equal(typeof droppedRetry, "function", "the real producer retry reached the dropping transport");
        assert.equal(heldVotes.length, 1);

        request();
        assert.equal(mainContext.pendingShutdown, deferred);
        assert.equal(heldVotes.length, 2, "another close must recover the lost retry without reloading");
        assert.notEqual(deferred.dispatchToken, staleToken);
        const replacementDeadline = timer(30000);
        droppedRetry();
        assert.equal(timer(30000), replacementDeadline, "the old retry cannot disturb the new deadline");
        heldVotes[1]();
        await withDeadline(new Promise(resolve => setImmediate(resolve)), "Recovered producer close did not commit");
        assert.equal(immediate.length, 1);
        immediate.shift()();
        assert.equal(closes, 1);
        assert.equal(timers.size, 0);
        assert.equal(warnings.length, 0);
        return;
      } else if (scenario === "vote-response-transport-failure") {
        assert.throws(heldVotes[0], /test response transport refused/);
        assert.equal(timer(30000), voteDeadline);
        voteDeadline();
        stayedOpen();
        return;
      } else {
        const deferred = mainContext.pendingShutdown;
        const oldRequest = events.findLast(({ channel }) => channel === "quit-approval-request").payload;
        rendererSavePending = true;
        heldVotes[0]();
        assert.equal(deferred.waitingForPendingSaves, true);
        assert.equal(timers.size, 0, "the first vote deferred on the actual renderer Save");
        rendererSavePending = false;
        page.dispatchEvent({ type: "save-status" });
        const replacementDeadline = timer(30000);
        assert.notEqual(replacementDeadline, voteDeadline);
        assert.equal(heldVotes.length, 2);
        assert.equal(mainContext.pendingShutdown, deferred);
        const currentRequest = events.findLast(({ channel }) => channel === "quit-approval-request").payload;
        assert.equal(oldRequest.id, currentRequest.id);
        assert.equal(oldRequest.gen, currentRequest.gen);
        assert.equal(currentRequest.gen, deferred.dispatchedTo);
        assert.equal(currentRequest.dispatchToken, deferred.dispatchToken);
        assert.notEqual(oldRequest.dispatchToken, currentRequest.dispatchToken);
        assert.equal(deferred.waitingForPendingSaves, false);

        const stale = mainContext.staleShutdownResponseCount;
        page.markaloo.respondToQuitApproval({ id: oldRequest.id, gen: oldRequest.gen,
          dispatchToken: oldRequest.dispatchToken, dirtyFiles: [], revision: tabContext.documentRevision });
        assert.equal(mainContext.staleShutdownResponseCount, stale + 1, "the old clean reply must be rejected");
        assert.equal(timer(30000), replacementDeadline, "the old clean reply must leave the replacement vote armed");
        assert.equal(mainContext.pendingShutdown, deferred);
        assert.equal(mainContext.pendingShutdownCommit, null);
        assert.equal(mainContext.shutdownAuthorized, false);
        for (const token of [undefined, 0, String(deferred.dispatchToken), deferred.dispatchToken + 1]) {
          page.markaloo.respondToQuitApproval({ id: deferred.id, gen: deferred.dispatchedTo,
            dispatchToken: token, dirtyFiles: [], revision: 13 });
        }
        assert.equal(mainContext.staleShutdownResponseCount, stale + 5);
        assert.equal(timer(30000), replacementDeadline, "unmatched responses must leave the vote deadline armed");
        replacementDeadline();
      }
      stayedOpen();
      const stale = mainContext.staleShutdownResponseCount;
      heldVotes.at(-1)();
      assert.equal(mainContext.staleShutdownResponseCount, stale + 1);
      assert.equal(events.some(({ channel }) => channel === "quit-approval-thaw"), false);
      stayedOpen();
      return;
    }
    heldVotes[0]();
    const commitTimer = timer(5000);
    await withDeadline(new Promise(resolve => setImmediate(resolve)), "Commit response was not produced");
    assert.equal(typeof heldCommitReply, "function");
    assert.equal(page.markdownEditor.readOnly, true);
    assert.equal(mainContext.shutdownCommitIngressOwnerId, record.id);
    voteDeadline();
    assert.equal(mainContext.pendingShutdownCommit.id, record.id);
    assert.equal(warnings.length, 0);
    commitTimer();
    const thaws = events.filter(({ channel }) => channel === "quit-approval-thaw");
    assert.equal(thaws.length, 1);
    assert.equal(thaws[0].payload.id, record.id);
    assert.equal(thaws[0].payload.gen, record.dispatchedTo);
    assert.equal(heldVotes.length, 1);
    assert.equal(mainContext.shutdownCommitTimeoutCount, 1);
    const transportFailed = scenario === "commit-deadline-transport-failure";
    assert.equal(page.markdownEditor.readOnly, transportFailed);
    assert.equal(logs.some(args => args.includes("test transport refused")), transportFailed);
    stayedOpen();
    const stale = mainContext.staleShutdownCommitCount;
    heldCommitReply();
    assert.equal(mainContext.staleShutdownCommitCount, stale + 1);
    assert.equal(page.markdownEditor.value, original);
    stayedOpen();
    return;
  }
  if (scenario === "new-page") failureEffect = () => {
    mainContext.approvalRendererPageSession = "replacement";
  };
  if (scenario === "stale-thaw") failureEffect = () => {
    const now = mainContext.pendingShutdownCommit.document;
    assert.equal(page.markdownEditor.readOnly, true);
    mainContext.releaseRefusedCommitFreeze({ ...now, id: now.id - 1 });
    assert.equal(mainContext.shutdownCommitIngressBlocked, true);
    assert.equal(mainContext.shutdownCommitIngressOwnerId, now.id);
    assert.equal(events.some(event => event.channel === "quit-approval-thaw"), false);
    send("quit-approval-thaw", { id: now.id - 1, gen: now.generation });
    send("quit-approval-thaw", { id: now.id, gen: now.generation - 1 });
    assert.equal(page.markdownEditor.readOnly, true);
  };
  if (scenario === "dirty") page.markdownEditor.value = draft;
  if (scenario === "unknown") tabContext.frozenDocumentOperationsDropped = true;
  send("quit-approval-request", { id: 1, gen: 3, reason, dispatchToken: 1 });
  await withDeadline(new Promise(resolve => setImmediate(resolve)), "Layout writer did not settle");
  if (fixtureError) throw fixtureError;
  let compositionStillHeld;
  if (scenario === "composition-in-transit") {
    assert.equal(typeof heldFailureReply, "function", "the real renderer refusal is in transit");
    const pending = mainContext.pendingShutdownCommit;
    assert.equal(pending.revision, tabContext.documentRevision);
    compositionStillHeld = startVisualComposition();
    assert.notEqual(pending.revision, tabContext.documentRevision);
    driveCloseEdges();
    assert.deepEqual(nativeEffects, [], "native dispatch is held before Main receives the failed commit");
    assert.equal(mainContext.pendingShutdownCommit, pending);
    heldFailureReply();
  }
  assert.equal(genericFallback.length, 0, "the layout path must not reach unvoted fallback");
  const noWrite = ["unknown", "invalid-anchor", "invalid-admission", "transport-error"].includes(scenario);
  const shouldClose = scenario === "durable";
  const attempted = scenario !== "unknown";
  const count = name => events.filter(event => event.channel === name).length;
  assert.equal(retries.length, scenario === "composition-in-transit" ? 2 : 0);
  assert.equal(count("quit-approval-verify"), shouldClose ? 1 : 0);
  assert.equal(immediate.length, shouldClose ? 1 : 0);
  for (const continueShutdown of immediate) continueShutdown();
  assert.equal(closes, shouldClose ? 1 : 0);
  assert.equal(mainContext.shutdownAuthorized, shouldClose);
  assert.equal(mainContext.pendingShutdownCommit, null);
  assert.equal(timers.size, 0);
  assert.equal(writes, noWrite ? 0 : 1);
  assert.equal(diskLayout === "previous exact layout", !shouldClose);
  assert.equal(page.markdownEditor.value, scenario === "dirty" ? draft : original);
  assert.equal(document.body.inert, shouldClose);
  assert.equal(page.markdownEditor.readOnly, shouldClose);
  assert.equal(dirtyApprovals, scenario === "dirty" ? 1 : 0);
  assert.equal(warnings.length, shouldClose ? 0 : 1);
  if (attempted && !shouldClose) {
    assert.deepEqual(declines, ["commit-refused-session-layout-persistence-failed"]);
    assert.deepEqual(Array.from(warnings[0].options.buttons), ["OK"]);
    assert.match(warnings[0].options.message, /could not save the open-tab session/);
    assert.equal(warnings[0].priority, "terminal");
    driveCloseEdges();
    assert.deepEqual(nativeEffects, []);
  }
  if (scenario === "new-page") assert.equal(count("quit-approval-thaw"), 0, "never thaw a replacement page");
  if (scenario === "detached") {
    assert.equal(mainContext.ownerRendererAvailable(owner.webContents), false, "generic thaw cannot route to this frame");
    assert.equal(count("quit-approval-thaw"), 1, "the exact live page thaw still arrives");
    const thaw = events.find(event => event.channel === "quit-approval-thaw").payload;
    assert.equal(thaw.id, 1);
    assert.equal(thaw.gen, 3);
  }
  assert.equal(mainContext.shutdownCommitIngressBlocked, shouldClose);
  assert.equal(vm.runInContext("durableSessionLayoutRevision", tabContext), shouldClose ? 1 : 0);
  compositionStillHeld?.();
}

for (const scenario of ["app-quit", "window-close", "ctrl-q", "updater", "dirty", "unknown", "durable",
  "new-page", "invalid-anchor", "invalid-admission", "transport-error", "wrong-write-revision",
  "detached", "composition-in-transit", "stale-thaw"]) {
  test(`layout failure close boundary: ${scenario}`, () => runLayoutFailureActor(scenario));
}
for (const scenario of ["vote-timeout-replay", "vote-ready-after-fallback", "vote-timeout", "vote-save-deferral-redispatch",
  "vote-request-transport-failure", "vote-response-transport-failure", "vote-lost-producer-retry",
  "vote-deferred-updater-lost-retry", "vote-deferred-updater-current-retry",
  "vote-close-first-updater-lost-retry", "vote-close-first-updater-current-retry", "vote-close-first-updater-requeue",
  "commit-deadline-scoped", "commit-deadline-transport-failure"]) {
  test(`shutdown deadline: ${scenario}`, () => runLayoutFailureActor(scenario));
}

(async () => {
  let failed = 0;
  for (const { name, run } of cases) {
    try {
      await run();
      console.log("PASS " + name);
    } catch (error) {
      failed++;
      console.log("FAIL " + name + "  -> " + error.stack);
    }
  }
  console.log(`=== ${cases.length - failed}/${cases.length} passed ===`);
  if (failed) process.exitCode = 1;
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
