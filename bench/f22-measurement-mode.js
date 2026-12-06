const NEWLINE_DIAGNOSTICS_MODE = "packaged-equivalent";
const NEWLINE_ALIGNMENT_DIAGNOSTICS_ENABLED = "newline-alignment-diagnostics-enabled";
const NEWLINE_ALIGNMENT_WITNESS = "newline-alignment-witness";

function installPackagedEquivalentNewlineDiagnostics(ipcMain) {
  const state = {
    mode: NEWLINE_DIAGNOSTICS_MODE,
    replacedProductHandler: false,
    queries: 0,
    answeredTrue: 0,
    witnessesReceived: 0,
  };
  const replacement = () => {
    const answer = false;
    state.queries += 1;
    if (answer === true) state.answeredTrue += 1;
    return answer;
  };
  try {
    ipcMain.handle(NEWLINE_ALIGNMENT_DIAGNOSTICS_ENABLED, replacement);
  } catch {
    // Unpackaged Main registers this synchronously. Keep the replacement
    // registered so a product registration that moves later fails on duplicate.
    ipcMain.removeHandler(NEWLINE_ALIGNMENT_DIAGNOSTICS_ENABLED);
    ipcMain.handle(NEWLINE_ALIGNMENT_DIAGNOSTICS_ENABLED, replacement);
    state.replacedProductHandler = true;
  }
  ipcMain.on(NEWLINE_ALIGNMENT_WITNESS, () => { state.witnessesReceived += 1; });
  return state;
}

function newlineDiagnosticsFailures(job, recorded) {
  const failures = [];
  // Require agreement between the parent envelope and the actual worker mode.
  if (job.newlineDiagnostics !== NEWLINE_DIAGNOSTICS_MODE) failures.push("newlineDiagnostics job mode mismatch");
  if (!recorded || typeof recorded !== "object" || Array.isArray(recorded)) {
    failures.push("newlineDiagnostics record missing or invalid");
    return failures;
  }
  if (recorded.mode !== NEWLINE_DIAGNOSTICS_MODE) failures.push("newlineDiagnostics recorded mode mismatch");
  // A registration that moves after installation would also fail on duplicate.
  if (recorded.replacedProductHandler !== true) failures.push("newlineDiagnostics product handler was not replaced");
  // A renamed channel can leave a valid replacement that nobody ever calls.
  if (!(Number.isSafeInteger(recorded.queries) && recorded.queries >= 1)) failures.push("newlineDiagnostics no valid query count");
  // Check the answer itself, plus an independent witness in case the renderer
  // starts running diagnostics without asking. Main's counters reset each close.
  if (recorded.answeredTrue !== 0) failures.push("newlineDiagnostics answered true");
  if (recorded.witnessesReceived !== 0) failures.push("newlineDiagnostics received witnesses");
  return failures;
}

module.exports = {
  NEWLINE_DIAGNOSTICS_MODE,
  NEWLINE_ALIGNMENT_DIAGNOSTICS_ENABLED,
  NEWLINE_ALIGNMENT_WITNESS,
  installPackagedEquivalentNewlineDiagnostics,
  newlineDiagnosticsFailures,
};
