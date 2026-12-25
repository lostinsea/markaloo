const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { createPackage } = require("@electron/asar");
const {
  PRODUCT, APP_ID, PACKAGE_NAME, sourceManifest, recordBuild, verifyPackage,
} = require("../poc/wysiwyg/preview-provenance.cjs");

const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const fixName = "Mapped list toggles";
const witness = "poc/wysiwyg/change.mjs";
const main = "entry.js";
const before = "stale source\n";
const after = "fixed source\n";

function scratch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "markaloo-preview-provenance-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function localSource(dir) {
  fs.mkdirSync(dir);
  const git = (...args) => execFileSync("git", args, { cwd: dir, stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
  git("init", "--quiet");
  git("config", "core.autocrlf", "false");
  git("config", "user.name", "Preview provenance test");
  git("config", "user.email", "preview@example.invalid");
  git("config", "commit.gpgsign", "false");
  fs.mkdirSync(path.dirname(path.join(dir, witness)), { recursive: true });
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({
    version: "1.0.0", main, build: { files: [] },
  }));
  fs.writeFileSync(path.join(dir, main), "correct entry\n");
  fs.writeFileSync(path.join(dir, witness), before);
  git("add", "package.json", main, witness);
  git("commit", "--quiet", "-m", "stale");
  const stale = git("rev-parse", "HEAD");
  fs.writeFileSync(path.join(dir, witness), after);
  git("add", witness);
  git("commit", "--quiet", "-m", "fix");
  return {
    git, stale,
    fix: {
      name: fixName, commit: git("rev-parse", "HEAD"), tree: git("rev-parse", "HEAD^{tree}"), files: [witness],
    },
  };
}

test("a clean older Git commit names the missing required fix", t => {
  const dir = path.join(scratch(t), "git");
  const { git, stale, fix } = localSource(dir);
  git("checkout", "--quiet", "--detach", stale);
  assert.throws(() => sourceManifest(dir, stale, { fixes: [fix] }), new RegExp(`${fixName} \\(${fix.commit}\\).*missing from source ${stale}`));
});

test("preview source manifest binds the actual tracked Fira face bytes", t => {
  const dir = path.join(scratch(t), "git");
  const { git, fix } = localSource(dir);
  const face = "FiraCode-Regular.ttf", file = `assets/fonts/${face}`, bytes = Buffer.from("tracked Fira face");
  fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  fs.writeFileSync(path.join(dir, file), bytes);
  git("add", file);
  git("commit", "--quiet", "-m", "font");
  const revision = git("rev-parse", "HEAD");
  const manifest = sourceManifest(dir, revision, { fixes: [fix], previewFiles: [], fonts: [face] });
  assert.deepEqual(manifest.fonts[face], { blob: git("rev-parse", `HEAD:${file}`), sha256: sha256(bytes) });
});

test("the default Preview policy requires the fixes missing from the stale ASAR and the BA45 fixture", t => {
  const dir = path.join(scratch(t), "git");
  const { fix } = localSource(dir);
  assert.throws(() => sourceManifest(dir, fix.commit), error => {
    for (const id of [
      "b0009d3f05176690c9d5132562d8c81e414e7d28",
      "04789aeca6656842f037b9500441ba87eb3ff114",
      "d3a1860407436806e2c4ba00665f5d67ae80f919",
      "fbaf1c4a1431a9d12f8a55e80ccb94b828fc6177",
      "8664590c38ce1ddc4384716b79f9decb46c0936a",
      "cfa13a02fe920483c091fcb5dcd99b58f5ab8928",
      "b78631c57b6c2df72e524f1eb2cddb74e8837ada",
      "87cb4cfe2288c80dab2f95005e3d5e3b648aed95",
      "fbc89709fba204b63aedf28bf14e903d716c9625",
    ]) {
      assert.match(error.message, new RegExp(`${id}\\): commit unavailable`));
    }
    return true;
  });
  assert.deepEqual(sourceManifest(dir, fix.commit, { fixes: [fix], previewFiles: [], fonts: [] }).fixture, {
    bytes: 526366, sha256: "ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300",
  });
});

async function setup(t) {
  const dir = scratch(t);
  const checkout = path.join(dir, "git");
  const { stale, fix, git } = localSource(checkout);
  const source = sourceManifest(checkout, fix.commit, { fixes: [fix], previewFiles: [], fonts: [] });
  assert.deepEqual(source.files[witness], {
    blob: git("rev-parse", `HEAD:${witness}`), sha256: sha256(after),
  });
  const fixture = "local synthetic test fixture";
  const expected = { ...source, fixture: { bytes: fixture.length, sha256: sha256(fixture) } };
  const directory = path.join(dir, "package");
  const installedDir = path.join(dir, "installed");
  const fixturePath = path.join(dir, "fixture.md");
  fs.writeFileSync(fixturePath, fixture);
  const unpacked = path.join(directory, "win-unpacked");
  const installer = path.join(directory, "Markaloo-Visual-Preview-Setup-1.0.0.exe");
  const builtAsar = path.join(unpacked, "resources", "app.asar");
  const installedAsar = path.join(installedDir, "resources", "app.asar");
  const installedExe = path.join(installedDir, `${PRODUCT}.exe`);
  const putAsar = async (target, manifest, text, {
    entry = "correct entry\n", other = "", productName = PRODUCT,
  } = {}) => {
    const contents = fs.mkdtempSync(path.join(dir, "asar-"));
    fs.mkdirSync(path.dirname(path.join(contents, witness)), { recursive: true });
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(path.join(contents, witness), text);
    fs.writeFileSync(path.join(contents, main), entry);
    fs.writeFileSync(path.join(contents, "other.js"), other);
    fs.writeFileSync(path.join(contents, "package.json"), JSON.stringify({
      name: PACKAGE_NAME, productName, version: expected.version, main, markalooVisualPreviewAppId: APP_ID,
      markalooPreviewProvenance: manifest,
    }));
    await createPackage(contents, target);
  };
  await putAsar(builtAsar, expected, after.replace("\n", "\r\n"));
  fs.writeFileSync(installer, "installer");
  fs.writeFileSync(path.join(unpacked, `${PRODUCT}.exe`), "executable");
  fs.mkdirSync(path.dirname(installedAsar), { recursive: true });
  fs.copyFileSync(builtAsar, installedAsar);
  fs.writeFileSync(installedExe, "executable");
  return {
    expected, stale, fix, installer, builtAsar, installedAsar, installedExe, putAsar, unpacked, directory,
    record: () => recordBuild(directory, [installer], expected, fixturePath),
    verify: (overrides = {}) => verifyPackage({ directory, installedDir, fixturePath, ...overrides }, expected),
    receipt: path.join(directory, "preview-build-provenance.json"),
    fixturePath,
  };
}

test("matching ASAR, installer, installation, and fixture produce a linked receipt", async t => {
  const s = await setup(t);
  await s.record();
  const receipt = await s.verify();
  assert.equal(receipt.stage, "installed-verified");
  assert.deepEqual(receipt.source, s.expected);
  assert.equal(receipt.package.installer.sha256, sha256("installer"));
  assert.deepEqual(receipt.package.asar, receipt.installed.asar);
  assert.deepEqual(receipt.package.exe, receipt.installed.exe);
  assert.equal(receipt.fixture.sha256, s.expected.fixture.sha256);
  await assert.rejects(s.verify({ installedDir: s.unpacked }), /must be separate/);
});

test("an installed resources junction cannot verify the build ASAR as installed", async t => {
  const s = await setup(t);
  await s.record();
  const installedResources = path.dirname(s.installedAsar);
  fs.unlinkSync(s.installedAsar);
  fs.rmdirSync(installedResources);
  fs.symlinkSync(path.dirname(s.builtAsar), installedResources, process.platform === "win32" ? "junction" : "dir");
  assert.equal(fs.realpathSync.native(s.installedAsar), fs.realpathSync.native(s.builtAsar));
  assert.equal(sha256(fs.readFileSync(s.installedAsar)), sha256(fs.readFileSync(s.builtAsar)));
  await assert.rejects(s.verify(), /installed asar: .*resolves to .*expected a direct file path/);
});

test("a hard link cannot verify the build EXE as installed", async t => {
  const s = await setup(t);
  await s.record();
  const builtExe = path.join(s.unpacked, path.basename(s.installedExe));
  fs.unlinkSync(s.installedExe);
  fs.linkSync(builtExe, s.installedExe);
  assert.notEqual(fs.realpathSync.native(s.installedExe), fs.realpathSync.native(builtExe));
  assert.ok(fs.statSync(s.installedExe).nlink > 1);
  await assert.rejects(s.verify(), /installed exe: .*must be a separate file with exactly one hard link/);
});

test("the builder can report the same installer through an alias of the output root", async t => {
  const s = await setup(t);
  const alias = path.join(path.dirname(s.directory), "package-alias");
  fs.symlinkSync(s.directory, alias, process.platform === "win32" ? "junction" : "dir");
  const reported = path.join(alias, path.basename(s.installer));
  assert.notEqual(reported, s.installer);
  assert.equal(fs.realpathSync.native(reported), fs.realpathSync.native(s.installer));
  await recordBuild(s.directory, [reported], s.expected, s.fixturePath);
  assert.equal((await s.verify()).stage, "installed-verified");
});

test("stale ASAR cannot get a build receipt or be handed off, and names the missing fix and stale witness", async t => {
  const s = await setup(t);
  const staleManifest = { ...s.expected, revision: s.stale, fixes: [] };
  await s.putAsar(s.builtAsar, staleManifest, before);
  const failed = error => {
    assert.match(error.message, new RegExp(`embedded source revision/manifest expected ${s.fix.commit}.*got ${s.stale}`));
    assert.match(error.message, new RegExp(`required fix missing from embedded manifest: ${fixName} \\(${s.fix.commit}`));
    assert.match(error.message, new RegExp(`stale SHA-256: expected Git bytes ${sha256(after)}.*got ${sha256(before)}`));
    return true;
  };
  await assert.rejects(s.record(), failed);
  assert.equal(fs.existsSync(s.receipt), false);
  await assert.rejects(s.verify(), failed);
});

test("stale source cannot pass with the expected manifest pasted onto it", async t => {
  const s = await setup(t);
  await s.putAsar(s.builtAsar, s.expected, before);
  await assert.rejects(s.record(), /poc\/wysiwyg\/change\.mjs \[Mapped list toggles .*stale SHA-256/);
});

test("a stale entry point outside the fix witnesses cannot be stamped as the selected tree", async t => {
  const s = await setup(t);
  await s.putAsar(s.builtAsar, s.expected, after, { entry: "stale entry\n" });
  await assert.rejects(s.record(), /entry\.js: stale SHA-256/);
});

test("the production profile identity is rejected even with the expected manifest", async t => {
  const s = await setup(t);
  await s.putAsar(s.builtAsar, s.expected, after, { productName: "Markaloo" });
  await assert.rejects(s.record(), /expected Markaloo Visual Preview/);
});

test("wrong installer fails against the completed build receipt", async t => {
  const s = await setup(t);
  await s.record();
  fs.writeFileSync(s.installer, "old installer");
  await assert.rejects(s.verify(), new RegExp(`packaged installer .*expected ${sha256("installer")}, got ${sha256("old installer")}`));
});

test("wrong installed EXE or ASAR fails even with the right installer and embedded manifest", async t => {
  const s = await setup(t);
  await s.putAsar(s.installedAsar, s.expected, after, { other: "changed untracked package content" });
  await s.record();
  await assert.rejects(s.verify(), /installed asar .*SHA-256 expected [a-f0-9]{64}, got [a-f0-9]{64}/);
  fs.copyFileSync(s.builtAsar, s.installedAsar);
  fs.writeFileSync(s.installedExe, "old executable");
  await assert.rejects(s.verify(), new RegExp(`installed exe .*expected ${sha256("executable")}, got ${sha256("old executable")}`));
});

test("a wrong handoff fixture fails after the package and installation match", async t => {
  const s = await setup(t);
  await s.record();
  fs.writeFileSync(s.fixturePath, "wrong fixture");
  await assert.rejects(s.verify(), /canonical fixture .*SHA-256 expected/);
});
