const fs = require("node:fs");
const path = require("node:path");
const { build } = require("../../package.json");
const {
  ROOT, PRODUCT: productName, APP_ID: appId, PACKAGE_NAME, OUTPUT, PREVIEW_FILES,
  checkFixture, sourceManifest, recordBuild,
} = require("./preview-provenance.cjs");

const manifest = sourceManifest(ROOT, process.env.MARKALOO_PREVIEW_REVISION);
const fixture = process.env.MARKALOO_PREVIEW_FIXTURE;
if (!fixture || !path.isAbsolute(fixture)) {
  throw new Error("MARKALOO_PREVIEW_FIXTURE must be the absolute path to the canonical fixture");
}
const output = path.join(ROOT, OUTPUT);
// A retry must not relabel an earlier installer or leave an old receipt in play.
fs.mkdirSync(output);

module.exports = {
  ...build,
  productName,
  appId,
  publish: null,
  directories: { ...build.directories, output },
  extraMetadata: {
    name: PACKAGE_NAME, productName, markalooVisualPreviewAppId: appId,
    markalooPreviewProvenance: manifest,
  },
  beforePack: async () => {
    await checkFixture(fixture, manifest.fixture);
    // The checkout's generated fonts/ is gitignored; a private preview must
    // not silently fall back to Segoe when built from a fresh worktree.
    const fonts = path.join(ROOT, "fonts");
    fs.mkdirSync(fonts, { recursive: true });
    for (const file of Object.keys(manifest.fonts)) {
      fs.copyFileSync(path.join(ROOT, "assets", "fonts", file), path.join(fonts, file));
    }
  },
  afterAllArtifactBuild: async ({ artifactPaths }) => {
    await recordBuild(output, artifactPaths, manifest, fixture);
  },
  files: [
    ...build.files,
    "!dist-visual-preview/**/*",
    ...PREVIEW_FILES,
    {
      from: "poc/wysiwyg/node_modules",
      to: "poc/wysiwyg/vendor",
      filter: [
        "marked/lib/marked.esm.js",
        "{orderedmap,prosemirror-commands,prosemirror-model,prosemirror-schema-list,prosemirror-state,prosemirror-transform,prosemirror-view}/dist/index.js",
        "{marked,orderedmap,prosemirror-commands,prosemirror-model,prosemirror-schema-list,prosemirror-state,prosemirror-transform,prosemirror-view}/LICENSE*",
      ],
    },
  ],
  win: { ...build.win, fileAssociations: [] },
  nsis: {
    ...build.nsis,
    include: null,
    artifactName: "Markaloo-Visual-Preview-Setup-${version}.${ext}",
    shortcutName: productName,
    allowElevation: false,
    allowToChangeInstallationDirectory: false,
    selectPerMachineByDefault: false,
  },
};
