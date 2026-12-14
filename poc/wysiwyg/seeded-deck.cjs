'use strict';

const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');

const minimumBytes = 526 * 1024;
const bands = ['beginning', 'middle', 'end'];
const actions = [
  'type', 'bold', 'italic', 'heading', 'bullet', 'ordered', 'inline-code', 'enter',
  'backspace', 'delete', 'boundary-drag', 'code-block', 'table', 'mermaid', 'image', 'composition',
  'owner', 'appearance', 'advanced-save',
];
const legacy = (type, text) => `---\nconfig:\n  ${type}:\n    defaultRenderer: dagre-d3\n---\n${text}`;
const diagrams = {
  'flowchart-elk': 'flowchart-elk LR\n A[Start] --> B[Done]',
  mindmap: 'mindmap\n root((Project))\n  Planning\n  Testing',
  architecture: 'architecture-beta\n group group1(cloud)[Group]\n service file(database)[File] in group1\n service app(server)[App] in group1\n file:R -- L:app',
  c4: 'C4Context\n Person(reader, "Reader")\n System(app, "Markaloo")\n Rel(reader, app, "Reads")',
  kanban: 'kanban\n todo[To do]\n item[Read file]',
  classDiagram: 'classDiagram-v2\n class Reader\n class Book\n Reader --> Book',
  class: legacy('class', 'classDiagram\n class Reader\n class Book\n Reader --> Book'),
  er: 'erDiagram\n READER ||--o{ BOOK : reads',
  gantt: 'gantt\n title Reading\n dateFormat YYYY-MM-DD\n section Tasks\n Open :open, 2024-01-01, 2d',
  info: 'info',
  pie: 'pie title Reading\n "Book" : 2\n "Article" : 1',
  requirement: 'requirementDiagram\n requirement reading {\n id: 1\n text: Read files\n risk: low\n verifymethod: test\n }\n element markaloo {\n type: application\n }\n markaloo - satisfies -> reading',
  sequence: 'sequenceDiagram\n participant A as Reader\n participant B as Book\n A->>B: Read',
  swimlane: 'swimlane-beta LR\n A[Start] --> B[Done]',
  'flowchart-v2': 'flowchart LR\n A[Start] --> B[Done]',
  flowchart: legacy('flowchart', 'graph LR\n A[Start] --> B[Done]'),
  timeline: 'timeline\n title Reading\n January : Start\n February : Finish',
  gitGraph: 'gitGraph\n commit id:"First"\n branch feature\n commit\n checkout main\n merge feature',
  stateDiagram: 'stateDiagram-v2\n [*] --> Open\n Open --> Closed',
  state: legacy('state', 'stateDiagram\n [*] --> Open\n Open --> Closed'),
  journey: 'journey\n title Reading\n section Read\n Open: 5: Reader\n Review: 3: Reader',
  quadrantChart: 'quadrantChart\n title Reading\n x-axis Low --> High\n y-axis Low --> High\n Book: [0.2, 0.8]',
  sankey: 'sankey-beta\nBooks,Read,3\nBooks,Unread,1',
  packet: 'packet-beta\n 0-7: "Header"\n 8-15: "Content"',
  xychart: 'xychart-beta\n title "Reading"\n x-axis ["Jan", "Feb"]\n y-axis "Books" 0 --> 10\n bar [2, 5]',
  block: 'block-beta\n columns 2\n a["First"] b["Second"]\n a --> b',
  eventmodeling: 'eventmodeling\ntf 01 cmd Create\ntf 02 evt Created ->> 01',
  treeView: 'treeView-beta\nroot :::highlight\n    child',
  radar: 'radar-beta\n axis A, B, C\n curve Plan{1, 2, 3}',
  ishikawa: 'ishikawa-beta\nEffect\n  Cause',
  treemap: 'treemap-beta\n "Group"\n  "First": 5\n  "Second": 3',
  railroad: 'railroad-beta\nrule = terminal("x");',
  railroadEbnf: 'railroad-ebnf-beta\nrule = "x";',
  railroadAbnf: 'railroad-abnf-beta\nrule = "x";',
  railroadPeg: 'railroad-peg-beta\nrule <- "x";',
  venn: 'venn-beta\nset A: 10',
  wardley: 'wardley-beta\ncomponent A [0.8, 0.3]\ncomponent B [0.4, 0.7]\nA -> B',
  cynefin: 'cynefin-beta\nclear\n"Item"',
};

function random(seed) {
  let state = seed >>> 0;
  assert.ok(state !== 0 && state === seed, 'Expected a nonzero uint32 replay seed');
  return limit => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) % limit;
  };
}

function shuffle(items, next) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const at = next(i + 1);
    [result[i], result[at]] = [result[at], result[i]];
  }
  return result;
}

function hash(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function deck(seed, small = false) {
  const next = random(seed);
  const diagramNames = shuffle(Object.keys(diagrams), next);
  const heading = `Visual seed ${seed}`;
  const eols = ['\n', '\r\n'];
  const shuffledActions = shuffle(actions, next);
  const operations = shuffle(bands.flatMap((band, group) => shuffledActions
    .filter((_, index) => index % bands.length === group)
    .map(kind => ({ id: `${band}-${kind}`, band, kind, occurrence: 1 + next(2) }))), next);
  let source = `\uFEFF# ${heading}\r\n\r\n${bands.map(band => `- [${band}](#${band})`).join('\n')}\r\n\r\n`;
  const blocks = [];
  for (const [group, band] of bands.entries()) {
    const block = (kind, content) => ({ kind, content, band, eol: eols[next(2)] });
    const byKind = operations.filter(op => op.band === band);
    const probe = op => `Probe ${op.id}: alpha beta omega.`;
    const table = `| Matrix ${band} | Value |\n| --- | --- |\n| Target ${band} | original |\n| [anchor][seed-ref] | line<br>two ${'wide '.repeat(24).trim()} |`;
    const flow = `flowchart LR\n S[Matrix ${band}] --> T[Original ${band}]`;
    const cards = [
      block('headings', `### Heading sample ${band}\n\n#### Nested heading ${band}`),
      block('paragraphs', `Repeated prose ${band}.\n\nRepeated prose ${band}.`),
      block('lists', '- First bullet\n  - Nested bullet\n- [x] Done\n- [ ] Pending\n\n1. First ordered\n   1. Nested ordered\n2. Second ordered'),
      block('tables', `${table}\n\n${table}`),
      block('mermaid-duplicate', `\`\`\`mermaid\n${flow}\n\`\`\`\n\n\`\`\`mermaid\n${flow}\n\`\`\``),
      block('images', `![Matrix image ${band}](seed-logo.png "Image ${band}")\n\n[Local heading](#${band})`),
      block('code', 'A `small()` inline snippet.\n\n```javascript\nconst rendered = "code";\n```'),
      block('quote', '> Quoted text\n>\n> Second paragraph'),
      block('opaque', `<details><summary>Details ${band}</summary>\nProtected markup.\n</details>\n\n` +
        `@@@html\n<div class="seed-opaque"><style>.seed-opaque { color: teal; }</style>Opaque ${band}</div>\n@@@`),
      ...byKind.map(op => block('probe', `${probe(op)}${op.kind === 'boundary-drag' ?
        `\n\nProbe ${op.id} adjacent: alpha beta omega.` : ''}`)),
      ...diagramNames.filter((_, i) => i % bands.length === group).map(name =>
        // The known legacy State failure must not contaminate the Reader error sentinel.
        block(name === 'state' ? 'legacy-state-literal' : `mermaid:${name}`,
          `\`\`\`${name === 'state' ? 'text' : 'mermaid'}\n${diagrams[name]}\n\`\`\``)),
      ...Array.from({ length: small ? 2 : 19 }, (_, i) => {
        const label = `${band} passage ${i}`;
        const paragraph = n => `${label}, line ${n}. ` + `Read the exact source at this boundary, then continue with the adjacent Markdown record. `.repeat(8).trim();
        return block('long-prose', Array.from({ length: small ? 2 : 15 }, (_, j) => paragraph(j)).join('\n'));
      }),
    ];
    source += `## ${band}\n\n`;
    for (const card of shuffle(cards, next)) {
      const { content, eol, ...description } = card;
      const from = source.length;
      source += content.replaceAll('\n', eol);
      blocks.push({ ...description, from, to: source.length });
      source += eol + eol;
    }
  }
  source += '[seed-ref]: #middle "Internal reference"\r\n';
  const bytes = Buffer.byteLength(source);
  assert.ok(small ? bytes < minimumBytes : bytes >= minimumBytes, `Unexpected deck size: ${bytes}`);
  return { version: 3, seed, small, heading, bytes, sha256: hash(source), source, blocks, operations };
}

function difference(before, after) {
  let from = 0, to = before.length, end = after.length;
  while (from < to && from < end && before[from] === after[from]) from++;
  while (to > from && end > from && before[to - 1] === after[end - 1]) {
    to--;
    end--;
  }
  return { from, to, removed: before.slice(from, to), insert: after.slice(from, end) };
}

function seededFlag(args) {
  const flags = args.filter(value => value.startsWith('--seed'));
  if (!flags.length) return undefined;
  const known = /^(--seeded-small|--seeded-(?:large|prefix|only|receipt|reproduce)=.+)$/;
  assert.ok(flags.every(value => known.test(value)), 'Invalid seeded option');
  assert.equal(new Set(flags.map(value => value.split('=')[0])).size, flags.length, 'Duplicate seeded option');
  assert.ok(args.filter(value => value.startsWith('--')).every(value => known.test(value)),
    'Seeded replay cannot be combined with another suite');
  const seed = flags.find(value => /^--seeded-large=\d+$/.test(value));
  assert.ok(seed, 'Seeded replay requires --seeded-large=SEED');
  return seed;
}

module.exports = { deck, difference, diagrams, hash, minimumBytes, seededFlag };
