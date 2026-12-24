const { contextBridge, ipcRenderer, webUtils } = require("electron");
let selectedDocumentRef = null;
let mainDialogVisible = false;
const mainDialogVisibilityCallbacks = new Set();
ipcRenderer.on("main-dialog-visibility", (_event, value) => {
  if (typeof value !== "boolean") return;
  mainDialogVisible = value;
  for (const callback of mainDialogVisibilityCallbacks) {
    try { callback(value); }
    catch (error) { console.error("Main dialog visibility callback failed:", error); }
  }
});
function subscribeReadingHistoryCommand(callback) {
  if (typeof callback !== "function") {
    throw new TypeError("Invalid reading history callback");
  }
  if (!process.isMainFrame) {
    throw new Error("Reading history commands require the main frame");
  }
  let subscribed = true;
  const listener = (_event, direction) => {
    if (subscribed && (direction === -1 || direction === 1)) callback(direction);
  };
  const unsubscribe = () => {
    if (!subscribed) return;
    subscribed = false;
    ipcRenderer.removeListener("reading-history-command", listener);
    window.removeEventListener("pagehide", unsubscribe);
  };
  ipcRenderer.on("reading-history-command", listener);
  window.addEventListener("pagehide", unsubscribe, { once: true });
  return unsubscribe;
}

const dialogThemeIds = new Set([
  "default-light", "default-dark", "clarity", "parchment", "abyss", "ember",
]);
let pendingDialogTheme = null;
let publishingDialogTheme = false;
async function publishPendingDialogTheme() {
  if (publishingDialogTheme || !bootstrapArgument || !process.isMainFrame) return;
  publishingDialogTheme = true;
  try {
    while (pendingDialogTheme !== null) {
      const rendererGeneration = await ipcRenderer.invoke("quit-approval-generation");
      const themeId = pendingDialogTheme;
      pendingDialogTheme = null;
      await ipcRenderer.invoke("private-publish-dialog-theme", {
        nonce: bootstrapArgument.slice("--markaloo-session-bootstrap=".length),
        rendererGeneration, themeId,
      });
    }
  } catch (error) {
    console.error("Dialog appearance publication failed:", error);
  } finally {
    publishingDialogTheme = false;
  }
}

// Capture before any page script can replace the legacy keys. The nonce and
// startup channel are deliberately absent from the public bridge.
const bootstrapArgument = process.argv.find(argument =>
  argument.startsWith("--markaloo-session-bootstrap="));
if (process.isMainFrame && bootstrapArgument) {
  const capture = { openTabs: null, activeTabPath: null };
  try {
    capture.openTabs = localStorage.getItem("openTabs");
    capture.activeTabPath = localStorage.getItem("activeTabPath");
  } catch (error) {
    capture.captureError = String(error.message).slice(0, 1024);
  }
  try {
    ipcRenderer.sendSync("bootstrap-legacy-document-session", {
      nonce: bootstrapArgument.slice("--markaloo-session-bootstrap=".length),
      ...capture,
    });
  } catch (error) {
    console.error("Private document session bootstrap failed:", error);
  }
  const nonce = bootstrapArgument.slice("--markaloo-session-bootstrap=".length);
  const observeUpdateSurface = () => {
    const overlayIds = new Set([
      "noteDialogOverlay", "findNoteOverlay", "editTextOverlay", "mermaidTemplateOverlay",
    ]);
    // Keep shell identities, not matching elements from an authored document.
    const overlays = [...document.body.children].filter(element =>
      overlayIds.has(element.id) && element.classList.contains("note-dialog-overlay"));
    let previous = null;
    const report = () => {
      const modal = !!document.querySelector("dialog:modal") || overlays.some(element =>
        element.parentElement === document.body && element.classList.contains("visible"));
      const current = `${modal}:${mainDialogVisible}`;
      if (current === previous) return;
      previous = current;
      ipcRenderer.send("update-surface-state", { modal, mainDialog: mainDialogVisible });
    };
    const observer = new MutationObserver(report);
    observer.observe(document.documentElement, {
      subtree: true, childList: true, attributes: true, attributeFilter: ["open"],
    });
    for (const overlay of overlays) observer.observe(overlay, {
      attributes: true, attributeFilter: ["class"],
    });
    mainDialogVisibilityCallbacks.add(report);
    report();
    window.addEventListener("pagehide", () => {
      observer.disconnect();
      mainDialogVisibilityCallbacks.delete(report);
    }, { once: true });
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", observeUpdateSurface, { once: true });
  } else observeUpdateSurface();
  document.addEventListener("click", event => {
    if (!event.isTrusted || !selectedDocumentRef) return;
    const link = event.target?.closest?.("#viewer a, #viewer area");
    const href = link?.getAttribute("href") ?? link?.getAttribute("xlink:href");
    if (!href || /^[\u0000-\u0020]*$/.test(href) || href.startsWith("#")) return;
    const documentRef = selectedDocumentRef;
    event.preventDefault();
    event.stopImmediatePropagation();
    ipcRenderer.invoke("private-trusted-document-gesture", {
      nonce, kind: "link", href, documentRef,
    }).catch(error => console.error("Trusted document link failed:", error));
  }, true);
  window.addEventListener("drop", event => {
    if (!event.isTrusted || !event.dataTransfer?.files?.length ||
        typeof webUtils?.getPathForFile !== "function") return;
    const file = event.dataTransfer.files[0];
    const filePath = webUtils.getPathForFile(file);
    event.preventDefault();
    document.body?.classList.remove("drop-active");
    if (!filePath) return;
    ipcRenderer.invoke("private-trusted-document-gesture", {
      nonce, kind: "drop", filePath,
    }).catch(error => console.error("Trusted document drop failed:", error));
  }, true);
}

function copyDocumentDescriptor(value) {
  if (!value || !/^[a-f0-9]{64}$/.test(value.ref) ||
      !/^[a-f0-9]{32}$/.test(value.entryId) ||
      !["logicalPath", "spellingKey", "readTarget", "pathKey", "documentUrl"]
        .every(field => isPath(value[field])) ||
      !value.documentUrl.startsWith("file:") ||
      (value.openTicket !== undefined &&
        !/^[a-f0-9]{64}$/.test(value.openTicket))) {
    throw new TypeError("Invalid admitted document response");
  }
  return Object.freeze({
    ref: value.ref, entryId: value.entryId, logicalPath: value.logicalPath,
    spellingKey: value.spellingKey, readTarget: value.readTarget,
    pathKey: value.pathKey, documentUrl: value.documentUrl,
    diskVersion: copyDiskVersion(value.diskVersion, "admitted document"),
    ...(value.openTicket === undefined ? {} : { openTicket: value.openTicket }),
  });
}

function copyOptionalDocumentRef(value) {
  if (value === undefined) return {};
  if (typeof value !== "string" || !/^[a-f0-9]{64}$/.test(value)) {
    throw new TypeError("Invalid admitted document reference");
  }
  return { documentRef: value };
}

function copyNativeOpenTicket(request) {
  if (!request || typeof request.ticket !== "string" ||
      !/^[a-f0-9]{64}$/.test(request.ticket)) {
    throw new TypeError("Invalid native document ticket");
  }
  return { ticket: request.ticket };
}

function copyStartupDocumentCorrelation(value) {
  const keys = ["requestId", "attempt", "frameTreeNodeId", "rendererGeneration", "pageSession"];
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).length !== keys.length ||
      !keys.every(key => Object.prototype.hasOwnProperty.call(value, key)) ||
      typeof value.requestId !== "string" || !/^[a-f0-9]{64}$/.test(value.requestId) ||
      !positiveInteger(value.attempt) || !positiveInteger(value.rendererGeneration) ||
      !Number.isSafeInteger(value.frameTreeNodeId) || value.frameTreeNodeId < 0 ||
      typeof value.pageSession !== "string" || !value.pageSession.length ||
      value.pageSession.length > 128) {
    throw new TypeError("Invalid startup document correlation");
  }
  return Object.freeze(Object.fromEntries(keys.map(key => [key, value[key]])));
}

function copyStartupDocumentReport(report) {
  if (!report || typeof report !== "object" || Array.isArray(report) ||
      !["idle", "adopted", "retained"].includes(report.kind)) {
    throw new TypeError("Invalid startup document report");
  }
  const startup = copyStartupDocumentCorrelation(report.startup);
  const payload = { kind: report.kind, startup };
  let keys;
  if (report.kind === "idle") {
    keys = ["kind", "startup", "nonce"];
    if (typeof report.nonce !== "string" || !/^[a-f0-9]{64}$/.test(report.nonce)) {
      throw new TypeError("Invalid startup idle probe");
    }
    payload.nonce = report.nonce;
  } else if (report.kind === "retained") {
    keys = ["kind", "startup", "reason"];
    if (!["consent-declined", "renderer-busy", "tracking-refused", "open-failed",
      "mutation-blocked"].includes(report.reason)) {
      throw new TypeError("Invalid startup retained reason");
    }
    payload.reason = report.reason;
  } else {
    keys = ["kind", "startup", "filePath", "owner"];
    const tracking = copyTrackingEnvelope({
      filePath: report.filePath, owner: report.owner,
      pageSession: startup.pageSession, rendererGeneration: startup.rendererGeneration,
    });
    payload.filePath = tracking.filePath;
    payload.owner = tracking.owner;
  }
  if (Object.keys(report).length !== keys.length ||
      !keys.every(key => Object.prototype.hasOwnProperty.call(report, key))) {
    throw new TypeError("Unexpected startup document report field");
  }
  return payload;
}

function copySessionAnchor(anchor) {
  if (anchor === null) return null;
  if (!anchor || typeof anchor !== "object" || Array.isArray(anchor) ||
      !Number.isFinite(anchor.scrollTop) || anchor.scrollTop < 0 ||
      (anchor.text !== null && (typeof anchor.text !== "string" ||
        anchor.text.length > 1024 * 1024)) ||
      !Number.isSafeInteger(anchor.ordinal) || anchor.ordinal < 0 ||
      !Number.isFinite(anchor.delta)) {
    throw new TypeError("Invalid document session anchor");
  }
  return Object.freeze({
    scrollTop: anchor.scrollTop, text: anchor.text,
    ordinal: anchor.ordinal, delta: anchor.delta,
  });
}

function copyDiskVersion(value, kind) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(`Invalid ${kind} response`);
  }
  const diskVersion = {
    dev: value.dev,
    ino: value.ino,
    size: value.size,
    mtimeMs: value.mtimeMs,
    ctimeMs: value.ctimeMs,
  };
  if (!Object.values(diskVersion).every(Number.isFinite)) {
    throw new TypeError(`Invalid ${kind} response`);
  }
  return Object.freeze(diskVersion);
}

function copyDiskSnapshot(snapshot, kind) {
  if (!snapshot || typeof snapshot.content !== "string" ||
      !Number.isFinite(snapshot.modifiedTime) || !snapshot.diskVersion) {
    throw new TypeError(`Invalid ${kind} response`);
  }
  return Object.freeze({
    content: snapshot.content,
    modifiedTime: snapshot.modifiedTime,
    diskVersion: copyDiskVersion(snapshot.diskVersion, kind),
    ...(snapshot.document === undefined ? {} : {
      document: copyDocumentDescriptor(snapshot.document),
    }),
  });
}

function copyOwnedTabDiskRequest(request) {
  if (!request || typeof request !== "object" || Array.isArray(request)) {
    throw new TypeError("Invalid owned tab disk snapshot request");
  }
  const owner = request.owner;
  if (!owner || typeof owner !== "object" || Array.isArray(owner)) {
    throw new TypeError("Invalid owned tab disk snapshot request");
  }
  const payload = {
    filePath: request.filePath,
    pageSession: request.pageSession,
    rendererGeneration: request.rendererGeneration,
    owner: {
      pageSession: owner.pageSession,
      rendererGeneration: owner.rendererGeneration,
      tabId: owner.tabId,
      documentGeneration: owner.documentGeneration,
      pathKey: owner.pathKey,
      ...copyOptionalDocumentRef(owner.documentRef),
    },
  };
  const identity = payload.owner;
  if (typeof payload.filePath !== "string" || !payload.filePath ||
      payload.filePath.includes("\0") ||
      typeof payload.pageSession !== "string" || !payload.pageSession ||
      payload.pageSession.length > 128 ||
      !Number.isSafeInteger(payload.rendererGeneration) ||
      payload.rendererGeneration <= 0 ||
      identity.pageSession !== payload.pageSession ||
      identity.rendererGeneration !== payload.rendererGeneration ||
      !Number.isSafeInteger(identity.tabId) || identity.tabId <= 0 ||
      !Number.isSafeInteger(identity.documentGeneration) ||
      identity.documentGeneration <= 0 ||
      typeof identity.pathKey !== "string" || !identity.pathKey ||
      identity.pathKey.includes("\0")) {
    throw new TypeError("Invalid owned tab disk snapshot request");
  }
  return payload;
}

function copyConditionalTabSnapshot(result, payload) {
  const kind = "conditional tab disk refresh";
  if (result === null) return null;
  if (!result || typeof result !== "object" || Array.isArray(result) ||
      result.pathKey !== payload.owner.pathKey) {
    throw new TypeError(`Invalid ${kind} response`);
  }
  if (result.status === "changed") {
    if (Object.prototype.hasOwnProperty.call(result, "document")) {
      throw new TypeError(`Invalid ${kind} response`);
    }
    const snapshot = copyDiskSnapshot(result, kind);
    if (snapshot.modifiedTime !== snapshot.diskVersion.mtimeMs) {
      throw new TypeError(`Invalid ${kind} response`);
    }
    return Object.freeze({ status: "changed", pathKey: result.pathKey, ...snapshot });
  }
  if (Object.prototype.hasOwnProperty.call(result, "content") ||
      Object.prototype.hasOwnProperty.call(result, "modifiedTime") ||
      Object.prototype.hasOwnProperty.call(result, "document")) {
    throw new TypeError(`Invalid ${kind} response`);
  }
  if (result.status === "unchanged") {
    const diskVersion = copyDiskVersion(result.diskVersion, kind);
    // The content version deliberately ignores finite ctime-only drift.
    if (["dev", "ino", "size", "mtimeMs"].some(
      key => diskVersion[key] !== payload.diskVersion[key],
    )) throw new TypeError(`Invalid ${kind} response`);
    return Object.freeze({
      status: "unchanged", pathKey: result.pathKey,
      diskVersion,
    });
  }
  if (result.status === "unavailable" &&
      (result.reason === "missing" || result.reason === "binding") &&
      !Object.prototype.hasOwnProperty.call(result, "diskVersion")) {
    return Object.freeze({
      status: "unavailable", pathKey: result.pathKey, reason: result.reason,
    });
  }
  throw new TypeError(`Invalid ${kind} response`);
}

function isPath(value) {
  return typeof value === "string" && !!value && !value.includes("\0");
}

function positiveInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function revisionNumber(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function copyAdoptionEnvelope(request) {
  if (!request || typeof request !== "object" || Array.isArray(request) ||
      typeof request.pageSession !== "string" || !request.pageSession ||
      request.pageSession.length > 128 ||
      !positiveInteger(request.rendererGeneration)) {
    throw new TypeError("Invalid disk adoption request");
  }
  return {
    pageSession: request.pageSession,
    rendererGeneration: request.rendererGeneration,
  };
}

function copyAdoptionIdentity(identity, envelope, allowSelection = false) {
  if (!identity || typeof identity !== "object" || Array.isArray(identity) ||
      identity.pageSession !== envelope.pageSession ||
      identity.rendererGeneration !== envelope.rendererGeneration ||
      !positiveInteger(identity.tabId) ||
      !positiveInteger(identity.documentGeneration) ||
      !isPath(identity.pathKey) ||
      (allowSelection && identity.selectionGeneration !== undefined &&
        !positiveInteger(identity.selectionGeneration))) {
    throw new TypeError("Invalid disk adoption identity");
  }
  return {
    pageSession: identity.pageSession,
    rendererGeneration: identity.rendererGeneration,
    tabId: identity.tabId,
    documentGeneration: identity.documentGeneration,
    pathKey: identity.pathKey,
    ...copyOptionalDocumentRef(identity.documentRef),
    ...(!allowSelection || identity.selectionGeneration === undefined ? {} : {
      selectionGeneration: identity.selectionGeneration,
    }),
  };
}

function copySaveTransport(request) {
  if (!request || typeof request !== "object" || Array.isArray(request) ||
      !positiveInteger(request.requestId) ||
      !Number.isSafeInteger(request.saveSlot) || request.saveSlot < 0 ||
      !request.saveRequest || !positiveInteger(request.saveRequest.sequence) ||
      !positiveInteger(request.saveRequest.selectionGeneration) ||
      typeof request.saveRequest.documentRef !== "string" ||
      !Number.isSafeInteger(request.saveRequest.sourceRevision) || request.saveRequest.sourceRevision < 0 ||
      !Number.isSafeInteger(request.saveRequest.sourceLength) || request.saveRequest.sourceLength < 0 ||
      !isPath(request.path) ||
      request.saveRequest.requestId !== request.requestId) {
    throw new TypeError("Invalid Save transport request");
  }
  const envelope = copyAdoptionEnvelope({
    pageSession: request.saveRequestSession,
    rendererGeneration: request.saveRequest.rendererGeneration,
  });
  return {
    saveRequestSession: envelope.pageSession,
    requestId: request.requestId,
    saveSlot: request.saveSlot,
    path: request.path,
    saveRequest: {
      ...copyAdoptionIdentity(request.saveRequest, envelope, true),
      sequence: request.saveRequest.sequence,
      requestId: request.requestId,
      sourceRevision: request.saveRequest.sourceRevision,
      sourceLength: request.saveRequest.sourceLength,
    },
  };
}

function isSaveToken(value) {
  return typeof value === "string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value);
}

function copySaveToken(request, result = false) {
  const payload = copySaveTransport(request);
  if (!isSaveToken(request.saveToken) || (result && !isSaveToken(request.saveResultToken))) {
    throw new TypeError("Invalid Save token");
  }
  return { ...payload, saveToken: request.saveToken,
    ...(result ? { saveResultToken: request.saveResultToken } : {}) };
}

function checkedSaveReservation(value) {
  if (value?.accepted === true && isSaveToken(value.token)) return { accepted: true, token: value.token };
  if (value?.accepted === false && typeof value.error === "string") {
    return projectDocumentEventRecord(value,
      ["accepted", "error", "saveBlocked", "saveBlockedStage", "saveBlockedWhy"]);
  }
  throw new TypeError("Invalid Save reservation response");
}

async function hashSaveSource(source) {
  const bytes = new Uint8Array(8 + source.length * 2);
  const view = new DataView(bytes.buffer);
  view.setBigUint64(0, BigInt(source.length), true);
  for (let index = 0; index < source.length; index++) {
    view.setUint16(8 + index * 2, source.charCodeAt(index), true);
  }
  return hashSaveBytes(bytes);
}

async function hashSaveBytes(bytes) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

const DOCUMENT_EVENT_IDENTITY_FIELDS = [
  "pageSession", "rendererGeneration", "tabId", "documentGeneration", "pathKey",
  "documentRef", "selectionGeneration", "sequence", "requestId", "sourceRevision", "sourceLength",
];
const DOCUMENT_EVENT_FIELDS = {
  "window-visibility-changed": ["visible"],
  "file-opened": ["path", "content", "allPaths", "extraReadGrants", "openRequest",
    "modifiedTime", "diskVersion", "document", "startup"],
  "file-open-result": ["success", "path", "openRequest", "reason", "message", "startup"],
  "file-reload-result": ["success", "path", "content", "modifiedTime", "diskVersion",
    "error", "reloadRequest", "reloadSession"],
  "save-markdown-result": ["success", "path", "requestId", "saveRequestSession",
    "saveRequest", "saveResultAttempt", "savedContent", "modifiedTime", "diskVersion",
    "error", "failurePhase", "diskDisposition", "conflict", "diskConflict", "deleted", "settlementOnly", "pathReplaced", "originalPathKey",
    "saveBlocked", "saveBlockedStage", "saveBlockedWhy",
    "saveSlot", "saveToken", "saveResultToken", "saveBodyHash"],
  "file-changed-externally": ["path", "modifiedTime", "watcher"],
  "prepare-for-pdf-export": [],
  "pdf-export-result": ["success", "path", "error", "saveBlocked",
    "saveBlockedStage", "saveBlockedWhy"],
  "image-selected": ["base64", "mimeType", "fileName", "error"],
  "quit-approval-request": ["id", "gen", "reason", "retainFreeze", "dispatchToken"],
  "quit-approval-commit": ["id", "gen", "revision"],
  "quit-approval-verify": ["id", "gen", "revision"],
  "quit-approval-thaw": ["id", "gen"],
  "file-deleted": ["path", "delivery"],
  "file-not-found": ["path"],
  "external-file-open-request": ["filePath", "documentOpenTicket", "startup", "startupProbe"],
  "show-error": [],
  "update-status": ["status", "version", "transferred", "total", "percent",
    "error", "message", "revision", "installedVersion", "availableVersion",
    "readyVersion", "storageError", "manualOnly", "lastCheck",
    "canCheck", "canDownload", "canInstall", "presentationId", "presentationVersion",
    "presentationOrigin", "presentationDismissed", "canShowUpdate", "scheduleError"],
};
const DOCUMENT_EVENT_RECORD_FIELDS = {
  startup: ["requestId", "attempt", "frameTreeNodeId", "rendererGeneration", "pageSession"],
  startupProbe: ["requestId", "attempt", "frameTreeNodeId", "rendererGeneration", "pageSession",
    "nonce"],
  diskVersion: ["dev", "ino", "size", "mtimeMs", "ctimeMs"],
  document: ["ref", "entryId", "logicalPath", "spellingKey", "readTarget",
    "pathKey", "documentUrl", "diskVersion", "openTicket"],
  openRequest: ["token", "targetIndex", "path"],
  reloadRequest: ["sequence", "path", "snapshot", "session", "tabId",
    "documentGeneration", "pathKey", "rendererGeneration", "selectionGeneration", "documentRef"],
  reloadSession: ["epoch", "rendererGeneration", "pageSession"],
  saveRequest: DOCUMENT_EVENT_IDENTITY_FIELDS,
  watcher: ["pageSession", "rendererGeneration", "selectionGeneration",
    "watcherGeneration", "owner"],
  owner: ["pageSession", "rendererGeneration", "tabId", "documentGeneration", "pathKey"],
  delivery: ["eventId", "pageSession", "rendererGeneration",
    "selectionGeneration", "watcherGeneration", "attempt", "owner"],
};

function projectDocumentEventRecord(value, fields) {
  // Refusals can echo malformed identities. Projection must not repair them
  // into absence or prevent the existing settlement/rejection gates seeing them.
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const projected = {};
  for (const field of fields) {
    if (!Object.prototype.hasOwnProperty.call(value, field)) continue;
    const nested = DOCUMENT_EVENT_RECORD_FIELDS[field];
    projected[field] = nested
      ? projectDocumentEventRecord(value[field], nested) : value[field];
  }
  return projected;
}

function subscribeDocumentEvent(channel, callback, once = false) {
  if (typeof callback !== "function") {
    throw new TypeError("Invalid document event callback");
  }
  let subscribed = true;
  const listener = (_event, data) => {
    if (once) subscribed = false;
    callback(projectDocumentEventRecord(data, DOCUMENT_EVENT_FIELDS[channel]));
  };
  if (once) ipcRenderer.once(channel, listener);
  else ipcRenderer.on(channel, listener);
  return () => {
    if (!subscribed) return;
    subscribed = false;
    ipcRenderer.removeListener(channel, listener);
  };
}

function copyPopupRequest(request, textFields) {
  if (!request || typeof request !== "object" || Array.isArray(request) ||
      typeof request.isDarkMode !== "boolean" ||
      !textFields.every(field => typeof request[field] === "string")) {
    throw new TypeError("Invalid popup request");
  }
  return Object.fromEntries([...textFields, "isDarkMode"]
    .map(field => [field, request[field]]));
}

function copyControlMessage(request, fields) {
  if (!request || typeof request !== "object" || Array.isArray(request)) {
    throw new TypeError("Invalid app control request");
  }
  // Main owns correlation validation. Refusal replies deliberately echo bad
  // or absent identities; repairing/rejecting them here can strand a request.
  return projectDocumentEventRecord(request, fields);
}

function copyApprovedDocumentRequest(request, withNavigation = false) {
  if (!request || typeof request !== "object" || Array.isArray(request) ||
      !isPath(request.filePath)) {
    throw new TypeError("Invalid approved document request");
  }
  const payload = { filePath: request.filePath };
  if (withNavigation && request.openRequest != null) {
    const navigation = request.openRequest;
    if (typeof navigation !== "object" || Array.isArray(navigation) ||
        !positiveInteger(navigation.token) || !isPath(navigation.path) ||
        !Number.isSafeInteger(navigation.targetIndex) || navigation.targetIndex < 0) {
      throw new TypeError("Invalid approved navigation request");
    }
    payload.openRequest = {
      token: navigation.token, path: navigation.path,
      targetIndex: navigation.targetIndex,
    };
  }
  return payload;
}

function copyReloadTransport(request) {
  if (!request || typeof request !== "object" || Array.isArray(request) ||
      !isPath(request.filePath) || !isPath(request.reloadRequestPath) ||
      !isPath(request.reloadRequestDocumentPathKey) ||
      typeof request.reloadRequestDocumentRef !== "string" ||
      !/^[a-f0-9]{64}$/.test(request.reloadRequestDocumentRef) ||
      typeof request.reloadRequestSnapshot !== "string" ||
      !["reloadRequestSequence", "reloadRequestTabId",
        "reloadRequestDocumentGeneration", "reloadRequestSelectionGeneration"]
        .every(field => positiveInteger(request[field]))) {
    throw new TypeError("Invalid reload transport request");
  }
  const envelope = copyAdoptionEnvelope({
    pageSession: request.reloadRequestSession,
    rendererGeneration: request.reloadRequestRendererGeneration,
  });
  return {
    filePath: request.filePath,
    reloadRequestSequence: request.reloadRequestSequence,
    reloadRequestPath: request.reloadRequestPath,
    reloadRequestSnapshot: request.reloadRequestSnapshot,
    reloadRequestSession: envelope.pageSession,
    reloadRequestTabId: request.reloadRequestTabId,
    reloadRequestDocumentGeneration: request.reloadRequestDocumentGeneration,
    reloadRequestDocumentPathKey: request.reloadRequestDocumentPathKey,
    reloadRequestDocumentRef: request.reloadRequestDocumentRef,
    reloadRequestRendererGeneration: envelope.rendererGeneration,
    reloadRequestSelectionGeneration: request.reloadRequestSelectionGeneration,
  };
}

function copyAdoptionTarget(request) {
  const envelope = copyAdoptionEnvelope(request);
  const diskVersion = copyDiskVersion(request.diskVersion, "disk adoption");
  if (!isPath(request.filePath) || !isPath(request.ownerFilePath) ||
      !Number.isFinite(request.modifiedTime) ||
      request.modifiedTime !== diskVersion.mtimeMs ||
      typeof request.contentDigest !== "string" ||
      !/^[a-f0-9]{64}$/.test(request.contentDigest) ||
      typeof request.replaceDocument !== "boolean") {
    throw new TypeError("Invalid disk adoption target");
  }
  return {
    ...envelope,
    filePath: request.filePath,
    ownerFilePath: request.ownerFilePath,
    modifiedTime: request.modifiedTime,
    diskVersion,
    contentDigest: request.contentDigest,
    replaceDocument: request.replaceDocument,
    ...(request.exactSource === true ? { exactSource: true } : {}),
    proposedOwner: copyAdoptionIdentity(request.proposedOwner, envelope),
  };
}

function copyAdoptionCapability(request) {
  const envelope = copyAdoptionEnvelope(request);
  if (typeof request.capability !== "string" ||
      !/^[a-f0-9]{32}$/.test(request.capability)) {
    throw new TypeError("Invalid disk adoption capability");
  }
  return { ...envelope, capability: request.capability };
}

function copyAdoptionRefusal(result, flag) {
  if (!result || typeof result !== "object" || Array.isArray(result) ||
      typeof result[flag] !== "boolean") {
    throw new TypeError("Invalid disk adoption response");
  }
  if (result[flag]) return null;
  if (typeof result.why !== "string" || !result.why) {
    throw new TypeError("Invalid disk adoption refusal");
  }
  return { [flag]: false, why: result.why };
}

function copyDocumentReplacementConfirmation(value) {
  const envelope = copyAdoptionEnvelope(value);
  if (typeof value.id !== "string" || !/^[a-f0-9]{32}$/.test(value.id) ||
      !["file-reappeared", "location-changed", "earlier-copy-protected", "historical-episode"].includes(value.reason) ||
      typeof value.fileName !== "string" || !value.fileName ||
      value.fileName.length > 1024 || value.fileName.includes("\0") ||
      !Number.isSafeInteger(value.expiresAt) || value.expiresAt <= 0 ||
      (value.reason === "historical-episode" &&
        (typeof value.formerTarget !== "string" || !value.formerTarget ||
          value.formerTarget.length > 1024 || value.formerTarget.includes("\0"))) ||
      (value.owner !== null &&
        (!value.owner || !positiveInteger(value.owner.tabId) ||
          !positiveInteger(value.owner.documentGeneration) ||
          typeof value.owner.documentRef !== "string" ||
          !/^[a-f0-9]{64}$/.test(value.owner.documentRef)))) {
    throw new TypeError("Invalid document replacement confirmation");
  }
  return Object.freeze({
    ...envelope, id: value.id, reason: value.reason,
    fileName: value.fileName, expiresAt: value.expiresAt,
    ...(value.reason === "historical-episode" ? { formerTarget: value.formerTarget } : {}),
    owner: value.owner === null ? null : Object.freeze({
      tabId: value.owner.tabId,
      documentGeneration: value.owner.documentGeneration,
      documentRef: value.owner.documentRef,
    }),
  });
}

function copyDiskAdoptionCommitResult(result) {
  const refused = copyAdoptionRefusal(result, "accepted");
  if (refused) {
    if (refused.why === "confirmation-required") {
      refused.confirmation = copyDocumentReplacementConfirmation(result.confirmation);
    } else if (refused.why === "resolved-historical-episode") {
      Object.assign(refused, copyAdoptionReplyFields(result, [
        "revision", "remainingPhysicalEpisodes",
      ]));
    }
    return Object.freeze(refused);
  }
  return Object.freeze({
    accepted: true,
    ...copyAdoptionReplyFields(result, [
      "capability", "incomingSpelling", "ownerSpelling", "tabId",
      "documentGeneration", "contentDigest", "confirmed", "pathKey", "revision",
    ]),
    version: copyDiskVersion(result.version, "disk adoption"),
  });
}

function copyAdoptionReplyFields(result, fields) {
  const copy = {};
  for (const field of fields) {
    const value = result[field];
    const valid = field === "revision" || field === "remainingPhysicalEpisodes" ||
      field === "relatedOrphanCount"
      ? revisionNumber(value)
      : field === "tabId" || field === "documentGeneration"
        ? positiveInteger(value)
        : field === "capability"
          ? typeof value === "string" && /^[a-f0-9]{32}$/.test(value)
          : field === "contentDigest"
            ? typeof value === "string" && /^[a-f0-9]{64}$/.test(value)
            : field === "pathKey" || field === "incomingSpelling" ||
                field === "ownerSpelling"
              ? isPath(value)
              : typeof value === "boolean";
    if (!valid) throw new TypeError("Invalid disk adoption response");
    copy[field] = value;
  }
  return copy;
}

function copyDocumentIdentityRequest(request) {
  const envelope = copyAdoptionEnvelope(request);
  if (!isPath(request.filePath)) {
    throw new TypeError("Invalid document control path");
  }
  return {
    filePath: request.filePath,
    ...copyAdoptionIdentity(request, envelope, true),
  };
}

function copyTrackingEnvelope(request) {
  const envelope = copyAdoptionEnvelope(request);
  if (!isPath(request.filePath) ||
      !positiveInteger(request.owner?.selectionGeneration)) {
    throw new TypeError("Invalid document tracking request");
  }
  return {
    ...envelope,
    filePath: request.filePath,
    owner: copyAdoptionIdentity(request.owner, envelope, true),
  };
}

function copyTrackingSelection(request) {
  const payload = copyTrackingEnvelope(request);
  if (typeof request.adoptBaseline !== "boolean" ||
      typeof request.adoptPathIdentity !== "boolean" ||
      typeof request.trackingActive !== "boolean" ||
      (request.modifiedTime !== null && !Number.isFinite(request.modifiedTime))) {
    throw new TypeError("Invalid document tracking selection");
  }
  const diskVersion = request.diskVersion === null
    ? null : copyDiskVersion(request.diskVersion, "document tracking");
  if (request.adoptBaseline &&
      (!diskVersion || request.modifiedTime !== diskVersion.mtimeMs)) {
    throw new TypeError("Invalid document tracking baseline");
  }
  Object.assign(payload, {
    adoptBaseline: request.adoptBaseline,
    adoptPathIdentity: request.adoptPathIdentity,
    trackingActive: request.trackingActive,
    modifiedTime: request.modifiedTime,
    diskVersion,
  });
  if (request.adoption !== undefined) {
    const adoption = request.adoption;
    if (!adoption || typeof adoption !== "object" || Array.isArray(adoption) ||
        typeof adoption.capability !== "string" ||
        !/^[a-f0-9]{32}$/.test(adoption.capability) ||
        !revisionNumber(adoption.revision) ||
        typeof adoption.contentDigest !== "string" ||
        !/^[a-f0-9]{64}$/.test(adoption.contentDigest) ||
        !isPath(adoption.sourceFilePath) || !isPath(adoption.ownerFilePath)) {
      throw new TypeError("Invalid document tracking adoption");
    }
    payload.adoption = {
      capability: adoption.capability,
      revision: adoption.revision,
      contentDigest: adoption.contentDigest,
      sourceFilePath: adoption.sourceFilePath,
      ownerFilePath: adoption.ownerFilePath,
    };
  }
  return payload;
}

function copyTrackingOwnerReply(owner, envelope) {
  if (!positiveInteger(owner?.selectionGeneration) || !isPath(owner.spelling)) {
    throw new TypeError("Invalid document tracking owner response");
  }
  return Object.freeze({
    ...copyAdoptionIdentity(owner, envelope, true),
    spelling: owner.spelling,
  });
}

function copyDocumentQueryReply(result, fields) {
  if (!result || typeof result !== "object" || Array.isArray(result) ||
      typeof result.known !== "boolean") {
    throw new TypeError("Invalid document query response");
  }
  return result.known
    ? { known: true, ...copyAdoptionReplyFields(result, fields) }
    : { known: false };
}

const visualPreviewPackaged = process.argv.includes("--markaloo-visual-preview");
const wysiwygPocEnabled = visualPreviewPackaged ||
  (process.argv.includes("--markaloo-newline-alignment-diagnostics") &&
    process.env?.MARKALOO_WYSIWYG_POC === "1");
const api = Object.freeze({
  platform: process.platform,
  onReadingHistoryCommand(callback) {
    return subscribeReadingHistoryCommand(callback);
  },
  publishDialogTheme(themeId) {
    if (typeof themeId !== "string" || !dialogThemeIds.has(themeId)) {
      throw new TypeError("Invalid dialog theme");
    }
    pendingDialogTheme = themeId;
    void publishPendingDialogTheme();
  },
  onMainDialogVisibility(callback) {
    if (typeof callback !== "function") throw new TypeError("Invalid dialog visibility callback");
    mainDialogVisibilityCallbacks.add(callback);
    callback(mainDialogVisible);
    return () => mainDialogVisibilityCallbacks.delete(callback);
  },
  onWindowVisibilityChanged(callback) {
    if (typeof callback !== "function") {
      throw new TypeError("Invalid window visibility callback");
    }
    return subscribeDocumentEvent("window-visibility-changed", data => {
      if (typeof data?.visible !== "boolean") {
        throw new TypeError("Invalid window visibility event");
      }
      callback(Object.freeze({ visible: data.visible }));
    });
  },
  openApprovedDocument(request) {
    ipcRenderer.send("open-file-path", copyApprovedDocumentRequest(request, true));
  },
  revealApprovedDocument(request) {
    ipcRenderer.send("open-folder-in-explorer", copyApprovedDocumentRequest(request));
  },
  async confirmLargeRender(request) {
    if (!request || typeof request !== "object" || Array.isArray(request) ||
        typeof request.name !== "string" || !Number.isFinite(request.seconds) ||
        request.name.length > 1024 || request.name.includes("\0") || request.seconds < 0) {
      throw new TypeError("Invalid large render confirmation request");
    }
    const result = await ipcRenderer.invoke("confirm-large-render", {
      name: request.name, seconds: request.seconds,
    });
    if (typeof result !== "boolean") throw new TypeError("Invalid large render confirmation response");
    return result;
  },
  async getQuitApprovalGeneration() {
    const generation = await ipcRenderer.invoke("quit-approval-generation");
    if (!positiveInteger(generation)) throw new TypeError("Invalid renderer generation response");
    return generation;
  },
  announceQuitApprovalReady(request) {
    ipcRenderer.send("quit-approval-ready",
      copyControlMessage(request, ["gen", "pageSession"]));
  },
  respondToQuitApproval(request) {
    ipcRenderer.send("quit-approval-response",
      copyControlMessage(request, ["id", "gen", "dirtyFiles", "revision", "pendingSaves", "dispatchToken"]));
  },
  respondToQuitCommit(request) {
    ipcRenderer.send("quit-approval-committed",
      copyControlMessage(request, ["id", "gen", "committed", "why", "revision", "dirtyFiles"]));
  },
  respondToQuitVerification(request) {
    ipcRenderer.send("quit-approval-verified",
      copyControlMessage(request, ["id", "gen", "revision", "valid"]));
  },
  requestQuitApprovalRetry(request) {
    ipcRenderer.send("quit-approval-retry",
      copyControlMessage(request, ["id", "gen", "revision", "dispatchToken"]));
  },
  reportQuitApprovalOverflow(request) {
    ipcRenderer.send("quit-approval-overflow", copyControlMessage(request, ["id", "gen"]));
  },
  onQuitApprovalRequest(callback) {
    return subscribeDocumentEvent("quit-approval-request", callback);
  },
  onQuitApprovalCommit(callback) {
    return subscribeDocumentEvent("quit-approval-commit", callback);
  },
  onQuitApprovalVerification(callback) {
    return subscribeDocumentEvent("quit-approval-verify", callback);
  },
  onQuitApprovalThaw(callback) {
    return subscribeDocumentEvent("quit-approval-thaw", callback);
  },
  acknowledgeFileDeletion(request) {
    ipcRenderer.send("file-deleted-ack", copyControlMessage(request, [
      "eventId", "consumed", "why", "pageSession", "rendererGeneration", "tabId",
      "documentGeneration", "pathKey", "selectionGeneration", "watcherGeneration", "attempt",
    ]));
  },
  onFileDeleted(callback) {
    return subscribeDocumentEvent("file-deleted", callback);
  },
  onFileNotFound(callback) {
    return subscribeDocumentEvent("file-not-found", callback);
  },
  onExternalFileOpenRequest(callback) {
    return subscribeDocumentEvent("external-file-open-request", callback);
  },
  onError(callback) {
    return subscribeDocumentEvent("show-error", callback);
  },
  onUpdateStatus(callback) {
    return subscribeDocumentEvent("update-status", callback);
  },
  wysiwygPocEnabled,
  ...(visualPreviewPackaged ? { visualPreviewPackaged } : {}),
  ...(wysiwygPocEnabled ? {
    async pickVisualImagePath() {
      const selected = await ipcRenderer.invoke("visual-pick-image-path");
      if (selected !== null && typeof selected !== "string") throw new TypeError("Invalid image picker response");
      return selected;
    },
  } : {}),
  async getNewlineAlignmentDiagnosticsEnabled() {
    // Main deliberately omits the diagnostic endpoint from packaged builds.
    if (!process.argv.includes("--markaloo-newline-alignment-diagnostics")) return false;
    const enabled = await ipcRenderer.invoke("newline-alignment-diagnostics-enabled");
    if (typeof enabled !== "boolean") throw new TypeError("Invalid diagnostics response");
    return enabled;
  },
  reportNewlineAlignmentWitness(request) {
    ipcRenderer.send("newline-alignment-witness", copyControlMessage(request, [
      "callId", "callCount", "restoredSpans", "bytesScanned", "degradedCount",
      "ambiguousBoundaries", "mode",
    ]));
  },
  openFileDialog() {
    ipcRenderer.send("open-file-dialog");
  },
  openImageDialog() {
    ipcRenderer.send("open-image-dialog");
  },
  exportPdf(request) {
    if (!request || typeof request !== "object" || Array.isArray(request) ||
        (request.currentFileName !== null && typeof request.currentFileName !== "string")) {
      throw new TypeError("Invalid PDF export request");
    }
    ipcRenderer.send("export-pdf", { currentFileName: request.currentFileName });
  },
  pdfExportReady() {
    ipcRenderer.send("pdf-export-ready");
  },
  onPrepareForPdfExport(callback) {
    return subscribeDocumentEvent("prepare-for-pdf-export", callback);
  },
  onPdfExportResult(callback) {
    return subscribeDocumentEvent("pdf-export-result", callback);
  },
  oncePdfExportResult(callback) {
    return subscribeDocumentEvent("pdf-export-result", callback, true);
  },
  onImageSelected(callback) {
    return subscribeDocumentEvent("image-selected", callback);
  },
  openMermaidPopup(request) {
    ipcRenderer.send("open-mermaid-popup", copyPopupRequest(request, ["svgContent"]));
  },
  openImagePopup(request) {
    ipcRenderer.send("open-image-popup", copyPopupRequest(request, ["src", "alt"]));
  },
  openTablePopup(request) {
    const payload = copyPopupRequest(request, []);
    const tableData = request.tableData;
    if (!tableData || typeof tableData !== "object" || Array.isArray(tableData) ||
        !Array.isArray(tableData.columns) || !Array.isArray(tableData.data)) {
      throw new TypeError("Invalid table popup request");
    }
    // Main owns escaping, re-keying and column policy; do not scan rows twice.
    payload.tableData = { columns: tableData.columns, data: tableData.data };
    ipcRenderer.send("open-table-popup", payload);
  },
  downloadUpdate() {
    ipcRenderer.send("download-update");
  },
  checkForUpdates() {
    ipcRenderer.send("check-for-updates");
  },
  dismissUpdateNotice(id) {
    if (typeof id !== "string" || !/^[a-zA-Z0-9-]{1,80}$/.test(id)) {
      throw new TypeError("Invalid update presentation");
    }
    ipcRenderer.send("dismiss-update-notice", id);
  },
  openUpdateRelease() {
    ipcRenderer.send("open-update-release");
  },
  async getUpdateReleaseNotes(presentationId, version, retry = false) {
    if (typeof presentationId !== "string" ||
        !/^[a-zA-Z0-9-]{1,80}$/.test(presentationId) ||
        typeof version !== "string" || version.length === 0 || version.length > 128 ||
        typeof retry !== "boolean") throw new TypeError("Invalid release notes request");
    const value = await ipcRenderer.invoke("get-update-release-notes", {
      presentationId, version, retry,
    });
    if (!value || typeof value !== "object" || Array.isArray(value) ||
        value.presentationId !== presentationId || value.version !== version) {
      throw new TypeError("Invalid release notes response");
    }
    if (value.status === "retired") return Object.freeze({ status: "retired", presentationId, version });
    if (value.status !== "loaded" || typeof value.body !== "string" || value.body.length > 65536) {
      throw new TypeError("Invalid release notes response");
    }
    return Object.freeze({ status: "loaded", presentationId, version, body: value.body });
  },
  async getUpdateState() {
    const state = await ipcRenderer.invoke("get-update-state");
    if (!state || !Number.isSafeInteger(state.revision) ||
        typeof state.installedVersion !== "string" ||
        typeof state.status !== "string") throw new TypeError("Invalid update state");
    return projectDocumentEventRecord(state, DOCUMENT_EVENT_FIELDS["update-status"]);
  },
  installUpdate() {
    ipcRenderer.send("install-update");
  },
  async getVersion() {
    const version = await ipcRenderer.invoke("get-version");
    if (typeof version !== "string") throw new TypeError("Invalid app version response");
    return version;
  },
  onFileOpened(callback) {
    return subscribeDocumentEvent("file-opened", callback);
  },
  onFileOpenResult(callback) {
    return subscribeDocumentEvent("file-open-result", callback);
  },
  onFileReloadResult(callback) {
    return subscribeDocumentEvent("file-reload-result", callback);
  },
  onSaveMarkdownResult(callback) {
    return subscribeDocumentEvent("save-markdown-result", callback);
  },
  onFileChangedExternally(callback) {
    return subscribeDocumentEvent("file-changed-externally", callback);
  },
  reserveSave(request) {
    let payload;
    try {
      payload = copySaveTransport(request);
      if (request.previousRelease !== null && !isSaveToken(request.previousRelease)) {
        throw new TypeError("Invalid previous Save release witness");
      }
    } catch (error) {
      // Keep malformed top-level calls synchronous; structured renderer refusals must settle instead of retrying.
      if (error instanceof TypeError && (!request || typeof request !== "object" || Array.isArray(request))) throw error;
      if (error instanceof TypeError) return Object.freeze({ accepted: false, error: error.message });
      throw error;
    }
    return checkedSaveReservation(ipcRenderer.sendSync("reserve-markdown-save",
      { ...payload, previousRelease: request.previousRelease }));
  },
  async recoverSaveReservation(request) {
    return checkedSaveReservation(await ipcRenderer.invoke("recover-markdown-save",
      copySaveTransport(request)));
  },
  cancelSaveSubmission(request) {
    ipcRenderer.send("cancel-markdown-save-submission", copySaveToken(request));
  },
  async saveMarkdown(request) {
    const payload = copySaveToken(request);
    if (typeof request.content !== "string" || !request.content.isWellFormed() ||
        request.content.length !== payload.saveRequest.sourceLength) {
      throw new TypeError("Save text cannot be encoded exactly as UTF-8");
    }
    const saveBodyHash = await hashSaveSource(request.content);
    const disk = request.overwriteDisk;
    const overwriteDisk = disk === undefined ? undefined : {
      diskVersion: copyDiskVersion(disk.diskVersion, "Save overwrite"),
      hash: await hashSaveBytes(new TextEncoder().encode(disk.content)),
    };
    ipcRenderer.send("save-markdown-file", {
      ...payload, filePath: payload.path, content: request.content, saveBodyHash,
      ...(overwriteDisk && { overwriteDisk }),
    });
  },
  requestReload(request) {
    ipcRenderer.send("reload-file", copyReloadTransport(request));
  },
  async acknowledgeSaveResult(request) {
    const payload = copySaveToken(request, true);
    if (!positiveInteger(request.saveResultAttempt) || typeof request.success !== "boolean" ||
        (request.success ? typeof request.savedContent !== "string" : request.savedContent !== undefined)) {
      throw new TypeError("Invalid Save acknowledgement");
    }
    const proof = projectDocumentEventRecord(request, DOCUMENT_EVENT_FIELDS["save-markdown-result"]);
    delete proof.savedContent;
    if (request.success && await hashSaveSource(request.savedContent) !== request.saveBodyHash) return false;
    const result = await ipcRenderer.invoke("save-markdown-result-ack", {
      ...proof, ...payload,
    });
    if (typeof result !== "boolean") {
      throw new TypeError("Invalid Save acknowledgement response");
    }
    return result;
  },
  async releaseSave(request) {
    const result = await ipcRenderer.invoke("release-markdown-save", copySaveToken(request, true));
    if (result === null) return null;
    if (!isSaveToken(result?.witness)) throw new TypeError("Invalid Save release response");
    return result.witness;
  },
  async acceptDocumentOpenTicket(request) {
    const result = await ipcRenderer.invoke("accept-native-document-ticket",
      copyNativeOpenTicket(request));
    if (typeof result !== "boolean") throw new TypeError("Invalid native open response");
    return result;
  },
  async cancelDocumentOpenTicket(request) {
    const result = await ipcRenderer.invoke("cancel-native-document-ticket",
      copyNativeOpenTicket(request));
    if (typeof result !== "boolean") throw new TypeError("Invalid native cancel response");
    return result;
  },
  async reportStartupDocumentOpen(report) {
    const result = await ipcRenderer.invoke("report-startup-document-open",
      copyStartupDocumentReport(report));
    if (typeof result !== "boolean") throw new TypeError("Invalid startup report response");
    return result;
  },
  async retryRetainedStartupOpens(request) {
    const result = await ipcRenderer.invoke("retry-retained-startup-opens",
      copyAdoptionEnvelope(request));
    if (typeof result !== "boolean") throw new TypeError("Invalid startup retry response");
    return result;
  },
  async openHelp() {
    const result = await ipcRenderer.invoke("open-admitted-help");
    if (typeof result !== "boolean") throw new TypeError("Invalid User Guide open response");
    return result;
  },
  async restoreSession() {
    const result = await ipcRenderer.invoke("restore-document-session");
    if (result === null) return null;
    if (!result || !Array.isArray(result.entries) ||
        result.entries.length > 512 ||
        (result.activeEntryId !== null &&
          !/^[a-f0-9]{32}$/.test(result.activeEntryId)) ||
        (result.error !== undefined && typeof result.error !== "string") ||
        (result.superseded !== undefined && typeof result.superseded !== "boolean")) {
      throw new TypeError("Invalid document session response");
    }
    const entries = result.entries.map(entry => {
      if (!entry || !/^[a-f0-9]{32}$/.test(entry.id) || !isPath(entry.filePath) ||
          !Number.isFinite(entry.scrollPosition) || entry.scrollPosition < 0) {
        throw new TypeError("Invalid document session entry");
      }
      return Object.freeze({
        id: entry.id, filePath: entry.filePath,
        scrollPosition: entry.scrollPosition, anchor: copySessionAnchor(entry.anchor),
        ...(typeof entry.error === "string" ? { error: entry.error } :
          copyDiskSnapshot(entry, "document session")),
      });
    });
    return Object.freeze({
      entries: Object.freeze(entries), activeEntryId: result.activeEntryId,
      ...(result.error === undefined ? {} : { error: result.error }),
      ...(result.superseded === undefined ? {} : { superseded: result.superseded }),
    });
  },
  async saveSessionLayout(request) {
    if (!request || !Array.isArray(request.entries) || request.entries.length > 512 ||
        !positiveInteger(request.layoutRevision) ||
        (request.activeEntryId !== null &&
          !/^[a-f0-9]{32}$/.test(request.activeEntryId))) {
      throw new TypeError("Invalid document layout");
    }
    const entries = request.entries.map(entry => {
      if (!entry || !/^[a-f0-9]{32}$/.test(entry.id) ||
          typeof entry.documentRef !== "string" ||
          !/^[a-f0-9]{64}$/.test(entry.documentRef) ||
          !Number.isFinite(entry.scrollPosition) || entry.scrollPosition < 0) {
        throw new TypeError("Invalid document layout entry");
      }
      return { id: entry.id, documentRef: entry.documentRef, scrollPosition: entry.scrollPosition,
        anchor: copySessionAnchor(entry.anchor) };
    });
    const result = await ipcRenderer.invoke("save-document-session-layout", {
      entries, activeEntryId: request.activeEntryId, layoutRevision: request.layoutRevision,
    });
    if (result === true) return true;
    if (result?.status === "write-failed" && result.layoutRevision === request.layoutRevision &&
        typeof result.message === "string") {
      return { status: "write-failed", layoutRevision: result.layoutRevision, message: result.message };
    }
    throw new TypeError("Invalid document layout response");
  },
  async readOpenTicketSnapshot(request) {
    if (!request || typeof request.openTicket !== "string" ||
        !/^[a-f0-9]{64}$/.test(request.openTicket)) {
      throw new TypeError("Invalid document open ticket");
    }
    const result = await ipcRenderer.invoke("read-open-ticket-snapshot", {
      openTicket: request.openTicket,
    });
    return result === null ? null : copyDiskSnapshot(result, "document open ticket");
  },
  registerDocumentOwner(request) {
    const payload = copyTrackingEnvelope(request);
    const diskVersion = copyDiskVersion(request.diskVersion, "document owner");
    if (request.modifiedTime !== diskVersion.mtimeMs) {
      throw new TypeError("Invalid document owner baseline");
    }
    ipcRenderer.send("register-document-owner", {
      ...payload, diskVersion, modifiedTime: request.modifiedTime,
    });
  },
  setActiveFile(request) {
    const payload = copyTrackingSelection(request);
    ipcRenderer.send("set-active-file", payload);
    selectedDocumentRef = payload.owner.documentRef || null;
  },
  selectFileTracking(request) {
    const payload = copyTrackingSelection(request);
    const result = ipcRenderer.sendSync("select-file-tracking", payload);
    const refused = copyAdoptionRefusal(result, "accepted");
    if (refused) {
      if (typeof result.mayHaveMoved !== "boolean") {
        throw new TypeError("Invalid document tracking refusal");
      }
      return Object.freeze({ ...refused, mayHaveMoved: result.mayHaveMoved });
    }
    const copy = {
      accepted: true, ...copyAdoptionReplyFields(result, ["trackingActive"]),
    };
    selectedDocumentRef = payload.owner.documentRef || null;
    if (payload.adoption || result.completedAdoption !== undefined) {
      if (typeof result.completedAdoption !== "string" ||
          !/^[a-f0-9]{32}$/.test(result.completedAdoption) ||
          !isPath(result.approvedPathKey) ||
          !isPath(result.approvedSourceFilePath) ||
          !isPath(result.approvedOwnerFilePath)) {
        throw new TypeError("Invalid document tracking adoption response");
      }
      Object.assign(copy, {
        completedAdoption: result.completedAdoption,
        approvedOwner: copyTrackingOwnerReply(result.approvedOwner, payload),
        approvedPathKey: result.approvedPathKey,
        approvedDiskVersion: copyDiskVersion(result.approvedDiskVersion, "document tracking"),
        approvedSourceFilePath: result.approvedSourceFilePath,
        approvedOwnerFilePath: result.approvedOwnerFilePath,
        ...copyAdoptionReplyFields(result, ["unresolvedEvidence", "trackingConflict"]),
      });
    }
    return Object.freeze(copy);
  },
  pauseFileWatching(request) {
    ipcRenderer.send("pause-file-watching", copyTrackingEnvelope(request));
  },
  resumeFileWatching(request) {
    ipcRenderer.send("resume-file-watching", copyTrackingEnvelope(request));
  },
  stopFileWatching(request) {
    ipcRenderer.send("stop-file-watching", copyTrackingEnvelope(request));
  },
  quarantineSelectedFileTracking(request) {
    const payload = copyTrackingEnvelope(request);
    if (!isPath(request.approvedPathKey) ||
        (request.background !== undefined && typeof request.background !== "boolean")) {
      throw new TypeError("Invalid document tracking quarantine");
    }
    Object.assign(payload, {
      approvedPathKey: request.approvedPathKey,
      approvedDiskVersion: copyDiskVersion(request.approvedDiskVersion, "document quarantine"),
      ...(request.background === undefined ? {} : { background: request.background }),
    });
    const result = ipcRenderer.sendSync("quarantine-selected-file-tracking", payload);
    const refused = copyAdoptionRefusal(result, "quarantined");
    if (refused) return Object.freeze(refused);
    if (!isPath(result.pathKey)) {
      throw new TypeError("Invalid document tracking quarantine response");
    }
    return Object.freeze({
      quarantined: true,
      owner: copyTrackingOwnerReply(result.owner, payload),
      pathKey: result.pathKey,
      diskVersion: copyDiskVersion(result.diskVersion, "document quarantine"),
    });
  },
  queryDocumentDeletionState(request) {
    const result = ipcRenderer.sendSync(
      "query-document-deletion-state", copyDocumentIdentityRequest(request),
    );
    return Object.freeze(copyDocumentQueryReply(result, [
      "revision", "ownDeletion", "orphaned", "pathOnly", "unreadable", "unresolved",
    ]));
  },
  queryDocumentDiskAdoptionState(request) {
    const payload = request?.tabId === null
      ? { ...copyAdoptionEnvelope(request), filePath: request.filePath, tabId: null }
      : copyDocumentIdentityRequest(request);
    if (!isPath(payload.filePath) || !isPath(request.ownerFilePath) ||
        !Number.isFinite(request.modifiedTime)) {
      throw new TypeError("Invalid document disk query");
    }
    Object.assign(payload, {
      ownerFilePath: request.ownerFilePath,
      modifiedTime: request.modifiedTime,
      diskVersion: copyDiskVersion(request.diskVersion, "document disk query"),
    });
    const result = ipcRenderer.sendSync("query-document-disk-adoption-state", payload);
    const copy = copyDocumentQueryReply(result, [
      "revision", "ownDeletion", "orphaned", "pathOnly", "overflow", "versionMatches",
    ]);
    if (copy.known) {
      if (result.pathKey !== null && !isPath(result.pathKey)) {
        throw new TypeError("Invalid document disk query response");
      }
      copy.pathKey = result.pathKey;
    }
    return Object.freeze(copy);
  },
  reportAdoptionTrackingConflict(request) {
    const envelope = copyAdoptionEnvelope(request);
    if (!isPath(request.filePath)) {
      throw new TypeError("Invalid document tracking conflict");
    }
    ipcRenderer.send("report-adoption-tracking-conflict", {
      ...envelope, filePath: request.filePath,
      owner: copyAdoptionIdentity(request.owner, envelope, true),
    });
  },
  retireDeletedDocumentOwner(request) {
    const payload = copyDocumentIdentityRequest(request);
    if (typeof request.acknowledgedDeletion !== "boolean") {
      throw new TypeError("Invalid document retirement acknowledgement");
    }
    payload.acknowledgedDeletion = request.acknowledgedDeletion;
    if (request.acknowledgedDeletion ||
        request.expectedDeletionRevision !== undefined) {
      if (!revisionNumber(request.expectedDeletionRevision)) {
        throw new TypeError("Invalid document retirement revision");
      }
      payload.expectedDeletionRevision = request.expectedDeletionRevision;
    }
    // Delivery tokens are evidence, not authority: main tolerates live drift.
    for (const field of ["eventId", "watcherGeneration", "attempt"]) {
      if (request[field] !== undefined) {
        if (!positiveInteger(request[field])) {
          throw new TypeError("Invalid document retirement evidence");
        }
        payload[field] = request[field];
      }
    }
    const result = ipcRenderer.sendSync("retire-deleted-document-owner", payload);
    const refused = copyAdoptionRefusal(result, "retired");
    if (!revisionNumber(result.revision) ||
        typeof result.why !== "string" || !result.why ||
        (typeof result.unresolved !== "boolean" &&
          (result.retired || result.unresolved !== null))) {
      throw new TypeError("Invalid document retirement response");
    }
    return Object.freeze({
      ...(refused || {
        retired: true,
        why: result.why,
        ...copyAdoptionReplyFields(result, ["retiredEvidence"]),
      }),
      revision: result.revision,
      unresolved: result.unresolved,
    });
  },
  async prepareDocumentDiskAdoption(request) {
    const payload = copyAdoptionTarget(request);
    if (request.tabId === null) {
      if (request.documentGeneration != null || request.pathKey != null) {
        throw new TypeError("Invalid new disk adoption identity");
      }
      payload.tabId = null;
    } else {
      const identity = copyAdoptionIdentity(request, payload);
      payload.tabId = identity.tabId;
      payload.documentGeneration = identity.documentGeneration;
      payload.pathKey = identity.pathKey;
      Object.assign(payload, copyOptionalDocumentRef(identity.documentRef));
    }
    const result = await ipcRenderer.invoke(
      "prepare-document-disk-adoption", payload,
    );
    const refused = copyAdoptionRefusal(result, "known");
    if (refused) {
      if (refused.why === "resolve-historical-episode") {
        Object.assign(refused, copyAdoptionReplyFields(result, [
          "capability", "revision", "pathKey", "remainingPhysicalEpisodes",
        ]));
      }
      return Object.freeze(refused);
    }
    return Object.freeze({
      known: true,
      ...copyAdoptionReplyFields(result, [
        "pathKey", "revision", "versionMatches", "capability", "ownDeletion",
        "orphaned", "pathOnly", "overflow", "relatedOrphanCount",
      ]),
    });
  },
  commitDocumentDiskAdoption(request) {
    const payload = {
      ...copyAdoptionTarget(request),
      ...copyAdoptionCapability(request),
      revision: request.revision,
      oldOwner: request.oldOwner === null
        ? null : copyAdoptionIdentity(request.oldOwner, request),
    };
    if (!revisionNumber(payload.revision)) {
      throw new TypeError("Invalid disk adoption revision");
    }
    const result = ipcRenderer.sendSync("commit-document-disk-adoption", payload);
    return copyDiskAdoptionCommitResult(result);
  },
  async respondToDocumentReplacementConsent(request) {
    const envelope = copyAdoptionEnvelope(request);
    if (typeof request.id !== "string" || !/^[a-f0-9]{32}$/.test(request.id) ||
        typeof request.approved !== "boolean") {
      throw new TypeError("Invalid document replacement response");
    }
    const result = await ipcRenderer.invoke("respond-document-replacement-consent", {
      ...envelope, id: request.id, approved: request.approved,
    });
    return copyDiskAdoptionCommitResult(result);
  },
  checkCommittedDiskAdoption(request) {
    const payload = copyAdoptionCapability(request);
    const result = ipcRenderer.sendSync("check-committed-disk-adoption", payload);
    if (!result || typeof result !== "object" || Array.isArray(result) ||
        typeof result.valid !== "boolean") {
      throw new TypeError("Invalid committed disk adoption response");
    }
    if (!result.valid) {
      if (typeof result.why !== "string" || !result.why ||
          result.why.length > 256 || Object.keys(result).some(
            key => key !== "valid" && key !== "why",
          )) throw new TypeError("Invalid committed disk adoption response");
      return Object.freeze({ valid: false, why: result.why });
    }
    if (!isPath(result.pathKey) || Object.keys(result).some(
      key => !["valid", "pathKey", "version"].includes(key),
    )) throw new TypeError("Invalid committed disk adoption response");
    return Object.freeze({
      valid: true, pathKey: result.pathKey,
      version: copyDiskVersion(result.version, "committed disk adoption"),
    });
  },
  completeDocumentDiskAdoption(request) {
    const payload = {
      ...copyAdoptionCapability(request),
      filePath: request.filePath,
      ownerFilePath: request.ownerFilePath,
      revision: request.revision,
      actualOwner: copyAdoptionIdentity(request.actualOwner, request, true),
    };
    if (!isPath(payload.filePath) || !isPath(payload.ownerFilePath) ||
        !revisionNumber(payload.revision)) {
      throw new TypeError("Invalid disk adoption completion");
    }
    const result = ipcRenderer.sendSync("complete-document-disk-adoption", payload);
    const refused = copyAdoptionRefusal(result, "completed");
    return Object.freeze(refused || {
      completed: true,
      ...copyAdoptionReplyFields(result, [
        "capability", "revision", "unresolvedEvidence",
      ]),
    });
  },
  abandonDocumentDiskAdoption(request) {
    ipcRenderer.send("abandon-document-disk-adoption", copyAdoptionCapability(request));
  },
  async readOwnedTabDiskSnapshot(request) {
    const payload = copyOwnedTabDiskRequest(request);
    if (request.exactSource === true) payload.exactSource = true;
    const snapshot = await ipcRenderer.invoke(
      "read-owned-tab-disk-snapshot", payload,
    );
    if (snapshot === null) return null;
    return copyDiskSnapshot(snapshot, "owned tab disk snapshot");
  },
  checkOwnedTabDiskSnapshot(request) {
    const kind = "owned tab disk check";
    const payload = copyOwnedTabDiskRequest(request);
    if (!payload.owner.documentRef || payload.filePath.length > 32768 ||
        (request.sourcePath !== undefined &&
          (!isPath(request.sourcePath) || request.sourcePath.length > 32768))) {
      throw new TypeError(`Invalid ${kind} request`);
    }
    payload.diskVersion = copyDiskVersion(request.diskVersion, kind);
    if (request.sourcePath !== undefined) payload.sourcePath = request.sourcePath;
    const result = ipcRenderer.sendSync("check-owned-tab-disk-snapshot", payload);
    if (!result || typeof result !== "object" || Array.isArray(result) ||
        typeof result.matches !== "boolean") {
      throw new TypeError(`Invalid ${kind} response`);
    }
    const allowedFields = result.matches
      ? ["matches", "pathKey", "diskVersion"] : ["matches", "why"];
    if (Object.keys(result).some(key => !allowedFields.includes(key))) {
      throw new TypeError(`Invalid ${kind} response`);
    }
    if (!result.matches) {
      if (typeof result.why !== "string" || !result.why || result.why.length > 128) {
        throw new TypeError(`Invalid ${kind} response`);
      }
      return Object.freeze({ matches: false, why: result.why });
    }
    const diskVersion = copyDiskVersion(result.diskVersion, kind);
    if (result.pathKey !== payload.owner.pathKey ||
        Object.keys(result.diskVersion).some(key => !Object.hasOwn(diskVersion, key)) ||
        ["dev", "ino", "size", "mtimeMs"].some(
          key => diskVersion[key] !== payload.diskVersion[key],
        )) {
      throw new TypeError(`Invalid ${kind} response`);
    }
    return Object.freeze({ matches: true, pathKey: result.pathKey, diskVersion });
  },
  async refreshOwnedTabDiskSnapshot(request) {
    const payload = copyOwnedTabDiskRequest(request);
    if (!payload.owner.documentRef) {
      throw new TypeError("Invalid conditional tab disk refresh request");
    }
    payload.diskVersion = copyDiskVersion(request.diskVersion, "conditional tab disk refresh request");
    const result = await ipcRenderer.invoke("refresh-owned-tab-disk-snapshot", payload);
    return copyConditionalTabSnapshot(result, payload);
  },
  async readDialogExtra(request) {
    if (!request || typeof request !== "object" || Array.isArray(request)) {
      throw new TypeError("Invalid dialog extra request");
    }
    const payload = {
      grant: request.grant,
      pageSession: request.pageSession,
      rendererGeneration: request.rendererGeneration,
    };
    if (typeof payload.grant !== "string" || !payload.grant ||
        payload.grant.length > 128 || payload.grant.includes("\0") ||
        typeof payload.pageSession !== "string" || !payload.pageSession ||
        payload.pageSession.length > 128 ||
        !Number.isSafeInteger(payload.rendererGeneration) ||
        payload.rendererGeneration <= 0) {
      throw new TypeError("Invalid dialog extra request");
    }
    const snapshot = await ipcRenderer.invoke("read-dialog-extra", payload);
    if (!snapshot || typeof snapshot.path !== "string" ||
        !snapshot.path || snapshot.path.includes("\0")) {
      throw new TypeError("Invalid dialog extra snapshot response");
    }
    return Object.freeze({
      path: snapshot.path,
      ...copyDiskSnapshot(snapshot, "dialog extra snapshot"),
    });
  },
});

contextBridge.exposeInMainWorld("markaloo", api);
