const { build } = require("../../package.json");

const productName = "Markaloo Visual Preview";
const appId = "io.github.lostinsea.markaloo.visual-preview";

module.exports = {
  ...build,
  productName,
  appId,
  publish: null,
  directories: { ...build.directories, output: "dist-visual-preview" },
  extraMetadata: { name: "markaloo-visual-preview", productName, markalooVisualPreviewAppId: appId },
  files: [
    ...build.files,
    "!dist-visual-preview/**/*",
    "poc/wysiwyg/{markaloo,commands,source,images,contextual,opaque-guard,arrow-geometry,presentation-position}.mjs",
    "poc/wysiwyg/markaloo.css",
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
