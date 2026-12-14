"use strict";

const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { NODE_PIN } = require("../src/profile-startup-admission");

const root = path.join(__dirname, "..");
const admission = "test-profile-startup-admission.js";
const legs = ["test-profile-entry.js", "test-startup-document-receipts.js", admission];

function runProfileEntry({ runtime = process, run = spawnSync, report = console.log } = {}) {
  const summary = [];
  let exitCode = 0;
  for (const leg of legs) {
    if (leg === admission && runtime.platform !== "win32") {
      summary.push(`${leg}: SKIP (exit=null; Windows only, got ${runtime.platform})`);
      continue;
    }
    if (leg === admission && runtime.versions.node !== NODE_PIN) {
      summary.push(`${leg}: PENDING (exit=null; requires Node ${NODE_PIN}, got ${runtime.versions.node})`);
      // On Windows this coverage is required; missing it cannot make the wrapper green.
      exitCode ||= 2;
      continue;
    }

    report(`${leg}: RUN`);
    let result;
    try {
      result = run(runtime.execPath, ["--test", path.join("test", leg)], {
        cwd: root, stdio: "inherit",
      });
    } catch (error) {
      result = { status: null, signal: null, error };
    }
    const { status, signal, error } = result;
    const failed = status !== 0 || signal !== null || Boolean(error);
    if (failed) exitCode = 1;
    summary.push(`${leg}: ${failed ? "FAIL" : "PASS"} (exit=${status}, signal=${signal})` +
      (error ? `\n${error.stack ?? String(error)}` : ""));
  }
  report(`Profile entry results:\n${summary.join("\n")}`);
  return exitCode;
}

if (require.main === module) process.exitCode = runProfileEntry();

module.exports = { runProfileEntry };
