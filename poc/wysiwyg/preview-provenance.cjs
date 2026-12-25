const { spawnSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { isDeepStrictEqual, parseArgs } = require("node:util");

const ROOT = path.resolve(__dirname, "..", "..");
const PRODUCT = "Markaloo Visual Preview";
const APP_ID = "io.github.lostinsea.markaloo.visual-preview";
const PACKAGE_NAME = "markaloo-visual-preview";
const OUTPUT = "dist-visual-preview";
const BUILD_RECORD = "preview-build-provenance.json";
const PREVIEW_FILES = [
  "markaloo.mjs", "commands.mjs", "source.mjs", "images.mjs", "contextual.mjs",
  "opaque-guard.mjs", "arrow-geometry.mjs", "presentation-position.mjs", "markaloo.css",
].map(file => `poc/wysiwyg/${file}`);
const FIXTURE = {
  bytes: 526366,
  sha256: "ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300",
};
const FONTS = ["FiraCode-Regular.ttf", "FiraCode-Bold.ttf", "FiraCode-Light.ttf",
  "FiraCode-Medium.ttf", "FiraCode-SemiBold.ttf", "LICENSE-FiraCode.txt"];

const visual = "poc/wysiwyg/markaloo.mjs";
const source = "poc/wysiwyg/source.mjs";
const renderer = "src/renderer.js";
const position = "poc/wysiwyg/presentation-position.mjs";
const REQUIRED_FIXES = [
  ["C06 list-gap receipt", "b0009d3f05176690c9d5132562d8c81e414e7d28", "4b1d3c8d0025e86857e484ad0dfffe465d363432", [visual, source]],
  ["EPIPE file handoff", "04789aeca6656842f037b9500441ba87eb3ff114", "37a1363f47b1cac0b1002c4c34f3a5c9b349e36e", ["src/main.js"]],
  ["Bullet after list exit", "d3a1860407436806e2c4ba00665f5d67ae80f919", "26f98f1e7e59696760e2f7671e497da99e1fea61", [visual]],
  ["Mapped list typing latency", "fbaf1c4a1431a9d12f8a55e80ccb94b828fc6177", "ffc5ad7326983e5ff2782d16aa08d2a0afb582ad", [visual, source, renderer]],
  ["Final-character list Backspace", "8664590c38ce1ddc4384716b79f9decb46c0936a", "99c7623177b3c21e96b0b004699bcf1e75458010", [visual, source]],
  ["Mapped list toggles", "cfa13a02fe920483c091fcb5dcd99b58f5ab8928", "4a0e67ee74a22a86632f4c843f2c1e223e74ad93", [visual, source]],
  ["Advanced position", "b78631c57b6c2df72e524f1eb2cddb74e8837ada", "5c114b5a276839f7b0091a9dd3c8221e53ba7012", [visual, position, renderer, "src/editor-scroll.js", "poc/wysiwyg/markaloo.css"]],
  ["Advanced list-gap roundtrip", "87cb4cfe2288c80dab2f95005e3d5e3b648aed95", "0afe78aacaf3bd7ad4fbce43708417643af63395", [visual, renderer]],
  ["Advanced position without caret", "fbc89709fba204b63aedf28bf14e903d716c9625", "ae6997daa7625c8f367595ec99c47fee66b186ff", [position, renderer]],
].map(([name, commit, tree, files]) => ({ name, commit, tree, files }));

function git(root, args, allowNotFound = false) {
  const result = spawnSync("git", args, {
    cwd: root,
    env: { ...process.env, GIT_NO_REPLACE_OBJECTS: "1" },
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.status === 1 && allowNotFound) return null;
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")}: ${result.error?.message || result.stderr.toString().trim() || result.status}`);
  }
  return result.stdout;
}

function gitText(root, ...args) {
  return git(root, args).toString().trim();
}

function requireFixes(root, revision, fixes) {
  const failures = [];
  for (const { name, commit, tree } of fixes) {
    const label = `${name} (${commit})`;
    const actual = git(root, ["rev-parse", "--verify", "--quiet", `${commit}^{tree}`], true)?.toString().trim();
    if (!actual) failures.push(`required fix ${label}: commit unavailable`);
    else if (actual !== tree) failures.push(`required fix ${label}: tree expected ${tree}, got ${actual}`);
    else if (!git(root, ["merge-base", "--is-ancestor", commit, revision], true)) {
      failures.push(`required fix ${label}: missing from source ${revision}`);
    }
  }
  if (failures.length) throw new Error(failures.join("\n"));
}

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

function sourceManifest(root, revision, { fixes = REQUIRED_FIXES, previewFiles = PREVIEW_FILES, fonts: fontFiles = FONTS } = {}) {
  if (!/^[a-f0-9]{40}$/.test(revision || "")) {
    throw new Error("expected an independently selected, full lowercase Git source revision");
  }
  const head = gitText(root, "rev-parse", "HEAD");
  if (head !== revision) throw new Error(`source revision expected ${revision}, checkout is ${head}`);
  requireFixes(root, revision, fixes);
  const changes = gitText(root, "status", "--porcelain", "--untracked-files=all");
  if (changes) throw new Error(`source checkout must be clean:\n${changes}`);
  const pkg = JSON.parse(git(root, ["show", `${revision}:package.json`]));
  const runtime = pkg.build.files.filter(file => /^(src|assets)\//.test(file));
  if (pkg.build.files.includes("libs/**/*")) {
    const trackedLibs = gitText(root, "ls-tree", "-r", "--name-only", revision, "--", "libs");
    if (trackedLibs) runtime.push(...trackedLibs.split(/\r?\n/));
  }
  const required = [...new Set([pkg.main, ...runtime, ...previewFiles, ...fixes.flatMap(fix => fix.files)])];
  const files = Object.fromEntries(required.sort().map(file => {
    const blob = gitText(root, "rev-parse", "--verify", `${revision}:${file}`);
    return [file, { blob, sha256: sha256(git(root, ["cat-file", "blob", blob])) }];
  }));
  const fonts = Object.fromEntries(fontFiles.map(file => {
    const name = `assets/fonts/${file}`;
    const blob = gitText(root, "rev-parse", "--verify", `${revision}:${name}`);
    return [file, { blob, sha256: sha256(git(root, ["cat-file", "blob", blob])) }];
  }));
  return {
    schema: 1,
    revision,
    tree: gitText(root, "rev-parse", `${revision}^{tree}`),
    version: pkg.version,
    main: pkg.main,
    fixes,
    files,
    fonts,
    fixture: FIXTURE,
  };
}

function checkHash(label, expected, actual) {
  if (actual !== expected) throw new Error(`${label}: SHA-256 expected ${expected}, got ${actual}`);
}

async function hashFile(file) {
  if (!fs.statSync(file).isFile()) throw new Error(`not a file: ${file}`);
  const hash = createHash("sha256");
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}

async function checkFixture(file, expected) {
  const actual = await hashFile(file);
  checkHash(`canonical fixture (${file})`, expected.sha256, actual);
  const bytes = fs.statSync(file).size;
  if (bytes !== expected.bytes) throw new Error(`canonical fixture: expected ${expected.bytes} bytes, got ${bytes}`);
  return { file: path.basename(file), bytes, sha256: actual };
}

function checkAsar(file, expected) {
  const asar = require("@electron/asar");
  asar.uncache(file);
  const extract = name => {
    name = path.normalize(name);
    const stat = asar.statFile(file, name, false);
    if (!Number.isInteger(stat.size) || stat.unpacked) throw new Error("not an embedded file");
    return asar.extractFile(file, name, false);
  };
  const failures = [];
  let metadata;
  try {
    metadata = JSON.parse(extract("package.json"));
  } catch (error) {
    failures.push(`cannot read embedded package.json: ${error.message}`);
  }
  const manifest = metadata?.markalooPreviewProvenance;
  if (!isDeepStrictEqual(manifest, expected)) {
    const revision = typeof manifest?.revision === "string" ? manifest.revision : "<missing>";
    const tree = typeof manifest?.tree === "string" ? manifest.tree : "<missing>";
    failures.push(`embedded source revision/manifest expected ${expected.revision} (tree ${expected.tree}), got ${revision} (tree ${tree})`);
    for (const fix of expected.fixes) {
      if (!Array.isArray(manifest?.fixes) || !manifest.fixes.some(entry => isDeepStrictEqual(entry, fix))) {
        failures.push(`required fix missing from embedded manifest: ${fix.name} (${fix.commit}, tree ${fix.tree})`);
      }
    }
  }
  if (metadata?.name !== PACKAGE_NAME || metadata.productName !== PRODUCT ||
      metadata.markalooVisualPreviewAppId !== APP_ID ||
      metadata.version !== expected.version || metadata.main !== expected.main) {
    failures.push(`expected ${PRODUCT} (${PACKAGE_NAME} ${expected.version}, ${APP_ID}) with entry ${expected.main}`);
  }
  for (const [name, witness] of Object.entries(expected.files)) {
    const fixes = expected.fixes.filter(fix => fix.files.includes(name))
      .map(fix => `${fix.name} (${fix.commit})`).join(", ");
    try {
      const bytes = extract(name);
      const exact = sha256(bytes);
      // Check the Git bytes, allowing only CRLF checkout conversion.
      const text = /\.(?:c?js|mjs|css|html)$/.test(name);
      if (exact !== witness.sha256 && (!text ||
          sha256(Buffer.from(bytes.toString("latin1").replace(/\r\n/g, "\n"), "latin1")) !== witness.sha256)) {
        throw new Error(`stale SHA-256: expected Git bytes ${witness.sha256} (blob ${witness.blob}), got ${exact}`);
      }
    } catch (error) {
      failures.push(`${name}${fixes ? ` [${fixes}]` : ""}: ${error.message}`);
    }
  }
  for (const [name, witness] of Object.entries(expected.fonts || {})) {
    try {
      const bytes = extract(`fonts/${name}`);
      if (sha256(bytes) !== witness.sha256) throw new Error(`stale SHA-256: expected ${witness.sha256}, got ${sha256(bytes)}`);
    } catch (error) {
      failures.push(`fonts/${name}: ${error.message}`);
    }
  }
  if (failures.length) throw new Error(`ASAR ${file}:\n${failures.join("\n")}`);
}

function installerName(version) {
  return `${PRODUCT.replaceAll(" ", "-")}-Setup-${version}.exe`;
}

function artifactPaths(directory, expected) {
  const unpacked = path.join(directory, "win-unpacked");
  return {
    installer: path.join(directory, installerName(expected.version)),
    asar: path.join(unpacked, "resources", "app.asar"),
    exe: path.join(unpacked, `${PRODUCT}.exe`),
  };
}

function directPaths(files, stage) {
  return Object.fromEntries(Object.entries(files).map(([kind, file]) => {
    let resolved;
    try {
      resolved = fs.realpathSync.native(file);
    } catch (error) {
      throw new Error(`${stage} ${kind}: ${error.message}`, { cause: error });
    }
    if (path.relative(file, resolved) !== "") {
      throw new Error(`${stage} ${kind}: ${file} resolves to ${resolved}; expected a direct file path`);
    }
    return [kind, resolved];
  }));
}

function writeJson(file, record) {
  fs.writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`, { flag: "wx" });
}

async function hashArtifacts(files) {
  return Object.fromEntries(await Promise.all(Object.entries(files).map(async ([name, file]) => [
    name, { file: path.basename(file), sha256: await hashFile(file) },
  ])));
}

async function recordBuild(directory, completed, expected, fixturePath) {
  const paths = artifactPaths(fs.realpathSync.native(directory), expected);
  const installer = path.basename(paths.installer).toLowerCase();
  const reported = completed.some(file =>
    path.basename(file).toLowerCase() === installer &&
    path.relative(paths.installer, fs.realpathSync.native(file)) === "");
  if (!reported) {
    throw new Error(`NSIS did not report the expected completed installer: ${paths.installer}`);
  }
  const files = directPaths(paths, "packaged");
  checkAsar(files.asar, expected);
  await checkFixture(fixturePath, expected.fixture);
  writeJson(path.join(directory, BUILD_RECORD), {
    stage: "built-not-install-verified",
    source: expected,
    package: await hashArtifacts(files),
  });
}

function isWithin(directory, candidate) {
  const relative = path.relative(directory, candidate);
  return !relative || (!path.isAbsolute(relative) && relative.split(path.sep)[0] !== "..");
}

async function verifyPackage({ directory, installedDir, fixturePath }, expected) {
  const packageRoot = fs.realpathSync.native(directory);
  const installRoot = fs.realpathSync.native(installedDir);
  if (isWithin(packageRoot, installRoot) || isWithin(installRoot, packageRoot)) {
    throw new Error("installed directory must be separate from the preview build output");
  }
  const files = directPaths(artifactPaths(packageRoot, expected), "packaged");
  const installed = directPaths({
    asar: path.join(installRoot, "resources", "app.asar"),
    exe: path.join(installRoot, `${PRODUCT}.exe`),
  }, "installed");
  for (const [kind, file] of Object.entries(installed)) {
    if (fs.statSync(file).nlink !== 1) {
      throw new Error(`installed ${kind}: ${file} must be a separate file with exactly one hard link`);
    }
  }
  const packaged = await hashArtifacts(files);
  try {
    checkAsar(files.asar, expected);
  } catch (error) {
    throw new Error(`packaged ASAR SHA-256 ${packaged.asar.sha256}: ${error.message}`);
  }
  const record = JSON.parse(fs.readFileSync(path.join(packageRoot, BUILD_RECORD)));
  if (record?.stage !== "built-not-install-verified" || !isDeepStrictEqual(record.source, expected)) {
    throw new Error(`build receipt does not identify expected source ${expected.revision} / ${expected.tree}`);
  }
  for (const [kind, { file, sha256: actual }] of Object.entries(packaged)) {
    const entry = record.package?.[kind];
    if (entry?.file !== file || !/^[a-f0-9]{64}$/.test(entry.sha256)) {
      throw new Error(`build receipt: missing or invalid ${kind} hash for ${file}`);
    }
    checkHash(`packaged ${kind} (${file})`, entry.sha256, actual);
  }
  const installation = await hashArtifacts(installed);
  try {
    checkAsar(installed.asar, expected);
  } catch (error) {
    throw new Error(`installed ASAR SHA-256 expected ${packaged.asar.sha256}, got ${installation.asar.sha256}: ${error.message}`);
  }
  for (const [kind, { file, sha256: actual }] of Object.entries(installation)) {
    checkHash(`installed ${kind} (${file})`, packaged[kind].sha256, actual);
  }
  return {
    stage: "installed-verified",
    source: expected,
    package: packaged,
    installed: installation,
    fixture: await checkFixture(fixturePath, expected.fixture),
  };
}

async function main() {
  const fields = ["revision", "package-dir", "installed-dir", "fixture", "receipt"];
  const { values } = parseArgs({ options: Object.fromEntries(fields.map(name => [name, { type: "string" }])) });
  for (const field of fields) if (!values[field]) throw new Error(`--${field} is required`);
  const directory = fs.realpathSync.native(values["package-dir"]);
  const installedDir = fs.realpathSync.native(values["installed-dir"]);
  const requestedReceipt = path.resolve(values.receipt);
  const receiptParent = fs.realpathSync.native(path.dirname(requestedReceipt));
  if ([fs.realpathSync.native(ROOT), directory, installedDir].some(dir => isWithin(dir, receiptParent))) {
    throw new Error("receipt must be outside the source checkout, build output and installation");
  }
  const receiptPath = path.join(receiptParent, path.basename(requestedReceipt));
  const expected = sourceManifest(ROOT, values.revision);
  const receipt = await verifyPackage({
    directory,
    installedDir,
    fixturePath: path.resolve(values.fixture),
  }, expected);
  writeJson(receiptPath, receipt);
  console.log(`Preview provenance verified for ${expected.revision}: ${receiptPath}`);
}

if (require.main === module) {
  main().catch(error => {
    console.error(`PREVIEW PROVENANCE FAILED: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = {
  ROOT, PRODUCT, APP_ID, PACKAGE_NAME, OUTPUT, PREVIEW_FILES,
  checkFixture, sourceManifest, recordBuild, verifyPackage,
};
