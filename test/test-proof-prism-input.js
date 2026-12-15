"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { after, test } = require("node:test");

const root = path.resolve(__dirname, "..");
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "markaloo-proof-prism-"));
after(() => fs.rmSync(fixture, { recursive: true }));
const checkout = path.join(fixture, "checkout");
const runner = path.join("scripts", "prove-table-fixes.js");
const bundle = path.join("libs", "prismjs", "prism-bundle.js");
// The runner's inventory self-check reads these suites but never executes them.
const suites = fs.readdirSync(path.join(root, "test"))
  .filter(name => /^test-.*\.js$/.test(name)).map(name => path.join("test", name));
for (const file of [runner, bundle, "package.json", path.join("src", "main.js"),
  path.join("test", "fixtures", "table-code-literals.js"), ...suites]) {
  const target = path.join(checkout, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(root, file), target);
}

const external = path.join(fixture, "external dependencies", "prismjs");
const local = path.join(checkout, "node_modules", "prismjs");
fs.mkdirSync(path.join(external, "components"), { recursive: true });
const lock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8"));
const metadata = { name: "prismjs", version: lock.packages["node_modules/prismjs"].version };
fs.writeFileSync(path.join(external, "package.json"), JSON.stringify(metadata));
// The pinned release's standalone minified components match the recorded
// suffix bodies exactly, so the fixture needs neither npm nor a network fetch.
const suffix = fs.readFileSync(path.join(checkout, bundle), "utf8")
  .replace(/\r\n/g, "\n").split("/* Begin Markaloo official Prism components */")[1];
assert.ok(suffix, "fixture needs the tracked Prism component suffix");
const components = [...suffix.matchAll(
  /^\/\* (prism-[a-z-]+\.min\.js) \*\/\n(.*?)(?=\n\/\* (?:prism-|End Markaloo))/gms,
)];
const syntaxIds = Array.from({ length: 13 }, (_, index) => `R${1066 + index}`);
assert.equal(components.length, syntaxIds.length, "fixture needs every component body");
for (const [, file, body] of components) {
  fs.writeFileSync(path.join(external, "components", file), body);
}

function run(configured, ids = ["R1815", "R1821"]) {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    const name = process.platform === "win32" ? key.toUpperCase() : key;
    if (name === "MARKALOO_PROOF_PRISM_ROOT" || name === "NODE_PATH") delete env[key];
  }
  env.NODE_PATH = path.dirname(external);
  if (configured !== undefined) env.MARKALOO_PROOF_PRISM_ROOT = configured;
  const result = spawnSync(process.execPath, [runner, "--anchors", ...ids], {
    cwd: checkout, env, encoding: "utf8", timeout: 15_000,
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return result;
}

function provedAnchors(result, ids) {
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.deepEqual([...result.stdout.matchAll(/^(R\d+)  anchor OK /gm)].map(([, id]) => id), ids);
}

function refused(result, diagnostic) {
  assert.notEqual(result.status, 0, result.stdout);
  assert.ok(result.stderr.includes(diagnostic), result.stderr);
  assert.doesNotMatch(result.stdout, /anchor OK|ALL ANCHORS RESOLVE/);
}

function variant(name) {
  const target = path.join(fixture, name);
  fs.cpSync(external, target, { recursive: true });
  return target;
}

test("the official runner accepts an external package and resolves every Prism anchor", () => {
  provedAnchors(run(external, ["R1815", "R1821", ...syntaxIds]), ["R1815", "R1821", ...syntaxIds]);
  refused(run(undefined), path.join(local, "package.json"));
});

test("an explicit missing, blank or relative root never falls back to a verified local package", (t) => {
  fs.cpSync(external, local, { recursive: true });
  t.after(() => fs.rmSync(local, { recursive: true }));
  provedAnchors(run(undefined), ["R1815", "R1821"]);
  const missing = path.join(fixture, "absent");
  refused(run(missing), path.join(missing, "package.json"));
  const diagnostic = "MARKALOO_PROOF_PRISM_ROOT must name a fully qualified Prism package directory";
  refused(run(" "), diagnostic);
  refused(run(path.relative(checkout, external)), diagnostic);
  if (process.platform === "win32") refused(run(external.slice(path.parse(external).root.length - 1)), diagnostic);
});

test("the runner does not normalize a missing path segment away to reach a valid package", () => {
  const ambiguous = [path.dirname(external), "missing", "..", path.basename(external)].join(path.sep);
  assert.equal(path.resolve(ambiguous), external, "lexical normalization would find the verified package");
  refused(run(ambiguous), "MARKALOO_PROOF_PRISM_ROOT must not contain parent (..) segments");
});

test("an incomplete explicit root cannot run even non-Prism records", () => {
  const incomplete = variant("incomplete");
  const missing = path.join(incomplete, "components", "prism-markdown.min.js");
  fs.unlinkSync(missing);
  refused(run(incomplete), missing);
});

test("a package identity mismatch is rejected with all authentic component files present", () => {
  const wrong = variant("wrong-version");
  fs.writeFileSync(path.join(wrong, "package.json"), JSON.stringify({ ...metadata, version: "0.0.0" }));
  refused(run(wrong), `expected prismjs ${metadata.version} at ${wrong}`);
});

test("byte drift is rejected even when anchor normalization would hide it", () => {
  const tampered = variant("tampered");
  const file = path.join(tampered, "components", "prism-rust.min.js");
  fs.appendFileSync(file, "\n");
  refused(run(tampered), `SHA-256 mismatch at ${file}`);
});
