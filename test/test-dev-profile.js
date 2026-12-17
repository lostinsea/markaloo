// Proves devProfileDecision(): a development run (`electron .`) is given a
// profile of its own instead of silently sharing the installed app's, and -
// just as important - DECLINES to move a profile something else has already
// relocated.
//
// The function is executed out of profile-startup.js rather than reimplemented here: the
// source text is sliced and evaluated, so what runs is the shipped code. If
// profile-startup.js is refactored such that the slice no longer matches, this fails loud
// rather than silently testing nothing.
//
// Pure, so it is driven directly against a stub rather than by booting Electron
// twice and looking at where files landed. The three inputs it reads are the
// three a stub can supply: isPackaged, getName() and getPath().
//
// The positive half cannot be asserted from inside a windowed suite, because
// every windowed suite requires test-userdata-isolation.js first and the
// decision correctly declines once a profile has been relocated - so there the
// answer is always "already-relocated". test/test-startup-perf.js asserts that
// NEGATIVE half live, which is where the damage would show; this is where the
// positive half is reachable at all.
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const { EventEmitter, errorMonitor } = require("node:events");

const src = fs.readFileSync(path.join(__dirname, "..", "src", "main.js"), "utf8");
const profileSrc = fs.readFileSync(path.join(__dirname, "..", "src", "profile-startup.js"), "utf8");

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) {
    console.log("PASS  " + name);
    pass++;
  } else {
    // Separator is "  -> ", matching every other suite: the revert harness
    // recovers an assertion NAME by splitting a FAIL line there, so a suite
    // that formats its evidence differently lets a revert's `expect` regex be
    // satisfied by evidence text instead of by the assertion it names.
    console.log("FAIL  " + name + (detail ? "  -> " + detail : ""));
    fail++;
  }
}
const root = fs.mkdtempSync(path.join(os.tmpdir(), "markaloo-dev-profile-test-"));
// Plain-node tier, so no Electron app.exit() can terminate mid-stack and the
// removal below on the normal path is reached in the ordinary case. This hook
// covers the two paths that skip it: an escaping throw from any check, and the
// early process.exit(1) in the extraction guard immediately below - both of
// which would otherwise strand the tree. Deliberately NOT the shared registry
// in test-visual-utils.js: that seam exists for the two ways an ELECTRON suite
// can terminate without reaching a removal - app.exit() unwinds nothing, so no
// finally runs, and (measured, correcting an earlier note in this repo that
// claimed otherwise) it does not reliably run process.on("exit") either, since
// whether the exit hook fires depends on whether app.exit() is reached while
// still inside the ready event's own native dispatch. Neither hazard exists
// here: this suite has no app to exit, so its exit hook always runs, and
// importing an Electron harness module into a plain-node suite would buy
// nothing.
process.on("exit", () => {
  try {
    fs.rmSync(root, { recursive: true, force: true });
  } catch (_) {
    /* best effort; a later run's mkdtemp is unaffected either way */
  }
});
const devStart = profileSrc.indexOf("const DEV_PROFILE_SUFFIX");
const devEnd = profileSrc.indexOf("function applyDevProfile", devStart);
if (devStart === -1 || devEnd === -1) {
  console.error("FAIL could not extract devProfileDecision from profile-startup.js");
  process.exit(1);
}
// eslint-disable-next-line no-new-func
const decide = new Function(
  "path",
  "require",
  profileSrc.slice(devStart, devEnd) + "\nreturn devProfileDecision;"
)(path, requireProfileMetadata);

function requireProfileMetadata(name) {
  if (name !== "../package.json") throw new Error("Unexpected profile import: " + name);
  return {};
}

function fakeApp(o) {
  return {
    isPackaged: !!o.isPackaged,
    getName: () => o.name,
    getPath: (k) => (k === "appData" ? o.appData : o.userData),
  };
}
const APPDATA = path.join(root, "roaming");
const devDecision = decide(
  fakeApp({ name: "Folia", appData: APPDATA, userData: path.join(APPDATA, "Folia") })
);

check(
  "a development run is redirected to a profile of its own",
  devDecision.reason === "dev" &&
    path.resolve(devDecision.target) === path.resolve(path.join(APPDATA, "Markaloo-dev")),
  JSON.stringify(devDecision)
);
check(
  "the development profile is a SIBLING of the standard one, not inside it",
  path.dirname(path.resolve(devDecision.target)) === path.resolve(APPDATA) &&
    path.resolve(devDecision.target) !== path.resolve(path.join(APPDATA, "Folia")),
  JSON.stringify(devDecision)
);
const renamedDecision = decide(
  fakeApp({ name: "Markaloo", appData: APPDATA, userData: path.join(APPDATA, "Markaloo") })
);
check(
  "the renamed development build selects the Markaloo development profile",
  renamedDecision.reason === "dev" &&
    path.resolve(renamedDecision.target) === path.resolve(path.join(APPDATA, "Markaloo-dev")),
  JSON.stringify(renamedDecision)
);
check(
  "an old default application name selects Markaloo, not Folia",
  decide(
    fakeApp({
      isPackaged: true,
      name: "Folia",
      appData: APPDATA,
      userData: path.join(APPDATA, "Folia"),
    })
  ).target === path.join(APPDATA, "Markaloo"),
  JSON.stringify(
    decide(
      fakeApp({
        isPackaged: true,
        name: "Folia",
        appData: APPDATA,
        userData: path.join(APPDATA, "Folia"),
      })
    )
  )
);
const packagedRename = decide(
  fakeApp({
    isPackaged: true,
    name: "Markaloo",
    appData: APPDATA,
    userData: path.join(APPDATA, "Markaloo"),
  }),
);
check(
  "a packaged Markaloo build keeps its own default profile",
  packagedRename.reason === "existing-profile" && packagedRename.target === null,
  JSON.stringify(packagedRename),
);
const packagedRelocation = decide(
  fakeApp({
    isPackaged: true,
    name: "Markaloo",
    appData: APPDATA,
    userData: path.join(root, "private-profile"),
  }),
);
check(
  "a renamed packaged build preserves an explicitly relocated profile",
  packagedRelocation.target === null &&
    packagedRelocation.reason === "already-relocated",
  JSON.stringify(packagedRelocation),
);
// The one that protects the harness: every windowed suite relocates userData
// before main.js loads, and clobbering that would put them all back in one
// shared profile - silently, since nothing downstream checks whose profile it
// got. Deliberately not a COUNT: a hand-maintained number is exactly the thing
// that goes stale, and a stale one reads as precision it no longer has.
const relocated = decide(
  fakeApp({
    name: "Folia",
    appData: APPDATA,
    userData: path.join(os.tmpdir(), "markaloo-test-userdata", "some-suite"),
  })
);
check(
  "an already-relocated profile is left exactly where it was",
  relocated.target === null && relocated.reason === "already-relocated",
  JSON.stringify(relocated)
);
// Cheap on Windows, load-bearing on Linux: the comparison is path.resolve on
// both sides and deliberately NOT lowercased. Lowercasing would report two
// genuinely different directories as the same one on a case-sensitive
// filesystem, and the failure direction matters - "same" means "nothing has
// relocated this", which is the branch that overwrites.
const caseDecision = decide(
  fakeApp({ name: "Folia", appData: APPDATA, userData: path.join(APPDATA, "FOLIA") })
);
check(
  "a userData path differing only in case is treated as a relocation, not as the default",
  caseDecision.target === null && caseDecision.reason === "already-relocated",
  JSON.stringify(caseDecision)
);

const applySource = profileSrc.slice(
  devStart,
  profileSrc.indexOf("\n// ENTRY STARTUP", devEnd),
);
check(
  "the profile application function is included in the live-code probe",
  applySource.includes("function applyDevProfile(app)") &&
    applySource.includes("app.setPath(\"userData\", decision.target)"),
);
function applyPackagedProfile(setPath) {
  const packaged = fakeApp({
    isPackaged: true,
    name: "Folia",
    appData: APPDATA,
    userData: path.join(APPDATA, "Folia"),
  });
  let userData = packaged.getPath("userData");
  packaged.getPath = key => key === "appData" ? APPDATA : userData;
  packaged.setPath = (key, value) => {
    if (!fs.existsSync(value)) {
      throw new Error("Electron requires an existing userData directory");
    }
    setPath(key, value);
    userData = value;
  };
  const apply = new Function(
    "app",
    "path",
    "fs",
    "console",
    "require",
    `${applySource}\nreturn () => applyDevProfile(app);`,
  )(packaged, path, fs, console, requireProfileMetadata);
  return { apply, packaged };
}
const firstProfile = path.join(APPDATA, "Markaloo");
check(
  "the first-time install fixture has no Markaloo profile",
  !fs.existsSync(firstProfile),
);
const applied = applyPackagedProfile(() => {});
let appliedDecision;
try {
  appliedDecision = applied.apply();
} catch (error) {
  appliedDecision = { reason: error.message };
}
check(
  "the packaged rebrand selects Markaloo before startup",
  appliedDecision.reason === "packaged" &&
    path.resolve(applied.packaged.getPath("userData")) ===
      path.resolve(path.join(APPDATA, "Markaloo")),
);
check(
  "a redirected first-time install creates Markaloo before Electron sets its path",
  fs.existsSync(firstProfile) &&
    appliedDecision.reason === "packaged" && !fs.existsSync(path.join(APPDATA, "Folia")),
);
const marker = path.join(firstProfile, "settings-marker");
if (fs.existsSync(firstProfile)) fs.writeFileSync(marker, "saved");
const upgraded = applyPackagedProfile(() => {});
let upgradePreserved = false;
let upgradeError;
try {
  upgradePreserved =
    upgraded.apply().reason === "packaged" &&
    fs.existsSync(marker) &&
    fs.readFileSync(marker, "utf8") === "saved";
} catch (error) {
  upgradeError = error;
}
check(
  "an upgrade keeps existing profile data",
  upgradePreserved,
  upgradeError && upgradeError.message,
);
const rejected = applyPackagedProfile(() => {});
rejected.packaged.setPath = () => {};
check(
  "a packaged rebrand refuses an ignored profile redirect instead of losing tabs",
  (() => {
    try {
      rejected.apply();
      return false;
    } catch (error) {
      return error.message === "Cannot select the existing application profile";
    }
  })(),
);

// root is removed by the process.on("exit") hook registered beside its mkdtemp.

function checkDevToolsOptIn() {
  const definitions = [...src.matchAll(/^function devToolsAllowed\(\) \{[\s\S]*?^\}/gm)];
  check("the shipped DevTools opt-in function was located uniquely", definitions.length === 1);
  if (definitions.length !== 1) return;
  for (const packaged of [true, false]) {
    for (const value of [undefined, "0", "1", "true", "01", " 1 "]) {
      const allowed = vm.runInNewContext(
        definitions[0][0] + "\ndevToolsAllowed();",
        {
          app: { isPackaged: packaged },
          process: { env: value === undefined ? {} : { Markaloo_devtools: value } },
        },
      );
      check(
        `DevTools opt-in (${packaged ? "packaged" : "development"}, ${value === undefined ? "missing" : JSON.stringify(value)}) uses the exact Markaloo_devtools switch`,
        allowed === (!packaged || value === "1"),
      );
    }
  }
}
checkDevToolsOptIn();

async function checkDiagnosticLogging() {
  const starts = [...src.matchAll(/^\/\/ LOGGING\r?$/gm)];
  const ends = [...src.matchAll(/^\/\/ APPLICATION STATE\r?$/gm)];
  const located =
    starts.length === 1 &&
    ends.length === 1 &&
    ends[0].index > starts[0].index;
  check("the diagnostic logging block was located uniquely", located);
  if (!located) return;
  const code = src.slice(starts[0].index, ends[0].index);
  check(
    "the extracted diagnostic logger includes real startup calls",
    code.includes('log("=== Application started ===");') &&
      code.includes('log("User data path:", app.getPath("userData"));'),
  );

  function load(label, packaged, value, existing = false, failOpen = false) {
    const profile = path.join(root, label);
    fs.mkdirSync(profile);
    const file = path.join(profile, "debug.log");
    if (existing) fs.writeFileSync(file, "retained private diagnostic\n");
    if (failOpen) fs.mkdirSync(file);
    const before = existing
      ? { bytes: fs.readFileSync(file), stat: fs.statSync(file) }
      : null;
    const observed = { opens: 0, messages: [], errors: [], nativeErrors: [] };
    const env = value === undefined ? {} : { MARKALOO_DIAGNOSTIC_LOG: value };
    const runtime = vm.runInNewContext(
      code + "\n({ log, logStream });",
      {
        app: { isPackaged: packaged, getPath: () => profile },
        path, errorMonitor,
        process: {
          env,
          stdout: new EventEmitter(),
          stderr: new EventEmitter(),
        },
        fs: {
          createWriteStream(...args) {
            observed.opens++;
            const stream = fs.createWriteStream(...args);
            stream.on("error", (err) => observed.nativeErrors.push(err));
            return stream;
          },
        },
        console: {
          log: (...args) => observed.messages.push(args),
          error: (...args) => observed.errors.push(args),
        },
      },
    );
    return { ...runtime, profile, file, before, observed, packaged };
  }

  function closed(stream) {
    if (!stream || stream.closed) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("diagnostic test stream did not close within 5 seconds")),
        5000,
      );
      stream.once("close", () => {
        clearTimeout(timeout);
        resolve();
      });
    });
  }

  function skipsFormatting(runtime) {
    let serializations = 0;
    let error = null;
    try {
      runtime.log({
        toJSON() {
          serializations++;
          throw new Error("disabled file serialization must be unreachable");
        },
      });
    } catch (err) {
      error = err;
    }
    return { passed: serializations === 0 && error === null, error };
  }

  const disabled = [
    ["packaged-unset-fresh", true, undefined, false],
    ["development-unset-fresh", false, undefined, false],
    ["packaged-zero-fresh", true, "0", false],
    ["packaged-unrecognized-fresh", true, "true", false],
    ["packaged-leading-zero-fresh", true, "01", false],
    ["packaged-whitespace-fresh", true, " 1 ", false],
    ["packaged-unset-existing", true, undefined, true],
    ["development-unset-existing", false, undefined, true],
  ];
  for (const [label, packaged, value, existing] of disabled) {
    const runtime = load(label, packaged, value, existing);
    const skipped = skipsFormatting(runtime);
    const close = closed(runtime.logStream);
    if (runtime.logStream) runtime.logStream.end();
    await close;
    check(
      `disabled diagnostic logging (${label}) opens no sink`,
      runtime.observed.opens === 0,
    );
    const after = existing ? fs.statSync(runtime.file) : null;
    check(
      `disabled diagnostic logging (${label}) leaves its log state unchanged`,
      existing
        ? fs.readFileSync(runtime.file).equals(runtime.before.bytes) &&
            after.dev === runtime.before.stat.dev &&
            after.ino === runtime.before.stat.ino &&
            after.size === runtime.before.stat.size &&
            after.mtimeMs === runtime.before.stat.mtimeMs
        : !fs.existsSync(runtime.file),
    );
    check(
      `disabled diagnostic logging (${label}) skips file serialization`,
      skipped.passed,
      skipped.error && skipped.error.message,
    );
    check(
      `diagnostic logging (${label}) preserves development-only console output`,
      packaged
        ? runtime.observed.messages.length === 0
        : runtime.observed.messages.some((args) => args[0] === "=== Application started ==="),
    );
  }

  for (const packaged of [true, false]) {
    for (const existing of [false, true]) {
      const mode = `${packaged ? "packaged" : "development"}-${existing ? "existing" : "fresh"}`;
      const runtime = load(`${mode}-enabled`, packaged, "1", existing);
      runtime.log("controlled diagnostic marker");
      const close = closed(runtime.logStream);
      if (runtime.logStream) runtime.logStream.end();
      await close;
      check(
        `exact diagnostic opt-in (${mode}) opens one native sink`,
        runtime.observed.opens === 1 && runtime.logStream && runtime.logStream.closed,
      );
      const body = fs.existsSync(runtime.file) ? fs.readFileSync(runtime.file, "utf8") : null;
      check(
        `exact diagnostic opt-in (${mode}) retains startup and controlled output`,
        body !== null &&
          (!existing || body.startsWith("retained private diagnostic\n")) &&
          body.includes("=== Application started ===") &&
          body.includes("controlled diagnostic marker"),
      );
    }
  }

  const failed = load("enabled-open-failure", true, "1", false, true);
  check(
    "the diagnostic open-failure fixture is a real directory",
    fs.statSync(failed.file).isDirectory(),
  );
  await closed(failed.logStream);
  check(
    "the diagnostic error sentinel saw a real native open failure",
    failed.observed.opens === 1 &&
      failed.observed.nativeErrors.length === 1 &&
      failed.logStream &&
      failed.logStream.closed &&
      failed.logStream.destroyed,
  );
  check(
    "diagnostic file failures are explicitly reported to the console",
    failed.observed.errors.some(
      (args) =>
        args[0] === "Diagnostic file logging failed:" &&
        args[1] === failed.observed.nativeErrors[0],
    ),
  );
  const skipped = skipsFormatting(failed);
  check(
    "a failed diagnostic sink skips subsequent file serialization",
    skipped.passed,
    skipped.error && skipped.error.message,
  );
}

function checkTestIsolationOwnership() {
  const helper = path.join(__dirname, "test-userdata-isolation.js");
  const helperSource = fs.readFileSync(helper, "utf8");
  const suite = "test-isolation-probe";
  function run(privateTemp, creationFailurePath = null) {
    const operations = { rmSync: [], mkdirSync: [], readdirSync: [] };
    const diagnostics = [];
    const exitSignal = new Error("controlled isolation exit");
    let exitCode = null, userData = path.join(privateTemp, "fake-installed");
    const facade = Object.create(fs);
    for (const method of Object.keys(operations)) {
      facade[method] = (target, ...args) => {
        operations[method].push(path.resolve(target));
        return fs[method](target, ...args);
      };
    }
    facade.writeSync = (fd, value, ...args) => {
      if (fd !== 2) return fs.writeSync(fd, value, ...args);
      diagnostics.push(String(value));
      return Buffer.byteLength(value);
    };
    const module = { exports: {} };
    let refused = false, creationError = null;
    try {
      const context = {
        require(name) {
          if (name === "fs") return facade;
          if (name === "os") return { tmpdir: () => privateTemp };
          if (name === "electron") return { app: {
            isReady: () => false,
            getPath: () => userData,
            setPath: (_name, value) => { userData = value; },
          } };
          return require(name);
        },
        process: {
          argv: ["node", suite + ".js"], platform: process.platform,
          exit(code) { exitCode = code; throw exitSignal; },
        },
        module, console, __dirname, __filename: helper,
      };
      context.global = context;
      vm.runInNewContext(helperSource, context, { filename: helper });
    } catch (error) {
      if (error === exitSignal) {
        refused = true;
      } else if (creationFailurePath && error.code === "ENOTDIR" &&
          error.syscall === "mkdir" && typeof error.path === "string" &&
          path.resolve(error.path) === creationFailurePath &&
          operations.mkdirSync.includes(creationFailurePath)) {
        // A missing guard can reach mkdir; this owned-fixture error must fail
        // the refusal assertion instead of preventing the suite's verdict.
        creationError = error.message;
      } else {
        throw error;
      }
    }
    return { refused, exitCode, operations, diagnostics, creationError,
      exported: module.exports, userData };
  }

  const ordinary = path.join(root, "isolation-ordinary");
  const ordinaryProfile = path.join(ordinary, "markaloo-test-userdata", suite);
  fs.mkdirSync(ordinaryProfile, { recursive: true });
  const stale = path.join(ordinaryProfile, "stale.txt");
  fs.writeFileSync(stale, "stale test state");
  check("the profile ownership control starts with a real stale suite profile",
    fs.statSync(stale).isFile() && fs.readFileSync(stale, "utf8") === "stale test state");
  const expectedProfile = fs.realpathSync.native(ordinaryProfile);
  const clean = run(ordinary);
  check("an owned ordinary test profile is wiped and relocated normally",
    !clean.refused && clean.operations.rmSync.length === 1 &&
      clean.operations.rmSync[0] === expectedProfile && !fs.existsSync(stale) &&
      clean.exported.POST_WIPE_ENTRIES === 0 &&
      fs.realpathSync.native(clean.userData) === expectedProfile);

  const aliasTarget = path.join(root, "isolation-temp-target");
  const aliasProfile = path.join(aliasTarget, "markaloo-test-userdata", suite);
  fs.mkdirSync(aliasProfile, { recursive: true });
  const aliasStale = path.join(aliasProfile, "stale.txt");
  fs.writeFileSync(aliasStale, "stale alias state");
  const tempAlias = path.join(root, "isolation-temp-alias");
  fs.symlinkSync(aliasTarget, tempAlias, "junction");
  const expectedAliasProfile = fs.realpathSync.native(aliasProfile);
  check("the trusted temp alias control genuinely resolves to its owned directory",
    fs.lstatSync(tempAlias).isSymbolicLink() &&
      fs.realpathSync.native(tempAlias) === fs.realpathSync.native(aliasTarget) &&
      fs.readFileSync(aliasStale, "utf8") === "stale alias state");
  const alias = run(tempAlias);
  check("a trusted temp-directory alias preserves normal profile isolation",
    !alias.refused && alias.operations.rmSync.length === 1 &&
      alias.operations.rmSync[0] === expectedAliasProfile && !fs.existsSync(aliasStale) &&
      alias.exported.POST_WIPE_ENTRIES === 0 &&
      fs.realpathSync.native(alias.userData) === expectedAliasProfile);

  for (const kind of ["parent", "suite"]) {
    const privateTemp = path.join(root, "isolation-" + kind);
    const parent = path.join(privateTemp, "markaloo-test-userdata");
    const profile = path.join(parent, suite);
    const outside = path.join(root, "isolation-" + kind + "-outside");
    const outsideProfile = kind === "parent" ? path.join(outside, suite) : outside;
    fs.mkdirSync(outsideProfile, { recursive: true });
    fs.mkdirSync(kind === "parent" ? privateTemp : parent, { recursive: true });
    const witness = path.join(outsideProfile, "must-survive.txt");
    fs.writeFileSync(witness, "owned redirect witness");
    const redirect = kind === "parent" ? parent : profile;
    fs.symlinkSync(outside, redirect, "junction");
    check("the " + kind + " redirect control genuinely points outside the intended suite root",
      fs.lstatSync(redirect).isSymbolicLink() &&
        fs.realpathSync.native(redirect) === fs.realpathSync.native(outside));
    const result = run(privateTemp);
    check("a redirected " + kind + " is refused before any profile wipe",
      result.refused && result.exitCode === 1 && result.diagnostics.length > 0 &&
        Object.values(result.operations).every((calls) => calls.length === 0) &&
        fs.existsSync(witness) &&
        fs.readFileSync(witness, "utf8") === "owned redirect witness" &&
        fs.lstatSync(redirect).isSymbolicLink(),
      JSON.stringify({ refused: result.refused, exitCode: result.exitCode,
        operations: result.operations, diagnostics: result.diagnostics.length }));
  }

  for (const kind of ["parent", "suite"]) {
    const privateTemp = path.join(root, "isolation-file-" + kind);
    const parent = path.join(privateTemp, "markaloo-test-userdata");
    fs.mkdirSync(kind === "parent" ? privateTemp : parent, { recursive: true });
    const obstruction = kind === "parent" ? parent : path.join(parent, suite);
    fs.writeFileSync(obstruction, "owned non-directory witness");
    check("the " + kind + " non-directory control is a real file at the profile boundary",
      fs.lstatSync(obstruction).isFile() &&
        fs.readFileSync(obstruction, "utf8") === "owned non-directory witness");
    const result = run(privateTemp, kind === "parent"
      ? path.join(fs.realpathSync.native(privateTemp), "markaloo-test-userdata", suite)
      : null);
    check("a non-directory " + kind + " is refused before profile removal, creation or enumeration",
      result.refused && result.exitCode === 1 && result.diagnostics.length > 0 &&
        Object.values(result.operations).every((calls) => calls.length === 0) &&
        fs.existsSync(obstruction) && fs.lstatSync(obstruction).isFile() &&
        fs.readFileSync(obstruction, "utf8") === "owned non-directory witness",
      JSON.stringify({ refused: result.refused, exitCode: result.exitCode,
        operations: result.operations, diagnostics: result.diagnostics.length,
        creationError: result.creationError }));
  }
}

checkTestIsolationOwnership();
checkDiagnosticLogging().then(
  () => {
    console.log("\n=== " + pass + "/" + (pass + fail) + " passed ===");
    process.exit(fail ? 1 : 0);
  },
  (err) => {
    console.error("FAIL  diagnostic logging controls could not complete  -> " + err.stack);
    process.exit(1);
  },
);
