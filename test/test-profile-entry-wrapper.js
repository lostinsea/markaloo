"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");
const { runProfileEntry } = require("./run-profile-entry");
const { scripts } = require("../package.json");

const filenames = [
  "test-profile-entry.js",
  "test-startup-document-receipts.js",
  "test-profile-startup-admission.js",
];
const windows = { platform: "win32", versions: { node: "24.18.1" }, execPath: "controlled-node" };
const exited = status => ({ status, signal: null });

function runWith(responses, runtime = windows) {
  const calls = [];
  const reports = [];
  const exitCode = runProfileEntry({
    runtime,
    run(command, args, options) {
      calls.push({ command, args, options });
      const response = responses[calls.length - 1];
      assert.ok(response, "unexpected leg invocation");
      if (response instanceof Error) throw response;
      return response;
    },
    report: text => reports.push(text),
  });
  assert.equal(calls.length, responses.length, "each intended result was consumed");
  assert.deepEqual(calls, filenames.slice(0, responses.length).map(file => ({
    command: runtime.execPath,
    args: ["--test", path.join("test", file)],
    options: { cwd: path.join(__dirname, ".."), stdio: "inherit" },
  })));
  const summary = reports.pop().split("\n");
  assert.equal(summary.shift(), "Profile entry results:");
  assert.deepEqual(reports, filenames.slice(0, responses.length).map(file => `${file}: RUN`));
  return { exitCode, summary };
}

test("the npm entry runs the reporting wrapper instead of a fail-fast shell chain", () => {
  assert.equal(scripts["test:profile-entry"], "node test/run-profile-entry.js");
});

test("a first-leg failure does not hide either later leg or collapse their exit codes", () => {
  assert.deepEqual(runWith([exited(17), exited(0), exited(29)]), {
    exitCode: 1,
    summary: [
      `${filenames[0]}: FAIL (exit=17, signal=null)`,
      `${filenames[1]}: PASS (exit=0, signal=null)`,
      `${filenames[2]}: FAIL (exit=29, signal=null)`,
    ],
  });
});

test("a failure in any single leg makes the aggregate fail even when the other two pass", () => {
  for (let i = 0; i < filenames.length; i++) {
    const { exitCode, summary } = runWith(filenames.map((_, index) => exited(index === i ? 7 : 0)));
    assert.equal(exitCode, 1, filenames[i]);
    assert.deepEqual(summary, filenames.map((file, index) => {
      const expectedStatus = index === i ? "FAIL" : "PASS";
      return `${file}: ${expectedStatus} (exit=${index === i ? 7 : 0}, signal=null)`;
    }));
  }
});

test("launch errors and signal termination are recorded without stopping collection", () => {
  const launchError = { status: null, signal: null, error: new Error("could not launch") };
  const thrownError = new Error("launch threw");
  const { exitCode, summary } = runWith([
    launchError, thrownError, { status: null, signal: "SIGTERM" },
  ]);
  assert.equal(exitCode, 1);
  assert.equal(summary.join("\n"), [
    `${filenames[0]}: FAIL (exit=null, signal=null)\n${launchError.error.stack}`,
    `${filenames[1]}: FAIL (exit=null, signal=null)\n${thrownError.stack}`,
    `${filenames[2]}: FAIL (exit=null, signal=SIGTERM)`,
  ].join("\n"));
});

test("Windows Node version mismatches cannot run admission or turn the wrapper green", () => {
  for (const node of ["24.14.1", "24.18.0", "24.18.2"]) {
    const runtime = { ...windows, versions: { node } };
    for (const firstExit of [0, 17]) {
      const expectedStatus = firstExit === 0 ? "PASS" : "FAIL";
      assert.deepEqual(runWith([exited(firstExit), exited(0)], runtime), {
        exitCode: firstExit === 0 ? 2 : 1,
        summary: [
          `${filenames[0]}: ${expectedStatus} (exit=${firstExit}, signal=null)`,
          `${filenames[1]}: PASS (exit=0, signal=null)`,
          `${filenames[2]}: PENDING (exit=null; requires Node 24.18.1, got ${node})`,
        ],
      });
    }
  }
});

test("only admitted legs pass; non-Windows keeps the admission suite explicitly skipped", () => {
  const passes = filenames.map(file => `${file}: PASS (exit=0, signal=null)`);
  assert.deepEqual(runWith([exited(0), exited(0), exited(0)]), { exitCode: 0, summary: passes });
  assert.deepEqual(runWith([exited(0), exited(0)], { ...windows, platform: "linux" }), {
    exitCode: 0,
    summary: [...passes.slice(0, 2), `${filenames[2]}: SKIP (exit=null; Windows only, got linux)`],
  });
});

test("the CLI sets a nonzero process exit when admission is pending, without starting it", () => {
  const filename = require.resolve("./run-profile-entry");
  const module = { exports: {} };
  const process = { ...windows, versions: { node: "24.14.1" } };
  const calls = [];
  const reports = [];
  const modules = new Map([
    ["node:path", path],
    ["node:child_process", { spawnSync: (_, args) => { calls.push(args[1]); return exited(0); } }],
    ["../src/profile-startup-admission", require("../src/profile-startup-admission")],
  ]);
  const load = name => {
    assert.ok(modules.has(name), `unexpected CLI import ${name}`);
    return modules.get(name);
  };
  load.main = module;
  vm.runInNewContext(fs.readFileSync(filename, "utf8"), {
    module, require: load, process, __dirname, console: { log: text => reports.push(text) },
  }, { filename });
  assert.deepEqual(calls, filenames.slice(0, 2).map(file => path.join("test", file)));
  assert.ok(reports.at(-1).includes(`${filenames[2]}: PENDING (exit=null; requires Node 24.18.1, got 24.14.1)`));
  assert.equal(process.exitCode, 2);
});
