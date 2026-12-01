const { contextBridge, ipcRenderer } = require("electron");

if (process.isMainFrame &&
    process.argv.includes("--markaloo-test-pdf-restore")) {
  const phases = new Set([
    "open-fixture-before-begin", "open-fixture-begin", "open-fixture-end",
    "reload-start", "reload-helper-enter", "reload-helper-exit",
    "reload-source-positive", "reload-release", "rollback-throw", "rollback-replay",
  ]);
  const diagnostics = Object.freeze({
    mark(phase, localGeneration = null) {
      if (!phases.has(phase) || (localGeneration !== null &&
          (!Number.isSafeInteger(localGeneration) || localGeneration <= 0))) return false;
      ipcRenderer.send("test-document-control-phase", { phase, localGeneration });
      return true;
    },
  });
  if (process.contextIsolated) {
    contextBridge.exposeInMainWorld("__markalooTestDocumentControl", diagnostics);
  } else {
    globalThis.__markalooTestDocumentControl = diagnostics;
  }
  const capability = "__markalooTestPdfRestore";
  const api = Object.freeze({
    signal(token) {
      if (typeof token !== "string") return false;
      ipcRenderer.send("pdf-restore-observed", token);
      return true;
    },
  });
  if (process.contextIsolated) {
    contextBridge.exposeInMainWorld(capability, api);
  } else {
    globalThis[capability] = api;
  }
}
